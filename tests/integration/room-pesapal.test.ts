import "dotenv/config";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "../../src/generated/prisma/client";
let container: StartedPostgreSqlContainer | undefined;
let db: PrismaClient;
let rooms: typeof import("@/lib/booking/room-service");
let payments: typeof import("@/lib/booking/payment-service");
let jobs: typeof import("@/lib/booking/food-jobs");
let food: typeof import("@/lib/booking/food-service");
let ipn: typeof import("@/app/api/pesapal/ipn/route");
let addDays: (date: string, days: number) => string;
let today: string;
const suffix = randomUUID().slice(0, 8);
const slug = `test-room-${suffix}`;
let roomTypeId: string;
let categoryId: string;
let itemId: string;
const bookingIds: string[] = [];
const previousDatabase = process.env.DATABASE_URL;
const guest = {
  firstName: "Amina",
  lastName: "Guest",
  email: "amina@example.com",
  phone: "0712345678",
  country: "KE",
  arrivalTime: "15:30",
  notes: "Quiet room please",
  termsAccepted: true as const,
  website: "",
};
function stay(offset: number, nights = 2, adults = 2) {
  const checkIn = addDays(today, offset);
  return {
    checkIn,
    checkOut: addDays(checkIn, nights),
    adults,
    children: 0,
  };
}
async function book(offset: number, nights = 2) {
  const search = stay(offset, nights);
  const booking = await rooms.createRoomBooking(
    { search, roomType: slug, guest },
    650000 * nights,
  );
  bookingIds.push(booking.id);
  return booking;
}
async function bookAndPay(offset: number) {
  const booking = await book(offset);
  const redirect = await rooms.startRoomPayment(booking.id);
  const payment = await db.payment.findFirstOrThrow({
    where: { bookingId: booking.id },
  });
  return { booking, payment, redirect };
}
async function settle(reference: string, status: "COMPLETED" | "FAILED") {
  await db.mockCardPayment.update({ where: { reference }, data: { status } });
}
function notify(trackingId: string, reference: string) {
  const query = new URLSearchParams({
    OrderTrackingId: trackingId,
    OrderMerchantReference: reference,
    OrderNotificationType: "IPNCHANGE",
  });
  return ipn.GET(new Request(`http://localhost/api/pesapal/ipn?${query}`));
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
  process.env.PESAPAL_ENV = "mock";
  process.env.PAYMENT_PROVIDER = "pesapal";
  process.env.ADMIN_NOTIFY_EMAILS = "staff@example.com";
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" },
  );
  db = (await import("@/lib/db")).db;
  rooms = await import("@/lib/booking/room-service");
  payments = await import("@/lib/booking/payment-service");
  jobs = await import("@/lib/booking/food-jobs");
  food = await import("@/lib/booking/food-service");
  ipn = await import("@/app/api/pesapal/ipn/route");
  const dates = await import("@/lib/booking/dates");
  addDays = dates.addDays;
  today = dates.nairobiToday();
  const type = await db.roomType.create({
    data: {
      slug,
      name: "Test Deluxe",
      description: "Integration fixture",
      amenities: ["Wi-Fi"],
      maxAdults: 2,
      maxChildren: 0,
      pricePerNight: 650000,
      images: [],
      sortOrder: 999,
      rooms: {
        create: [{ name: `T1-${suffix}` }, { name: `T2-${suffix}` }],
      },
    },
  });
  roomTypeId = type.id;
  const category = await db.menuCategory.create({
    data: { name: `test-pesapal-food-${suffix}` },
  });
  categoryId = category.id;
  itemId = (
    await db.menuItem.create({
      data: {
        categoryId,
        name: "Pesapal test meal",
        description: "Fixture",
        price: 1200,
      },
    })
  ).id;
  await db.setting.upsert({
    where: { key: "delivery" },
    update: {},
    create: {
      key: "delivery",
      value: {
        currency: "USD",
        deliveryFee: 200,
        minimumOrder: 0,
      },
    },
  });
});
afterAll(async () => {
  if (db) {
    const all = await db.payment.findMany({
      where: { bookingId: { in: bookingIds } },
    });
    const references = all.map((payment) => payment.merchantReference);
    await db.paymentNotification.deleteMany({
      where: { merchantReference: { in: references } },
    });
    await db.mockCardPayment.deleteMany({
      where: { reference: { in: references } },
    });
    await db.emailOutbox.deleteMany({
      where: {
        OR: bookingIds.map((id) => ({ deduplicationKey: { contains: id } })),
      },
    });
    await db.emailOutbox.deleteMany({
      where: {
        OR: all.map((p) => ({ deduplicationKey: { contains: p.id } })),
      },
    });
    await db.auditLog.deleteMany({
      where: {
        entityId: { in: [...bookingIds, ...all.map((payment) => payment.id)] },
      },
    });
    await db.payment.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await db.roomStay.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await db.foodDelivery.deleteMany({
      where: { bookingId: { in: bookingIds } },
    });
    await db.booking.deleteMany({ where: { id: { in: bookingIds } } });
    await db.room.deleteMany({ where: { roomTypeId } });
    await db.roomType.delete({ where: { id: roomTypeId } });
    await db.menuItem.deleteMany({ where: { categoryId } });
    await db.menuCategory.delete({ where: { id: categoryId } });
    await db.$disconnect();
  }
  await container?.stop();
  process.env.DATABASE_URL = previousDatabase;
});
describe("room booking with Pesapal (mock)", () => {
  it("validates dates against SPEC §5.1", () => {
    const bad = (value: object) =>
      rooms.roomSearchSchema.safeParse({ ...stay(10), ...value }).success;
    expect(bad({})).toBe(true);
    expect(bad({ checkIn: addDays(today, -1) })).toBe(false);
    expect(bad({ checkOut: addDays(today, 10) })).toBe(false);
    expect(bad({ checkOut: addDays(today, 41) })).toBe(false);
    expect(bad({ checkOut: addDays(today, 40) })).toBe(true);
    expect(
      bad({ checkIn: addDays(today, 366), checkOut: addDays(today, 367) }),
    ).toBe(false);
  });
  it("lists free room types with the server-computed total", async () => {
    const found = (await rooms.findAvailableRoomTypes(stay(40, 3))).find(
      (room) => room.slug === slug,
    );
    expect(found).toMatchObject({ nights: 3, total: 1950000, roomsLeft: 2 });
    expect(
      (await rooms.findAvailableRoomTypes({ ...stay(40), adults: 3 })).some(
        (room) => room.slug === slug,
      ),
    ).toBe(false);
  });
  it("rejects a client price that differs from the server price", async () => {
    await expect(
      rooms.createRoomBooking({ search: stay(42), roomType: slug, guest }, 100),
    ).rejects.toThrow(/price/);
  });
  it("holds a room, submits to Pesapal, and confirms exactly once from repeated IPNs", async () => {
    const { booking, payment, redirect } = await bookAndPay(50);
    expect(booking.reference).toMatch(/^MPR-[A-HJ-NP-Z2-9]{6}$/);
    expect(redirect).toMatch(/^\/mock-payments\/[0-9a-f-]{36}$/);
    expect(payment).toMatchObject({
      provider: "PESAPAL",
      environment: "MOCK",
      status: "PENDING",
      amount: 1300000,
      currency: "USD",
      merchantReference: `${booking.reference}-1`,
    });
    expect(payment.orderTrackingId).toBeTruthy();
    expect(
      await db.roomStay.findUniqueOrThrow({ where: { bookingId: booking.id } }),
    ).toMatchObject({ holdsInventory: true, nights: 2, arrivalTime: "15:30" });
    // Unpaid IPN: nothing changes.
    const early = await notify(
      payment.orderTrackingId!,
      payment.merchantReference,
    );
    expect(await early.json()).toMatchObject({ status: 200 });
    expect(
      (await db.booking.findUniqueOrThrow({ where: { id: booking.id } }))
        .status,
    ).toBe("PENDING_PAYMENT");
    await settle(payment.merchantReference, "COMPLETED");
    const replies = await Promise.all(
      [1, 2, 3].map(() =>
        notify(payment.orderTrackingId!, payment.merchantReference).then((r) =>
          r.json(),
        ),
      ),
    );
    expect(replies).toEqual(
      replies.map(() => ({
        orderNotificationType: "IPNCHANGE",
        orderTrackingId: payment.orderTrackingId,
        orderMerchantReference: payment.merchantReference,
        status: 200,
      })),
    );
    expect(
      await db.booking.findUniqueOrThrow({ where: { id: booking.id } }),
    ).toMatchObject({ status: "CONFIRMED", amountPaid: 1300000 });
    expect(
      await db.payment.findUniqueOrThrow({ where: { id: payment.id } }),
    ).toMatchObject({
      status: "COMPLETED",
      paymentMethod: "Mock M-Pesa",
      confirmationCode: expect.stringMatching(/^MOCK/),
    });
    const emails = await db.emailOutbox.findMany({
      where: { deduplicationKey: { contains: booking.id } },
    });
    expect(emails.map((email) => email.deduplicationKey).sort()).toEqual([
      `room-admin:${booking.id}`,
      `room-confirmed:${booking.id}`,
    ]);
    expect(emails.every((email) => email.testOnly)).toBe(true);
    expect(
      await db.paymentNotification.count({
        where: { orderTrackingId: payment.orderTrackingId! },
      }),
    ).toBe(4);
  });
  it("assigns each physical room once when guests race for the last rooms", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => book(60)),
    );
    const won = results.filter((result) => result.status === "fulfilled");
    expect(won).toHaveLength(2);
    for (const result of results)
      if (result.status === "rejected")
        expect(String(result.reason)).toMatch(/just taken/);
    const assigned = await db.roomStay.findMany({
      where: {
        bookingId: {
          in: won.map(
            (result) =>
              (result as PromiseFulfilledResult<{ id: string }>).value.id,
          ),
        },
      },
    });
    expect(new Set(assigned.map((s) => s.roomId)).size).toBe(2);
    expect(
      (await rooms.findAvailableRoomTypes(stay(60))).some(
        (room) => room.slug === slug,
      ),
    ).toBe(false);
  });
  it("lets a failed attempt retry with a new merchant reference", async () => {
    const { booking, payment } = await bookAndPay(70);
    await settle(payment.merchantReference, "FAILED");
    await payments.refreshPayment(payment.id);
    await rooms.startRoomPayment(booking.id);
    const attempts = await db.payment.findMany({
      where: { bookingId: booking.id },
      orderBy: { createdAt: "asc" },
    });
    expect(attempts.map((a) => [a.merchantReference, a.status])).toEqual([
      [`${booking.reference}-1`, "FAILED"],
      [`${booking.reference}-2`, "PENDING"],
    ]);
  });
  it("expires a lapsed hold, releases the room, and sends a late payment to review", async () => {
    const { booking, payment } = await bookAndPay(80);
    await db.booking.update({
      where: { id: booking.id },
      data: { holdExpiresAt: new Date(Date.now() - 1000) },
    });
    await jobs.reconcilePayments();
    expect(
      await db.booking.findUniqueOrThrow({ where: { id: booking.id } }),
    ).toMatchObject({ status: "EXPIRED" });
    expect(
      (
        await db.roomStay.findUniqueOrThrow({
          where: { bookingId: booking.id },
        })
      ).holdsInventory,
    ).toBe(false);
    expect(
      (await rooms.findAvailableRoomTypes(stay(80))).find(
        (room) => room.slug === slug,
      )?.roomsLeft,
    ).toBe(2);
    await settle(payment.merchantReference, "COMPLETED");
    await notify(payment.orderTrackingId!, payment.merchantReference);
    expect(
      await db.booking.findUniqueOrThrow({ where: { id: booking.id } }),
    ).toMatchObject({ status: "NEEDS_ATTENTION", amountPaid: 1300000 });
  });
  it("flags a payment whose amount does not match", async () => {
    const { booking, payment } = await bookAndPay(90);
    await db.mockCardPayment.update({
      where: { reference: payment.merchantReference },
      data: { status: "COMPLETED", amount: 100 },
    });
    await notify(payment.orderTrackingId!, payment.merchantReference);
    expect(
      await db.booking.findUniqueOrThrow({ where: { id: booking.id } }),
    ).toMatchObject({ status: "NEEDS_ATTENTION", amountPaid: 0 });
  });
  it("acknowledges unknown or malformed notifications without changes", async () => {
    const unknown = await notify(randomUUID(), "MPR-ZZZZZZ-1");
    expect(await unknown.json()).toMatchObject({ status: 200 });
    const malformed = await ipn.GET(
      new Request("http://localhost/api/pesapal/ipn"),
    );
    expect(malformed.status).toBe(200);
    const posted = await ipn.POST(
      new Request("http://localhost/api/pesapal/ipn", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          OrderTrackingId: randomUUID(),
          OrderMerchantReference: "MPR-ZZZZZZ-2",
          OrderNotificationType: "IPNCHANGE",
        }),
      }),
    );
    expect(await posted.json()).toMatchObject({ status: 200 });
  });
  it("closes an attempt that never reached Pesapal so the hold can lapse", async () => {
    const booking = await book(100);
    const payment = await db.payment.create({
      data: {
        bookingId: booking.id,
        merchantReference: `${booking.reference}-1`,
        provider: "PESAPAL",
        environment: "MOCK",
        purpose: "FULL",
        amount: booking.total,
        currency: "USD",
        createdAt: new Date(Date.now() - 30 * 60000),
      },
    });
    await payments.closeUnsubmittedPayments();
    expect(
      (await db.payment.findUniqueOrThrow({ where: { id: payment.id } }))
        .status,
    ).toBe("FAILED");
  });
});
describe("food delivery with Pesapal as the default provider", () => {
  it("charges the USD order through Pesapal and confirms it from the IPN", async () => {
    const order = await food.createFoodOrder(
      {
        checkoutKey: randomUUID(),
        items: [{ id: itemId, quantity: 2 }],
        area: "Ruiru",
        firstName: "Amina",
        lastName: "Test",
        email: "amina@example.com",
        phone: "+254712345678",
        address: "House 12, Example Estate",
        landmark: "",
        notes: "",
        termsAccepted: true,
        website: "",
      },
      2600,
    );
    bookingIds.push(order.id);
    await food.startFoodPayment(order.id);
    const payment = await db.payment.findFirstOrThrow({
      where: { bookingId: order.id },
    });
    expect(payment).toMatchObject({
      provider: "PESAPAL",
      currency: "USD",
      amount: 2600,
    });
    await settle(payment.merchantReference, "COMPLETED");
    await notify(payment.orderTrackingId!, payment.merchantReference);
    expect(
      await db.booking.findUniqueOrThrow({
        where: { id: order.id },
        include: { foodDelivery: true },
      }),
    ).toMatchObject({
      status: "CONFIRMED",
      amountPaid: 2600,
      foodDelivery: { status: "RECEIVED" },
    });
  });
});
