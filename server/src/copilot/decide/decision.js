// decision.js — 감지 결과를 받아 "개입할 가치가 있나"를 판단한다
import { COPILOT_CONFIG, ACTIONABILITY } from "../config.js";

const { Z_THRESHOLD, SCORE_THRESHOLD, COOLDOWN_MS, MIN_DELTA } = COPILOT_CONFIG;

// 예전에는 setup-intention에 chat 규칙만 있어서 chat만 후보로 썼다.
// 이제 donation / viewer 의도 규칙이 생겨서 세 지표 모두 후보가 된다.
const METRICS = ["donation", "chat", "viewer"];

const lastSpiked = new Map();

// 방송 종료 시 호출 — 쿨다운 기록이 다음 방송으로 이어지지 않도록 정리
export const resetRoomDecision = (roomName) => {
  lastSpiked.delete(roomName);
};

/**
 * 후원: 드물게 1건씩 오는 "사건"이라 z-score로 거르면 안 된다.
 * 조용할 때는 평균≈0, 표준편차=하한 1 → 후원 1건의 z = 1 → 기준 2.0을 못 넘어서 항상 무시됐다.
 * → 후원은 들어오기만 하면 후보로 올린다. 워밍업도 기다리지 않는다 (방송 첫 1분의 후원도 감사 대상).
 */
const checkDonation = (m) => {
  if (!m || m.value <= 0) return null;
  return {
    direction: "surge",
    abnormality: Math.max(1, Math.min(m.z / Z_THRESHOLD, 3)),
  };
};

/**
 * 채팅·시청자: z-score(평소 대비 얼마나 튀었나) + 최소 변화량(개수가 작은 방송의 오탐 방지)
 * 시청자는 급증뿐 아니라 급감(이탈)도 본다. 채팅 급감은 조용한 구간과 구별이 어려워서 제외.
 */
const checkTrend = (key, m) => {
  if (!m?.ready) return null; // 워밍업 안 끝남
  if (Math.abs(m.delta) < MIN_DELTA[key]) return null; // 평소와 몇 개 차이 안 남

  if (m.z >= Z_THRESHOLD && m.value > 0) {
    return { direction: "surge", abnormality: Math.min(m.z / Z_THRESHOLD, 3) };
  }
  if (key === "viewer" && m.z <= -Z_THRESHOLD) {
    return { direction: "drop", abnormality: Math.min(-m.z / Z_THRESHOLD, 3) };
  }
  return null;
};

/**
 * 감지 결과 묶음(getMetrics 반환값)을 받아
 * 개입할 사건이 있으면 가장 점수 높은 것 하나를 돌려준다.
 * @returns {null | { metric, direction, z, score, value }}
 */
export const decide = (roomName, metric) => {
  const now = metric.now;
  if (!lastSpiked.has(roomName)) lastSpiked.set(roomName, {});
  const spiked = lastSpiked.get(roomName);

  const candidates = [];

  for (const key of METRICS) {
    const m = metric[key];
    const signal = key === "donation" ? checkDonation(m) : checkTrend(key, m);
    if (!signal) continue;

    // 쿨다운: 같은 지표·같은 방향을 최근에 쐈으면 스킵 (급증 알림이 급감 알림을 막지 않도록 방향별로)
    const cooldownKey = `${key}:${signal.direction}`;
    if (spiked[cooldownKey] && now - spiked[cooldownKey] < COOLDOWN_MS) continue;

    // 개입점수 = 얼마나 이상한가 × 호스트가 바로 행동할 수 있나 × 지금이 적절한가
    const actionability =
      signal.direction === "drop" ? ACTIONABILITY.viewerDrop : ACTIONABILITY[key];
    const timeliness = 1.0; // 지금은 고정. 나중에 방송 국면별로 조정 가능
    const score = signal.abnormality * actionability * timeliness;

    if (score >= SCORE_THRESHOLD) {
      candidates.push({
        metric: key,
        direction: signal.direction,
        z: m.z,
        score,
        value: m.value,
        cooldownKey,
      });
    }
  }

  if (candidates.length === 0) return null;

  // 점수 가장 높은 사건 하나만 (한 번에 하나만 개입)
  candidates.sort((a, b) => b.score - a.score);
  const winner = candidates[0];

  spiked[winner.cooldownKey] = now; // 쿨다운 기록
  return winner;
};

/* [메모 — 코드 아님. 서버가 SyntaxError로 안 뜨는 것을 막기 위해 주석으로 감쌌음]
1.아니면 그냥 1분이 넘어가면 해당 집계 카테고리에 넣어버리는건어떰 ? 채팅전환율 지금 redis에 저장하는게 있나 ? 
그냥 1분 넘어버리면 바로 넣어버리는거지, 
1.슬립이 머임 ?, 그리고 node 프로세스 메모리가 , 이 내 컴퓨터에서 node 를 위해서 할당해준 메모리라는건가 ?
2.아 시청자가 나가지 않고 방송이 종료되면 , participant_left 가 되기전에 방송 이 종료되서 이게 집계가 안되는구나 ? 시청전환율은 ?
그러니까 그것도 통계가 안잡히니까 지속류도 안나오는거고 ?
3. if (spiked[key] && now - spiked[key] < COOLDOWN_MS) continue; 이 부분 설명좀 ,  spiked에 해당 값이 있으면서 지금인거에서 
해당 spiked key 뺀 값이 cooldown_ms보다 작다ㅏ는거는,  현재 spiked  가 된게 직전의 spiked 가 된것에서 뺀 값이 ms 보다 작으면 넘어가라는거잖아 ?
ㄹ


1.Threshold 가 기준치인거지 ? 
*/
