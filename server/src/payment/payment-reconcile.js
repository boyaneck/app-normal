import { getSupabase } from "../config/supabase.js";
import { processPayment } from "./payment-service.js";

/**
 * 대사(reconciliation) — 웹훅이 끝내 안 온 결제를 채운다
 * (서버가 오래 꺼져 PortOne 재전송이 다 실패했거나, 웹훅 URL 설정이 틀린 경우)
 *
 * 만든 지 10분이 넘었고 24시간이 안 된 READY 줄을 PortOne에 재조회해서,
 * PAID면 웹훅과 같은 processPayment로 처리한다.
 * - 10분: 아직 결제창에서 결제 중인 사람을 건드리지 않기 위한 여유
 * - 24시간: 결제창만 열고 나간 READY가 쌓여도 매번 전부 재조회하지 않도록
 * - 웹훅과 동시에 돌아도 UPDATE ... WHERE status='READY' 덕분에 한 번만 처리된다
 */
const MIN_AGE_MS = 10 * 60 * 1000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const INTERVAL_MS = 5 * 60 * 1000;
const BATCH_LIMIT = 50;

let running = false;

export const reconcilePayments = async () => {
  if (running) return; // 이전 대사가 아직 안 끝났으면 건너뜀
  running = true;
  try {
    const now = Date.now();
    const { data, error } = await getSupabase()
      .from("payments")
      .select("payment_id")
      .eq("status", "READY")
      .lt("created_at", new Date(now - MIN_AGE_MS).toISOString())
      .gt("created_at", new Date(now - MAX_AGE_MS).toISOString())
      .order("created_at", { ascending: true })
      .limit(BATCH_LIMIT);

    if (error) throw new Error(error.message);

    let paid = 0;
    for (const { payment_id } of data ?? []) {
      try {
        const result = await processPayment(payment_id);
        if (result.status === "paid") paid++;
      } catch (err) {
        // PortOne/DB 일시 오류 → READY 그대로 두고 다음 주기에 다시 확인
        console.error(`[Reconcile] ${payment_id} 확인 실패:`, err.message);
      }
    }
    if (paid > 0) console.log(`[Reconcile] 웹훅 누락 결제 ${paid}건 복구`);
  } catch (err) {
    console.error("[Reconcile] 대사 실패:", err.message);
  } finally {
    running = false;
  }
};

// 서버 시작 시 1회 + 5분마다
export const startPaymentReconcile = () => {
  reconcilePayments();
  setInterval(reconcilePayments, INTERVAL_MS);
};
