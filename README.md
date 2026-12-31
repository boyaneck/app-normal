

https://github.com/user-attachments/assets/5157cdab-5073-47e5-b8a8-c395e374fd32


# ⚓ [appnormal](https://app-normal-btjb.vercel.app/)
  > **app + normal = abnormal**
   평범한 사람도 자신만의 특별한(abnormal) 순간을 실시간으로 공유하는 라이브 스트리밍 플랫폼   <br>


IT 박람회를 계기로 실시간으로 시청자들과 소통하는 라이브 스트리밍 플랫폼에 관심을 가지게 되어 만들기 시작했고,<br>
  평소 자주 보던 방송에서 시청자가 늘수록 채팅을 놓치거나 상황에 맞게 대응하지 못해 소통에 부담을 느끼는 스트리머들을 보고 AI 코파일럿을
  더함.<br>

#### 주요 기능

**[스트리밍 코파일럿]** <br>
  ㆍ EMA 기반 z-score로 채팅·후원·시청자 급증을 실시간 감지<br>
  ㆍ 임계값·쿨다운·지표별 가중치로 개입 여부를 판단해 유의미한 이벤트에만 LLM 호출 <br>
  ㆍ 이벤트 유형별 맥락(질문·반응·후원자·신규 시청자)을 구성해 방송 중 코칭 멘트 생성 <br>
<br>
**[실시간 채팅]** <br>
ㆍ Socket.IO 실시간 채팅 구현, 메시지 전송과 Redis 저장을 분리해 저장 장애가 채팅 전달에 영향을 주지 않도록 설계 <br> 
ㆍ 전송 횟수 제한, XSS 이스케이프로 도배·스크립트 공격 방지 <br>

**[결제]** <br>
    ㆍ PortOne V2 웹훅 HMAC 서명 검증과 서버 재조회로 위조 웹훅·금액 조작 차단<br>
    ㆍ DB 상태 전이(READY→PAID) 조건부 업데이트로 중복·재시도 웹훅도 한 번만 처리<br>
    ㆍ 저장 성공 후 응답 + 방송 종료·서버 시작 시 결제 대사(reconciliation)로 결제 누락 방지<br>
  <br>
**[방송 통계  · AI 분석]** <br> 
 ㆍRedis 집계 기반 방송 통계(시청 지속률·채팅 전환율·후원) 및 방송 데이터 기반 AI 분석·대화 구현
<br>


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
  
### 문제 해결 사례

  **1. 문제 발견** <br>
  **원인 :** 테스트 결제 중 Supabase `payments` 테이블의 RLS insert 정책 미설정 <br>
  **현상 :** Redis 실시간 통계에는 결제가 반영됐지만 `payments`에는 기록되지 않고 에러로그만 남기고 성공으로 처리하는 것을 확인.<br>
    원인은 **RLS였지만, DB 저장은 언제든 실패할 수 있다**는 점에서 **지금 구조로는 이런 누락이 다시 생겨도 복구할 방법이 없다**는 걸 인식하고,
  결제 흐름을 **"각 단계에서 실패하면 어떻게 되는가" 기준으로 재점검** 시작.

  **2. 구조적 문제 인식**
  1. 웹훅에 200을 먼저 응답한 뒤 내부 로직을 처리
     → 처리 중 실패해도 PortOne은 성공으로 알고 재전송하지 않음
  2. DB 저장 에러를 무시하고 성공으로 처리
     → 결제는 완료됐는데 영구 기록이 남지 않음
  3. 멱등성을 Redis 키(setNX)로 처리
     → "처리됨" 표시가 저장보다 먼저 생겨서, 저장이 실패하면 이후 재시도가 24시간 동안 차단됨
  4. 어느 방송의 후원인지(hostId)를 TTL 10분짜리 Redis 키에만 보관
     → 시간이 지나면 누락된 결제를 복구할 단서가 사라짐
  5. 브라우저용 anon 키에 `payments` 쓰기 권한 허용
     → 서버 검증을 거치지 않고 결제 기록을 직접 조작할 수 있음

  **3. 문제 해결**
  1. **결제 상태의 기준을 DB로 이동**<br>
     결제창을 열기 전 `payments`에 READY 줄을 만들고,
     PortOne 재조회로 결제가 확인되면 PAID로 상태를 전이
  2. **멱등성을 DB 상태 전이로 변경**<br>
     `UPDATE ... WHERE status='READY'`가 바꾼 줄이 1개일 때만 처리
     → "처리됨"과 "기록됨"이 하나의 동작이 되어, 저장에 실패해도 재시도 가능
  3. **처리 후 응답**<br>
     성공이나 중복이면 200, 일시적 실패(DB, PortOne 조회)는 500 → PortOne 재전송으로 자동 복구
     서명 위조는 401로 거절
  4. **대사(reconciliation) 추가**<br>
     방송 종료시, 서버 시작 시 오래된 READY를 PortOne에 재조회
     → 서버가 오래 꺼져 재전송까지 놓친 결제도 복구
  5. **저장소 역할 분리**
     Supabase는 결제 기록의 원본, Redis는 PAID 확정 후에만 갱신하는 실시간 통계용
     
  <!-- **4. 결과**
  - 같은 결제를 동시에 2번 처리 → PAID 1건, 실시간 통계 1회 반영 [테스트 후 기입]
  - 결제 중 서버 종료 → 재시작 후 [재전송 / 대사]로 복구 확인 [테스트 후 기입] -->
