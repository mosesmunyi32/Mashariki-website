import { db } from "../db";
import { type CheckoutRequest, type VerifiedPayment } from "../payments/types";
export function assertMockPayments() {
  if (
    process.env.NODE_ENV === "production" ||
    (process.env.PAYSTACK_MODE ?? "mock") !== "mock"
  )
    throw new Error("Mock payments are unavailable.");
}
export async function mockInitialize(input: CheckoutRequest) {
  assertMockPayments();
  const payment = await db.mockCardPayment.upsert({
    where: { reference: input.reference },
    update: {},
    create: {
      reference: input.reference,
      amount: input.amount,
      currency: input.currency,
    },
  });
  return {
    reference: input.reference,
    redirectUrl: `/mock-payments/${payment.token}`,
  };
}
export async function mockVerify(reference: string): Promise<VerifiedPayment> {
  assertMockPayments();
  const payment = await db.mockCardPayment.findUniqueOrThrow({
    where: { reference },
  });
  return {
    provider: "PAYSTACK",
    reference,
    status: payment.status === "INITIATED" ? "PENDING" : payment.status,
    amount: payment.amount,
    currency: payment.currency,
    channel: "card",
    description: "Mock payment; no real money or delivery.",
  };
}
export async function setMockPayment(
  token: string,
  status: "COMPLETED" | "FAILED",
) {
  assertMockPayments();
  const row = await db.mockCardPayment.findUniqueOrThrow({ where: { token } });
  if (row.status !== "COMPLETED")
    await db.mockCardPayment.update({ where: { token }, data: { status } });
  return row.reference;
}
