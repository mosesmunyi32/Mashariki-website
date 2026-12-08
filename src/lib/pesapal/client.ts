import { z } from "zod";
import { db } from "../db";
import { logger } from "../logger";
import { pesapalMode } from "../payments/config";
import {
  PaymentProviderError,
  publicBaseUrl,
  type CardGateway,
  type CheckoutRequest,
  type PaymentLookup,
  type VerifiedPayment,
} from "../payments/types";
import {
  cancelOrderResponse,
  ipnListResponse,
  refundResponse,
  registerIpnResponse,
  submitOrderResponse,
  tokenResponse,
  transactionStatusResponse,
  type SubmitOrderInput,
} from "./types";
import {
  isUnknownOrder,
  mapPesapalStatus,
  toMajorUnits,
  toMinorUnits,
} from "./status";
import { mockSubmitOrder, mockTransactionStatus } from "./mock";
// The only module that talks to Pesapal (SPEC §7, AGENTS.md).
export class PesapalError extends PaymentProviderError {}
const baseUrls = {
  sandbox: "https://cybqa.pesapal.com/pesapalv3",
  live: "https://pay.pesapal.com/v3",
} as const;
const checkoutHosts = {
  sandbox: "cybqa.pesapal.com",
  live: "pay.pesapal.com",
} as const;
function realMode() {
  const mode = pesapalMode();
  if (mode === "mock")
    throw new PesapalError("Pesapal is running in mock mode.", true);
  return mode;
}
export function pesapalBaseUrl() {
  return baseUrls[realMode()];
}
function credentials() {
  const key = process.env.PESAPAL_CONSUMER_KEY?.trim() ?? "";
  const secret = process.env.PESAPAL_CONSUMER_SECRET?.trim() ?? "";
  if (!key || !secret)
    throw new PesapalError("Pesapal is not configured yet.", true);
  return { consumer_key: key, consumer_secret: secret };
}
const cache = globalThis as unknown as {
  pesapalToken?: { mode: string; token: string; expires: number };
};
async function call(
  path: string,
  init: { method: "GET" | "POST"; body?: unknown; auth?: boolean },
) {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (init.auth !== false)
    headers.Authorization = `Bearer ${await accessToken()}`;
  let response: Response;
  try {
    response = await fetch(`${pesapalBaseUrl()}${path}`, {
      method: init.method,
      headers,
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
  } catch (error) {
    logger.warn(
      { path, type: error instanceof Error ? error.name : "unknown" },
      "Pesapal request failed",
    );
    throw new PesapalError("Pesapal is unavailable. Please try again.");
  }
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new PesapalError("Pesapal returned an unreadable response.");
  }
  // Never log tokens, keys, or customer details: path, status and error code only.
  const code =
    json && typeof json === "object" && "error" in json
      ? (json as { error?: { code?: unknown } }).error?.code
      : undefined;
  logger.info(
    { path: path.split("?")[0], http: response.status, code: code ?? null },
    "Pesapal response",
  );
  if (code === "invalid_api_credentials_provided" && init.auth !== false)
    cache.pesapalToken = undefined;
  return { http: response.status, json };
}
export async function accessToken() {
  const mode = realMode();
  const cached = cache.pesapalToken;
  // Tokens last ~5 minutes; refresh 30 s early.
  if (cached && cached.mode === mode && cached.expires - 30000 > Date.now())
    return cached.token;
  const { json } = await call("/api/Auth/RequestToken", {
    method: "POST",
    body: credentials(),
    auth: false,
  });
  const result = tokenResponse.safeParse(json);
  if (!result.success || !result.data.token)
    throw new PesapalError("Pesapal rejected the API credentials.", true);
  const expiry = Date.parse(result.data.expiryDate ?? "");
  cache.pesapalToken = {
    mode,
    token: result.data.token,
    expires: Number.isFinite(expiry)
      ? Math.min(expiry, Date.now() + 5 * 60000)
      : Date.now() + 4 * 60000,
  };
  return result.data.token;
}
export async function registerIpn(url: string, type: "GET" | "POST" = "GET") {
  const { json } = await call("/api/URLSetup/RegisterIPN", {
    method: "POST",
    body: { url, ipn_notification_type: type },
  });
  const result = registerIpnResponse.parse(json);
  if (!result.ipn_id)
    throw new PesapalError(
      result.error?.message ?? "Pesapal could not register the IPN URL.",
      true,
    );
  return { ipnId: result.ipn_id, url: result.url ?? url };
}
export async function listIpns() {
  const { json } = await call("/api/URLSetup/GetIpnList", { method: "GET" });
  const result = ipnListResponse.safeParse(json);
  return result.success ? result.data : [];
}
export function ipnUrl() {
  return `${publicBaseUrl()}/api/pesapal/ipn`;
}
const ipnSetting = z.record(
  z.string(),
  z.object({ ipnId: z.string(), url: z.string() }),
);
/**
 * The IPN id: PESAPAL_IPN_ID if set, otherwise the id stored for this
 * environment and URL, otherwise register now and store it (SPEC §7.1).
 * Sandbox RegisterIPN returns the existing id for an already-registered URL.
 */
export async function ensureIpnId() {
  const fromEnv = process.env.PESAPAL_IPN_ID?.trim();
  if (fromEnv) return fromEnv;
  const mode = realMode();
  const url = ipnUrl();
  const setting = await db.setting.findUnique({ where: { key: "pesapal" } });
  const stored = ipnSetting.safeParse(setting?.value ?? {});
  const saved = stored.success ? stored.data[mode] : undefined;
  if (saved && saved.url === url) return saved.ipnId;
  if (mode === "live" && !url.startsWith("https://"))
    throw new PesapalError(
      "Live Pesapal needs a public HTTPS PUBLIC_BASE_URL for its IPN.",
      true,
    );
  const registered = await registerIpn(url, "GET");
  const value = {
    ...(stored.success ? stored.data : {}),
    [mode]: { ipnId: registered.ipnId, url },
  };
  await db.setting.upsert({
    where: { key: "pesapal" },
    update: { value },
    create: { key: "pesapal", value },
  });
  return registered.ipnId;
}
export async function submitOrder(input: SubmitOrderInput) {
  const { json } = await call("/api/Transactions/SubmitOrderRequest", {
    method: "POST",
    body: input,
  });
  const result = submitOrderResponse.safeParse(json);
  if (!result.success)
    throw new PesapalError("Pesapal returned an unexpected response.");
  if (!result.data.order_tracking_id || !result.data.redirect_url)
    throw new PesapalError(
      result.data.error?.message ?? "Pesapal could not start the payment.",
      Boolean(result.data.error),
    );
  return result.data as typeof result.data & {
    order_tracking_id: string;
    redirect_url: string;
  };
}
export async function transactionStatus(orderTrackingId: string) {
  const { json } = await call(
    `/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(orderTrackingId)}`,
    { method: "GET" },
  );
  const result = transactionStatusResponse.safeParse(json);
  if (!result.success)
    throw new PesapalError("Pesapal returned an unexpected status response.");
  if (isUnknownOrder(result.data))
    throw new PesapalError("Pesapal does not recognise this order.", true);
  return result.data;
}
/** Staff-initiated refund (SPEC §7.7). 200 means queued, not yet refunded. */
export async function requestRefund(input: {
  confirmationCode: string;
  amount: number;
  username: string;
  remarks: string;
}) {
  if (pesapalMode() === "mock")
    return {
      accepted: true,
      response: { status: "200", message: "Mock refund" },
    };
  const { json } = await call("/api/Transactions/RefundRequest", {
    method: "POST",
    body: {
      confirmation_code: input.confirmationCode,
      amount: toMajorUnits(input.amount).toFixed(2),
      username: input.username,
      remarks: input.remarks.slice(0, 250),
    },
  });
  const result = refundResponse.parse(json);
  return { accepted: String(result.status) === "200", response: result };
}
/** Cancel an unpaid or failed order so it can no longer be paid. */
export async function cancelOrder(orderTrackingId: string) {
  if (pesapalMode() === "mock") return { cancelled: true };
  const { json } = await call("/api/Transactions/CancelOrder", {
    method: "POST",
    body: { order_tracking_id: orderTrackingId },
  });
  const result = cancelOrderResponse.parse(json);
  return { cancelled: String(result.status) === "200" };
}
/** Pesapal billing phone: local Kenyan format works for M-Pesa prompts. */
function billingPhone(phone?: string) {
  if (!phone) return undefined;
  return phone.startsWith("+254") ? `0${phone.slice(4)}` : phone;
}
export const pesapalGateway: CardGateway = {
  async initialize(input: CheckoutRequest) {
    const mode = pesapalMode();
    const order: SubmitOrderInput = {
      id: input.reference,
      currency: input.currency,
      amount: toMajorUnits(input.amount),
      description: input.description.slice(0, 100),
      callback_url: input.callbackUrl,
      cancellation_url: input.cancelUrl,
      notification_id: mode === "mock" ? "mock-ipn" : await ensureIpnId(),
      redirect_mode: "TOP_WINDOW",
      billing_address: {
        email_address: input.email,
        phone_number: billingPhone(input.phone),
        country_code: "KE",
        first_name: input.firstName?.slice(0, 50),
        last_name: input.lastName?.slice(0, 50),
      },
    };
    if (mode === "mock") {
      const result = await mockSubmitOrder(order);
      return {
        reference: input.reference,
        redirectUrl: result.redirect_url,
        orderTrackingId: result.order_tracking_id,
      };
    }
    const result = await submitOrder(order);
    const url = new URL(result.redirect_url);
    if (
      url.protocol !== "https:" ||
      url.hostname !== checkoutHosts[mode] ||
      (result.merchant_reference &&
        result.merchant_reference !== input.reference)
    )
      throw new PesapalError("Invalid Pesapal checkout response.");
    return {
      reference: input.reference,
      redirectUrl: url.href,
      orderTrackingId: result.order_tracking_id,
    };
  },
  async verify(payment: PaymentLookup): Promise<VerifiedPayment> {
    if (!payment.orderTrackingId)
      throw new PesapalError("This payment was never submitted to Pesapal.");
    const data =
      pesapalMode() === "mock"
        ? await mockTransactionStatus(payment.orderTrackingId)
        : await transactionStatus(payment.orderTrackingId);
    return {
      provider: "PESAPAL",
      reference: data.merchant_reference ?? "",
      status: mapPesapalStatus(data.status_code),
      amount: toMinorUnits(data.amount ?? 0),
      currency: (data.currency ?? "").toUpperCase(),
      description: data.payment_status_description ?? undefined,
      channel: data.payment_method || undefined,
      confirmationCode: data.confirmation_code || undefined,
      paymentAccount: data.payment_account || undefined,
      transactionId: payment.orderTrackingId,
    };
  },
};
/** Admin "Test connection": authenticates and resolves the IPN id. */
export async function testConnection() {
  const mode = pesapalMode();
  if (mode === "mock")
    return {
      ok: true,
      mode,
      message: "Mock mode: no connection to Pesapal is made.",
    };
  try {
    cache.pesapalToken = undefined;
    await accessToken();
    const ipnId = await ensureIpnId();
    return {
      ok: true,
      mode,
      message: `Connected. IPN id ${ipnId} → ${ipnUrl()}`,
    };
  } catch (error) {
    return {
      ok: false,
      mode,
      message: error instanceof Error ? error.message : "Connection failed.",
    };
  }
}
