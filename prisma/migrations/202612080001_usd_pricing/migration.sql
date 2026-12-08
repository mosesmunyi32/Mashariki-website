-- Owner decision 2026-12-08: all prices and charges are in USD.
-- Existing KES prices (integer cents) are converted at 133 KES = 1 USD.
-- Rooms, venues and add-ons round to whole dollars; menu items to $0.50.
-- Historic bookings/payments keep their original currency and amounts.
UPDATE room_type SET price_per_night = GREATEST(100, ROUND(price_per_night / 13300.0) * 100);
UPDATE venue SET
  price_morning   = CASE WHEN price_morning   IS NULL THEN NULL ELSE GREATEST(100, ROUND(price_morning   / 13300.0) * 100) END,
  price_afternoon = CASE WHEN price_afternoon IS NULL THEN NULL ELSE GREATEST(100, ROUND(price_afternoon / 13300.0) * 100) END,
  price_evening   = CASE WHEN price_evening   IS NULL THEN NULL ELSE GREATEST(100, ROUND(price_evening   / 13300.0) * 100) END,
  price_full_day  = CASE WHEN price_full_day  IS NULL THEN NULL ELSE GREATEST(100, ROUND(price_full_day  / 13300.0) * 100) END;
UPDATE add_on SET price = ROUND(price / 13300.0) * 100;
UPDATE menu_item SET price = COALESCE(price_usd, GREATEST(50, ROUND(price / 6650.0) * 50));
ALTER TABLE menu_item DROP CONSTRAINT IF EXISTS menu_item_valid_usd_price;
ALTER TABLE menu_item DROP COLUMN price_usd;
ALTER TABLE booking ALTER COLUMN currency SET DEFAULT 'USD';
ALTER TABLE payment ALTER COLUMN currency SET DEFAULT 'USD';
UPDATE setting SET value = value - 'kesPerUsdHundredths' WHERE key = 'delivery';
INSERT INTO setting (key, value)
VALUES ('currency', '{"code":"USD","convertedFromKesRate":133,"convertedOn":"2026-12-08"}')
ON CONFLICT (key) DO NOTHING;
