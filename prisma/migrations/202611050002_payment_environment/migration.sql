CREATE TYPE "PaymentEnvironment" AS ENUM ('MOCK', 'TEST', 'LIVE');
ALTER TABLE payment ADD COLUMN environment "PaymentEnvironment" NOT NULL DEFAULT 'MOCK';
ALTER TABLE food_delivery ADD COLUMN environment "PaymentEnvironment" NOT NULL DEFAULT 'MOCK';
ALTER TABLE email_outbox ADD COLUMN test_only BOOLEAN NOT NULL DEFAULT false;
-- Before this release, only development mock food checkout was enabled.
UPDATE email_outbox SET test_only = true WHERE deduplication_key LIKE 'food-%';
