import Link from "next/link";
import { db } from "@/lib/db";
import {
  defaultDeliveryConfig,
  deliveryConfigSchema,
  deliveryAreas,
  formatUsd,
} from "@/lib/delivery/config";
export async function DeliverySection() {
  const setting = await db.setting.findUnique({ where: { key: "delivery" } });
  const config = deliveryConfigSchema.parse(
    setting?.value ?? defaultDeliveryConfig,
  );
  return (
    <section id="delivery" className="delivery-section">
      <div className="container delivery-section-inner">
        <div className="delivery-section-copy">
          <span className="eyebrow">FROM OUR KITCHEN TO YOUR DOOR</span>
          <h2>
            Mashariki, <em>delivered.</em>
          </h2>
          <p>
            Enjoy your favourites at home, at the office, or wherever you
            choose. Order food online and pay securely by card.
          </p>
          <Link href="/order-food" className="button">
            Order food online <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="delivery-coverage">
          <span className="eyebrow">WE DELIVER TO</span>
          <ul
            className="delivery-area-list"
            aria-label="Food delivery coverage"
          >
            {deliveryAreas.map((area) => (
              <li key={area}>{area}</li>
            ))}
          </ul>
          <div className="delivery-fee-display">
            <strong>{formatUsd(config.deliveryFee)}</strong>
            <span>
              delivery per order
              <br />
              to your chosen address
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
