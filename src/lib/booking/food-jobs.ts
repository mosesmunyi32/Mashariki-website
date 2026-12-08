import { db } from "../db";
import { refreshFoodPayment, expireFoodOrder } from "./food-service";
import { logger } from "../logger";
import { paymentEnvironment } from "../paystack/client";
export async function reconcileFoodPayments() {
  const pending = await db.payment.findMany({
    where: {
      provider: "PAYSTACK",
      environment: paymentEnvironment(),
      status: { in: ["PENDING", "INITIATED"] },
      createdAt: { gte: new Date(Date.now() - 48 * 60 * 60000) },
    },
    take: 100,
    orderBy: { updatedAt: "asc" },
  });
  const failures = new Set<string>();
  for (const payment of pending) {
    try {
      await refreshFoodPayment(payment.id);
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
      type: "FOOD",
      foodDelivery: { environment: paymentEnvironment() },
      status: "PENDING_PAYMENT",
      holdExpiresAt: { lt: new Date() },
    },
    take: 100,
    include: { payments: true },
  });
  for (const order of expired) {
    // Never expire a possibly paid order if the provider could not be reached,
    // or an initialization is still unresolved.
    if (
      failures.has(order.id) ||
      order.payments.some((payment) => payment.status === "INITIATED")
    )
      continue;
    await expireFoodOrder(order.id);
  }
}
