import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { foodProvider, providerEnvironment } from "@/lib/payments/config";
import { FoodOrderForm } from "@/components/food-order-form";
import { getDeliveryCatalog } from "@/lib/delivery/catalog";
import { deliveryAreas, formatUsd } from "@/lib/delivery/config";
export const metadata: Metadata = {
  title: "Order Food Online | Delivery in Ruai, Utawala, Nairobi & Ruiru",
  description:
    "Order food from Mashariki Pavilion for delivery to your chosen address in Ruai, Utawala, Nairobi, or Ruiru. USD 2 delivery per order. Pay securely online.",
};
export default async function OrderFoodPage() {
  const { categories, config } = await getDeliveryCatalog();
  const provider = foodProvider();
  const mock = providerEnvironment(provider) === "MOCK";
  return (
    <main id="main-content" className="food-order-page">
      <section className="food-order-intro">
        <div className="container">
          <Link href="/" className="breadcrumb">
            Home / Food delivery
          </Link>
          <span className="eyebrow">THE MASHARIKI TABLE, WHEREVER YOU ARE</span>
          <h1>
            Good food.
            <br />
            <em>Your chosen place.</em>
          </h1>
          <p>
            Order online and enjoy Mashariki Pavilion at your home, office, or
            preferred delivery address.
          </p>
          <ul className="delivery-area-list" aria-label="Delivery areas">
            {deliveryAreas.map((area) => (
              <li key={area}>{area}</li>
            ))}
          </ul>
          <div className="food-order-benefits">
            <span>{formatUsd(config.deliveryFee)} delivery per order</span>
            <span>
              {provider === "PESAPAL"
                ? "Secure checkout with Pesapal"
                : "Secure card checkout"}
            </span>
            <Link href="/booking/manage">Track a food order ↗</Link>
          </div>
        </div>
      </section>
      <div className="container food-order-content">
        {mock && (
          <p className="preview-notice" role="note">
            <strong>Demo checkout.</strong> No real payment is taken and no food
            will be delivered.
          </p>
        )}
        {!categories.some((category) =>
          category.items.some((item) => item.priceLabel),
        ) && (
          <p className="preview-notice">
            USD menu prices are being confirmed. You can browse the menu;
            checkout opens once prices are ready.
          </p>
        )}
        <FoodOrderForm
          provider={provider}
          categories={categories}
          checkoutKey={randomUUID()}
          deliveryLabel={formatUsd(config.deliveryFee)}
          minimumLabel={
            config.minimumOrder > 0 ? formatUsd(config.minimumOrder) : null
          }
        />
      </div>
    </main>
  );
}
