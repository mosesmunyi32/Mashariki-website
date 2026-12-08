import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { formatMoney } from "@/lib/booking/money";
import { foodLinesSchema } from "@/lib/delivery/validation";
import { StatusBadge } from "@/components/admin/status-badge";
import { Flash } from "@/components/admin/flash";
import { ConfirmButton } from "@/components/admin/confirm-button";
import {
  advanceDeliveryAction,
  advanceStayAction,
  cancelAction,
  confirmAction,
  refreshAction,
  refundAction,
  resendAction,
} from "./actions";
export const metadata = { title: "Booking" };
const day = (date: Date) => date.toISOString().slice(0, 10);
const time = (date: Date) =>
  new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(date);
export default async function BookingDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAdmin();
  const { id } = await params;
  const booking = await db.booking.findUnique({
    where: { id },
    include: {
      roomStay: { include: { roomType: true, room: true } },
      foodDelivery: true,
      payments: {
        orderBy: { createdAt: "asc" },
        include: { refunds: { include: { requestedBy: true } } },
      },
    },
  });
  if (!booking) notFound();
  const timeline = await db.auditLog.findMany({
    where: {
      entityId: { in: [booking.id, ...booking.payments.map((p) => p.id)] },
    },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  const money = (cents: number) => formatMoney(cents, booking.currency);
  const hidden = <input type="hidden" name="id" value={booking.id} />;
  const canConfirm = ["PENDING_PAYMENT", "EXPIRED", "NEEDS_ATTENTION"].includes(
    booking.status,
  );
  const canCancel = !["CANCELLED", "REFUNDED", "COMPLETED", "EXPIRED"].includes(
    booking.status,
  );
  const stayNext = {
    CONFIRMED: "Mark checked in",
    CHECKED_IN: "Mark checked out",
  }[booking.status as "CONFIRMED" | "CHECKED_IN"];
  const delivery = booking.foodDelivery?.status;
  const deliveryNext =
    booking.status === "CONFIRMED"
      ? {
          RECEIVED: "Start preparing",
          PREPARING: "Out for delivery",
          OUT_FOR_DELIVERY: "Mark delivered",
        }[delivery as "RECEIVED" | "PREPARING" | "OUT_FOR_DELIVERY"]
      : undefined;
  return (
    <>
      <header className="admin-header">
        <div>
          <Link href="/admin/bookings" className="text-link">
            ← All bookings
          </Link>
          <h1>
            {booking.reference} <StatusBadge status={booking.status} />
          </h1>
        </div>
      </header>
      <Flash params={await searchParams} />
      <div className="admin-columns">
        <section className="admin-card">
          <h2>{booking.type === "ROOM" ? "Stay" : "Order"}</h2>
          <dl className="admin-dl">
            {booking.roomStay && (
              <>
                <dt>Room</dt>
                <dd>
                  {booking.roomStay.roomType.name} · room{" "}
                  {booking.roomStay.room.name}
                </dd>
                <dt>Dates</dt>
                <dd>
                  {day(booking.roomStay.checkIn)} →{" "}
                  {day(booking.roomStay.checkOut)} ({booking.roomStay.nights}{" "}
                  night{booking.roomStay.nights === 1 ? "" : "s"})
                </dd>
                <dt>Guests</dt>
                <dd>
                  {booking.roomStay.adults} adult(s),{" "}
                  {booking.roomStay.children} child(ren)
                </dd>
                <dt>Rate</dt>
                <dd>{money(booking.roomStay.nightlyRate)} / night</dd>
                <dt>Arrival</dt>
                <dd>{booking.roomStay.arrivalTime ?? "—"}</dd>
                <dt>Room held</dt>
                <dd>
                  {booking.roomStay.holdsInventory ? "Yes" : "No (released)"}
                </dd>
              </>
            )}
            {booking.foodDelivery && (
              <>
                <dt>Items</dt>
                <dd>
                  {foodLinesSchema
                    .parse(booking.foodDelivery.items)
                    .map((line) => (
                      <div key={line.id}>
                        {line.quantity} × {line.name} — {money(line.lineTotal)}
                      </div>
                    ))}
                </dd>
                <dt>Delivery fee</dt>
                <dd>{money(booking.foodDelivery.deliveryFee)}</dd>
                <dt>Deliver to</dt>
                <dd>
                  {booking.foodDelivery.address}, {booking.foodDelivery.area}
                  {booking.foodDelivery.landmark
                    ? ` · ${booking.foodDelivery.landmark}`
                    : ""}
                </dd>
                <dt>Delivery</dt>
                <dd>
                  <StatusBadge status={booking.foodDelivery.status} />
                </dd>
              </>
            )}
            <dt>Total</dt>
            <dd>
              <strong>{money(booking.total)}</strong>
            </dd>
            <dt>Paid</dt>
            <dd>{money(booking.amountPaid)}</dd>
            <dt>Hold until</dt>
            <dd>{booking.holdExpiresAt ? time(booking.holdExpiresAt) : "—"}</dd>
            <dt>Created</dt>
            <dd>{time(booking.createdAt)}</dd>
          </dl>
        </section>
        <section className="admin-card">
          <h2>Guest</h2>
          <dl className="admin-dl">
            <dt>Name</dt>
            <dd>
              {booking.firstName} {booking.lastName}
            </dd>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${booking.email}`}>{booking.email}</a>
            </dd>
            <dt>Phone</dt>
            <dd>
              <a href={`tel:${booking.phone}`}>{booking.phone}</a>
            </dd>
            <dt>Country</dt>
            <dd>{booking.country}</dd>
            <dt>Notes</dt>
            <dd>{booking.notes ?? "—"}</dd>
          </dl>
          <h2>Actions</h2>
          <div className="admin-actions">
            {stayNext && booking.type === "ROOM" && (
              <form action={advanceStayAction}>
                {hidden}
                <button className="button button-small">{stayNext}</button>
              </form>
            )}
            {deliveryNext && (
              <form action={advanceDeliveryAction}>
                {hidden}
                <button className="button button-small">{deliveryNext}</button>
              </form>
            )}
            {["CONFIRMED", "CHECKED_IN", "COMPLETED"].includes(
              booking.status,
            ) && (
              <form action={resendAction}>
                {hidden}
                <button className="button button-small button-outline">
                  Resend confirmation
                </button>
              </form>
            )}
          </div>
          {canConfirm && (
            <form
              action={confirmAction}
              className="admin-form admin-inline-form"
            >
              {hidden}
              <label>
                Confirm manually (paid by cash / bank)
                <input
                  name="note"
                  required
                  minLength={3}
                  maxLength={500}
                  placeholder="Receipt number or note"
                />
              </label>
              <ConfirmButton
                message="Confirm this booking as paid outside Pesapal?"
                className="button button-small"
              >
                Confirm as paid
              </ConfirmButton>
            </form>
          )}
          {canCancel && (
            <form
              action={cancelAction}
              className="admin-form admin-inline-form"
            >
              {hidden}
              <label>
                Cancel booking
                <input
                  name="note"
                  maxLength={500}
                  placeholder="Reason (optional)"
                />
              </label>
              <ConfirmButton
                message="Cancel this booking and release its room? This doesn’t refund the guest."
                className="button button-small button-outline"
              >
                Cancel booking
              </ConfirmButton>
            </form>
          )}
        </section>
      </div>
      <section className="admin-card">
        <h2>Payments</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Provider</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Method</th>
                <th>Confirmation</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {booking.payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{payment.merchantReference}</td>
                  <td>
                    {payment.provider.toLowerCase()} ·{" "}
                    {payment.environment.toLowerCase()}
                  </td>
                  <td>{formatMoney(payment.amount, payment.currency)}</td>
                  <td>
                    <StatusBadge status={payment.status} />
                  </td>
                  <td>
                    {payment.paymentMethod ?? "—"}
                    {payment.paymentAccount
                      ? ` (${payment.paymentAccount})`
                      : ""}
                  </td>
                  <td>{payment.confirmationCode ?? "—"}</td>
                  <td>{time(payment.createdAt)}</td>
                  <td>
                    {["PENDING", "INITIATED"].includes(payment.status) && (
                      <form action={refreshAction}>
                        {hidden}
                        <input
                          type="hidden"
                          name="paymentId"
                          value={payment.id}
                        />
                        <button className="text-link">Check status</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {!booking.payments.length && (
                <tr>
                  <td colSpan={8} className="admin-muted">
                    No payment attempts.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {booking.payments
          .flatMap((p) => p.refunds)
          .map((refund) => (
            <p key={refund.id} className="admin-muted">
              Refund {formatMoney(refund.amount, booking.currency)} by{" "}
              {refund.requestedBy.email} on {time(refund.createdAt)} —{" "}
              <StatusBadge status={refund.status} /> {refund.remarks}
            </p>
          ))}
        {user.role === "ADMIN" &&
          booking.payments
            .filter(
              (p) =>
                p.provider === "PESAPAL" &&
                p.status === "COMPLETED" &&
                !p.refunds.some((r) => r.status !== "REJECTED"),
            )
            .map((payment) => (
              <form
                key={payment.id}
                action={refundAction}
                className="admin-form admin-inline-form"
              >
                {hidden}
                <input type="hidden" name="paymentId" value={payment.id} />
                <label>
                  Refund {payment.merchantReference} ({payment.currency}, max{" "}
                  {(payment.amount / 100).toFixed(2)})
                  <input
                    name="amount"
                    inputMode="decimal"
                    required
                    defaultValue={(payment.amount / 100).toFixed(2)}
                  />
                </label>
                <label>
                  Reason
                  <input
                    name="remarks"
                    required
                    minLength={3}
                    maxLength={250}
                  />
                </label>
                <ConfirmButton
                  message="Send this refund request to Pesapal? Pesapal allows one refund per payment; M-Pesa payments can only be refunded in full."
                  className="button button-small button-outline"
                >
                  Request refund
                </ConfirmButton>
              </form>
            ))}
      </section>
      <section className="admin-card">
        <h2>History</h2>
        <ol className="admin-timeline">
          {timeline.map((entry) => (
            <li key={entry.id}>
              <time>{time(entry.createdAt)}</time>
              <span>
                {entry.action.replaceAll("_", " ").toLowerCase()}
                <small> · {entry.actorType.toLowerCase()}</small>
                {entry.data &&
                typeof entry.data === "object" &&
                "note" in entry.data
                  ? ` — ${String((entry.data as { note: unknown }).note)}`
                  : ""}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
