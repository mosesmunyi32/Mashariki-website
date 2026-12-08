import { db } from "../db";
import { isMockProvider } from "../payments/config";
import type { SubmitOrderInput, TransactionStatusResponse } from "./types";
import { toMinorUnits } from "./status";
// PESAPAL_ENV=mock: a local stand-in for Pesapal's hosted page (SPEC §13).
// It refuses to run in production.
export function assertPesapalMock() {
  if (!isMockProvider("PESAPAL"))
    throw new Error("Mock payments are unavailable.");
}
export async function mockSubmitOrder(input: SubmitOrderInput) {
  assertPesapalMock();
  // Like Pesapal, resubmitting a merchant reference returns the same order.
  const row = await db.mockCardPayment.upsert({
    where: { reference: input.id },
    update: {},
    create: {
      reference: input.id,
      amount: toMinorUnits(input.amount),
      currency: input.currency,
    },
  });
  return {
    order_tracking_id: row.token,
    merchant_reference: row.reference,
    redirect_url: `/mock-payments/${row.token}`,
  };
}
export async function mockTransactionStatus(
  orderTrackingId: string,
): Promise<TransactionStatusResponse> {
  assertPesapalMock();
  const row = await db.mockCardPayment.findUniqueOrThrow({
    where: { token: orderTrackingId },
  });
  const code = { COMPLETED: 1, FAILED: 2, REVERSED: 3 }[
    row.status as "COMPLETED" | "FAILED" | "REVERSED"
  ];
  return {
    payment_method: row.status === "COMPLETED" ? "Mock M-Pesa" : "",
    amount: row.amount / 100,
    confirmation_code:
      row.status === "COMPLETED" ? `MOCK${row.token.slice(0, 8)}` : "",
    order_tracking_id: row.token,
    payment_status_description: row.status,
    status_code: code ?? 0,
    merchant_reference: row.reference,
    currency: row.currency,
    status: "200",
  };
}
