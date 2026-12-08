import { db } from "../db";
import { getCardGateway } from "../payments/gateway";
import { providerEnvironment } from "../payments/config";
import {
  PaymentProviderError,
  publicBaseUrl,
  type ProviderName,
} from "../payments/types";
import { applyPaymentStatus } from "./apply-payment-status";
/** A message that is safe to show to the guest. */
export class BookingError extends Error {}
export async function refreshPayment(id: string) {
  const payment = await db.payment.findUniqueOrThrow({ where: { id } });
  if (payment.environment !== providerEnvironment(payment.provider))
    throw new BookingError("This payment belongs to a different environment.");
  return applyPaymentStatus(
    payment.id,
    await getCardGateway(payment.provider).verify(payment),
  );
}
/**
 * Create (or resume) a payment attempt for a held booking and return the
 * provider's hosted-checkout URL. Every attempt has a unique merchant
 * reference `<bookingReference>-<attemptNo>` (SPEC §7.4).
 */
export async function startPayment(
  bookingId: string,
  options: {
    type: "FOOD" | "ROOM";
    provider: ProviderName;
    description: (reference: string) => string;
    environmentMismatch: string;
    unavailable: string;
    failed: string;
  },
) {
  const environment = providerEnvironment(options.provider);
  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM booking WHERE id = ${bookingId} FOR UPDATE`;
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: {
        foodDelivery: true,
        payments: { orderBy: { createdAt: "desc" } },
      },
    });
    if (
      booking.type !== options.type ||
      booking.status !== "PENDING_PAYMENT" ||
      !booking.holdExpiresAt ||
      booking.holdExpiresAt <= new Date()
    )
      throw new BookingError(options.unavailable);
    if (
      (booking.foodDelivery &&
        booking.foodDelivery.environment !== environment) ||
      booking.payments.some((payment) => payment.environment !== environment)
    )
      throw new BookingError(options.environmentMismatch);
    const pending = booking.payments.find((payment) =>
      ["INITIATED", "PENDING"].includes(payment.status),
    );
    if (pending) {
      if (pending.redirectUrl)
        return { booking, payment: pending, existing: true };
      // Pesapal returns the same order for a resubmitted merchant reference, so
      // an unanswered submission is safe to repeat. Other providers wait for
      // reconciliation.
      if (pending.provider !== "PESAPAL")
        throw new BookingError(
          "Your payment is being checked. Please refresh shortly.",
        );
      return { booking, payment: pending, existing: false };
    }
    const payment = await tx.payment.create({
      data: {
        bookingId,
        merchantReference: `${booking.reference}-${booking.payments.length + 1}`,
        purpose: "FULL",
        provider: options.provider,
        environment,
        amount: booking.amountDueNow - booking.amountPaid,
        currency: booking.currency,
      },
    });
    return { booking, payment, existing: false };
  });
  if (result.existing) return result.payment.redirectUrl!;
  const { booking, payment } = result;
  try {
    const response = await getCardGateway(payment.provider).initialize({
      reference: payment.merchantReference,
      email: booking.email,
      phone: booking.phone,
      firstName: booking.firstName,
      lastName: booking.lastName,
      amount: payment.amount,
      currency: payment.currency as "KES" | "USD",
      description: options.description(booking.reference),
      callbackUrl: `${publicBaseUrl()}/payment/callback`,
      cancelUrl: `${publicBaseUrl()}/payment/cancelled?ref=${booking.reference}`,
    });
    await applyPaymentStatus(
      payment.id,
      {
        provider: payment.provider,
        reference: payment.merchantReference,
        status: "PENDING",
        amount: payment.amount,
        currency: payment.currency,
      },
      {
        redirectUrl: response.redirectUrl,
        orderTrackingId: response.orderTrackingId,
      },
    );
    return response.redirectUrl;
  } catch (error) {
    if (error instanceof PaymentProviderError && error.definite)
      await applyPaymentStatus(payment.id, {
        provider: payment.provider,
        reference: payment.merchantReference,
        status: "FAILED",
        amount: payment.amount,
        currency: payment.currency,
        description: "Payment initialization failed.",
      });
    throw new BookingError(options.failed);
  }
}
/**
 * A Pesapal attempt that never got a tracking id was never shown to the guest,
 * so it cannot have been paid. After a grace period, close it so the booking
 * can expire or be retried.
 */
export async function closeUnsubmittedPayments(olderThanMinutes = 15) {
  const stale = await db.payment.findMany({
    where: {
      provider: "PESAPAL",
      status: "INITIATED",
      orderTrackingId: null,
      createdAt: { lt: new Date(Date.now() - olderThanMinutes * 60000) },
    },
    take: 100,
  });
  for (const payment of stale)
    await applyPaymentStatus(payment.id, {
      provider: "PESAPAL",
      reference: payment.merchantReference,
      status: "FAILED",
      amount: payment.amount,
      currency: payment.currency,
      description: "Never submitted to Pesapal.",
    });
}
