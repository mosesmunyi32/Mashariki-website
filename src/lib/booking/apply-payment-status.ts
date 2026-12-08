import { db } from "../db";
import { queueEmail, adminRecipients } from "../email/outbox";
import { foodLinesSchema } from "../delivery/validation";
import type { VerifiedPayment } from "../payments/types";
import { publicBaseUrl } from "../payments/types";
import { formatMoney } from "./money";
import type { Prisma } from "../../generated/prisma/client";
export type LockedBooking = Prisma.BookingGetPayload<{
  include: { foodDelivery: true; roomStay: { include: { roomType: true } } };
}>;
function prefix(booking: LockedBooking) {
  return booking.type === "ROOM" ? "room" : "food";
}
export function confirmationMessages(
  booking: LockedBooking,
  amountPaid: number,
) {
  const money = (cents: number) => formatMoney(cents, booking.currency);
  if (booking.type === "ROOM" && booking.roomStay) {
    const stay = booking.roomStay;
    const day = (date: Date) => date.toISOString().slice(0, 10);
    const detail = `${booking.reference}
Guest: ${booking.firstName} ${booking.lastName}
Email: ${booking.email}
Phone: ${booking.phone}
Room: ${stay.roomType.name}
Check-in: ${day(stay.checkIn)}  ·  Check-out: ${day(stay.checkOut)}
Nights: ${stay.nights}  ·  Guests: ${stay.adults} adult(s)${stay.children ? `, ${stay.children} child(ren)` : ""}
Rate: ${money(stay.nightlyRate)} per night
Total: ${money(booking.total)}
Paid: ${money(amountPaid)}
Arrival time: ${stay.arrivalTime ?? "—"}
Requests: ${booking.notes ?? "—"}
Manage your booking: ${publicBaseUrl()}/booking/manage`;
    return {
      guest: {
        subject: `Booking confirmed: ${booking.reference}`,
        text: `Hello ${booking.firstName},

Thank you for choosing Mashariki Pavilion. Your payment is confirmed and your room is reserved.

${detail}`,
      },
      admin: {
        subject: `New paid room booking: ${booking.reference}`,
        text: detail,
      },
    };
  }
  const delivery = booking.foodDelivery!;
  const lines = foodLinesSchema.parse(delivery.items);
  const detail = `${booking.reference}
Customer: ${booking.firstName} ${booking.lastName}
Email: ${booking.email}
${lines.map((line) => `${line.quantity} × ${line.name}: ${money(line.lineTotal)}`).join("\n")}
Delivery: ${money(delivery.deliveryFee)}
Paid: ${money(amountPaid)}
Deliver to: ${delivery.address}, ${delivery.area}
Landmark: ${delivery.landmark ?? "—"}
Phone: ${booking.phone}
Notes: ${booking.notes ?? "—"}
Order details: ${publicBaseUrl()}/booking/manage
Payment is confirmed. The team will prepare your order and contact you about delivery.`;
  return {
    guest: {
      subject: `Food order confirmed: ${booking.reference}`,
      text: `Hello ${booking.firstName},

${detail}`,
    },
    admin: {
      subject: `New paid food order: ${booking.reference}`,
      text: detail,
    },
  };
}
/**
 * The only place that changes payment state (SPEC §7.6, §18). Callback, IPN,
 * webhook, polling and worker all call this. It locks the Payment and Booking
 * rows, is a no-op when nothing changed, and its side effects (amountPaid,
 * confirmation, emails) happen exactly once.
 */
export async function applyPaymentStatus(
  paymentId: string,
  result: VerifiedPayment,
  submitted?: { redirectUrl: string; orderTrackingId?: string },
) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payment WHERE id = ${paymentId} FOR UPDATE`;
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    await tx.$queryRaw`SELECT id FROM booking WHERE id = ${payment.bookingId} FOR UPDATE`;
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: payment.bookingId },
      include: {
        foodDelivery: true,
        roomStay: { include: { roomType: true } },
      },
    });
    if (
      payment.provider !== result.provider ||
      payment.merchantReference !== result.reference
    )
      throw new Error("Payment reference mismatch.");
    if (
      !(booking.type === "FOOD" && booking.foodDelivery) &&
      !(booking.type === "ROOM" && booking.roomStay)
    )
      throw new Error("This payment handler supports food and room bookings.");
    const kind = prefix(booking);
    const testOnly = payment.environment !== "LIVE";
    const mismatch =
      result.status === "COMPLETED" &&
      (result.amount !== payment.amount ||
        result.currency !== payment.currency ||
        // Paystack food checkout is card-only; Pesapal may use M-Pesa or card.
        (payment.provider === "PAYSTACK" && result.channel !== "card"));
    if (mismatch) {
      if (booking.status !== "NEEDS_ATTENTION") {
        await tx.booking.update({
          where: { id: booking.id },
          data: { status: "NEEDS_ATTENTION" },
        });
        await tx.auditLog.create({
          data: {
            actorType: payment.provider === "PESAPAL" ? "PESAPAL" : "SYSTEM",
            entity: "Booking",
            entityId: booking.id,
            action: "PAYMENT_MISMATCH",
            data: {
              paymentId,
              expectedAmount: payment.amount,
              actualAmount: result.amount,
              expectedCurrency: payment.currency,
              actualCurrency: result.currency,
            },
          },
        });
        await queueEmail(
          tx,
          `${kind}-attention:${booking.id}`,
          adminRecipients(),
          `Payment needs review: ${booking.reference}`,
          `A payment for ${booking.reference} did not match its expected amount, currency, or payment channel. Review it before honouring the ${booking.type === "ROOM" ? "booking" : "order"}.`,
          testOnly,
        );
      }
      return { status: "NEEDS_ATTENTION", reference: booking.reference };
    }
    if (
      payment.status === result.status ||
      payment.status === "REVERSED" ||
      (payment.status === "COMPLETED" && result.status !== "REVERSED")
    )
      return { status: booking.status, reference: booking.reference };
    const wasPaid = payment.status === "COMPLETED";
    await tx.payment.update({
      where: { id: paymentId },
      data: {
        status: result.status,
        rawLastStatus: {
          reference: result.reference,
          status: result.status,
          amount: result.amount,
          currency: result.currency,
          channel: result.channel ?? null,
          description: result.description ?? null,
        },
        paymentMethod: result.channel,
        statusDescription: result.description?.slice(0, 300),
        ...(result.paymentAccount
          ? { paymentAccount: result.paymentAccount.slice(0, 100) }
          : {}),
        ...(result.status === "COMPLETED"
          ? {
              completedAt: new Date(),
              confirmationCode: result.confirmationCode ?? result.reference,
            }
          : {}),
        ...(submitted
          ? {
              redirectUrl: submitted.redirectUrl,
              ...(submitted.orderTrackingId
                ? { orderTrackingId: submitted.orderTrackingId }
                : {}),
            }
          : {}),
      },
    });
    await tx.auditLog.create({
      data: {
        actorType: payment.provider === "PESAPAL" ? "PESAPAL" : "SYSTEM",
        entity: "Payment",
        entityId: paymentId,
        action: `${payment.status}_TO_${result.status}`,
        data: { bookingId: booking.id, provider: payment.provider },
      },
    });
    if (result.status === "COMPLETED") {
      const amountPaid = booking.amountPaid + payment.amount;
      const needsReview =
        ["EXPIRED", "CANCELLED", "NEEDS_ATTENTION"].includes(booking.status) ||
        amountPaid > booking.total;
      const status = needsReview
        ? "NEEDS_ATTENTION"
        : amountPaid >= booking.amountDueNow
          ? "CONFIRMED"
          : booking.status;
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          amountPaid,
          status,
          ...(status === "CONFIRMED" ? { confirmedAt: new Date() } : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          actorType: "SYSTEM",
          entity: "Booking",
          entityId: booking.id,
          action: `${booking.status}_TO_${status}`,
          data: { paymentId, amountPaid },
        },
      });
      if (status === "CONFIRMED") {
        if (booking.type === "FOOD")
          await tx.foodDelivery.update({
            where: { bookingId: booking.id },
            data: { status: "RECEIVED" },
          });
        const messages = confirmationMessages(booking, amountPaid);
        await queueEmail(
          tx,
          `${kind}-confirmed:${booking.id}`,
          [booking.email],
          messages.guest.subject,
          messages.guest.text,
          testOnly,
        );
        await queueEmail(
          tx,
          `${kind}-admin:${booking.id}`,
          adminRecipients(),
          messages.admin.subject,
          messages.admin.text,
          testOnly,
        );
      } else if (needsReview) {
        await queueEmail(
          tx,
          `${kind}-attention:${booking.id}`,
          adminRecipients(),
          `Late or duplicate payment: ${booking.reference}`,
          `Payment received for ${booking.reference}. It requires manual review; do not automatically honour it${booking.type === "ROOM" ? " — the room hold may already have been released" : ""}. Paid ${formatMoney(amountPaid, booking.currency)}.`,
          testOnly,
        );
      }
      return { status, reference: booking.reference };
    }
    if (result.status === "REVERSED" && wasPaid) {
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          amountPaid: { decrement: payment.amount },
          status: "NEEDS_ATTENTION",
        },
      });
      await tx.auditLog.create({
        data: {
          actorType: "SYSTEM",
          entity: "Booking",
          entityId: booking.id,
          action: "PAYMENT_REVERSED",
          data: { paymentId },
        },
      });
      await queueEmail(
        tx,
        `${kind}-reversed:${payment.id}`,
        adminRecipients(),
        `Payment reversed: ${booking.reference}`,
        `Payment reversed for ${booking.reference}. Review the ${booking.type === "ROOM" ? "booking" : "order and its delivery status"}.`,
        testOnly,
      );
      return { status: "NEEDS_ATTENTION", reference: booking.reference };
    }
    return { status: booking.status, reference: booking.reference };
  });
}
