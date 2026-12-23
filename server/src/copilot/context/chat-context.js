import { redis_client } from "../../config/redis.js";
import { getRedisKeys } from "../../live/redis-keys.js";
import { COPILOT_CONFIG } from "../config.js";

const TOP_USERS = 3;
const TOP_KEYWORDS = 5;
const STOP_WORDS = new Set([
  "이거",
  "그거",
  "저거",
  "이건",
  "그건",
  "지금",
  "진짜",
  "그냥",
  "조금",
  "완전",
  "오늘",
  "어제",
  "내일",
  "근데",
  "그래서",
]);

const unscape = (str) => {
  if (typeof str !== "string") return;
  str.replace(/&amp;|&lt;|&gt;|&quot;|&#x27;/g, (entity) => {
    ({});
  });
};

const unescapeHTML = (str) => {
  if (typeof str !== "string") return str;
  return str.replace(
    /&amp;|&lt;|&gt;|&quot;|&#x27;/g,
    (entity) =>
      ({
        "&amp;": "&",
        "&lt;": "<",
        "&gt;": ">",
        "&quot;": '"',
        "&#x27;": "'",
      })[entity],
  );
};

/**
 * 질문 판별 — "질문이 많은가?"(questionRate)와 "어떤 질문인가?"(setup-intention의 질문 목록)가
 * 같은 기준을 쓰도록 하나로 모았다.
 * 예전: 판단은 "?"만 봐서 물음표 없는 질문("장비 뭐 써요")을 놓치고,
 *       목록은 "어요"까지 봐서 "좋아요" 같은 평서문이 질문으로 들어갔다.
 */
const QUESTION_PATTERN = /\?|까요|나요|[뭐뭘]|어디|언제|몇|왜|어떻게|누구/;
export const isQuestion = (msg) => typeof msg === "string" && QUESTION_PATTERN.test(msg);

const extractFrequency = (msgs) => {
  const userCount = {};
  for (const msg of msgs) {
    userCount[msg.userNickname] = (userCount[msg.userNickname] || 0) + 1;
  }

  const activeUsers = Object.entries(userCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_USERS)
    .map(([userNickname, count]) => ({ userNickname, count }));

  return {
    activeUsers,
    uniqueUsers: Object.keys(userCount).length,
  };
};

const extractKeywords = (msgs) => {
  const wordCount = {};
  for (const msg of msgs) {
    const words = msg.msg
      .split(/\s+/)
      .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
    words.forEach((word) => {
      wordCount[word] = (wordCount[word] || 0) + 1;
    });
  }

  return Object.entries(wordCount)
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_KEYWORDS)
    .map(([word, count]) => ({ word, count }));
};

const extractChatStats = (msgs) => {
  const total = msgs.length;
  if (total === 0) {
    return {
      avgLength: 0,
      exclamationRate: 0,
      laughterRate: 0,
      questionRate: 0,
    };
  }

  let totalLength = 0;
  let exclamationCount = 0;
  let laughterCount = 0;
  let questionCount = 0;

  for (const m of msgs) {
    totalLength += m.msg.length;
    if (m.msg.includes("!")) exclamationCount++;
    if (/[ㅋㅎ]/.test(m.msg)) laughterCount++;
    if (isQuestion(m.msg)) questionCount++;
  }

  return {
    avgLength: Number((totalLength / total).toFixed(1)),
    exclamationRate: Number((exclamationCount / total).toFixed(2)),
    laughterRate: Number((laughterCount / total).toFixed(2)),
    questionRate: Number((questionCount / total).toFixed(2)),
  };
};

const extractOriginalMsg = (msgs) => msgs.map((m) => m.msg);

// chat-socket.js가 rPush로 쌓아둔 최근 메시지(최대 50개) 중 "이번 감지 구간"의 메시지만 읽어옴
// 예전: 50개 전부를 분석 → 채팅이 느린 방송에서는 몇 분 전(이미 답한) 질문까지 섞였다.
// 이제: 급증을 감지한 구간(metric.js의 집계 윈도우와 같은 길이)의 메시지만 본다.
const getChat = async (roomName) => {
  const keys = getRedisKeys(roomName);
  const since = Date.now() - COPILOT_CONFIG.OBSERVE_INTERVAL_MS;
  const raw = await redis_client.lRange(keys.MSG, 0, -1);
  return raw
    .map((m) => {
      try {
        const parsed = JSON.parse(m);
        return { ...parsed, msg: unescapeHTML(parsed.msg) };
      } catch {
        return null;
      }
    })
    .filter((m) => m && m.serverTimestamp >= since);
};

export const makeChatContext = async (roomName) => {
  const msgs = await getChat(roomName);
  if (msgs.length === 0) return null;

  return {
    msgCount: msgs.length,
    frequency: extractFrequency(msgs),
    keywords: extractKeywords(msgs),
    textStates: extractChatStats(msgs),
    originalMsg: extractOriginalMsg(msgs),
  };
};
