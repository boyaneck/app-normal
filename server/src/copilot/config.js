/**
 * 코파일럿 설정값을 한 곳에 모은 파일
 *
 * 예전 문제:
 *  - 값이 loop.js / metric.js / detector.js / decision.js 에 흩어져 있었고
 *  - "loop.js의 주기와 metric.js의 윈도우를 반드시 같이 바꿀 것" 같은 규칙이 주석으로만 존재했다.
 *  - 데모용 값(2초 주기, z 0.3, 쿨다운 0)이 그대로 남아 거의 2초마다 LLM을 호출했다.
 *
 * 이제:
 *  - 관찰 주기 = 집계 윈도우를 같은 상수 하나로 묶어서 어긋날 수 없게 했다.
 *  - 기본은 운영값. 데모가 필요하면 서버 .env에 COPILOT_DEMO=true 를 넣으면 데모값으로 바뀐다.
 */
const PRODUCTION = {
  OBSERVE_INTERVAL_MS: 15 * 1000, // 관찰 주기 = 채팅/후원 집계 윈도우
  ALPHA: 0.3, // EMA 반응성 (0~1, 클수록 최근값에 민감)
  VIEWER_ALPHA: 0.2, // 시청자 수는 더 천천히 반응
  WARMUP: 5, // 최소 표본 수 (이 전에는 z를 믿지 않음)
  MIN_STD: 1, // 표준편차 하한 (단위: 개수). 0으로 나누기 + 평평할 때 z 폭주 방지
  Z_THRESHOLD: 2.0, // 평소 대비 몇 표준편차 이상 튀어야 "사건"인가
  SCORE_THRESHOLD: 0.8, // 개입 점수 하한
  COOLDOWN_MS: 45 * 1000, // 같은 지표로 다시 말 걸기까지 최소 간격
  HISTORY_SIZE: 3, // LLM에게 알려줄 "직전 멘트" 개수 (중복 멘트 방지)
  // 최소 변화량 (단위: 개수). 조용한 방송은 평균≈0, 표준편차=하한 1이라 z ≈ "새로 온 개수"가 된다.
  // → 채팅 0→3개만 와도 z=3 "급증"이 되는 오탐을 막기 위해, 평소보다 최소 이만큼은 달라져야 사건으로 본다.
  MIN_DELTA: { chat: 5, viewer: 5 },
};

const DEMO = {
  ...PRODUCTION,
  OBSERVE_INTERVAL_MS: 3 * 1000,
  WARMUP: 1,
  Z_THRESHOLD: 1.0,
  SCORE_THRESHOLD: 0.3,
  COOLDOWN_MS: 8 * 1000,
  MIN_DELTA: { chat: 2, viewer: 2 },
};

export const COPILOT_CONFIG = process.env.COPILOT_DEMO === "true" ? DEMO : PRODUCTION;

// 지표별 "호스트가 바로 행동할 수 있는 정도" 가중치
export const ACTIONABILITY = {
  donation: 1.0,
  chat: 0.8,
  viewer: 0.6,
  viewerDrop: 0.9, // 시청자 급감은 화제 전환·참여 유도로 바로 대응할 수 있어서 급증보다 높게
};
/* [메모 — 코드 아님. 서버가 SyntaxError로 안 뜨는 것을 막기 위해 주석으로 감쌌음]
1.결제가 테스트 모드 인지아닌지 확인하려면 어캐해야함 ?
2.그럼 render 무료 버전의 경우 15분 안동안 안쓰면 잠드는데 이때 안쓴다는게 뭐 채팅을 안한다는게 아니라 그 해당 홈페이지에 아예 들어가지 않는걸 말하는거지 ?


근데 지금 방송 켰을때 홈화면에 나타나잖아 ? 그때 시청자수가 임의로 설정된걸로 나오는데, 이거를 현재 시청를 반영한 숫자로 나오게 수정할 수 있어 ?
  하기전에 뭘할건지 말로 해줘

  1.결제대행사에 kg 이니시스,토스,카카오 있느데 다 테스트 환경으로 되어잇어 
  1.- 요청받을 주소는 가벼워야 해요. 홈 목록 API처럼 Redis를 조회하는 주소에 연결하면 10분마다 Redis 명령이 쓰여요. 그래서 아무 일도 안 하고 "ok"만 돌려주는 전용
    주소(/health)를 쓰는 게 좋아요. < 이게 무슨말이야 ? 이게 원리가 내 render 서버로 무언가를 요청해주는거아님 ? 지금 appnormal의 백엔드를 담당하고 있는 
    render 서버로 어떤 요청이 들어가면 그 요청에 응답하기 위해 켜지면서 내 appnormal 서버도 같이 켜지는 원리인건가 ? 아니면 내가 기존에 redner 서버로 보내고 있는 api 중
    가장 작은 요청을 보내는 거를 uptimerobot으로 10분ㅇ ㅔ한번씩 보내겠다라는건가 ?
*/
