"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { getGuestSession, authorizeOrder } from "@/lib/security/guest-session";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  createRoomBooking,
  roomBookingSchema,
  startRoomPayment,
  ROOM_REFERENCE,
} from "@/lib/booking/room-service";
import { BookingError, refreshPayment } from "@/lib/booking/payment-service";
import { PaymentProviderError } from "@/lib/payments/types";
function userMessage(error: unknown) {
  if (error instanceof z.ZodError)
    return error.issues[0]?.message ?? "Please check your booking details.";
  logger.warn(
    { type: error instanceof Error ? error.name : "unknown" },
    "Room booking request failed",
  );
  if (error instanceof BookingError) return error.message;
  if (error instanceof PaymentProviderError && error.definite)
    return error.message;
  if (
    error instanceof Error &&
    /^Too many requests|^Please try again/.test(error.message)
  )
    return error.message;
  return "We could not complete your booking. Please try again shortly.";
}
/** SPEC §5.1 step 4: hold a room and send the guest to Pesapal. */
export async function bookRoom(input: unknown, expectedTotal: unknown) {
  let reference: string | undefined;
  try {
    await checkRateLimit("room-booking", 10);
    const parsed = roomBookingSchema.parse(input);
    const booking = await createRoomBooking(
      parsed,
      z.number().int().positive().parse(expectedTotal),
    );
    reference = booking.reference;
    await authorizeOrder(booking.id);
    return { redirectUrl: await startRoomPayment(booking.id) };
  } catch (error) {
    return { error: userMessage(error), reference };
  }
}
export async function retryRoomPayment(reference: unknown) {
  try {
    await checkRateLimit("room-retry", 10);
    const ref = z.string().regex(ROOM_REFERENCE).parse(reference);
    const session = await getGuestSession();
    const booking = await db.booking.findFirst({
      where: {
        reference: ref,
        id: { in: session.orderIds ?? [] },
        type: "ROOM",
      },
      include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    if (!booking)
      throw new BookingError(
        "Look up your booking using its reference and email.",
      );
    const payment = booking.payments[0];
    if (
      payment &&
      ["PENDING", "INITIATED"].includes(payment.status) &&
      payment.orderTrackingId
    ) {
      try {
        const result = await refreshPayment(payment.id);
        if (result.status !== "PENDING_PAYMENT")
          return { redirectUrl: `/booking/room/${ref}` };
      } catch {
        /* Keep an unverified payment pending. */
      }
    }
    return { redirectUrl: await startRoomPayment(booking.id) };
  } catch (error) {
    return { error: userMessage(error) };
  }
}
