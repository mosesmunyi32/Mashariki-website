import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  mapPesapalStatus,
  toMajorUnits,
  toMinorUnits,
} from "@/lib/pesapal/status";
// Response bodies below are copied from a real Pesapal sandbox run (2026-12-08).
const token = {
  token: "fixture-token",
  expiryDate: new Date(Date.now() + 5 * 60000).toISOString(),
  error: null,
  status: "200",
  message: "Request processed successfully",
};
const submitted = {
  order_tracking_id: "685b7890-753d-4cae-a20f-d992506e6264",
  merchant_reference: "MPR-ABC234-1",
  redirect_url:
    "https://cybqa.pesapal.com/pesapaliframe/PesapalIframe3/Index?OrderTrackingId=685b7890-753d-4cae-a20f-d992506e6264",
  error: null,
  status: "200",
};
const unpaid = {
  payment_method: "",
  amount: 13000,
  confirmation_code: "",
  order_tracking_id: submitted.order_tracking_id,
  payment_status_description: "INVALID",
  status_code: 0,
  merchant_reference: "MPR-ABC234-1",
  payment_account: "",
  currency: "KES",
  error: {
    error_type: "api_error",
    code: "payment_details_not_found",
    message: "Pending Payment",
  },
  status: "500",
};
const completed = {
  ...unpaid,
  payment_method: "MpesaKE",
  confirmation_code: "TLL1ABC234",
  payment_status_description: "Completed",
  payment_account: "2547XXXXX678",
  status_code: 1,
  error: { error_type: null, code: null, message: null },
  status: "200",
};
const checkout = {
  reference: "MPR-ABC234-1",
  email: "guest@example.com",
  phone: "+254712345678",
  firstName: "Amina",
  lastName: "Guest",
  amount: 1300000,
  currency: "KES" as const,
  description: "Mashariki Pavilion – Deluxe Room, 1 night (MPR-ABC234)",
  callbackUrl: "https://example.com/payment/callback",
  cancelUrl: "https://example.com/payment/cancelled?ref=MPR-ABC234",
};
describe("Pesapal status mapping", () => {
  it("maps documented status codes and keeps unpaid orders pending", () => {
    expect(mapPesapalStatus(1)).toBe("COMPLETED");
    expect(mapPesapalStatus(2)).toBe("FAILED");
    expect(mapPesapalStatus(3)).toBe("REVERSED");
    // status_code 0 + payment_details_not_found is an unpaid, open order.
    expect(mapPesapalStatus(0)).toBe("PENDING");
    expect(mapPesapalStatus(null)).toBe("PENDING");
  });
  it("converts decimal major units without float drift", () => {
    expect(toMinorUnits(13000)).toBe(1300000);
    expect(toMinorUnits(19.99)).toBe(1999);
    expect(toMinorUnits(0.1 + 0.2)).toBe(30);
    expect(toMajorUnits(1999)).toBe(19.99);
    expect(() => toMajorUnits(0)).toThrow();
  });
});
describe("Pesapal sandbox client", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("PESAPAL_ENV", "sandbox");
    vi.stubEnv("PESAPAL_CONSUMER_KEY", "fixture-key");
    vi.stubEnv("PESAPAL_CONSUMER_SECRET", "fixture-secret");
    vi.stubEnv("PESAPAL_IPN_ID", "79195811-90e9-429d-9c01-dac3b4566ef9");
    (globalThis as { pesapalToken?: unknown }).pesapalToken = undefined;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("submits a KES order with documented fields and reuses the token", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json(token))
      .mockResolvedValueOnce(Response.json(submitted))
      .mockResolvedValueOnce(Response.json(unpaid))
      .mockResolvedValueOnce(Response.json(completed));
    vi.stubGlobal("fetch", fetcher);
    const { pesapalGateway } = await import("@/lib/pesapal/client");
    const result = await pesapalGateway.initialize(checkout);
    expect(result).toEqual({
      reference: "MPR-ABC234-1",
      redirectUrl: submitted.redirect_url,
      orderTrackingId: submitted.order_tracking_id,
    });
    const [authUrl, authInit] = fetcher.mock.calls[0];
    expect(authUrl).toBe(
      "https://cybqa.pesapal.com/pesapalv3/api/Auth/RequestToken",
    );
    expect(JSON.parse(authInit.body)).toEqual({
      consumer_key: "fixture-key",
      consumer_secret: "fixture-secret",
    });
    const [orderUrl, orderInit] = fetcher.mock.calls[1];
    expect(orderUrl).toBe(
      "https://cybqa.pesapal.com/pesapalv3/api/Transactions/SubmitOrderRequest",
    );
    expect(orderInit.headers.Authorization).toBe("Bearer fixture-token");
    expect(JSON.parse(orderInit.body)).toMatchObject({
      id: "MPR-ABC234-1",
      currency: "KES",
      amount: 13000,
      notification_id: "79195811-90e9-429d-9c01-dac3b4566ef9",
      callback_url: checkout.callbackUrl,
      cancellation_url: checkout.cancelUrl,
      billing_address: {
        email_address: "guest@example.com",
        phone_number: "0712345678",
        country_code: "KE",
        first_name: "Amina",
        last_name: "Guest",
      },
    });
    const lookup = {
      merchantReference: "MPR-ABC234-1",
      orderTrackingId: submitted.order_tracking_id,
    };
    expect(await pesapalGateway.verify(lookup)).toMatchObject({
      provider: "PESAPAL",
      status: "PENDING",
      amount: 1300000,
      currency: "KES",
    });
    expect(await pesapalGateway.verify(lookup)).toMatchObject({
      status: "COMPLETED",
      amount: 1300000,
      channel: "MpesaKE",
      confirmationCode: "TLL1ABC234",
    });
    expect(String(fetcher.mock.calls[2][0])).toContain(
      `GetTransactionStatus?orderTrackingId=${submitted.order_tracking_id}`,
    );
    // One token for all four calls.
    expect(
      fetcher.mock.calls.filter(([url]) =>
        String(url).includes("RequestToken"),
      ),
    ).toHaveLength(1);
  });
  it("rejects a checkout URL that is not on Pesapal's host", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(token))
        .mockResolvedValueOnce(
          Response.json({
            ...submitted,
            redirect_url: "https://evil.example/pay",
          }),
        ),
    );
    const { pesapalGateway } = await import("@/lib/pesapal/client");
    await expect(pesapalGateway.initialize(checkout)).rejects.toThrow(
      /Invalid Pesapal checkout/,
    );
  });
  it("treats a rejected order as a definite failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(token))
        .mockResolvedValueOnce(
          Response.json({
            error: {
              error_type: "api_error",
              code: "invalid_currency",
              message: "Currency not supported",
            },
            status: "500",
          }),
        ),
    );
    const { pesapalGateway, PesapalError } =
      await import("@/lib/pesapal/client");
    const error = await pesapalGateway.initialize(checkout).catch((e) => e);
    expect(error).toBeInstanceOf(PesapalError);
    expect(error.definite).toBe(true);
  });
  it("treats a network failure as uncertain, so the order can be resubmitted", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(token))
        .mockRejectedValueOnce(new TypeError("fetch failed")),
    );
    const { pesapalGateway } = await import("@/lib/pesapal/client");
    const error = await pesapalGateway.initialize(checkout).catch((e) => e);
    expect(error.definite).toBe(false);
  });
  it("refuses an unknown tracking id", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(token))
        .mockResolvedValueOnce(
          Response.json({
            ...unpaid,
            merchant_reference: null,
            error: {
              error_type: "invalid_request_error",
              code: "invalid_order_tracking_id",
              message: "Invalid order id provided.",
            },
          }),
        ),
    );
    const { pesapalGateway } = await import("@/lib/pesapal/client");
    await expect(
      pesapalGateway.verify({
        merchantReference: "MPR-ABC234-1",
        orderTrackingId: "00000000-0000-0000-0000-000000000000",
      }),
    ).rejects.toThrow(/does not recognise/);
  });
  it("refuses mock mode in production and keeps live rooms closed by default", async () => {
    const config = await import("@/lib/payments/config");
    vi.stubEnv("PESAPAL_ENV", "mock");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => config.pesapalMode()).toThrow(/disabled in production/);
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("PESAPAL_ENV", "live");
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("ADMIN_NOTIFY_EMAILS", "staff@example.com");
    const readiness = await import("@/lib/payments/readiness");
    expect(() => readiness.assertRoomCheckoutReady()).toThrow(/not open yet/);
    vi.stubEnv("ROOM_BOOKING_LIVE_ENABLED", "true");
    // Charges are USD, so the merchant account must have USD enabled too.
    expect(() => readiness.assertRoomCheckoutReady()).toThrow(/not open yet/);
    vi.stubEnv("PESAPAL_USD_ENABLED", "true");
    expect(() => readiness.assertRoomCheckoutReady()).not.toThrow();
  });
});
