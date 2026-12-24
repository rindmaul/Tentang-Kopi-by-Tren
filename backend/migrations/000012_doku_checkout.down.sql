-- Rollback migrasi 000012. Data direct-only tetap dipertahankan.
ALTER TABLE payment_attempts
    DROP CONSTRAINT IF EXISTS payment_attempts_payment_product_check;
ALTER TABLE payment_attempts
    DROP COLUMN IF EXISTS checkout_url,
    DROP COLUMN IF EXISTS payment_product;
