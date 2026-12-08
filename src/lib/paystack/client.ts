import { z } from "zod";
import {
  PaymentProviderError,
  type CardGateway,
  type CheckoutRequest,
  type PaymentLookup,
  type VerifiedPayment,
} from "../payments/types";
import { paystackMode } from "../payments/config";
import { mockInitialize, mockVerify } from "./mock";
export { paystackMode };
export class PaystackError extends PaymentProviderError {}
export function paystackSecret() {
  const mode = paystackMode();
  if (mode === "mock") return "mock-paystack-secret-not-for-real-money";
  const secret = process.env.PAYSTACK_SECRET_KEY ?? "";
  if (!secret.startsWith(mode === "live" ? "sk_live_" : "sk_test_"))
    throw new PaystackError(
      "The payment provider is not configured yet.",
      true,
    );
  return secret;
}
async function api(path: string, body?: unknown) {
  const response = await fetch(`https://api.paystack.co${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${paystackSecret()}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  if (!response.ok)
    throw new PaystackError(
      "The card payment provider is unavailable.",
      response.status >= 400 && response.status < 500,
    );
  const data = z
    .object({ status: z.boolean(), data: z.unknown().optional() })
    .parse(await response.json());
  if (!data.status)
    throw new PaystackError(
      "Payment could not be started. Please try again.",
      true,
    );
  return data.data;
}
export function mapPaystackStatus(status: string): VerifiedPayment["status"] {
  if (status === "success") return "COMPLETED";
  if (["failed", "abandoned"].includes(status)) return "FAILED";
  if (["reversed", "refunded"].includes(status)) return "REVERSED";
  return "PENDING";
}
export const paystackGateway: CardGateway = {
  async initialize(input: CheckoutRequest) {
    if (input.currency !== "USD")
      throw new PaystackError("Paystack checkout is configured for USD.", true);
    if (paystackMode() !== "mock") paystackSecret();
    if (paystackMode() === "mock") return mockInitialize(input);
    const result = z
      .object({ authorization_url: z.url(), reference: z.string() })
      .parse(
        await api("/transaction/initialize", {
          email: input.email,
          amount: String(input.amount),
          currency: input.currency,
          reference: input.reference,
          channels: ["card"],
          callback_url: input.callbackUrl,
          metadata: { cancel_action: input.cancelUrl },
        }),
      );
    const url = new URL(result.authorization_url);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "checkout.paystack.com" ||
      result.reference !== input.reference
    )
      throw new PaystackError("Invalid payment provider response.");
    return { reference: result.reference, redirectUrl: url.href };
  },
  async verify({
    merchantReference: reference,
  }: PaymentLookup): Promise<VerifiedPayment> {
    if (paystackMode() === "mock") return mockVerify(reference);
    const data = z
      .object({
        reference: z.string(),
        status: z.string(),
        amount: z.number().int().nonnegative(),
        currency: z.string().length(3),
        gateway_response: z.string().nullish(),
        channel: z.string().nullish(),
      })
      .parse(await api(`/transaction/verify/${encodeURIComponent(reference)}`));
    return {
      provider: "PAYSTACK",
      reference: data.reference,
      status: mapPaystackStatus(data.status),
      amount: data.amount,
      currency: data.currency,
      description: data.gateway_response ?? undefined,
      channel: data.channel ?? undefined,
    };
  },
};
