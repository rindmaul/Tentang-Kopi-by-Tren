ALTER TABLE reservation_quotes DROP CONSTRAINT IF EXISTS reservation_quotes_rentang_waktu;
ALTER TABLE reservation_quotes ADD CONSTRAINT reservation_quotes_check CHECK (end_at > start_at);
ALTER TABLE reservation_quotes ADD CONSTRAINT reservation_quotes_check1 CHECK (expires_at > created_at);
