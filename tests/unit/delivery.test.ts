import { describe, it, expect, afterEach, vi } from "vitest";
import { createHmac } from "node:crypto";
import { priceFoodBasket } from "@/lib/delivery/pricing";
import {
  defaultDeliveryConfig,
  runtimeDeliveryConfig,
} from "@/lib/delivery/config";
import { foodInputSchema } from "@/lib/delivery/validation";
import {
  verifyPaystackSignature,
  verifyLegacyPaystackSignature,
} from "@/lib/paystack/signature";
import { mapPaystackStatus } from "@/lib/paystack/client";
const config = defaultDeliveryConfig;
// Menu prices are USD cents.
const menu = [
  { id: "a", name: "Meal A", price: 1200 },
  { id: "b", name: "Meal B", price: 500 },
];
describe("Food order pricing and validation", () => {
  it("prices quantities from server menu records and adds exactly USD 2 once", () => {
    const quote = priceFoodBasket(
      [
        { id: "a", quantity: 2 },
        { id: "b", quantity: 1 },
      ],
      menu,
      config,
    );
    expect(quote).toMatchObject({
      subtotal: 2900,
      deliveryFee: 200,
      total: 3100,
      currency: "USD",
    });
  });
  it("rejects injected item prices, duplicate items, and unsupported menu IDs", () => {
    expect(() =>
      priceFoodBasket([{ id: "a", quantity: 1, price: 1 }], menu, config),
    ).toThrow();
    expect(() =>
      priceFoodBasket(
        [
          { id: "a", quantity: 1 },
          { id: "a", quantity: 1 },
        ],
        menu,
        config,
      ),
    ).toThrow();
    expect(() =>
      priceFoodBasket([{ id: "missing", quantity: 1 }], menu, config),
    ).toThrow(/no longer available/);
  });
  it("refuses an item without a positive price", () => {
    expect(() =>
      priceFoodBasket(
        [{ id: "z", quantity: 1 }],
        [{ id: "z", name: "Free", price: 0 }],
        config,
      ),
    ).toThrow(/not available/);
  });
  it("restricts delivery areas and requires an actual address, phone, and consent", () => {
    const input = {
      checkoutKey: "3ab7d484-163e-4aac-b393-d53b47aa2392",
      items: [{ id: "a", quantity: 1 }],
      area: "Ruai",
      firstName: "Amina",
      lastName: "Test",
      email: "AMINA@example.com",
      phone: "0712345678",
      address: "House 12, Example Estate",
      termsAccepted: true,
    };
    expect(foodInputSchema.parse(input)).toMatchObject({
      phone: "+254712345678",
      email: "amina@example.com",
    });
    for (const change of [
      { area: "Mombasa" },
      { address: "" },
      { termsAccepted: false },
      { website: "spam" },
      { phone: "1234" },
    ])
      expect(foodInputSchema.safeParse({ ...input, ...change }).success).toBe(
        false,
      );
  });
});
describe("Paystack webhook authentication", () => {
  const body = Buffer.from(
    '{"event":"charge.success","data":{"reference":"MPF-ABC234-1"}}',
  );
  const secret = "whsec_test_secret";
  const now = 1700000000;
  function signed(timestamp: number, key = secret) {
    return `t=${timestamp},v1=whk_test:${createHmac("sha512", key).update(`${timestamp}.`).update(body).digest("hex")}`;
  }
  it("verifies the timestamped raw-body signature and supports key rotation", () => {
    expect(
      verifyPaystackSignature(body, signed(now), ["old-secret", secret], now),
    ).toBe(true);
    expect(
      verifyPaystackSignature(
        Buffer.concat([body, Buffer.from(" ")]),
        signed(now),
        [secret],
        now,
      ),
    ).toBe(false);
    expect(
      verifyPaystackSignature(body, signed(now - 301), [secret], now),
    ).toBe(false);
    expect(
      verifyPaystackSignature(body, `${signed(now)},t=${now}`, [secret], now),
    ).toBe(false);
  });
  it("rejects forged or malformed legacy signatures with a constant-time comparison", () => {
    const signature = createHmac("sha512", "sk_test_example")
      .update(body)
      .digest("hex");
    expect(
      verifyLegacyPaystackSignature(body, signature, "sk_test_example"),
    ).toBe(true);
    expect(verifyLegacyPaystackSignature(body, "fake", "sk_test_example")).toBe(
      false,
    );
  });
  it("requires transaction success, rather than treating a successful HTTP call as payment", () => {
    expect(mapPaystackStatus("success")).toBe("COMPLETED");
    for (const status of [
      "pending",
      "processing",
      "ongoing",
      "queued",
      "unknown",
    ])
      expect(mapPaystackStatus(status)).toBe("PENDING");
    expect(mapPaystackStatus("failed")).toBe("FAILED");
    expect(mapPaystackStatus("abandoned")).toBe("FAILED");
    expect(mapPaystackStatus("reversed")).toBe("REVERSED");
  });
});
describe("Delivery settings", () => {
  it("accept only USD and ignore the retired conversion-rate field", () => {
    expect(
      runtimeDeliveryConfig({
        ...defaultDeliveryConfig,
        kesPerUsdHundredths: 13000,
      }),
    ).toEqual(defaultDeliveryConfig);
    expect(() =>
      runtimeDeliveryConfig({ ...defaultDeliveryConfig, currency: "KES" }),
    ).toThrow();
  });
});

describe("Paystack card API contract", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it("initializes USD card-only checkout server-side and verifies actual paid cents", async () => {
    vi.stubEnv("PAYSTACK_MODE", "test");
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_fixture_only");
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          status: true,
          data: {
            authorization_url: "https://checkout.paystack.com/test-example",
            reference: "MPF-ABC234-1",
          },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          status: true,
          data: {
            reference: "MPF-ABC234-1",
            status: "success",
            amount: 3100,
            currency: "USD",
            channel: "card",
          },
        }),
      );
    vi.stubGlobal("fetch", fetcher);
    const { paystackGateway } = await import("@/lib/paystack/client");
    await paystackGateway.initialize({
      reference: "MPF-ABC234-1",
      email: "test@example.com",
      amount: 3100,
      currency: "USD",
      description: "Mashariki Pavilion food delivery (MPF-ABC234)",
      callbackUrl: "https://example.com/payment/callback",
      cancelUrl: "https://example.com/payment/cancelled",
    });
    expect(fetcher.mock.calls[0][0]).toBe(
      "https://api.paystack.co/transaction/initialize",
    );
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
      currency: "USD",
      amount: "3100",
      channels: ["card"],
    });
    expect(
      await paystackGateway.verify({
        merchantReference: "MPF-ABC234-1",
        orderTrackingId: null,
      }),
    ).toMatchObject({
      status: "COMPLETED",
      amount: 3100,
      currency: "USD",
      channel: "card",
    });
  });
});
