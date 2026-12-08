import Link from "next/link";
import { z } from "zod";
import { db } from "@/lib/db";
import { getGuestSession } from "@/lib/security/guest-session";
import { formatUsd } from "@/lib/delivery/config";
import { foodLinesSchema } from "@/lib/delivery/validation";
export const metadata = {
  title: "Food order receipt",
  robots: { index: false, follow: false },
};
export default async function Receipt({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const ref = z
    .string()
    .regex(/^MPF-[A-Z2-9]{6}$/)
    .safeParse((await params).reference);
  const session = await getGuestSession();
  const booking = ref.success
    ? await db.booking.findFirst({
        where: {
          reference: ref.data,
          id: { in: session.orderIds ?? [] },
          type: "FOOD",
          status: { in: ["CONFIRMED", "COMPLETED"] },
        },
        include: { foodDelivery: true },
      })
    : null;
  if (!booking?.foodDelivery)
    return (
      <main id="main-content" className="order-access-page container">
        <h1>Receipt unavailable.</h1>
        <p>Look up your paid food order to access its receipt.</p>
        <Link href="/booking/manage" className="button">
          Find my order ↗
        </Link>
      </main>
    );
  return (
    <main id="main-content" className="printable-receipt container">
      <h1>Mashariki Pavilion</h1>
      <h2>Food order receipt</h2>
      <p>
        Reference: {booking.reference}
        <br />
        {booking.firstName} {booking.lastName}
        <br />
        {booking.foodDelivery.address}, {booking.foodDelivery.area}
      </p>
      <ul className="basket-lines">
        {foodLinesSchema.parse(booking.foodDelivery.items).map((line) => (
          <li key={line.id}>
            <span>
              {line.quantity} × {line.name}
            </span>
            <span>{formatUsd(line.lineTotal)}</span>
          </li>
        ))}
      </ul>
      <dl className="order-totals">
        <div>
          <dt>Food subtotal</dt>
          <dd>{formatUsd(booking.subtotal)}</dd>
        </div>
        <div>
          <dt>Delivery</dt>
          <dd>{formatUsd(booking.foodDelivery.deliveryFee)}</dd>
        </div>
        <div className="grand-total">
          <dt>Paid in USD</dt>
          <dd>{formatUsd(booking.amountPaid)}</dd>
        </div>
      </dl>
      {booking.foodDelivery.environment !== "LIVE" && (
        <p>TEST RECEIPT — No real payment or delivery.</p>
      )}
      <p className="checkout-help">
        Use your browser’s Print command to print or save this receipt as PDF.
      </p>
      <Link
        className="text-link"
        href={`/delivery/orders/${booking.reference}`}
      >
        Back to order ↗
      </Link>
    </main>
  );
}
