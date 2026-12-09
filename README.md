
# ⚓ [appnormal](https://app-normal-btjb.vercel.app/)
  > **app + normal = abnormal**
   평범한 사람도 자신만의 특별한(abnormal) 순간을 실시간으로 공유하는 라이브 스트리밍 플랫폼   <br>


IT 박람회를 계기로 실시간으로 시청자들과 소통하는 라이브 스트리밍 플랫폼에 관심을 가지게 되어 만들기 시작했고,<br>
  평소 자주 보던 방송에서 시청자가 늘수록 채팅을 놓치거나 상황에 맞게 대응하지 못해 소통에 부담을 느끼는 스트리머들을 보고 AI 코파일럿을
  더했습니다.<br>

### 차별점: AI 방송 코파일럿
  방송 흐름을 지켜보다가 **평소와 다른 순간에만** 스트리머에게 지금 할 만한 말을 한 문장으로 제안합니다.

  | 감지한 순간 | 제안 |
  |---|---|
  | 질문이 몰릴 때 | 대표 질문에 답하기 |
  | 웃음 반응이 터질 때 | 반응 좋은 키워드로 분위기 띄우기 |
  | 특정 화제가 뜰 때 | 그 화제로 리액션 유도 |
  | 후원이 몰릴 때 | 후원자 이름 불러 감사 인사 |
  | 시청자가 늘 때 | 새 시청자 인사 + 방송 소개 |

### 아키텍쳐
 ```mermaid
  flowchart LR
      subgraph Client
          OBS["OBS<br/>방송 송출"]
          Web["Next.js<br/>시청자 · 호스트"]
      end

      subgraph Media
          LK["LiveKit Cloud"]
      end

      subgraph Backend
          API["Express<br/>REST · Webhook"]
          WS["Socket.io<br/>/chat · /copilot"]
          CP["Copilot<br/>EMA 감지 루프"]
      end

      subgraph Data
          Redis[("Redis<br/>실시간 집계")]
          DB[("Supabase<br/>인증 · 통계 · 결제")]
      end

      subgraph External
          Groq["Groq LLM"]
          PO["PortOne"]
      end

      OBS -->|RTMP| LK
      LK -->|WebRTC| Web
      LK -->|Webhook| API
      PO -->|"Webhook · 서명 검증"| API
      Web <-->|채팅| WS
      WS --> Redis
      API --> Redis
      API -->|방송 종료 시 저장| DB
      CP -->|2초마다 조회| Redis
      CP -->|급증 시 요청| Groq
      CP -->|피드백| WS
  ```

  ### 코파일럿 처리 흐름

  ```mermaid
  flowchart LR
      A["채팅 수 집계<br/>2초 간격"] --> B{"급증?<br/>z-score"}
      B -->|아니오| A
      B -->|예| C["채팅 분석<br/>질문 · 웃음 · 키워드"]
      C --> D["의도 결정<br/>규칙 기반"]
      D --> E["프롬프트 구성"]
      E --> F["Groq"]
      F --> G["호스트 화면"]
  ```



###  기술 스택 및 설명 

| 기술 | 선택 및 설명 |
| :--- | :--- |
| **Next.js** | Server Actions로 보안 키(LiveKit Token 등) 노출을 방지하고, SSR과 Vercel 배포 이점 활용 |
| **TypeScript** | 실시간 소켓 이벤트 및 복잡한 데이터 구조의 타입 안전성 확보, 컴파일 타임 에러 사전 방지 |
| **Express** | 웹훅 Raw Body 파싱 등 미들웨어 자유도가 높고 REST API·소켓·웹훅을 단일 서버로 통합 구축 |
| **Socket.io** | Room/Namespace로 방송별 채널 분리, 자동 재연결 |
| **Redis** | In-Memory 기반 실시간 통계 집계, `SETNX` 원자적 연산을 활용한 결제 멱등성 및 Rate Limit 처리 |
| **Supabase** | PostgreSQL 기반 관계형 데이터 보관, SQL 통계 집계 및 소셜 인증(OAuth) 처리 |
| **LiveKit** | WebRTC 미디어 서버 직접 구축 부담 제거, OBS(RTMP) Ingress 및 웹훅 기반 방송 상태 제어 |
| **Groq API** | 초저지연 LLM 추론 속도로 실시간 코파일럿 피드백 구현 (OpenAI API 표준 호환) |
| **PortOne V2** | 단일 API 기반 PG 연동, 웹훅 HMAC 서명 검증 및 결제 재조회 API를 통한 결제 무결성 보장 |
  
#### 트러블 슈팅,
