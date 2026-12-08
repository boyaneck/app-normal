import express from "express";
import { livekitWebhook } from "../live/live_duration.js";
// import { liveParticipantWebhook } from "../live/live_participant.js";
import { getStartTime } from "../live/live_getStartTime.js";
import { liveWebhook } from "../live/live-webhook.js";
import { getLiveAnalytics } from "../live/live-analytics.js";
import { getHomeLiveList } from "../algorithm/live-home-list.js";
import { liveListNow } from "../live/live_list_now.js";
import { endLive } from "../live/end-live.js";
import { requireUser } from "../middlewares/require-user.js";
const router = express.Router();

router.post("/live_getStartTime", getStartTime);
router.post("/live_getIn");
// router.post(
//   "/webhook_participant",
//   express.raw({ type: "application/webhook+json" }),
//   liveParticipantWebhook,
// );
router.get("/live-home", getHomeLiveList);
router.post("/live-analytics", getLiveAnalytics);
// 메인 배너: 시청자 많은 방송 TOP 7 (프론트 getLiveListNow가 호출)
router.get("/live_list_now", liveListNow);
// 호스트의 "방송 종료" 버튼
router.post("/end", requireUser, endLive);
router.post(
  "/webhook_duration",
  express.raw({ type: "application/webhook+json" }),
  livekitWebhook,
);

// LiveKit 메인 웹훅 (ingress_started, room_finished, participant_joined 등)
router.post(
  "/webhook",
  express.raw({ type: "application/webhook+json" }),
  liveWebhook,
);

export default router;
