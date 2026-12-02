
// export const FIXED_HEIGHT_PX = 95; // 1.5줄 높이 (약 40px)
export const FIXED_HEIGHT_PX = 36; // 전송/후원 버튼과 높이 통일 (h-9 = 36px)
export const LIMIT_HEIGHT_PX = 36;
export const LINE_HEIGHT_PX = 26; // 실제 한 줄의 높이 (leading-6을 고려하여 설정)
export const INPUT_AREA_HEIGHT_BUFFER = 40; // 입력창 영역 확보를 위한 카드 하단 여백 (px)
export const TRANSITION_DURATION_MS = 700; // 부드러움을 위해 700ms로 설정 (Tailwind duration-700)
export const scroll_fading = `
    /* Custom Scrollbar Styles: 스크롤바 숨김 적용 */
    .custom-scrollbar::-webkit-scrollbar {
        width: 0px; /* Chrome, Safari, Edge에서 세로 스크롤바 숨김 */
        height: 0px; /* Chrome, Safari, Edge에서 가로 스크롤바 숨김 */
    }
    .custom-scrollbar {
        -ms-overflow-style: none; /* IE 및 Edge에서 스크롤바 숨김 */
        scrollbar-width: none; /* Firefox에서 스크롤바 숨김 */
    }

    /* 페이딩 마스크 스타일 (텍스트 자체를 흐리게 함) */
    .top-fade-mask-active {
        /* 상단 0px은 투명, 20px까지는 불투명(black)으로 전환되어 텍스트가 서서히 나타나는 효과 */
        -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black ${
          LINE_HEIGHT_PX - 5
        }px);
        mask-image: linear-gradient(to bottom, transparent 0%, black ${
          LINE_HEIGHT_PX - 5
        }px);
    }
`;
