ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_rentang_waktu;
ALTER TABLE reservations ADD CONSTRAINT reservations_check CHECK (end_at > start_at);
ALTER TABLE reservations ADD CONSTRAINT reservations_check1 CHECK (payment_deadline >= created_at);
