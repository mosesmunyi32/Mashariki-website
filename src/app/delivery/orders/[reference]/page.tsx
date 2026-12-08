import Link from "next/link";
import { z } from "zod";
import { db } from "@/lib/db";
import { getGuestSession } from "@/lib/security/guest-session";
import { foodLinesSchema } from "@/lib/delivery/validation";
import { formatUsd } from "@/lib/delivery/config";
import { OrderLookup, OrderRetry } from "@/components/order-access";
import { PaymentPoller } from "@/components/payment-poller";
export const metadata = {
  title: "Your food order",
  robots: { index: false, follow: false },
};
export default async function FoodOrderPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const parsed = z
    .string()
    .regex(/^MPF-[A-Z2-9]{6}$/)
    .safeParse((await params).reference);
  const session = await getGuestSession();
  const order = parsed.success
    ? await db.booking.findFirst({
        where: {
          reference: parsed.data,
          type: "FOOD",
          id: { in: session.orderIds ?? [] },
        },
        include: {
          foodDelivery: true,
          payments: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      })
    : null;
  if (!order?.foodDelivery)
    return (
      <main id="main-content" className="order-access-page container">
        <div className="checkout-panel">
          <h1>Find your food order.</h1>
          <p>
            For your privacy, confirm your order reference and email before
            viewing the details.
          </p>
          <OrderLookup reference={parsed.success ? parsed.data : ""} />
        </div>
      </main>
    );
  const lines = foodLinesSchema.parse(order.foodDelivery.items);
  const paid = order.status === "CONFIRMED" || order.status === "COMPLETED";
  const pending = order.status === "PENDING_PAYMENT";
  const canPay =
    pending && order.holdExpiresAt && order.holdExpiresAt > new Date();
  const mock = order.foodDelivery.environment !== "LIVE";
  return (
    <main id="main-content" className="food-receipt-page container">
      <div className="checkout-panel">
        <span className="eyebrow">{order.reference}</span>
        <h1>
          {paid
            ? "Payment confirmed."
            : order.status === "NEEDS_ATTENTION"
              ? "Your payment needs a review."
              : order.status === "EXPIRED"
                ? "This checkout has expired."
                : "Your food order."}
        </h1>
        {mock && (
          <p className="preview-notice" role="note">
            Test order only. No real payment was taken and no food will be
            prepared or delivered.
          </p>
        )}
        <p>
          {paid
            ? "We’ve received your order. Your delivery details are below."
            : order.status === "NEEDS_ATTENTION"
              ? "The team needs to review this payment before preparing the order. Keep your reference and contact us."
              : "Your order is saved. Payment must be verified before it is prepared."}
        </p>
        <div className="order-status-row">
          <span>
            Payment:{" "}
            <strong>
              {paid
                ? "Paid"
                : order.status === "NEEDS_ATTENTION"
                  ? "Under review"
                  : order.payments[0]?.status === "FAILED"
                    ? "Failed — you can retry"
                    : "Awaiting payment"}
            </strong>
          </span>
          <span>
            Delivery:{" "}
            <strong>
              {order.foodDelivery.status.replaceAll("_", " ").toLowerCase()}
            </strong>
          </span>
        </div>
        <ul className="basket-lines">
          {lines.map((line) => (
            <li key={line.id}>
              <span>
                {line.quantity} × {line.name}
              </span>
              <strong>{formatUsd(line.lineTotal)}</strong>
            </li>
          ))}
        </ul>
        <dl className="order-totals">
          <div>
            <dt>Food subtotal</dt>
            <dd>{formatUsd(order.subtotal)}</dd>
          </div>
          <div>
            <dt>Delivery to {order.foodDelivery.area}</dt>
            <dd>{formatUsd(order.foodDelivery.deliveryFee)}</dd>
          </div>
          <div className="grand-total">
            <dt>Total in USD</dt>
            <dd>{formatUsd(order.total)}</dd>
          </div>
          <div>
            <dt>Amount paid</dt>
            <dd>{formatUsd(order.amountPaid)}</dd>
          </div>
        </dl>
        <div className="review-address">
          <h2>Your delivery location</h2>
          <p>
            {order.firstName} {order.lastName}
            <br />
            {order.foodDelivery.address}
            <br />
            {order.foodDelivery.area}
            <br />
            {order.foodDelivery.landmark && (
              <>
                {order.foodDelivery.landmark}
                <br />
              </>
            )}
            {order.phone}
            <br />
            {order.email}
          </p>
        </div>
        {pending && <PaymentPoller reference={order.reference} />}
        {canPay && <OrderRetry reference={order.reference} />}
        {paid && (
          <Link
            className="button"
            href={`/delivery/orders/${order.reference}/receipt`}
          >
            View printable receipt ↗
          </Link>
        )}
        <div className="checkout-buttons">
          <Link className="text-link" href="/order-food">
            Back to the menu ↗
          </Link>
          <Link className="text-link" href="/booking/manage">
            Find another order ↗
          </Link>
        </div>
      </div>
    </main>
  );
}
