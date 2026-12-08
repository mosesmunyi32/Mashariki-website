import Link from "next/link";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/booking/money";
import { nairobiToday } from "@/lib/booking/dates";
import { providerEnvironment } from "@/lib/payments/config";
import { StatusBadge } from "@/components/admin/status-badge";
export const metadata = { title: "Dashboard" };
function environment() {
  try {
    return providerEnvironment("PESAPAL");
  } catch {
    return "LIVE" as const;
  }
}
export default async function Dashboard() {
  const today = new Date(`${nairobiToday()}T00:00:00Z`);
  const monthStart = new Date(`${nairobiToday().slice(0, 8)}01T00:00:00+03:00`);
  const held = ["CONFIRMED", "CHECKED_IN", "NEEDS_ATTENTION"] as const;
  const [
    checkIns,
    checkOuts,
    pending,
    attention,
    activeRooms,
    occupied,
    revenue,
    foodOpen,
    recent,
  ] = await Promise.all([
    db.booking.findMany({
      where: {
        status: { in: ["CONFIRMED", "CHECKED_IN"] },
        roomStay: { checkIn: today },
      },
      include: { roomStay: { include: { room: true, roomType: true } } },
    }),
    db.booking.findMany({
      where: {
        status: { in: ["CONFIRMED", "CHECKED_IN"] },
        roomStay: { checkOut: today },
      },
      include: { roomStay: { include: { room: true } } },
    }),
    db.booking.count({
      where: { status: "PENDING_PAYMENT", holdExpiresAt: { gt: new Date() } },
    }),
    db.booking.count({ where: { status: "NEEDS_ATTENTION" } }),
    db.room.count({ where: { active: true } }),
    db.roomStay.count({
      where: {
        holdsInventory: true,
        checkIn: { lte: today },
        checkOut: { gt: today },
        booking: { status: { in: [...held] } },
      },
    }),
    db.payment.groupBy({
      by: ["currency"],
      where: {
        status: "COMPLETED",
        completedAt: { gte: monthStart },
        environment: environment(),
      },
      _sum: { amount: true },
    }),
    db.booking.count({
      where: {
        type: "FOOD",
        status: "CONFIRMED",
        foodDelivery: {
          status: { in: ["RECEIVED", "PREPARING", "OUT_FOR_DELIVERY"] },
        },
      },
    }),
    db.booking.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { roomStay: { include: { roomType: true } } },
    }),
  ]);
  const occupancy = activeRooms
    ? Math.round((occupied / activeRooms) * 100)
    : 0;
  return (
    <>
      <header className="admin-header">
        <h1>Today</h1>
        <p>{nairobiToday()} · Nairobi time</p>
      </header>
      <div className="admin-stats">
        <div>
          <span>Occupancy today</span>
          <strong>{occupancy}%</strong>
          <small>
            {occupied} of {activeRooms} rooms
          </small>
        </div>
        <div>
          <span>Revenue this month</span>
          <strong>
            {revenue.length
              ? revenue
                  .map((row) => formatMoney(row._sum.amount ?? 0, row.currency))
                  .join(" + ")
              : formatMoney(0, "USD")}
          </strong>
          <small>
            Completed payments
            {environment() !== "LIVE" ? " (test environment)" : ""}
          </small>
        </div>
        <Link href="/admin/bookings?status=PENDING_PAYMENT">
          <span>Awaiting payment</span>
          <strong>{pending}</strong>
          <small>Active holds</small>
        </Link>
        <Link href="/admin/bookings?status=NEEDS_ATTENTION">
          <span>Needs attention</span>
          <strong className={attention ? "is-alert" : ""}>{attention}</strong>
          <small>Review payments</small>
        </Link>
        <Link href="/admin/bookings?type=FOOD&status=CONFIRMED">
          <span>Food to deliver</span>
          <strong>{foodOpen}</strong>
          <small>Paid, not yet delivered</small>
        </Link>
      </div>
      <div className="admin-columns">
        <section className="admin-card">
          <h2>Arriving today ({checkIns.length})</h2>
          {checkIns.length ? (
            <ul className="admin-list">
              {checkIns.map((booking) => (
                <li key={booking.id}>
                  <Link href={`/admin/bookings/${booking.id}`}>
                    {booking.firstName} {booking.lastName}
                  </Link>
                  <span>
                    Room {booking.roomStay?.room.name} ·{" "}
                    {booking.roomStay?.roomType.name}
                  </span>
                  <StatusBadge status={booking.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-muted">No arrivals today.</p>
          )}
        </section>
        <section className="admin-card">
          <h2>Leaving today ({checkOuts.length})</h2>
          {checkOuts.length ? (
            <ul className="admin-list">
              {checkOuts.map((booking) => (
                <li key={booking.id}>
                  <Link href={`/admin/bookings/${booking.id}`}>
                    {booking.firstName} {booking.lastName}
                  </Link>
                  <span>Room {booking.roomStay?.room.name}</span>
                  <StatusBadge status={booking.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-muted">No departures today.</p>
          )}
        </section>
      </div>
      <section className="admin-card">
        <h2>Latest bookings and orders</h2>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Guest</th>
              <th>What</th>
              <th>Total</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {recent.map((booking) => (
              <tr key={booking.id}>
                <td>
                  <Link href={`/admin/bookings/${booking.id}`}>
                    {booking.reference}
                  </Link>
                </td>
                <td>
                  {booking.firstName} {booking.lastName}
                </td>
                <td>
                  {booking.type === "ROOM"
                    ? booking.roomStay?.roomType.name
                    : booking.type === "FOOD"
                      ? "Food delivery"
                      : "Event"}
                </td>
                <td>{formatMoney(booking.total, booking.currency)}</td>
                <td>
                  <StatusBadge status={booking.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
