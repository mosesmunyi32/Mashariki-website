import Link from "next/link";
import { z } from "zod";
import { db } from "@/lib/db";
import { getGuestSession } from "@/lib/security/guest-session";
import { formatMoney } from "@/lib/booking/money";
import { ROOM_REFERENCE } from "@/lib/booking/room-service";
import { OrderLookup } from "@/components/order-access";
import { RoomRetry } from "@/components/room-booking-form";
import { PaymentPoller } from "@/components/payment-poller";
export const metadata = {
  title: "Your room booking",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
const day = (date: Date) =>
  new Intl.DateTimeFormat("en-KE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
export default async function RoomBookingPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const parsed = z
    .string()
    .regex(ROOM_REFERENCE)
    .safeParse((await params).reference);
  const session = await getGuestSession();
  const booking = parsed.success
    ? await db.booking.findFirst({
        where: {
          reference: parsed.data,
          type: "ROOM",
          id: { in: session.orderIds ?? [] },
        },
        include: {
          roomStay: { include: { roomType: true } },
          payments: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      })
    : null;
  if (!booking?.roomStay)
    return (
      <main id="main-content" className="order-access-page container">
        <div className="checkout-panel">
          <h1>Find your booking.</h1>
          <p>
            For your privacy, confirm your booking reference and email before
            viewing the details.
          </p>
          <OrderLookup reference={parsed.success ? parsed.data : ""} />
        </div>
      </main>
    );
  const stay = booking.roomStay;
  const payment = booking.payments[0];
  const paid = ["CONFIRMED", "CHECKED_IN", "COMPLETED"].includes(
    booking.status,
  );
  const pending = booking.status === "PENDING_PAYMENT";
  const canPay =
    pending && booking.holdExpiresAt && booking.holdExpiresAt > new Date();
  const test = payment ? payment.environment !== "LIVE" : true;
  return (
    <main id="main-content" className="food-receipt-page container">
      <div className="checkout-panel">
        <span className="eyebrow">{booking.reference}</span>
        <h1>
          {paid
            ? "Your stay is confirmed."
            : booking.status === "NEEDS_ATTENTION"
              ? "Your payment needs a review."
              : booking.status === "EXPIRED"
                ? "This booking hold has expired."
                : booking.status === "CANCELLED"
                  ? "This booking was cancelled."
                  : booking.status === "REFUNDED"
                    ? "This booking was refunded."
                    : "Your room is on hold."}
        </h1>
        {test && (
          <p className="preview-notice">
            Test booking: no real payment was taken and no room is reserved.
          </p>
        )}
        <p>
          {paid
            ? "Payment is verified and your room is reserved. A confirmation email is on its way."
            : booking.status === "NEEDS_ATTENTION"
              ? "Our team needs to review this payment before confirming. Keep your reference and contact us."
              : booking.status === "EXPIRED"
                ? "The hold ended before payment was confirmed, so the room was released. If you were charged, contact us with your reference."
                : "We confirm your booking once Pesapal verifies your payment."}
        </p>
        <div className="order-status-row">
          <span>
            Payment:{" "}
            <strong>
              {paid
                ? "Paid"
                : booking.status === "NEEDS_ATTENTION"
                  ? "Under review"
                  : payment?.status === "FAILED"
                    ? "Failed — you can retry"
                    : pending
                      ? "Awaiting payment"
                      : "Not paid"}
            </strong>
          </span>
          {payment?.paymentMethod && paid && (
            <span>
              Method: <strong>{payment.paymentMethod}</strong>
            </span>
          )}
        </div>
        <dl className="order-totals">
          <div>
            <dt>Room</dt>
            <dd>{stay.roomType.name}</dd>
          </div>
          <div>
            <dt>Check-in</dt>
            <dd>{day(stay.checkIn)}</dd>
          </div>
          <div>
            <dt>Check-out</dt>
            <dd>{day(stay.checkOut)}</dd>
          </div>
          <div>
            <dt>Guests</dt>
            <dd>
              {stay.adults} adult{stay.adults === 1 ? "" : "s"}
              {stay.children
                ? `, ${stay.children} child${stay.children === 1 ? "" : "ren"}`
                : ""}
            </dd>
          </div>
          <div>
            <dt>
              {formatMoney(stay.nightlyRate, booking.currency)} × {stay.nights}{" "}
              night
              {stay.nights === 1 ? "" : "s"}
            </dt>
            <dd>{formatMoney(booking.total, booking.currency)}</dd>
          </div>
          <div className="grand-total">
            <dt>Total ({booking.currency})</dt>
            <dd>{formatMoney(booking.total, booking.currency)}</dd>
          </div>
          <div>
            <dt>Amount paid</dt>
            <dd>{formatMoney(booking.amountPaid, booking.currency)}</dd>
          </div>
        </dl>
        <div className="review-address">
          <h2>Guest</h2>
          <p>
            {booking.firstName} {booking.lastName}
            <br />
            {booking.email}
            <br />
            {booking.phone}
            {stay.arrivalTime && (
              <>
                <br />
                Arriving around {stay.arrivalTime}
              </>
            )}
          </p>
          {booking.notes && <p>Requests: {booking.notes}</p>}
        </div>
        {pending && <PaymentPoller reference={booking.reference} />}
        {canPay && <RoomRetry reference={booking.reference} />}
        <div className="checkout-buttons">
          <Link className="text-link" href="/rooms">
            Back to rooms ↗
          </Link>
          <Link className="text-link" href="/booking/manage">
            Find another booking ↗
          </Link>
        </div>
      </div>
    </main>
  );
}
