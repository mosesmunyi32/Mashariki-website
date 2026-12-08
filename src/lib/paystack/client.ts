import { z } from "zod";
import type {
  CardGateway,
  CheckoutRequest,
  VerifiedPayment,
} from "../payments/types";
import { publicBaseUrl } from "../payments/types";
import { mockInitialize, mockVerify } from "./mock";
export class PaystackError extends Error {
  constructor(
    message: string,
    public readonly definite = false,
  ) {
    super(message);
  }
}
export function paystackMode() {
  const mode = z
    .enum(["mock", "test", "live"])
    .parse(process.env.PAYSTACK_MODE ?? "mock");
  if (mode === "mock" && process.env.NODE_ENV === "production")
    throw new PaystackError("Mock payments are disabled in production.");
  return mode;
}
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
export function assertLiveCheckoutReady() {
  if ((process.env.PAYMENT_PROVIDER ?? "paystack") !== "paystack")
    throw new PaystackError(
      "The selected payment provider has not been enabled.",
      true,
    );
  const mode = paystackMode();
  if (
    mode === "live" &&
    (process.env.DELIVERY_LIVE_ENABLED !== "true" ||
      process.env.PAYSTACK_USD_ENABLED !== "true" ||
      !process.env.SMTP_HOST ||
      !process.env.ADMIN_NOTIFY_EMAILS)
  )
    throw new PaystackError(
      "Online orders are not open yet. Please contact Mashariki Pavilion.",
      true,
    );
  if (mode !== "mock") paystackSecret();
}
export const paystackGateway: CardGateway = {
  async initialize(input: CheckoutRequest) {
    assertLiveCheckoutReady();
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
  async verify(reference: string): Promise<VerifiedPayment> {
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
export function foodCallbackUrl() {
  return `${publicBaseUrl()}/payment/callback`;
}

export function paymentEnvironment() {
  return ({ mock: "MOCK", test: "TEST", live: "LIVE" } as const)[
    paystackMode()
  ];
}
