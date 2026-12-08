import { randomInt } from "node:crypto";
import { z } from "zod";
import { db } from "../db";
import { Prisma } from "../../generated/prisma/client";
import { phoneSchema } from "../delivery/validation";
import { assertRoomCheckoutReady } from "../payments/readiness";
import { providerEnvironment } from "../payments/config";
import { addDays, nairobiToday } from "./dates";
import { BookingError, startPayment } from "./payment-service";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function roomReference() {
  return `MPR-${Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("")}`;
}
export const ROOM_REFERENCE = /^MPR-[A-HJ-NP-Z2-9]{6}$/;
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
  .refine(
    (value) =>
      !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
      new Date(`${value}T00:00:00Z`).toISOString().startsWith(value),
    "Choose a valid date.",
  );
/** SPEC §5.1 step 1 rules, using Nairobi's calendar date. */
export const roomSearchSchema = z
  .object({
    checkIn: isoDate,
    checkOut: isoDate,
    adults: z.coerce.number().int().min(1).max(4),
    children: z.coerce.number().int().min(0).max(3).default(0),
  })
  .superRefine((value, context) => {
    const today = nairobiToday();
    if (value.checkIn < today)
      context.addIssue({
        code: "custom",
        path: ["checkIn"],
        message: "Check-in can’t be in the past.",
      });
    if (value.checkIn > addDays(today, 365))
      context.addIssue({
        code: "custom",
        path: ["checkIn"],
        message: "Bookings open up to 365 days ahead.",
      });
    if (value.checkOut <= value.checkIn)
      context.addIssue({
        code: "custom",
        path: ["checkOut"],
        message: "Check-out must be after check-in.",
      });
    else if (nightsBetween(value.checkIn, value.checkOut) > 30)
      context.addIssue({
        code: "custom",
        path: ["checkOut"],
        message: "Stays are limited to 30 nights online.",
      });
  });
export type RoomSearch = z.infer<typeof roomSearchSchema>;
export const roomGuestSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name.").max(80),
  lastName: z.string().trim().min(1, "Enter your last name.").max(80),
  email: z.email("Enter a valid email address.").trim().toLowerCase().max(200),
  phone: phoneSchema,
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Choose your country.")
    .default("KE"),
  arrivalTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose an arrival time.")
    .or(z.literal(""))
    .default(""),
  notes: z.string().trim().max(500).default(""),
  termsAccepted: z.literal(true, "Please accept the booking terms."),
  website: z.string().max(0).default(""),
});
export const roomBookingSchema = z.object({
  search: roomSearchSchema,
  roomType: z.string().regex(/^[a-z0-9-]{1,80}$/),
  guest: roomGuestSchema,
});
export type RoomBookingInput = z.input<typeof roomBookingSchema>;
export function nightsBetween(checkIn: string, checkOut: string) {
  return Math.round(
    (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) /
      86400000,
  );
}
const asDate = (value: string) => new Date(`${value}T00:00:00Z`);
type Tx = Prisma.TransactionClient;
/** Physical rooms of a type that are free for every night of the stay. */
function freeRooms(tx: Tx, roomTypeId: string, search: RoomSearch) {
  const checkIn = asDate(search.checkIn);
  const checkOut = asDate(search.checkOut);
  return tx.room.findMany({
    where: {
      roomTypeId,
      active: true,
      stays: {
        none: {
          holdsInventory: true,
          checkIn: { lt: checkOut },
          checkOut: { gt: checkIn },
        },
      },
      blocks: {
        none: { startDate: { lt: checkOut }, endDate: { gt: checkIn } },
      },
    },
    orderBy: { name: "asc" },
    select: { id: true },
  });
}
/** SPEC §5.1 step 2: room types with at least one free room that fit. */
export async function findAvailableRoomTypes(input: RoomSearch, tx: Tx = db) {
  const search = roomSearchSchema.parse(input);
  const nights = nightsBetween(search.checkIn, search.checkOut);
  const types = await tx.roomType.findMany({
    where: {
      active: true,
      maxAdults: { gte: search.adults },
      maxChildren: { gte: search.children },
    },
    orderBy: { sortOrder: "asc" },
  });
  const results = [];
  for (const type of types) {
    const rooms = await freeRooms(tx, type.id, search);
    if (rooms.length)
      results.push({
        ...type,
        nights,
        total: type.pricePerNight * nights,
        roomsLeft: rooms.length,
      });
  }
  return results;
}
export async function quoteRoom(input: RoomSearch, slug: string, tx: Tx = db) {
  const search = roomSearchSchema.parse(input);
  const type = (await findAvailableRoomTypes(search, tx)).find(
    (room) => room.slug === slug,
  );
  if (!type)
    throw new BookingError(
      "Sorry, that room was just taken for your dates. Please choose another.",
    );
  return type;
}
async function holdMinutes(tx: Tx) {
  const setting = await tx.setting.findUnique({ where: { key: "booking" } });
  const parsed = z
    .object({ holdMinutes: z.number().int().min(5).max(120) })
    .safeParse(setting?.value);
  return parsed.success ? parsed.data.holdMinutes : 20;
}
/** Exclusion-constraint overlaps (23P01) and GiST deadlocks (40P01) retry. */
export function isInventoryConflict(error: unknown) {
  const text = (() => {
    try {
      return `${error instanceof Error ? error.message : ""} ${JSON.stringify(error)}`;
    } catch {
      return String(error);
    }
  })();
  return /23P01|40P01|room_stay_no_overlap|deadlock detected/i.test(text);
}
/**
 * SPEC §5.1 step 4: recompute the price on the server, assign a specific free
 * room and create the held booking in one transaction. Postgres exclusion
 * constraints are the final arbiter; a lost race retries with the next room.
 */
export async function createRoomBooking(
  input: RoomBookingInput,
  expectedTotal: number,
) {
  const parsed = roomBookingSchema.parse(input);
  assertRoomCheckoutReady();
  const environment = providerEnvironment("PESAPAL");
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const quote = await quoteRoom(parsed.search, parsed.roomType, tx);
        if (quote.total !== expectedTotal)
          throw new BookingError(
            "The price for these dates changed. Please review your stay again.",
          );
        const [room] = await freeRooms(tx, quote.id, parsed.search);
        if (!room)
          throw new BookingError(
            "Sorry, that room was just taken for your dates. Please choose another.",
          );
        const minutes = await holdMinutes(tx);
        const guest = parsed.guest;
        const booking = await tx.booking.create({
          data: {
            reference: roomReference(),
            type: "ROOM",
            firstName: guest.firstName,
            lastName: guest.lastName,
            email: guest.email,
            phone: guest.phone,
            country: guest.country,
            notes: guest.notes || null,
            subtotal: quote.total,
            total: quote.total,
            amountDueNow: quote.total,
            currency: "USD",
            holdExpiresAt: new Date(Date.now() + minutes * 60000),
            roomStay: {
              create: {
                roomId: room.id,
                roomTypeId: quote.id,
                checkIn: asDate(parsed.search.checkIn),
                checkOut: asDate(parsed.search.checkOut),
                nights: quote.nights,
                adults: parsed.search.adults,
                children: parsed.search.children,
                nightlyRate: quote.pricePerNight,
                arrivalTime: guest.arrivalTime || null,
                holdsInventory: true,
              },
            },
          },
        });
        await tx.auditLog.create({
          data: {
            actorType: "GUEST",
            entity: "Booking",
            entityId: booking.id,
            action: "ROOM_BOOKING_HELD",
            data: {
              roomType: quote.slug,
              roomId: room.id,
              nights: quote.nights,
              total: quote.total,
              environment,
            },
          },
        });
        return booking;
      });
    } catch (error) {
      const retry =
        isInventoryConflict(error) ||
        (error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002");
      if (!retry || attempt === 5) {
        if (isInventoryConflict(error))
          throw new BookingError(
            "Sorry, that room was just taken for your dates. Please choose another.",
          );
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 20 + attempt * 30));
    }
  }
  throw new BookingError("Please try again.");
}
export async function startRoomPayment(bookingId: string) {
  const stay = await db.roomStay.findUniqueOrThrow({
    where: { bookingId },
    include: { roomType: true },
  });
  return startPayment(bookingId, {
    type: "ROOM",
    provider: "PESAPAL",
    description: (reference) =>
      `Mashariki Pavilion – ${stay.roomType.name}, ${stay.nights} night${stay.nights === 1 ? "" : "s"} (${reference})`.slice(
        0,
        100,
      ),
    unavailable:
      "This booking hold has ended. Check your booking status or search again.",
    environmentMismatch:
      "A test booking cannot be paid in a different environment. Please book again.",
    failed:
      "Payment could not be started, please try again. Your room is held for a few minutes.",
  });
}
/** SPEC §7.8: expire an unpaid, lapsed hold and release its room. */
export async function expireRoomBooking(id: string) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM booking WHERE id = ${id} FOR UPDATE`;
    const booking = await tx.booking.findUniqueOrThrow({ where: { id } });
    if (
      booking.type !== "ROOM" ||
      booking.status !== "PENDING_PAYMENT" ||
      !booking.holdExpiresAt ||
      booking.holdExpiresAt > new Date()
    )
      return false;
    await tx.booking.update({ where: { id }, data: { status: "EXPIRED" } });
    await tx.roomStay.update({
      where: { bookingId: id },
      data: { holdsInventory: false },
    });
    await tx.auditLog.create({
      data: {
        actorType: "SYSTEM",
        entity: "Booking",
        entityId: id,
        action: "PENDING_PAYMENT_TO_EXPIRED",
        data: { releasedInventory: true },
      },
    });
    return true;
  });
}
