ALTER TYPE "BookingType" ADD VALUE 'FOOD';
CREATE TYPE "PaymentProvider" AS ENUM ('PESAPAL', 'PAYSTACK', 'KCB_CYBERSOURCE');
CREATE TYPE "DeliveryStatus" AS ENUM ('AWAITING_PAYMENT', 'RECEIVED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED');
ALTER TABLE payment ADD COLUMN provider "PaymentProvider" NOT NULL DEFAULT 'PESAPAL';
ALTER TABLE menu_item ADD COLUMN price_usd INTEGER;
ALTER TABLE menu_item ADD CONSTRAINT menu_item_valid_usd_price CHECK (price_usd IS NULL OR price_usd > 0);
ALTER TABLE booking DROP CONSTRAINT booking_valid_money;
ALTER TABLE booking ADD CONSTRAINT booking_valid_money CHECK (subtotal >= 0 AND total >= 0 AND amount_due_now >= 0 AND amount_paid >= 0 AND amount_due_now <= total AND currency IN ('KES', 'USD'));
ALTER TABLE payment DROP CONSTRAINT payment_valid_money;
ALTER TABLE payment ADD CONSTRAINT payment_valid_money CHECK (amount > 0 AND currency IN ('KES', 'USD'));
CREATE TABLE food_delivery (
  booking_id TEXT PRIMARY KEY REFERENCES booking(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  checkout_key UUID NOT NULL UNIQUE,
  area TEXT NOT NULL CHECK (area IN ('Ruai', 'Utawala', 'Nairobi', 'Ruiru')),
  address TEXT NOT NULL,
  landmark TEXT,
  delivery_fee INTEGER NOT NULL CHECK (delivery_fee >= 0),
  kes_per_usd_hundredths INTEGER CHECK (kes_per_usd_hundredths IS NULL OR kes_per_usd_hundredths > 0),
  items JSONB NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  status "DeliveryStatus" NOT NULL DEFAULT 'AWAITING_PAYMENT'
);
CREATE INDEX food_delivery_status_area_idx ON food_delivery(status, area);
CREATE TABLE mock_card_payment (
  token UUID PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency VARCHAR(3) NOT NULL,
  status "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE payment_webhook (
  id TEXT PRIMARY KEY,
  provider "PaymentProvider" NOT NULL,
  reference TEXT NOT NULL,
  event_type TEXT NOT NULL,
  received_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at TIMESTAMPTZ(3),
  result TEXT
);
CREATE INDEX payment_webhook_provider_reference_idx ON payment_webhook(provider, reference);
