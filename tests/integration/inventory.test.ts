import "dotenv/config";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
let container: StartedPostgreSqlContainer | undefined;
let pool: Pool;
const suffix = randomUUID();
const typeId = `type-${suffix}`,
  roomId = `room-${suffix}`,
  venueId = `venue-${suffix}`;
const bookingIds: string[] = [];
async function booking() {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO booking (id, reference, type, first_name, last_name, email, phone, subtotal, total, amount_due_now, updated_at) VALUES ($1, $1, 'ROOM', 'Test', 'Guest', 'test@example.com', '+254700000000', 650000, 650000, 650000, now())`,
    [id],
  );
  bookingIds.push(id);
  return id;
}
async function stay(
  id: string,
  checkIn: string,
  checkOut: string,
  holds = true,
) {
  return pool.query(
    `INSERT INTO room_stay (booking_id, room_id, room_type_id, check_in, check_out, nights, adults, nightly_rate, holds_inventory) VALUES ($1, $2, $3, $4::date, $5::date, $5::date - $4::date, 2, 650000, $6)`,
    [id, roomId, typeId, checkIn, checkOut, holds],
  );
}
async function event(
  id: string,
  starts: string,
  ends: string,
  session: string,
) {
  return pool.query(
    `INSERT INTO event_detail (booking_id, venue_id, event_date, session, starts_at, ends_at, event_type, guests, add_ons, holds_inventory) VALUES ($1, $2, $3::timestamptz::date, $5::"Session", $3, $4, 'Conference', 20, '[]', true)`,
    [id, venueId, starts, ends, session],
  );
}
beforeAll(async () => {
  let url = process.env.TEST_DATABASE_URL;
  if (url) {
    if (!new URL(url).pathname.endsWith("_test"))
      throw new Error(
        "TEST_DATABASE_URL must name a dedicated database ending in _test",
      );
  } else {
    container = await new PostgreSqlContainer("postgres:16-alpine")
      .withDatabase("mashariki_test")
      .start();
    url = container.getConnectionUri();
  }
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" },
  );
  pool = new Pool({ connectionString: url, max: 12 });
  await pool.query(
    `INSERT INTO room_type (id, slug, name, description, amenities, max_adults, price_per_night, images, updated_at) VALUES ($1, $1, 'Test room', 'Test', '{}', 2, 650000, '{}', now())`,
    [typeId],
  );
  await pool.query(
    `INSERT INTO room (id, room_type_id, name) VALUES ($1, $2, $1)`,
    [roomId, typeId],
  );
  await pool.query(
    `INSERT INTO venue (id, slug, name, description, capacity_seated, capacity_standing, images) VALUES ($1, $1, 'Test venue', 'Test', 80, 120, '{}')`,
    [venueId],
  );
});
afterAll(async () => {
  if (pool) {
    await pool.query(
      "DELETE FROM room_stay WHERE booking_id = ANY($1::text[])",
      [bookingIds],
    );
    await pool.query(
      "DELETE FROM event_detail WHERE booking_id = ANY($1::text[])",
      [bookingIds],
    );
    await pool.query("DELETE FROM booking WHERE id = ANY($1::text[])", [
      bookingIds,
    ]);
    await pool.query("DELETE FROM room WHERE id = $1", [roomId]);
    await pool.query("DELETE FROM room_type WHERE id = $1", [typeId]);
    await pool.query("DELETE FROM venue WHERE id = $1", [venueId]);
    await pool.end();
  }
  await container?.stop();
});
describe("PostgreSQL inventory constraints", () => {
  it("arbitrates ten concurrent writes for the last room: exactly one succeeds", async () => {
    const ids = await Promise.all(Array.from({ length: 10 }, booking));
    const results = await Promise.allSettled(
      ids.map((id) => stay(id, "2099-01-01", "2099-01-03")),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = results.filter((result) => result.status === "rejected");
    expect(rejected).toHaveLength(9);
    for (const result of rejected)
      // PostgreSQL may abort an overlapping concurrent GiST insertion with
      // a deadlock error before resolving its exclusion conflict. Both abort
      // the write. A separate insert below proves the committed exclusion.
      expect(["23P01", "40P01"]).toContain(
        (result.reason as { code: string }).code,
      );
    await expect(
      stay(await booking(), "2099-01-01", "2099-01-03"),
    ).rejects.toMatchObject({ code: "23P01" });
  });
  it("permits a new check-in on the previous stay's checkout day", async () => {
    await expect(
      stay(await booking(), "2099-01-03", "2099-01-04"),
    ).resolves.toBeDefined();
  });
  it("permits overlapping historical records once the inventory hold is released", async () => {
    await expect(
      stay(await booking(), "2099-01-01", "2099-01-03", false),
    ).resolves.toBeDefined();
  });
  it("blocks a morning session under FULL_DAY, and accepts an adjacent session", async () => {
    await event(
      await booking(),
      "2099-02-01T08:00:00+03:00",
      "2099-02-01T23:00:00+03:00",
      "FULL_DAY",
    );
    await expect(
      event(
        await booking(),
        "2099-02-01T08:00:00+03:00",
        "2099-02-01T13:00:00+03:00",
        "MORNING",
      ),
    ).rejects.toMatchObject({ code: "23P01" });
    await event(
      await booking(),
      "2099-02-02T14:00:00+03:00",
      "2099-02-02T18:00:00+03:00",
      "AFTERNOON",
    );
    await expect(
      event(
        await booking(),
        "2099-02-02T18:00:00+03:00",
        "2099-02-02T23:00:00+03:00",
        "EVENING",
      ),
    ).resolves.toBeDefined();
  });
});
