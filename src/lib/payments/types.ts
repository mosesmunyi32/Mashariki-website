export type GatewayStatus =
  "PENDING" | "COMPLETED" | "FAILED" | "INVALID" | "REVERSED";
export type ProviderName = "PESAPAL" | "PAYSTACK" | "KCB_CYBERSOURCE";
export type CheckoutCurrency = "KES" | "USD";
// Amounts are always integer minor units (cents) inside the app. Each adapter
// converts to whatever its provider expects.
export type VerifiedPayment = {
  provider: ProviderName;
  reference: string;
  status: GatewayStatus;
  amount: number;
  currency: string;
  description?: string;
  transactionId?: string;
  channel?: string;
  confirmationCode?: string;
  paymentAccount?: string;
};
export type CheckoutRequest = {
  reference: string;
  email: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  amount: number;
  currency: CheckoutCurrency;
  description: string;
  callbackUrl: string;
  cancelUrl: string;
};
export type PaymentLookup = {
  merchantReference: string;
  orderTrackingId: string | null;
};
export interface CardGateway {
  initialize(input: CheckoutRequest): Promise<{
    reference: string;
    redirectUrl: string;
    orderTrackingId?: string;
  }>;
  verify(payment: PaymentLookup): Promise<VerifiedPayment>;
}
/** A provider error. `definite` means the provider certainly rejected it. */
export class PaymentProviderError extends Error {
  constructor(
    message: string,
    public readonly definite = false,
  ) {
    super(message);
  }
}
export function publicBaseUrl() {
  const url = new URL(process.env.PUBLIC_BASE_URL ?? "http://localhost:3000");
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:")
    throw new Error("PUBLIC_BASE_URL must use HTTPS in production.");
  return url.origin;
}
