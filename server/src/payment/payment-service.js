import { redis_client } from "../config/redis.js";
import { getRedisKeys } from "../live/redis-keys.js";
import { getSupabase } from "../config/supabase.js";
import { LIVE_STATUS } from "../live/live-status.js";
import { getPaymentInfoFromPortOne } from "./portone-client.js";

/**
 * 후원 결제 흐름
 *
 *   [prepare]  클라이언트 → 방송 중인지 확인 → payments에 READY 줄 insert (payment_id, host_id, live_started_at)
 *   [webhook]  서명 검증 → processPayment → 성공/중복이면 200, 실패하면 500 (PortOne이 재전송)
 *   [reconcile] 웹훅이 끝내 안 온 READY를 주기적으로 PortOne에 재조회해서 같은 processPayment로 처리
 *
 * - payments 테이블이 결제 상태의 기준(READY → PAID). Redis는 방송 중 실시간 통계/코파일럿용 숫자일 뿐.
 * - 멱등성: UPDATE ... WHERE status='READY' 가 바꾼 줄이 1개일 때만 "처음 처리"로 본다.
 *   (예전 Redis setNX 방식은 "처리됨 표시"와 "DB 기록"이 따로라서, DB 저장이 실패해도 재시도가 막혔다)
 * - 금액/닉네임/결제시각은 클라이언트 값이 아니라 PortOne 재조회 결과만 쓴다.
 */

// 지금 방송 중인 방송의 시작 시각 (방송 중이 아니면 null). DB 오류는 throw.
const getCurrentLiveStartedAt = async (hostId) => {
  const { data, error } = await getSupabase()
    .from("live_information")
    .select("status, started_at")
    .eq("user_id", hostId)
    .maybeSingle();

  if (error) throw new Error(`방송 상태 조회 실패: ${error.message}`);
  if (data?.status !== LIVE_STATUS.LIVE || !data.started_at) return null;
  return data.started_at;
};

const isSameInstant = (a, b) =>
  !!a && !!b && new Date(a).getTime() === new Date(b).getTime();

// 결제 사전등록 — 결제창을 띄우기 전에 클라이언트가 먼저 호출한다.
// hostId(어느 방송에 대한 후원인지)는 PortOne이 모르는 정보라 우리 DB에 READY 줄로 남겨둔다.
export const preparePayment = async (paymentId, hostId) => {
  const liveStartedAt = await getCurrentLiveStartedAt(hostId);
  if (!liveStartedAt) {
    return { ok: false, msg: "방송 중이 아닌 스트리머에게는 후원할 수 없습니다." };
  }

  const { error } = await getSupabase().from("payments").insert({
    payment_id: paymentId,
    host_id: hostId,
    live_started_at: liveStartedAt,
    status: "READY",
  });

  if (error) {
    // 23505 = payment_id UNIQUE 위반 (같은 paymentId로 두 번 prepare)
    if (error.code === "23505") {
      return { ok: false, msg: "이미 등록된 결제입니다." };
    }
    throw new Error(`결제 사전등록 실패: ${error.message}`);
  }
  return { ok: true };
};

// 방송 중 실시간 통계(Redis) 기록 — 실패해도 결제는 이미 DB에 PAID로 남았으므로 로그만 남긴다.
const recordLiveDonationStats = async (hostId, donation) => {
  const keys = getRedisKeys(hostId);
  const now = Date.now();
  const donationInfo = { ...donation, timestamp: now };
  const TTL = 60 * 60 * 24;

  try {
    await redis_client
      .multi()
      // 목록 (최근 100개 유지) — 코파일럿 후원 맥락에서 읽는다
      .rPush(keys.DONATION, JSON.stringify(donationInfo))
      .lTrim(keys.DONATION, -100, -1)
      // 누적 통계
      .incrBy(keys.DONATION_TOTAL_AMOUNT, donation.amount)
      .incr(keys.DONATION_COUNT)
      // 고유 후원자
      .sAdd(keys.DONATION_UNIQUE_USERS, donation.buyerName ?? "anonymous")
      // 스파이크 감지용 시계열
      .zAdd(keys.DONATION_TIMESERIES, {
        score: now,
        value: JSON.stringify({ amount: donation.amount, paymentId: donation.paymentId }),
      })
      .expire(keys.DONATION, TTL)
      .expire(keys.DONATION_TOTAL_AMOUNT, TTL)
      .expire(keys.DONATION_COUNT, TTL)
      .expire(keys.DONATION_TIMESERIES, TTL)
      .expire(keys.DONATION_UNIQUE_USERS, TTL)
      .exec();
  } catch (err) {
    console.error(`[Payment] Redis 실시간 통계 기록 실패 (${donation.paymentId}):`, err.message);
  }
  return donationInfo;
};

/**
 * 결제 처리 (웹훅과 대사가 같이 쓰는 함수)
 * - DB/PortOne 오류는 throw → 웹훅은 500으로 응답해 PortOne 재전송을 받는다.
 * - 반환 status:
 *     "paid"      이번 호출이 READY → PAID로 바꿈
 *     "duplicate" 이미 PAID (중복 웹훅, 또는 대사와 웹훅이 동시에 처리)
 *     "not_paid"  PortOne 기준 아직 결제 완료가 아님
 *     "unknown"   우리 DB에 READY 기록이 없는 paymentId
 */
export const processPayment = async (paymentId) => {
  const supabase = getSupabase();

  // 1. 주문 줄 조회 (hostId, 방송 시작 시각은 prepare 때 저장한 값만 신뢰)
  const { data: order, error: selectError } = await supabase
    .from("payments")
    .select("payment_id, host_id, live_started_at, status")
    .eq("payment_id", paymentId)
    .maybeSingle();

  if (selectError) throw new Error(`주문 조회 실패: ${selectError.message}`);
  if (!order) return { status: "unknown" };
  if (order.status === "PAID") return { status: "duplicate" };

  // 2. PortOne 재조회 — 금액/상태는 이 결과만 신뢰
  const paymentInfo = await getPaymentInfoFromPortOne(paymentId);
  if (paymentInfo?.status !== "PAID") {
    return { status: "not_paid", portoneStatus: paymentInfo?.status ?? "NOT_FOUND" };
  }

  const donation = {
    paymentId,
    amount: Number(paymentInfo.amount?.total ?? 0),
    buyerName: paymentInfo.customer?.name ?? null,
    paidAt: paymentInfo.paidAt ?? new Date().toISOString(),
  };

  // 3. READY → PAID (바뀐 줄이 있을 때만 처음 처리한 것 = 멱등성)
  const { data: updated, error: updateError } = await supabase
    .from("payments")
    .update({
      status: "PAID",
      amount: String(donation.amount),
      user_nickname: donation.buyerName ?? "익명",
      paid_at: donation.paidAt,
    })
    .eq("payment_id", paymentId)
    .eq("status", "READY")
    .select("payment_id");

  if (updateError) throw new Error(`결제 저장 실패: ${updateError.message}`);
  if (!updated || updated.length === 0) return { status: "duplicate" };

  // 4. 같은 방송이 아직 진행 중일 때만 Redis 실시간 통계에 반영
  //    (방송이 끝난 뒤 늦게 온 결제를 Redis에 쓰면, 다음 방송 통계에 섞인다)
  let liveStartedAt = null;
  try {
    liveStartedAt = await getCurrentLiveStartedAt(order.host_id);
  } catch (err) {
    console.error(`[Payment] 방송 상태 조회 실패 — 실시간 통계 생략 (${paymentId}):`, err.message);
  }

  if (isSameInstant(liveStartedAt, order.live_started_at)) {
    await recordLiveDonationStats(order.host_id, donation);
  } else {
    console.log(`[Payment] 방송이 이미 종료됨 — DB만 기록 (${paymentId})`);
  }

  return { status: "paid", donation };
};
