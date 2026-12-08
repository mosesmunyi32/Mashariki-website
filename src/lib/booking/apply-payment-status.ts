import { db } from "../db";
import { queueEmail, adminRecipients } from "../email/outbox";
import { formatUsd } from "../delivery/config";
import { foodLinesSchema } from "../delivery/validation";
import type { VerifiedPayment } from "../payments/types";
import { publicBaseUrl } from "../payments/types";
export async function applyPaymentStatus(
  paymentId: string,
  result: VerifiedPayment,
  submitted?: { redirectUrl: string },
) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payment WHERE id = ${paymentId} FOR UPDATE`;
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    await tx.$queryRaw`SELECT id FROM booking WHERE id = ${payment.bookingId} FOR UPDATE`;
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: payment.bookingId },
      include: { foodDelivery: true },
    });
    if (
      payment.provider !== result.provider ||
      payment.merchantReference !== result.reference
    )
      throw new Error("Payment reference mismatch.");
    if (!booking.foodDelivery || booking.type !== "FOOD")
      throw new Error(
        "This payment handler currently supports food orders only.",
      );
    const mismatch =
      result.status === "COMPLETED" &&
      (result.amount !== payment.amount ||
        result.currency !== payment.currency ||
        result.channel !== "card");
    if (mismatch) {
      if (booking.status !== "NEEDS_ATTENTION") {
        await tx.booking.update({
          where: { id: booking.id },
          data: { status: "NEEDS_ATTENTION" },
        });
        await tx.auditLog.create({
          data: {
            actorType: "SYSTEM",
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
          `food-attention:${booking.id}`,
          adminRecipients(),
          `Payment needs review: ${booking.reference}`,
          `A payment for ${booking.reference} did not match its amount, currency, or card channel. Review before preparing or delivering the order.`,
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
        },
        paymentMethod: result.channel,
        statusDescription: result.description?.slice(0, 300),
        ...(result.status === "COMPLETED"
          ? { completedAt: new Date(), confirmationCode: result.reference }
          : {}),
        ...(submitted ? { redirectUrl: submitted.redirectUrl } : {}),
      },
    });
    await tx.auditLog.create({
      data: {
        actorType: "SYSTEM",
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
        await tx.foodDelivery.update({
          where: { bookingId: booking.id },
          data: { status: "RECEIVED" },
        });
        const lines = foodLinesSchema.parse(booking.foodDelivery.items);
        const detail = `${booking.reference}
Customer: ${booking.firstName} ${booking.lastName}
Email: ${booking.email}
${lines.map((line) => `${line.quantity} × ${line.name}: ${formatUsd(line.lineTotal)}`).join("\n")}
Delivery: ${formatUsd(booking.foodDelivery.deliveryFee)}
Paid: ${formatUsd(amountPaid)}
Deliver to: ${booking.foodDelivery.address}, ${booking.foodDelivery.area}
Landmark: ${booking.foodDelivery.landmark ?? "—"}
Phone: ${booking.phone}
Notes: ${booking.notes ?? "—"}
Order details: ${publicBaseUrl()}/booking/manage
Payment is confirmed. The team will prepare your order and contact you about delivery.`;
        await queueEmail(
          tx,
          `food-confirmed:${booking.id}`,
          [booking.email],
          `Food order confirmed: ${booking.reference}`,
          `Hello ${booking.firstName},

${detail}`,
        );
        await queueEmail(
          tx,
          `food-admin:${booking.id}`,
          adminRecipients(),
          `New paid food order: ${booking.reference}`,
          detail,
        );
      } else if (needsReview) {
        await queueEmail(
          tx,
          `food-attention:${booking.id}`,
          adminRecipients(),
          `Late or duplicate payment: ${booking.reference}`,
          `Payment received for ${booking.reference}. The order requires manual review; do not automatically prepare it. Paid ${formatUsd(amountPaid)}.`,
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
        `food-reversed:${payment.id}`,
        adminRecipients(),
        `Payment reversed: ${booking.reference}`,
        `Payment reversed for ${booking.reference}. Review the order and its delivery status.`,
      );
      return { status: "NEEDS_ATTENTION", reference: booking.reference };
    }
    return { status: booking.status, reference: booking.reference };
  });
}
