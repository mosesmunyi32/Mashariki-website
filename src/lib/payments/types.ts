export type GatewayStatus =
  "PENDING" | "COMPLETED" | "FAILED" | "INVALID" | "REVERSED";
export type VerifiedPayment = {
  provider: "PAYSTACK" | "KCB_CYBERSOURCE";
  reference: string;
  status: GatewayStatus;
  amount: number;
  currency: string;
  description?: string;
  transactionId?: string;
  channel?: string;
};
export type CheckoutRequest = {
  reference: string;
  email: string;
  amount: number;
  currency: "USD";
  callbackUrl: string;
  cancelUrl: string;
};
// Future KCB/Cybersource adapter implements the same boundary after onboarding.
export interface CardGateway {
  initialize(
    input: CheckoutRequest,
  ): Promise<{ reference: string; redirectUrl: string }>;
  verify(reference: string): Promise<VerifiedPayment>;
}
export function publicBaseUrl() {
  const url = new URL(process.env.PUBLIC_BASE_URL ?? "http://localhost:3000");
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:")
    throw new Error("PUBLIC_BASE_URL must use HTTPS in production.");
  return url.origin;
}
