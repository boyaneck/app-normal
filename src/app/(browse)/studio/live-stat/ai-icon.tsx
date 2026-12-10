// 통계 페이지 AI 아이콘 공용 스타일 (stat card의 "AI에게 물어보기" 버튼 기준)
// 카드 버튼 · 채팅 아바타 · 전송 버튼이 같은 모양과 색을 쓰도록 한 곳에서 관리한다

export const AI_ICON_BOX_STYLE = {
  background: "white",
  border: "0.5px solid rgba(56,189,248,0.2)",
  boxShadow: "0 1px 6px rgba(14,165,233,0.12)",
} as const;

export const AI_ICON_COLOR = "#38bdf8";

export const AISparkIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M12 2C11.5 6.5 9.5 9.5 2 12C9.5 14.5 11.5 17.5 12 22C12.5 17.5 14.5 14.5 22 12C14.5 9.5 12.5 6.5 12 2Z"
      fill={AI_ICON_COLOR}
    />
    <circle cx="19.5" cy="4.5" r="2.2" fill="#0ea5e9" />
  </svg>
);
