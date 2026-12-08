import Link from "next/link";
import { db } from "@/lib/db";
import { nairobiToday } from "@/lib/booking/dates";
export const metadata = { title: "Calendar" };
const DAY = 86400000;
const iso = (date: Date) => date.toISOString().slice(0, 10);
export default async function Calendar({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const month =
    typeof params.month === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month)
      ? params.month
      : nairobiToday().slice(0, 7);
  const start = new Date(`${month}-01T00:00:00Z`);
  const end = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
  );
  const days = Math.round((end.getTime() - start.getTime()) / DAY);
  const prev = iso(
    new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1)),
  ).slice(0, 7);
  const next = iso(end).slice(0, 7);
  const rooms = await db.room.findMany({
    where: { active: true },
    orderBy: [{ roomType: { sortOrder: "asc" } }, { name: "asc" }],
    include: {
      roomType: true,
      stays: {
        where: {
          holdsInventory: true,
          checkIn: { lt: end },
          checkOut: { gt: start },
        },
        include: { booking: true },
      },
      blocks: { where: { startDate: { lt: end }, endDate: { gt: start } } },
    },
  });
  const today = nairobiToday();
  return (
    <>
      <header className="admin-header">
        <h1>
          Calendar ·{" "}
          {new Intl.DateTimeFormat("en-KE", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(start)}
        </h1>
        <nav className="admin-pager">
          <Link href={`/admin/calendar?month=${prev}`}>← Previous</Link>
          <Link href="/admin/calendar">This month</Link>
          <Link href={`/admin/calendar?month=${next}`}>Next →</Link>
        </nav>
      </header>
      <p className="admin-muted">
        <span className="cal-key is-booked" /> paid/checked in{" "}
        <span className="cal-key is-pending" /> awaiting payment{" "}
        <span className="cal-key is-blocked" /> blocked. Each cell is a night.
      </p>
      <div className="admin-table-wrap">
        <table className="admin-calendar">
          <thead>
            <tr>
              <th>Room</th>
              {Array.from({ length: days }, (_, i) => {
                const date = iso(new Date(start.getTime() + i * DAY));
                return (
                  <th key={date} className={date === today ? "is-today" : ""}>
                    {Number(date.slice(8))}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rooms.map((room) => (
              <tr key={room.id}>
                <th>
                  {room.name}
                  <small>{room.roomType.name}</small>
                </th>
                {Array.from({ length: days }, (_, i) => {
                  const night = new Date(start.getTime() + i * DAY);
                  const stay = room.stays.find(
                    (s) => s.checkIn <= night && s.checkOut > night,
                  );
                  const block = room.blocks.find(
                    (b) => b.startDate <= night && b.endDate > night,
                  );
                  if (stay)
                    return (
                      <td
                        key={i}
                        className={
                          stay.booking.status === "PENDING_PAYMENT"
                            ? "is-pending"
                            : "is-booked"
                        }
                        title={`${stay.booking.reference} · ${stay.booking.firstName} ${stay.booking.lastName}`}
                      >
                        <Link
                          href={`/admin/bookings/${stay.bookingId}`}
                          aria-label={stay.booking.reference}
                        >
                          {iso(stay.checkIn) === iso(night) || i === 0
                            ? stay.booking.lastName.slice(0, 3)
                            : ""}
                        </Link>
                      </td>
                    );
                  if (block)
                    return (
                      <td key={i} className="is-blocked" title={block.reason} />
                    );
                  return <td key={i} />;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
