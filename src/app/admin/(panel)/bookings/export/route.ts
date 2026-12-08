import { db } from "@/lib/db";
import { currentAdmin } from "@/lib/admin/session";
import { bookingWhere, parseFilters } from "@/lib/admin/bookings-query";
export const runtime = "nodejs";
function cell(value: unknown) {
  let text = value === null || value === undefined ? "" : String(value);
  // Neutralise spreadsheet formulas (CSV injection).
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export async function GET(request: Request) {
  const admin = await currentAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });
  const filters = parseFilters(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const rows = await db.booking.findMany({
    where: bookingWhere(filters),
    orderBy: { createdAt: "desc" },
    take: 10000,
    include: {
      roomStay: { include: { roomType: true, room: true } },
      foodDelivery: true,
    },
  });
  const header = [
    "reference",
    "type",
    "status",
    "first_name",
    "last_name",
    "email",
    "phone",
    "room_type",
    "room",
    "check_in",
    "check_out",
    "nights",
    "delivery_area",
    "delivery_status",
    "currency",
    "total",
    "amount_paid",
    "created_at",
  ];
  const lines = rows.map((b) =>
    [
      b.reference,
      b.type,
      b.status,
      b.firstName,
      b.lastName,
      b.email,
      b.phone,
      b.roomStay?.roomType.name,
      b.roomStay?.room.name,
      b.roomStay?.checkIn.toISOString().slice(0, 10),
      b.roomStay?.checkOut.toISOString().slice(0, 10),
      b.roomStay?.nights,
      b.foodDelivery?.area,
      b.foodDelivery?.status,
      b.currency,
      (b.total / 100).toFixed(2),
      (b.amountPaid / 100).toFixed(2),
      b.createdAt.toISOString(),
    ]
      .map(cell)
      .join(","),
  );
  await db.auditLog.create({
    data: {
      actorType: "ADMIN",
      actorId: admin.id,
      entity: "Booking",
      entityId: "export",
      action: "CSV_EXPORT",
      data: { count: rows.length },
    },
  });
  return new Response([header.join(","), ...lines].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mashariki-bookings-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
