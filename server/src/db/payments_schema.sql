-- payments 테이블: 후원 영구 기록 (후원왕 랭킹, 매출 통계 등의 소스 오브 트루스)
-- Redis는 방송 중 실시간 통계용 캐시(TTL 24h)일 뿐이므로, 영구 조회는 이 테이블을 사용한다.
-- Supabase SQL Editor에서 실행 (이미 테이블이 있다면 payments_status_migration.sql을 실행)
--
-- 상태: READY(결제창 열기 전 서버가 등록) → PAID(웹훅/대사에서 PortOne 재조회로 확인)
-- 조회는 항상 status = 'PAID'만 본다.

CREATE TABLE IF NOT EXISTS payments (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id      TEXT        NOT NULL UNIQUE,  -- PortOne V2 paymentId
  host_id         TEXT        NOT NULL,         -- 후원받은 스트리머의 user id (room name과 동일)
  live_started_at TIMESTAMPTZ,                  -- 어느 방송에 대한 후원인지 (live_information.started_at)
  status          TEXT        NOT NULL DEFAULT 'READY' CHECK (status IN ('READY', 'PAID')),
  user_nickname   TEXT,                         -- PAID 시 PortOne 재조회 값
  amount          TEXT,                         -- PAID 시 PortOne 재조회 값 (기존 조회 코드 호환을 위해 text)
  paid_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS payments_host_id_idx ON payments (host_id);
CREATE INDEX IF NOT EXISTS payments_paid_at_idx ON payments (paid_at DESC);
CREATE INDEX IF NOT EXISTS payments_status_created_at_idx ON payments (status, created_at);

-- RLS: 브라우저는 읽기만, 쓰기는 service role 키를 쓰는 서버만
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payments: read" ON public.payments
  FOR SELECT TO anon, authenticated
  USING (true);
