-- payments: 결제 상태(READY → PAID) 도입 + 쓰기 권한을 서버(service role)로 제한
-- Supabase SQL Editor에서 한 번 실행
-- ⚠️ 실행 전에 서버 .env(로컬, Render 둘 다)에 SUPABASE_SERVICE_ROLE_KEY를 먼저 넣을 것
--    (anon 쓰기 정책을 지우므로, 키가 없으면 서버가 payments에 쓰지 못한다)

-- 1. 컬럼 추가
ALTER TABLE payments ADD COLUMN IF NOT EXISTS status          TEXT        NOT NULL DEFAULT 'READY';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS live_started_at TIMESTAMPTZ;           -- 어느 방송에 대한 후원인지 (live_information.started_at)
ALTER TABLE payments ADD COLUMN IF NOT EXISTS created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_status_check;
ALTER TABLE payments ADD CONSTRAINT payments_status_check CHECK (status IN ('READY', 'PAID'));

-- 2. READY 상태에서는 아직 값이 없는 컬럼들은 NULL 허용
ALTER TABLE payments ALTER COLUMN amount        DROP NOT NULL;
ALTER TABLE payments ALTER COLUMN user_nickname DROP NOT NULL;
ALTER TABLE payments ALTER COLUMN paid_at       DROP NOT NULL;

-- 3. 기존 줄은 이미 결제 완료된 것들
UPDATE payments SET status = 'PAID' WHERE paid_at IS NOT NULL;

-- 4. 대사(READY 재조회)용 인덱스
CREATE INDEX IF NOT EXISTS payments_status_created_at_idx ON payments (status, created_at);

-- 5. RLS: 브라우저(anon/authenticated)는 읽기만, 쓰기는 service role(서버)만
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE p RECORD;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'payments'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.payments', p.policyname);
  END LOOP;
END $$;

CREATE POLICY "payments: read" ON public.payments
  FOR SELECT TO anon, authenticated
  USING (true);
-- insert/update/delete 정책은 만들지 않는다 → service role 키를 쓰는 서버만 쓸 수 있음
