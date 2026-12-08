import { z } from "zod";
import { db } from "../db";
import { audit } from "../admin/audit";
import { queueEmail, adminRecipients } from "../email/outbox";
import { cancelOrder, requestRefund } from "../pesapal/client";
import { providerEnvironment } from "../payments/config";
import { confirmationMessages } from "./apply-payment-status";
import { isInventoryConflict } from "./room-service";
import { BookingError } from "./payment-service";
import type { Prisma } from "../../generated/prisma/client";
// Staff-initiated booking changes (SPEC §4.2 booking detail actions). Every
// change runs in a transaction with the Booking row locked and is audited.
type Actor = { id: string; role: "ADMIN" | "STAFF"; email: string };
async function locked(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM booking WHERE id = ${id} FOR UPDATE`;
  return tx.booking.findUniqueOrThrow({
    where: { id },
    include: {
      roomStay: { include: { roomType: true } },
      foodDelivery: true,
      payments: true,
    },
  });
}
async function setStatus(
  tx: Prisma.TransactionClient,
  actor: Actor,
  booking: { id: string; status: string },
  status: Prisma.BookingUpdateInput["status"] & string,
  data: Prisma.BookingUpdateInput = {},
  note?: string,
) {
  await tx.booking.update({
    where: { id: booking.id },
    data: { status, ...data },
  });
  await audit(
    actor.id,
    "Booking",
    booking.id,
    `${booking.status}_TO_${status}`,
    note ? { note } : {},
    tx,
  );
}
/**
 * Confirm a booking paid outside Pesapal (cash/bank). Re-takes the room for a
 * lapsed hold; the exclusion constraint refuses it if someone else has it.
 */
export async function confirmManually(id: string, actor: Actor, note: string) {
  const reason = z
    .string()
    .trim()
    .min(3, "Add a note (e.g. cash receipt no.).")
    .max(500)
    .parse(note);
  try {
    return await db.$transaction(async (tx) => {
      const booking = await locked(tx, id);
      if (
        !["PENDING_PAYMENT", "EXPIRED", "NEEDS_ATTENTION"].includes(
          booking.status,
        )
      )
        throw new BookingError(
          "Only unpaid or flagged bookings can be confirmed manually.",
        );
      if (booking.roomStay && !booking.roomStay.holdsInventory)
        await tx.roomStay.update({
          where: { bookingId: id },
          data: { holdsInventory: true },
        });
      await setStatus(
        tx,
        actor,
        booking,
        "CONFIRMED",
        {
          confirmedAt: new Date(),
          amountPaid: Math.max(booking.amountPaid, booking.amountDueNow),
        },
        `Manual confirmation: ${reason}`,
      );
      if (
        booking.type === "FOOD" &&
        booking.foodDelivery?.status === "AWAITING_PAYMENT"
      )
        await tx.foodDelivery.update({
          where: { bookingId: id },
          data: { status: "RECEIVED" },
        });
    });
  } catch (error) {
    if (isInventoryConflict(error))
      throw new BookingError(
        "That room is now taken for these dates. Rebook the guest into another room.",
      );
    throw error;
  }
}
/** Cancel and release inventory. Refunds are a separate, explicit action. */
export async function cancelBooking(id: string, actor: Actor, note: string) {
  const reason = z.string().trim().max(500).parse(note);
  const openOrders = await db.$transaction(async (tx) => {
    const booking = await locked(tx, id);
    if (
      ["CANCELLED", "REFUNDED", "COMPLETED", "EXPIRED"].includes(booking.status)
    )
      throw new BookingError("This booking can no longer be cancelled.");
    await setStatus(
      tx,
      actor,
      booking,
      "CANCELLED",
      { cancelledAt: new Date() },
      reason || undefined,
    );
    if (booking.roomStay)
      await tx.roomStay.update({
        where: { bookingId: id },
        data: { holdsInventory: false },
      });
    if (booking.foodDelivery)
      await tx.foodDelivery.update({
        where: { bookingId: id },
        data: { status: "CANCELLED" },
      });
    return booking.payments.filter(
      (payment) =>
        payment.provider === "PESAPAL" &&
        payment.status === "PENDING" &&
        payment.orderTrackingId,
    );
  });
  // Stop an open Pesapal order from being paid after cancellation.
  for (const payment of openOrders)
    if (payment.environment === providerEnvironment("PESAPAL"))
      await cancelOrder(payment.orderTrackingId!).catch(() => undefined);
}
const stayFlow: Record<string, string> = {
  CONFIRMED: "CHECKED_IN",
  CHECKED_IN: "COMPLETED",
};
/** Rooms: CONFIRMED → CHECKED_IN → COMPLETED (checked out). */
export async function advanceStay(id: string, actor: Actor) {
  await db.$transaction(async (tx) => {
    const booking = await locked(tx, id);
    const next = stayFlow[booking.status];
    if (booking.type !== "ROOM" || !next)
      throw new BookingError("This booking can’t move to the next stage.");
    await setStatus(tx, actor, booking, next as "CHECKED_IN" | "COMPLETED");
  });
}
const deliveryFlow = [
  "RECEIVED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;
/** Food: RECEIVED → PREPARING → OUT_FOR_DELIVERY → DELIVERED (order completed). */
export async function advanceDelivery(id: string, actor: Actor) {
  await db.$transaction(async (tx) => {
    const booking = await locked(tx, id);
    const current = booking.foodDelivery?.status;
    const index = deliveryFlow.indexOf(
      current as (typeof deliveryFlow)[number],
    );
    if (
      booking.type !== "FOOD" ||
      booking.status !== "CONFIRMED" ||
      index < 0 ||
      index === 3
    )
      throw new BookingError(
        "This order can’t move to the next delivery stage.",
      );
    const next = deliveryFlow[index + 1];
    await tx.foodDelivery.update({
      where: { bookingId: id },
      data: { status: next },
    });
    await audit(actor.id, "FoodDelivery", id, `${current}_TO_${next}`, {}, tx);
    if (next === "DELIVERED") await setStatus(tx, actor, booking, "COMPLETED");
  });
}
export async function resendConfirmation(id: string, actor: Actor) {
  await db.$transaction(async (tx) => {
    const booking = await locked(tx, id);
    if (!["CONFIRMED", "CHECKED_IN", "COMPLETED"].includes(booking.status))
      throw new BookingError(
        "Only confirmed bookings have a confirmation to resend.",
      );
    const messages = confirmationMessages(booking, booking.amountPaid);
    const testOnly = booking.payments.every(
      (payment) => payment.environment !== "LIVE",
    );
    await queueEmail(
      tx,
      `${booking.type.toLowerCase()}-resend:${booking.id}:${Date.now()}`,
      [booking.email],
      messages.guest.subject,
      messages.guest.text,
      testOnly,
    );
    await audit(actor.id, "Booking", id, "CONFIRMATION_RESENT", {}, tx);
  });
}
/**
 * SPEC §7.7: ADMIN-only Pesapal refund. Amount ≤ what is left of the payment.
 * The booking becomes REFUNDED (and releases its room) only once Pesapal
 * accepts refunds covering everything paid.
 */
export async function refundPayment(
  paymentId: string,
  actor: Actor,
  input: { amount: number; remarks: string },
) {
  if (actor.role !== "ADMIN")
    throw new BookingError("Only admins can issue refunds.");
  const { amount, remarks } = z
    .object({
      amount: z.number().int().positive(),
      remarks: z
        .string()
        .trim()
        .min(3, "Give a reason for the refund.")
        .max(250),
    })
    .parse(input);
  const prepared = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payment WHERE id = ${paymentId} FOR UPDATE`;
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: { refunds: true },
    });
    if (
      payment.provider !== "PESAPAL" ||
      payment.status !== "COMPLETED" ||
      !payment.confirmationCode
    )
      throw new BookingError(
        "Only completed Pesapal payments can be refunded here.",
      );
    if (payment.refunds.some((refund) => refund.status !== "REJECTED"))
      throw new BookingError(
        "Pesapal allows one refund per payment, and this one already has one.",
      );
    if (amount > payment.amount)
      throw new BookingError("The refund can’t be more than the amount paid.");
    const refund = await tx.refund.create({
      data: { paymentId, amount, remarks, requestedById: actor.id },
    });
    await audit(
      actor.id,
      "Refund",
      refund.id,
      "REFUND_REQUESTED",
      { paymentId, amount },
      tx,
    );
    return { payment, refund };
  });
  let accepted = false;
  let response: unknown = { error: "Pesapal could not be reached." };
  try {
    const result = await requestRefund({
      confirmationCode: prepared.payment.confirmationCode!,
      amount,
      username: actor.email,
      remarks,
    });
    accepted = result.accepted;
    response = result.response;
  } catch (error) {
    response = { error: error instanceof Error ? error.message : "unknown" };
  }
  await db.$transaction(async (tx) => {
    await tx.refund.update({
      where: { id: prepared.refund.id },
      data: {
        status: accepted ? "ACCEPTED" : "REJECTED",
        pesapalResponse: JSON.parse(JSON.stringify(response ?? null)),
      },
    });
    await audit(
      actor.id,
      "Refund",
      prepared.refund.id,
      accepted ? "REFUND_ACCEPTED" : "REFUND_REJECTED",
      {},
      tx,
    );
    if (!accepted) return;
    const booking = await locked(tx, prepared.payment.bookingId);
    const refunded = await tx.refund.aggregate({
      where: { status: "ACCEPTED", payment: { bookingId: booking.id } },
      _sum: { amount: true },
    });
    if (
      (refunded._sum.amount ?? 0) >= booking.amountPaid &&
      booking.status !== "REFUNDED"
    ) {
      await setStatus(tx, actor, booking, "REFUNDED");
      if (booking.roomStay)
        await tx.roomStay.update({
          where: { bookingId: booking.id },
          data: { holdsInventory: false },
        });
    }
    await queueEmail(
      tx,
      `refund:${prepared.refund.id}`,
      adminRecipients(),
      `Refund accepted by Pesapal: ${booking.reference}`,
      `A refund of ${(amount / 100).toFixed(2)} ${prepared.payment.currency} for ${booking.reference} was queued by Pesapal (requested by ${actor.email}). Pesapal still has to approve and process it.`,
      prepared.payment.environment !== "LIVE",
    );
  });
  if (!accepted)
    throw new BookingError(
      "Pesapal did not accept the refund. Details are saved on the booking.",
    );
}
