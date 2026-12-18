import crypto from "crypto";
import { processPayment, preparePayment } from "./payment-service.js";

// PortOne V2 웹훅 서명 검증 (Svix 표준: webhook-id / webhook-timestamp / webhook-signature)
// req.body는 express.raw()로 받은 Buffer여야 서명 대상 원문과 정확히 일치한다.
const verifyWebhookSignature = (req) => {
  const secret = process.env.PORTONE_WEBHOOK_SECRET?.trim();
  const webhookId = req.headers["webhook-id"];
  const webhookTimestamp = req.headers["webhook-timestamp"];
  const signatureHeader = req.headers["webhook-signature"];

  if (!secret || !webhookId || !webhookTimestamp || !signatureHeader) {
    console.error("[Webhook] 서명검증 실패 원인: 필수값 누락", {
      hasSecret: !!secret,
      hasWebhookId: !!webhookId,
      hasTimestamp: !!webhookTimestamp,
      hasSignature: !!signatureHeader,
    });
    return false;
  }

  // 재전송 공격 방지 (5분 이내 타임스탬프만 허용)
  const tsSeconds = Number(webhookTimestamp);
  if (
    !Number.isFinite(tsSeconds) ||
    Math.abs(Date.now() / 1000 - tsSeconds) > 5 * 60
  ) {
    console.error("[Webhook] 서명검증 실패 원인: 타임스탬프 범위 초과", {
      webhookTimestamp,
      now: Date.now() / 1000,
      diffSeconds: Math.abs(Date.now() / 1000 - tsSeconds),
    });
    return false;
  }

  const secretBytes = Buffer.from(secret.split("_").pop(), "base64");
  const signedContent = `${webhookId}.${webhookTimestamp}.${req.body.toString("utf-8")}`;
  const expectedSig = crypto
    .createHmac("sha256", secretBytes)
    .update(signedContent)
    .digest("base64");

  // webhook-signature 헤더는 "v1,<base64sig> v1,<base64sig2> ..." 형태(키 롤오버 대비 복수 개일 수 있음)
  const isValid = signatureHeader
    .split(" ")
    .map((entry) => entry.split(",")[1])
    .filter(Boolean)
    .some((sig) => {
      try {
        return crypto.timingSafeEqual(
          Buffer.from(sig, "base64"),
          Buffer.from(expectedSig, "base64"),
        );
      } catch {
        return false;
      }
    });

  // 올바른 서명(expectedSig)은 로그에 남기지 않는다: 로그를 본 사람이 위조 본문의 진짜 서명을 얻게 됨
  if (!isValid) {
    console.error("[Webhook] 서명검증 실패 원인: 시그니처 불일치", { webhookId });
  }

  return isValid;
};

/**
 * PortOne → 서버 웹훅 핸들러
 * 응답은 처리가 끝난 뒤에 보낸다 (PortOne은 2xx를 받기 전까지 재전송한다)
 *   401: 서명/타임스탬프 불일치 (위조 요청)
 *   200: 처리 완료 · 이미 처리됨 · 관심 없는 이벤트 · 우리 기록에 없는 결제
 *   500: DB/PortOne 일시 오류 → PortOne 재전송을 받아 다시 처리
 */
export const paymentWebhook = async (req, res) => {
  if (!verifyWebhookSignature(req)) {
    return res.status(401).json({ success: false, msg: "Unauthorized" });
  }

  let body;
  try {
    body = JSON.parse(req.body.toString("utf-8"));
  } catch {
    return res.status(400).json({ success: false, msg: "Invalid body" });
  }

  if (body.type !== "Transaction.Paid") {
    return res.status(200).json({ success: true, msg: "ignored" });
  }

  const paymentId = body.data?.paymentId;
  if (!paymentId) {
    return res.status(400).json({ success: false, msg: "paymentId 없음" });
  }

  try {
    const result = await processPayment(paymentId);
    console.log(`[Webhook] ${paymentId} → ${result.status}`);
    return res.status(200).json({ success: true, status: result.status });
  } catch (error) {
    console.error(`[Webhook] ${paymentId} 처리 실패 (PortOne 재전송 대기):`, error.message);
    return res.status(500).json({ success: false, msg: "처리 실패" });
  }
};

// 클라이언트 → 서버 결제 사전등록 핸들러 (결제창을 열기 직전에 프론트에서 호출)
// hostId를 payments에 READY 줄로 고정해두고, 이후 웹훅 처리에서는 이 값만 신뢰한다
export const handlePrepare = async (req, res) => {
  try {
    const { paymentId, hostId } = req.body;

    if (!paymentId || !hostId) {
      return res.status(400).json({
        success: false,
        msg: "필수 값 누락 (paymentId, hostId)",
      });
    }

    const result = await preparePayment(paymentId, hostId);
    if (!result.ok) {
      return res.status(400).json({ success: false, msg: result.msg });
    }
    res.status(200).json({ success: true });
  } catch (error) {
    console.error("[handlePrepare] 에러:", error.message);
    res.status(500).json({ success: false, msg: "결제 사전등록 중 오류 발생" });
  }
};
