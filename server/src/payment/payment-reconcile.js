import { getSupabase } from "../config/supabase.js";
import { processPayment } from "./payment-service.js";

/**
 * 대사(reconciliation) — 웹훅이 끝내 안 온 결제를 채운다
 * READY 줄을 PortOne에 재조회해서, PAID면 웹훅과 같은 processPayment로 처리한다.
 * (웹훅과 동시에 돌아도 UPDATE ... WHERE status='READY' 덕분에 한 번만 처리된다)
 *
 * 언제 도나:
 *  1) 방송 종료 시 (finalize, 상태를 ending으로 바꾸기 직전)
 *     → 그 방송의 READY 전부. 아직 live 상태라 복구된 결제가 Redis에도 기록되어 종료 통계에 포함된다.
 *  2) 서버 시작 시 1회
 *     → 최근 24시간 READY. 방송 종료 때 서버가 꺼져 있었거나, 오래 다운돼 PortOne 재전송까지 놓친 경우.
 *
 * 주기적으로(예: 5분마다) 돌리지 않는 이유: 결제창만 열고 닫은 READY는 PortOne에 결제가 없어서
 * 계속 READY로 남는데, 이걸 매번 다시 조회하는 건 낭비다.
 */
const STARTUP_WINDOW_MS = 24 * 60 * 60 * 1000;
const BATCH_LIMIT = 100;

const reconcileRows = async (rows, label) => {
  let paid = 0;
  for (const { payment_id } of rows) {
    try {
      const result = await processPayment(payment_id);
      if (result.status === "paid") paid++;
    } catch (err) {
      // PortOne/DB 일시 오류 → READY 그대로 둔다 (다음 대사나 PortOne 재전송에서 다시 처리)
      console.error(`[Reconcile:${label}] ${payment_id} 확인 실패:`, err.message);
    }
  }
  if (paid > 0) console.log(`[Reconcile:${label}] 웹훅 누락 결제 ${paid}건 복구`);
  return paid;
};

// 방송 종료 시: 그 방송(host_id + live_started_at)의 READY 전부
export const reconcileLivePayments = async (hostId, liveStartedAt) => {
  const { data, error } = await getSupabase()
    .from("payments")
    .select("payment_id")
    .eq("host_id", hostId)
    .eq("live_started_at", new Date(liveStartedAt).toISOString())
    .eq("status", "READY")
    .limit(BATCH_LIMIT);

  if (error) throw new Error(`방송 READY 조회 실패: ${error.message}`);
  return reconcileRows(data ?? [], "finalize");
};

// 서버 시작 시: 최근 24시간 READY
export const reconcileOnStartup = async () => {
  try {
    const { data, error } = await getSupabase()
      .from("payments")
      .select("payment_id")
      .eq("status", "READY")
      .gt("created_at", new Date(Date.now() - STARTUP_WINDOW_MS).toISOString())
      .order("created_at", { ascending: true })
      .limit(BATCH_LIMIT);

    if (error) throw new Error(error.message);
    await reconcileRows(data ?? [], "startup");
  } catch (err) {
    console.error("[Reconcile:startup] 대사 실패:", err.message);
  }
};
