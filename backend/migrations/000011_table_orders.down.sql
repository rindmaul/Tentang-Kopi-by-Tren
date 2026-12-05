-- Versi awal migrasi ini (sebelum 2 Desember 2026) memakai QRIS DOKU: ada tabel
-- order_payments dan job pembayarannya. Keduanya ikut dibersihkan supaya
-- database dev yang sempat memakai versi itu tetap bisa turun dengan rapi.
DELETE FROM jobs WHERE kind IN ('order_payment_generate', 'order_payment_reconcile');
DROP TABLE IF EXISTS order_payment_events;
DROP TABLE IF EXISTS order_payments;

DROP TABLE IF EXISTS table_order_items;
DROP TABLE IF EXISTS table_orders;
DROP TABLE IF EXISTS table_order_counters;
DROP TABLE IF EXISTS dining_tables;
