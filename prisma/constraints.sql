-- PostgreSQL, not application checks, arbitrates concurrent assignments.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE room_stay ADD CONSTRAINT room_stay_no_overlap
  EXCLUDE USING gist (room_id WITH =, daterange(check_in, check_out, '[)') WITH &&)
  WHERE (holds_inventory);
ALTER TABLE event_detail ADD CONSTRAINT event_detail_no_overlap
  EXCLUDE USING gist (venue_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
  WHERE (holds_inventory);
ALTER TABLE room_stay ADD CONSTRAINT room_stay_valid_range CHECK (check_out > check_in AND nights > 0 AND adults > 0 AND children >= 0 AND nightly_rate >= 0);
ALTER TABLE room_block ADD CONSTRAINT room_block_valid_range CHECK (end_date > start_date);
ALTER TABLE event_detail ADD CONSTRAINT event_detail_valid_range CHECK (ends_at > starts_at AND guests > 0);
ALTER TABLE booking ADD CONSTRAINT booking_valid_money CHECK (subtotal >= 0 AND total >= 0 AND amount_due_now >= 0 AND amount_paid >= 0 AND amount_due_now <= total AND currency = 'KES');
ALTER TABLE payment ADD CONSTRAINT payment_valid_money CHECK (amount > 0 AND currency = 'KES');
ALTER TABLE refund ADD CONSTRAINT refund_valid_money CHECK (amount > 0);
ALTER TABLE room_type ADD CONSTRAINT room_type_valid_price CHECK (price_per_night >= 0 AND max_adults > 0 AND max_children >= 0);
ALTER TABLE add_on ADD CONSTRAINT add_on_valid_price CHECK (price >= 0);
ALTER TABLE menu_item ADD CONSTRAINT menu_item_valid_price CHECK (price >= 0);
ALTER TABLE venue ADD CONSTRAINT venue_valid_values CHECK (capacity_seated > 0 AND capacity_standing >= capacity_seated AND (price_morning IS NULL OR price_morning >= 0) AND (price_afternoon IS NULL OR price_afternoon >= 0) AND (price_evening IS NULL OR price_evening >= 0) AND (price_full_day IS NULL OR price_full_day >= 0));
ALTER TABLE table_reservation ADD CONSTRAINT table_reservation_valid_party CHECK (party_size BETWEEN 1 AND 20);
ALTER TABLE email_outbox ADD CONSTRAINT email_outbox_valid_attempts CHECK (attempts BETWEEN 0 AND 3);
