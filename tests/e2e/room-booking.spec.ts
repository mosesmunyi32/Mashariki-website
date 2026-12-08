import { test, expect } from "@playwright/test";
function isoDate(daysAhead: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysAhead);
  return date.toISOString().slice(0, 10);
}
test("a guest books a room and pays through the Pesapal checkout", async ({
  page,
}, testInfo) => {
  // A per-run, per-project date keeps parallel runs from competing for rooms.
  const offset =
    30 + (testInfo.project.name === "mobile" ? 3 : 0) + (Date.now() % 80) * 4;
  await page.goto(
    `/book/room?checkIn=${isoDate(offset)}&checkOut=${isoDate(offset + 2)}&adults=2&children=0`,
  );
  await expect(page.getByRole("note")).toContainText("Demo booking");
  const deluxe = page
    .locator(".room-option")
    .filter({ hasText: "Deluxe Room" });
  await expect(deluxe).toContainText("× 2 nights");
  await deluxe.getByRole("link", { name: "Select Deluxe Room" }).click();
  await expect(
    page.getByRole("heading", { name: "Review your booking" }),
  ).toBeVisible();
  await page.getByLabel("First name", { exact: true }).fill("Amina");
  await page.getByLabel("Last name", { exact: true }).fill("Demo");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("amina@example.com");
  await page.getByLabel("Phone number", { exact: true }).fill("0712345678");
  await page.getByRole("checkbox").check();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("room-review.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Pay with Pesapal" }).click();
  await expect(
    page.getByRole("heading", { name: "Demo Pesapal checkout" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Simulate failed payment" }).click();
  await expect(page.getByText("Failed — you can retry")).toBeVisible();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await page
    .getByRole("button", { name: "Simulate successful payment" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your stay is confirmed." }),
  ).toBeVisible();
  await expect(page.getByText("Deluxe Room")).toBeVisible();
  const reference = (await page.locator("main .eyebrow").innerText()).trim();
  expect(reference).toMatch(/^MPR-/);
  await page.screenshot({
    path: testInfo.outputPath("room-confirmed.png"),
    fullPage: true,
  });
  await page.goto("/booking/manage");
  await page.getByLabel("Booking or order reference").fill(reference);
  await page.getByLabel("Email address").fill("amina@example.com");
  await page.getByRole("button", { name: "Find my booking" }).click();
  await expect(
    page.getByRole("heading", { name: "Your stay is confirmed." }),
  ).toBeVisible();
});
