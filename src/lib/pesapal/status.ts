import type { GatewayStatus } from "../payments/types";
import type { TransactionStatusResponse } from "./types";
/**
 * Map GetTransactionStatus to our payment status.
 * Docs: 0 INVALID, 1 COMPLETED, 2 FAILED, 3 REVERSED.
 * The sandbox returns status_code 0 with error code
 * "payment_details_not_found" (and HTTP-body status "500") for an order the
 * customer has not paid yet. That is a pending payment, not a terminal one, so
 * 0 stays PENDING; the hold-expiry job decides when an unpaid order lapses.
 */
export function mapPesapalStatus(statusCode: number | null | undefined) {
  const map: Record<number, GatewayStatus> = {
    1: "COMPLETED",
    2: "FAILED",
    3: "REVERSED",
  };
  return map[statusCode ?? -1] ?? "PENDING";
}
/** Pesapal amounts are decimal major units. Convert without float drift. */
export function toMinorUnits(amount: number) {
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || cents < 0)
    throw new RangeError("Invalid Pesapal amount");
  return cents;
}
export function toMajorUnits(cents: number) {
  if (!Number.isSafeInteger(cents) || cents <= 0)
    throw new RangeError("Invalid amount");
  return Number((cents / 100).toFixed(2));
}
/** True when Pesapal says the tracking id itself is unknown. */
export function isUnknownOrder(response: TransactionStatusResponse) {
  return response.error?.code === "invalid_order_tracking_id";
}
