import { db } from "../db";
import { expireFoodOrder } from "./food-service";
import { expireRoomBooking } from "./room-service";
import { closeUnsubmittedPayments, refreshPayment } from "./payment-service";
import { logger } from "../logger";
import { providerEnvironment } from "../payments/config";
import { cancelOrder } from "../pesapal/client";
function environmentOf(provider: "PESAPAL" | "PAYSTACK") {
  try {
    return providerEnvironment(provider);
  } catch {
    return null;
  }
}
/**
 * Worker job (SPEC §7.8, §18): re-check pending payments from the last 48 h
 * (catches missed IPNs/webhooks), then expire lapsed unpaid holds. A booking is
 * never expired while its provider could not be reached or an attempt is
 * still unresolved.
 */
export async function reconcileFoodPayments() {
  await closeUnsubmittedPayments();
  const environments = (["PESAPAL", "PAYSTACK"] as const)
    .map((provider) => ({ provider, environment: environmentOf(provider) }))
    .filter(
      (
        value,
      ): value is {
        provider: "PESAPAL" | "PAYSTACK";
        environment: "MOCK" | "TEST" | "LIVE";
      } => value.environment !== null,
    );
  const pending = await db.payment.findMany({
    where: {
      OR: environments,
      status: { in: ["PENDING", "INITIATED"] },
      createdAt: { gte: new Date(Date.now() - 48 * 60 * 60000) },
      NOT: { provider: "PESAPAL", orderTrackingId: null },
    },
    take: 100,
    orderBy: { updatedAt: "asc" },
  });
  const failures = new Set<string>();
  for (const payment of pending) {
    try {
      await refreshPayment(payment.id);
    } catch (error) {
      failures.add(payment.bookingId);
      logger.warn(
        {
          paymentId: payment.id,
          type: error instanceof Error ? error.name : "unknown",
        },
        "Payment reconciliation will retry",
      );
    }
  }
  const expired = await db.booking.findMany({
    where: {
      type: { in: ["FOOD", "ROOM"] },
      status: "PENDING_PAYMENT",
      holdExpiresAt: { lt: new Date() },
    },
    take: 100,
    include: { payments: true, foodDelivery: true },
  });
  for (const booking of expired) {
    if (
      booking.type === "FOOD" &&
      !environments.some(
        (value) => value.environment === booking.foodDelivery?.environment,
      )
    )
      continue;
    if (
      failures.has(booking.id) ||
      booking.payments.some((payment) => payment.status === "INITIATED")
    )
      continue;
    const done =
      booking.type === "ROOM"
        ? await expireRoomBooking(booking.id)
        : (await expireFoodOrder(booking.id), true);
    if (!done) continue;
    // Close still-open Pesapal orders so a lapsed hold can't be paid late.
    // Best effort: a late payment is still caught and sent for review.
    for (const payment of booking.payments)
      if (
        payment.provider === "PESAPAL" &&
        payment.status === "PENDING" &&
        payment.orderTrackingId &&
        payment.environment === environmentOf("PESAPAL")
      )
        await cancelOrder(payment.orderTrackingId).catch(() => undefined);
  }
}
export const reconcilePayments = reconcileFoodPayments;
