import Link from "next/link";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/booking/money";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  bookingStatuses,
  bookingWhere,
  filterQuery,
  parseFilters,
} from "@/lib/admin/bookings-query";
export const metadata = { title: "Bookings & orders" };
const PAGE_SIZE = 25;
const day = (date: Date) => date.toISOString().slice(0, 10);
export default async function Bookings({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseFilters(await searchParams);
  const where = bookingWhere(filters);
  const [total, rows] = await Promise.all([
    db.booking.count({ where }),
    db.booking.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        roomStay: { include: { roomType: true, room: true } },
        foodDelivery: true,
      },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <>
      <header className="admin-header">
        <h1>Bookings & orders</h1>
        <a
          className="button button-small"
          href={`/admin/bookings/export?${filterQuery(filters)}`}
        >
          Export CSV
        </a>
      </header>
      <form className="admin-filters" action="/admin/bookings">
        <label>
          Search
          <input
            name="q"
            defaultValue={filters.q}
            placeholder="Reference, name, email, phone"
          />
        </label>
        <label>
          Type
          <select name="type" defaultValue={filters.type ?? ""}>
            <option value="">All</option>
            <option value="ROOM">Rooms</option>
            <option value="FOOD">Food</option>
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={filters.status ?? ""}>
            <option value="">All</option>
            {bookingStatuses.map((status) => (
              <option key={status} value={status}>
                {status.replaceAll("_", " ").toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <label>
          Created from
          <input type="date" name="from" defaultValue={filters.from} />
        </label>
        <label>
          to
          <input type="date" name="to" defaultValue={filters.to} />
        </label>
        <button className="button button-small">Filter</button>
      </form>
      <p className="admin-muted">
        {total} result{total === 1 ? "" : "s"}
      </p>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Guest</th>
              <th>Details</th>
              <th>Total</th>
              <th>Paid</th>
              <th>Status</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((booking) => (
              <tr key={booking.id}>
                <td>
                  <Link href={`/admin/bookings/${booking.id}`}>
                    {booking.reference}
                  </Link>
                </td>
                <td>
                  {booking.firstName} {booking.lastName}
                  <br />
                  <small>{booking.phone}</small>
                </td>
                <td>
                  {booking.roomStay
                    ? `${booking.roomStay.roomType.name} · room ${booking.roomStay.room.name} · ${day(booking.roomStay.checkIn)} → ${day(booking.roomStay.checkOut)}`
                    : booking.foodDelivery
                      ? `Food to ${booking.foodDelivery.area} · ${booking.foodDelivery.status.replaceAll("_", " ").toLowerCase()}`
                      : booking.type}
                </td>
                <td>{formatMoney(booking.total, booking.currency)}</td>
                <td>{formatMoney(booking.amountPaid, booking.currency)}</td>
                <td>
                  <StatusBadge status={booking.status} />
                </td>
                <td>{day(booking.createdAt)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="admin-muted">
                  Nothing matches these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav className="admin-pager" aria-label="Pages">
          {filters.page > 1 && (
            <Link
              href={`/admin/bookings?${filterQuery(filters, filters.page - 1)}`}
            >
              ← Newer
            </Link>
          )}
          <span>
            Page {filters.page} of {pages}
          </span>
          {filters.page < pages && (
            <Link
              href={`/admin/bookings?${filterQuery(filters, filters.page + 1)}`}
            >
              Older →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
