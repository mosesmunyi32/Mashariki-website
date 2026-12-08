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
let catalog: typeof import("@/lib/admin/catalog");
let admin: typeof import("@/lib/booking/admin-service");
let rooms: typeof import("@/lib/booking/room-service");
let ipn: typeof import("@/app/api/pesapal/ipn/route");
let addDays: (date: string, days: number) => string;
let today: string;
const suffix = randomUUID().slice(0, 8);
const slug = `admin-test-${suffix}`;
let typeId: string;
let roomId: string;
const previousDatabase = process.env.DATABASE_URL;
type Actor = { id: string; role: "ADMIN" | "STAFF"; email: string };
let boss: Actor;
let staff: Actor;
const guest = {
  firstName: "Wanjiru",
  lastName: "Admin",
  email: "wanjiru@example.com",
  phone: "0712345678",
  country: "KE",
  arrivalTime: "",
  notes: "",
  termsAccepted: true as const,
  website: "",
};
const search = (offset: number, nights = 2) => ({
  checkIn: addDays(today, offset),
  checkOut: addDays(today, offset + nights),
  adults: 1,
  children: 0,
});
const available = async (offset: number) =>
  (await rooms.findAvailableRoomTypes(search(offset))).some(
    (type) => type.slug === slug,
  );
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
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" },
  );
  db = (await import("@/lib/db")).db;
  catalog = await import("@/lib/admin/catalog");
  admin = await import("@/lib/booking/admin-service");
  rooms = await import("@/lib/booking/room-service");
  ipn = await import("@/app/api/pesapal/ipn/route");
  const dates = await import("@/lib/booking/dates");
  addDays = dates.addDays;
  today = dates.nairobiToday();
  const make = (role: "ADMIN" | "STAFF") =>
    db.adminUser.create({
      data: {
        email: `${role.toLowerCase()}-${suffix}@example.com`,
        name: role,
        role,
        passwordHash: "x",
      },
    });
  const [a, s] = await Promise.all([make("ADMIN"), make("STAFF")]);
  boss = { id: a.id, role: "ADMIN", email: a.email };
  staff = { id: s.id, role: "STAFF", email: s.email };
}, 180000);
afterAll(async () => {
  if (db && typeId) {
    const stays = await db.roomStay.findMany({ where: { roomTypeId: typeId } });
    const ids = stays.map((stay) => stay.bookingId);
    const payments = await db.payment.findMany({
      where: { bookingId: { in: ids } },
    });
    const refunds = await db.refund.findMany({
      where: { paymentId: { in: payments.map((p) => p.id) } },
    });
    const keys = [
      ...ids,
      ...payments.map((p) => p.id),
      ...refunds.map((r) => r.id),
    ];
    if (keys.length)
      await db.emailOutbox.deleteMany({
        where: {
          OR: keys.map((key) => ({ deduplicationKey: { contains: key } })),
        },
      });
    await db.paymentNotification.deleteMany({
      where: {
        merchantReference: { in: payments.map((p) => p.merchantReference) },
      },
    });
    await db.auditLog.deleteMany({ where: { entityId: { in: keys } } });
    await db.refund.deleteMany({
      where: { id: { in: refunds.map((r) => r.id) } },
    });
    await db.mockCardPayment.deleteMany({
      where: { reference: { in: payments.map((p) => p.merchantReference) } },
    });
    await db.payment.deleteMany({ where: { bookingId: { in: ids } } });
    await db.roomStay.deleteMany({ where: { bookingId: { in: ids } } });
    await db.booking.deleteMany({ where: { id: { in: ids } } });
    await db.roomBlock.deleteMany({ where: { room: { roomTypeId: typeId } } });
    await db.room.deleteMany({ where: { roomTypeId: typeId } });
    await db.roomType.delete({ where: { id: typeId } });
    await db.auditLog.deleteMany({
      where: { actorId: { in: [boss.id, staff.id] } },
    });
    await db.adminUser.deleteMany({
      where: { id: { in: [boss.id, staff.id] } },
    });
  }
  await db?.$disconnect();
  await container?.stop();
  process.env.DATABASE_URL = previousDatabase;
});
describe("Admin catalogue", () => {
  it("creates a room type with a USD price and a bookable room", async () => {
    const type = await catalog.saveRoomType(staff, null, {
      name: "Admin Test Suite",
      slug,
      description: "Created by the admin integration test.",
      amenities: "Wi-Fi\nBalcony",
      maxAdults: "2",
      maxChildren: "0",
      pricePerNight: "89.50",
      active: true,
      sortOrder: "900",
    });
    typeId = type.id;
    expect(type.pricePerNight).toBe(8950);
    expect(type.amenities).toEqual(["Wi-Fi", "Balcony"]);
    await catalog.saveRoom(staff, null, {
      name: `A-${suffix}`,
      roomTypeId: typeId,
      active: true,
    });
    roomId = (await db.room.findFirstOrThrow({ where: { roomTypeId: typeId } }))
      .id;
    expect(await available(40)).toBe(true);
  });
  it("rejects a zero price and bad USD input", async () => {
    const base = {
      name: "Zero",
      slug: `zero-${suffix}`,
      description: "Should never be saved.",
      amenities: "",
      maxAdults: "1",
      maxChildren: "0",
      active: true,
      sortOrder: "1",
    };
    await expect(
      catalog.saveRoomType(staff, null, { ...base, pricePerNight: "0" }),
    ).rejects.toThrow("more than zero");
    await expect(
      catalog.saveRoomType(staff, null, { ...base, pricePerNight: "KES 6500" }),
    ).rejects.toThrow();
  });
  it("blocks dates so the room can't be booked, then unblocks them", async () => {
    await catalog.addBlock(staff, {
      roomId,
      startDate: addDays(today, 50),
      endDate: addDays(today, 53),
      reason: "Painting",
    });
    expect(await available(50)).toBe(false);
    expect(await available(53)).toBe(true);
    const block = await db.roomBlock.findFirstOrThrow({ where: { roomId } });
    await catalog.removeBlock(staff, block.id);
    expect(await available(50)).toBe(true);
  });
  it("refuses a block over a held booking", async () => {
    await rooms.createRoomBooking(
      { search: search(60), roomType: slug, guest },
      8950 * 2,
    );
    await expect(
      catalog.addBlock(staff, {
        roomId,
        startDate: addDays(today, 61),
        endDate: addDays(today, 62),
        reason: "Repairs",
      }),
    ).rejects.toThrow("holds this room");
  });
  it("only admins change settings and staff accounts", async () => {
    await expect(
      catalog.saveSettings(staff, { business: {}, booking: {}, delivery: {} }),
    ).rejects.toThrow("Admins only");
    await expect(
      catalog.createUser(staff, {
        email: `new-${suffix}@example.com`,
        name: "New",
        role: "ADMIN",
        password: "a-long-enough-password",
      }),
    ).rejects.toThrow("Admins only");
  });
  it("never removes the last active admin", async () => {
    const others = await db.adminUser.findMany({
      where: { role: "ADMIN", active: true, id: { not: boss.id } },
    });
    await db.adminUser.updateMany({
      where: { id: { in: others.map((o) => o.id) } },
      data: { active: false },
    });
    try {
      await expect(
        catalog.updateUser(boss, boss.id, {
          role: "STAFF",
          active: true,
          name: "Boss",
        }),
      ).rejects.toThrow("at least one active admin");
    } finally {
      await db.adminUser.updateMany({
        where: { id: { in: others.map((o) => o.id) } },
        data: { active: true },
      });
    }
  });
});
describe("Staff booking operations", () => {
  it("confirms a cash booking manually, checks in and out", async () => {
    const booking = await rooms.createRoomBooking(
      { search: search(70), roomType: slug, guest },
      8950 * 2,
    );
    await admin.confirmManually(booking.id, staff, "Cash receipt 0042");
    let row = await db.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(row.status).toBe("CONFIRMED");
    expect(row.amountPaid).toBe(17900);
    await admin.advanceStay(booking.id, staff);
    await admin.advanceStay(booking.id, staff);
    row = await db.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(row.status).toBe("COMPLETED");
  });
  it("cancelling releases the room", async () => {
    const booking = await rooms.createRoomBooking(
      { search: search(80), roomType: slug, guest },
      8950 * 2,
    );
    expect(await available(80)).toBe(false);
    await admin.cancelBooking(booking.id, staff, "Guest called");
    expect(await available(80)).toBe(true);
    expect(
      (await db.booking.findUniqueOrThrow({ where: { id: booking.id } }))
        .status,
    ).toBe("CANCELLED");
  });
  it("refunds a paid Pesapal booking (admin only, once)", async () => {
    const booking = await rooms.createRoomBooking(
      { search: search(90), roomType: slug, guest },
      8950 * 2,
    );
    await rooms.startRoomPayment(booking.id);
    const payment = await db.payment.findFirstOrThrow({
      where: { bookingId: booking.id },
    });
    await db.mockCardPayment.update({
      where: { reference: payment.merchantReference },
      data: { status: "COMPLETED" },
    });
    await ipn.GET(
      new Request(
        `http://localhost/api/pesapal/ipn?OrderTrackingId=${payment.orderTrackingId}&OrderMerchantReference=${payment.merchantReference}&OrderNotificationType=IPNCHANGE`,
      ),
    );
    expect(
      (await db.booking.findUniqueOrThrow({ where: { id: booking.id } }))
        .status,
    ).toBe("CONFIRMED");
    await expect(
      admin.refundPayment(payment.id, staff, {
        amount: 17900,
        remarks: "Guest cancelled",
      }),
    ).rejects.toThrow("Only admins");
    await admin.refundPayment(payment.id, boss, {
      amount: 17900,
      remarks: "Guest cancelled",
    });
    expect(
      (await db.booking.findUniqueOrThrow({ where: { id: booking.id } }))
        .status,
    ).toBe("REFUNDED");
    expect(await available(90)).toBe(true);
    await expect(
      admin.refundPayment(payment.id, boss, { amount: 100, remarks: "Again" }),
    ).rejects.toThrow("one refund per payment");
  });
});
