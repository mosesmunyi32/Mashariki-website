import "dotenv/config";
import { execFileSync } from "node:child_process";
import { randomUUID, createHmac } from "node:crypto";
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import type { PrismaClient } from "../../src/generated/prisma/client";
import type { FoodInput } from "@/lib/delivery/validation";
let container: StartedPostgreSqlContainer | undefined;
let db: PrismaClient;
let service: typeof import("@/lib/booking/food-service");
let apply: typeof import("@/lib/booking/apply-payment-status").applyPaymentStatus;
let webhook: typeof import("@/app/api/paystack/webhook/route").POST;
let categoryId: string, itemId: string;
let previousSetting: unknown;
const orderIds: string[] = [];
const previousDatabase = process.env.DATABASE_URL;
function input(): FoodInput {
  return {
    checkoutKey: randomUUID(),
    items: [{ id: itemId, quantity: 2 }],
    area: "Ruai",
    firstName: "Amina",
    lastName: "Test",
    email: "amina@example.com",
    phone: "+254712345678",
    address: "House 12, Example Estate",
    landmark: "Example gate",
    notes: "Call at the gate",
    termsAccepted: true,
    website: "",
  };
}
async function order(overrides: Partial<FoodInput> = {}) {
  const value = { ...input(), ...overrides };
  const created = await service.createFoodOrder(value, 2600);
  orderIds.push(created.id);
  await service.startFoodPayment(created.id);
  const payment = await db.payment.findFirstOrThrow({
    where: { bookingId: created.id },
  });
  return { created, payment, input: value };
}
async function paid(reference: string) {
  await db.mockCardPayment.update({
    where: { reference },
    data: { status: "COMPLETED" },
  });
}
function event(reference: string, valid = true) {
  const raw = JSON.stringify({
    event: "charge.success",
    data: { reference, amount: 1, currency: "WRONG" },
  });
  const signature = valid
    ? createHmac("sha512", "mock-paystack-secret-not-for-real-money")
        .update(raw)
        .digest("hex")
    : "invalid";
  return new Request("http://localhost/api/paystack/webhook", {
    method: "POST",
    body: raw,
    headers: { "x-paystack-signature": signature },
  });
}
beforeAll(async () => {
  let url = process.env.TEST_DATABASE_URL;
  if (url && !new URL(url).pathname.endsWith("_test"))
    throw new Error("Use a dedicated _test database.");
  if (!url) {
    container = await new PostgreSqlContainer("postgres:16-alpine")
      .withDatabase("mashariki_test")
      .start();
    url = container.getConnectionUri();
  }
  process.env.DATABASE_URL = url;
  process.env.PAYSTACK_MODE = "mock";
  process.env.ADMIN_NOTIFY_EMAILS = "staff@example.com";
  delete process.env.PAYSTACK_WEBHOOK_SECRET;
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" },
  );
  db = (await import("@/lib/db")).db;
  service = await import("@/lib/booking/food-service");
  apply = (await import("@/lib/booking/apply-payment-status"))
    .applyPaymentStatus;
  webhook = (await import("@/app/api/paystack/webhook/route")).POST;
  const setting = await db.setting.findUnique({ where: { key: "delivery" } });
  previousSetting = setting?.value;
  const value = {
    currency: "USD",
    deliveryFee: 200,
    minimumOrder: 0,
    kesPerUsdHundredths: null,
  };
  await db.setting.upsert({
    where: { key: "delivery" },
    update: { value },
    create: { key: "delivery", value },
  });
  const category = await db.menuCategory.create({
    data: { name: `test-food-${randomUUID()}` },
  });
  categoryId = category.id;
  const item = await db.menuItem.create({
    data: {
      categoryId,
      name: "Test meal",
      description: "Test fixture",
      price: 150000,
      priceUsd: 1200,
    },
  });
  itemId = item.id;
});
afterAll(async () => {
  if (db) {
    const payments = await db.payment.findMany({
      where: { bookingId: { in: orderIds } },
    });
    await db.paymentWebhook.deleteMany({
      where: {
        reference: { in: payments.map((payment) => payment.merchantReference) },
      },
    });
    await db.mockCardPayment.deleteMany({
      where: {
        reference: { in: payments.map((payment) => payment.merchantReference) },
      },
    });
    await db.emailOutbox.deleteMany({
      where: {
        OR: orderIds.map((id) => ({ deduplicationKey: { contains: id } })),
      },
    });
    await db.auditLog.deleteMany({
      where: {
        entityId: {
          in: [...orderIds, ...payments.map((payment) => payment.id)],
        },
      },
    });
    await db.payment.deleteMany({ where: { bookingId: { in: orderIds } } });
    await db.foodDelivery.deleteMany({
      where: { bookingId: { in: orderIds } },
    });
    await db.booking.deleteMany({ where: { id: { in: orderIds } } });
    if (itemId) await db.menuItem.delete({ where: { id: itemId } });
    if (categoryId) await db.menuCategory.delete({ where: { id: categoryId } });
    if (previousSetting !== undefined)
      await db.setting.update({
        where: { key: "delivery" },
        data: {
          value:
            previousSetting as import("../../src/generated/prisma/client").Prisma.InputJsonValue,
        },
      });
    else await db.setting.deleteMany({ where: { key: "delivery" } });
    await db.$disconnect();
  }
  process.env.DATABASE_URL = previousDatabase;
  await container?.stop();
});
describe("USD food orders and Paystack verification", () => {
  it("confirms a paid order exactly once across duplicate webhooks and callback verification", async () => {
    const { created, payment } = await order();
    await paid(payment.merchantReference);
    const results = await Promise.all([
      webhook(event(payment.merchantReference)),
      webhook(event(payment.merchantReference)),
      service.refreshFoodPayment(payment.id),
    ]);
    expect((results[0] as Response).status).toBe(200);
    expect((results[1] as Response).status).toBe(200);
    const stored = await db.booking.findUniqueOrThrow({
      where: { id: created.id },
      include: { foodDelivery: true },
    });
    expect(stored.foodDelivery?.environment).toBe("MOCK");
    expect(payment.environment).toBe("MOCK");
    expect(stored).toMatchObject({
      status: "CONFIRMED",
      amountPaid: 2600,
      currency: "USD",
      foodDelivery: { area: "Ruai", deliveryFee: 200, status: "RECEIVED" },
    });
    expect(
      await db.emailOutbox.count({
        where: { deduplicationKey: `food-confirmed:${created.id}` },
      }),
    ).toBe(1);
    expect(
      await db.emailOutbox.count({
        where: { deduplicationKey: `food-admin:${created.id}` },
      }),
    ).toBe(1);
  });
  it("keeps test notifications marked so they cannot be sent as live orders", async () => {
    const { created, payment } = await order();
    await paid(payment.merchantReference);
    await service.refreshFoodPayment(payment.id);
    const email = await db.emailOutbox.findUniqueOrThrow({
      where: { deduplicationKey: `food-confirmed:${created.id}` },
    });
    expect(email.testOnly).toBe(true);
    expect(email.subject).toMatch(/^\[TEST\]/);
  });
  it("does not accept the webhook payload's amount as proof of payment", async () => {
    const { created, payment } = await order();
    expect((await webhook(event(payment.merchantReference))).status).toBe(200);
    expect(
      (await db.booking.findUniqueOrThrow({ where: { id: created.id } }))
        .status,
    ).toBe("PENDING_PAYMENT");
  });
  it("rejects forged signatures without changing payment state", async () => {
    const { created, payment } = await order();
    expect(
      (await webhook(event(payment.merchantReference, false))).status,
    ).toBe(401);
    expect(
      (await db.booking.findUniqueOrThrow({ where: { id: created.id } }))
        .amountPaid,
    ).toBe(0);
  });
  it("flags a verified amount or currency mismatch without fulfilling food", async () => {
    for (const change of [{ amount: 1 }, { currency: "KES" }]) {
      const { created, payment } = await order();
      await apply(payment.id, {
        provider: "PAYSTACK",
        reference: payment.merchantReference,
        status: "COMPLETED",
        amount: payment.amount,
        currency: "USD",
        channel: "card",
        ...change,
      });
      expect(
        await db.booking.findUniqueOrThrow({ where: { id: created.id } }),
      ).toMatchObject({ status: "NEEDS_ATTENTION", amountPaid: 0 });
      expect(
        (
          await db.foodDelivery.findUniqueOrThrow({
            where: { bookingId: created.id },
          })
        ).status,
      ).toBe("AWAITING_PAYMENT");
    }
  });
  it("rejects a changed review total and an unavailable menu item", async () => {
    await expect(service.createFoodOrder(input(), 1)).rejects.toThrow(
      /price changed/,
    );
    await db.menuItem.update({
      where: { id: itemId },
      data: { available: false },
    });
    try {
      await expect(service.createFoodOrder(input(), 2600)).rejects.toThrow(
        /no longer available/,
      );
    } finally {
      await db.menuItem.update({
        where: { id: itemId },
        data: { available: true },
      });
    }
  });
  it("reuses an authorized checkout instead of creating a duplicate food order", async () => {
    const value = input();
    const created = await service.createFoodOrder(value, 2600);
    orderIds.push(created.id);
    const again = await service.createFoodOrder(value, 2600, [created.id]);
    expect(again.id).toBe(created.id);
    await expect(
      service.createFoodOrder(
        { ...value, address: "A different address, Example Road" },
        2600,
        [created.id],
      ),
    ).rejects.toThrow(/different details/);
    await expect(service.createFoodOrder(value, 2600)).rejects.toThrow(
      /already submitted/,
    );
  });
  it("creates a fresh uniquely referenced payment after a failed card attempt", async () => {
    const { created, payment } = await order();
    await db.mockCardPayment.update({
      where: { reference: payment.merchantReference },
      data: { status: "FAILED" },
    });
    await service.refreshFoodPayment(payment.id);
    await service.startFoodPayment(created.id);
    const attempts = await db.payment.findMany({
      where: { bookingId: created.id },
      orderBy: { createdAt: "asc" },
    });
    expect(attempts.map((attempt) => attempt.merchantReference)).toEqual([
      `${created.reference}-1`,
      `${created.reference}-2`,
    ]);
  });
  it("routes payment after an expired checkout to staff review instead of food preparation", async () => {
    const { created, payment } = await order();
    await db.booking.update({
      where: { id: created.id },
      data: { holdExpiresAt: new Date(Date.now() - 1000) },
    });
    await service.expireFoodOrder(created.id);
    await paid(payment.merchantReference);
    await service.refreshFoodPayment(payment.id);
    expect(
      await db.booking.findUniqueOrThrow({ where: { id: created.id } }),
    ).toMatchObject({ status: "NEEDS_ATTENTION", amountPaid: 2600 });
  });
});
