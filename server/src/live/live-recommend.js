import { redis_client } from "../config/redis.js";

/**
 * 방송목록 전체를 가져오는 함수
 */
export const getAllLiveList = async () => {
  const liveRooms = await redis_client.zRangeWithScores("live:rank", 0, -1, {
    REV: true,
  });
  const arr = [];
  for (const room of liveRooms) {
    const roomName = room.value;

    const [info, category] = await Promise.all([
      redis_client.hGetAll(`live:${roomName}:info`),
      redis_client.get(`live:${roomName}:category`),
    ]);

    arr.push({
      id: roomName,
      host: info.host || roomName,
      title: info.title || "무제",
      category: category || "기타",
      viewerCount: room.score,
      viewerGrowth: Math.random() * 0.5,
      startedAt: info.started_at
        ? new Date(parseInt(info.started_at)).toISOString()
        : new Date().toISOString(),
    });
  }
  return arr;
};

