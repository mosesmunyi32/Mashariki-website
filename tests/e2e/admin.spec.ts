import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import { db } from "../../src/lib/db";
// Runs against the dev database the dev server uses. Creates throwaway
// staff accounts and a room type, and removes them afterwards.
const run = randomUUID().slice(0, 6);
const password = `e2e-${randomUUID()}`;
const adminEmail = `e2e-admin-${run}@example.test`;
const staffEmail = `e2e-staff-${run}@example.test`;
function isoDate(daysAhead: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysAhead);
  return date.toISOString().slice(0, 10);
}
async function signIn(page: Page, email: string) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Today", exact: true }),
  ).toBeVisible();
}
test.beforeAll(async () => {
  const passwordHash = await hash(password, 10);
  await db.adminUser.createMany({
    data: [
      { email: adminEmail, name: "E2E Admin", role: "ADMIN", passwordHash },
      { email: staffEmail, name: "E2E Staff", role: "STAFF", passwordHash },
    ],
  });
});
test.afterAll(async () => {
  const types = await db.roomType.findMany({
    where: { slug: { startsWith: `e2e-${run}` } },
  });
  const typeIds = types.map((type) => type.id);
  await db.roomBlock.deleteMany({
    where: { room: { roomTypeId: { in: typeIds } } },
  });
  await db.room.deleteMany({ where: { roomTypeId: { in: typeIds } } });
  await db.roomType.deleteMany({ where: { id: { in: typeIds } } });
  const users = await db.adminUser.findMany({
    where: { email: { in: [adminEmail, staffEmail] } },
  });
  await db.auditLog.deleteMany({
    where: { actorId: { in: users.map((user) => user.id) } },
  });
  await db.adminUser.deleteMany({
    where: { id: { in: users.map((user) => user.id) } },
  });
  await db.$disconnect();
});
test("admin pages need a sign-in", async ({ page }) => {
  await page.goto("/admin/rooms");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator(".admin-flash.is-error")).toHaveText(
    "Incorrect email or password.",
  );
});
test("staff can't open admin-only settings", async ({ page }) => {
  await signIn(page, staffEmail);
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await page.goto("/admin/settings");
  await expect(page).toHaveURL(/\/admin\/forbidden$/);
});
test("an admin adds a room type, blocks dates, and the website follows", async ({
  page,
}, testInfo) => {
  const slug = `e2e-${run}-${testInfo.project.name}`;
  const name = `E2E Suite ${run} ${testInfo.project.name}`;
  const offset = 200 + (testInfo.project.name === "mobile" ? 20 : 0);
  await signIn(page, adminEmail);
  await page.goto("/admin/rooms");
  await page.getByText("Add a room type").click();
  const form = page.locator("details form");
  await form.getByLabel("Name").fill(name);
  await form.getByLabel("Web address (slug)").fill(slug);
  await form.getByLabel("Price per night (USD)").fill("123.45");
  await form.getByLabel("Max adults").fill("2");
  await form.getByLabel("Sort order").fill("998");
  await form
    .getByLabel("Description")
    .fill("A room created by the admin end-to-end test.");
  await form.getByRole("button", { name: "Create room type" }).click();
  await expect(page.getByRole("status")).toContainText("Room type created");
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByLabel("Add a room").fill(`E${run}`);
  await page.getByRole("button", { name: "Add room" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  const searchUrl = `/book/room?checkIn=${isoDate(offset)}&checkOut=${isoDate(offset + 2)}&adults=2&children=0`;
  const option = (p: Page) =>
    p.locator(".room-option").filter({ hasText: name });
  const site = await page.context().newPage();
  await site.goto(searchUrl);
  await expect(option(site)).toContainText("USD 246.90");
  await page.getByLabel("Block from").fill(isoDate(offset));
  await page.getByLabel("until (not including)").fill(isoDate(offset + 2));
  await page.getByLabel("Reason").fill("Painting");
  await page.getByRole("button", { name: "Block dates" }).click();
  await expect(page.getByRole("status")).toHaveText("Dates blocked.");
  await site.reload();
  await expect(site.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(option(site)).toHaveCount(0);
  await page.getByRole("button", { name: "Unblock" }).click();
  await expect(page.getByRole("status")).toHaveText("Block removed.");
  await site.reload();
  await expect(option(site)).toBeVisible();
});
