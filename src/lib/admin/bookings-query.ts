import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
const statuses = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "CHECKED_IN",
  "COMPLETED",
  "CANCELLED",
  "EXPIRED",
  "REFUNDED",
  "NEEDS_ATTENTION",
] as const;
export const bookingStatuses = statuses;
const filterSchema = z.object({
  type: z.enum(["ROOM", "FOOD", "EVENT"]).optional().catch(undefined),
  status: z.enum(statuses).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1).default(1),
});
export type BookingFilters = z.infer<typeof filterSchema>;
export function parseFilters(
  raw: Record<string, string | string[] | undefined>,
) {
  const flat = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value || undefined,
    ]),
  );
  return filterSchema.parse(flat);
}
/** Date range filters on created date (Nairobi calendar days). */
export function bookingWhere(
  filters: BookingFilters,
): Prisma.BookingWhereInput {
  const q = filters.q;
  return {
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.from || filters.to
      ? {
          createdAt: {
            ...(filters.from
              ? { gte: new Date(`${filters.from}T00:00:00+03:00`) }
              : {}),
            ...(filters.to
              ? {
                  lt: new Date(
                    new Date(`${filters.to}T00:00:00+03:00`).getTime() +
                      86400000,
                  ),
                }
              : {}),
          },
        }
      : {}),
    ...(q
      ? {
          OR: [
            { reference: { contains: q, mode: "insensitive" } },
            { firstName: { contains: q, mode: "insensitive" } },
            { lastName: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q.replace(/\s/g, "") } },
          ],
        }
      : {}),
  };
}
export function filterQuery(filters: BookingFilters, page?: number) {
  const params = new URLSearchParams();
  for (const key of ["type", "status", "q", "from", "to"] as const)
    if (filters[key]) params.set(key, String(filters[key]));
  if (page && page > 1) params.set("page", String(page));
  return params.toString();
}
