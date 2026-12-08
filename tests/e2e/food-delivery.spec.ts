import { test, expect, type Page } from "@playwright/test";
async function reviewOrder(page: Page, area = "Ruai") {
  await page.goto("/order-food");
  await expect(page.getByRole("note")).toContainText("Demo checkout");
  await page
    .getByRole("button", { name: "Add Nyama choma", exact: true })
    .click();
  await expect(page.getByLabel("Nyama choma quantity")).toHaveText("1");
  await page
    .getByRole("combobox", { name: "Delivery area", exact: true })
    .selectOption(area);
  await page
    .getByLabel("Delivery address", { exact: true })
    .fill("House 12, Example Estate, Test Road");
  await page.getByLabel("First name", { exact: true }).fill("Amina");
  await page.getByLabel("Last name", { exact: true }).fill("Demo");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("amina@example.com");
  await page.getByLabel("Phone number", { exact: true }).fill("+254712345678");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Review order", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Review your order" }),
  ).toBeVisible();
  const delivery = page
    .locator(".order-totals > div")
    .filter({ hasText: `Delivery to ${area}` });
  await expect(delivery).toContainText("USD 2.00");
}
test("delivery areas are discoverable and the USD card checkout confirms an order", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  const delivery = page.locator("#delivery");
  for (const area of ["Ruai", "Utawala", "Nairobi", "Ruiru"])
    await expect(delivery.getByText(area, { exact: true })).toBeVisible();
  await delivery.getByRole("link", { name: "Order food online" }).click();
  await expect(page).toHaveURL(/\/order-food$/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("food-menu.png"),
    fullPage: true,
  });
  await reviewOrder(page, "Utawala");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("food-review.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Pay with Pesapal", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Demo Pesapal checkout" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Simulate successful payment" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Payment confirmed." }),
  ).toBeVisible();
  await expect(
    page.getByText("House 12, Example Estate, Test Road", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("Test order only.", { exact: false }),
  ).toBeVisible();
  const reference = (await page.locator("main .eyebrow").innerText()).trim();
  await page.getByRole("link", { name: "View printable receipt" }).click();
  await expect(
    page.getByRole("heading", { name: "Food order receipt" }),
  ).toBeVisible();
  await expect(page.getByText("TEST RECEIPT", { exact: false })).toBeVisible();
  await page.goto("/booking/manage");
  await page.getByLabel("Booking or order reference").fill(reference);
  await page.getByLabel("Email address").fill("wrong@example.com");
  await page.getByRole("button", { name: "Find my booking" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "couldn’t find that booking",
  );
  await page.getByLabel("Email address").fill("amina@example.com");
  await page.getByRole("button", { name: "Find my booking" }).click();
  await expect(
    page.getByRole("heading", { name: "Payment confirmed." }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("food-confirmed.png"),
    fullPage: true,
  });
});
test("a failed card payment can be retried safely", async ({ page }) => {
  await reviewOrder(page, "Ruiru");
  await page
    .getByRole("button", { name: "Pay with Pesapal", exact: true })
    .click();
  await page.getByRole("button", { name: "Simulate failed payment" }).click();
  await expect(
    page.getByText("Failed — you can retry", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(
    page.getByRole("heading", { name: "Demo Pesapal checkout" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Simulate successful payment" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Payment confirmed." }),
  ).toBeVisible();
});
test("cancelling a hosted payment leaves a private unpaid order", async ({
  page,
  browser,
}) => {
  await reviewOrder(page, "Nairobi");
  await page
    .getByRole("button", { name: "Pay with Pesapal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Cancel payment", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your basket can wait." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View order & retry" }).click();
  await expect(
    page.getByRole("heading", { name: "Your food order." }),
  ).toBeVisible();
  const url = page.url();
  const context = await browser.newContext();
  const stranger = await context.newPage();
  await stranger.goto(url);
  await expect(
    stranger.getByRole("heading", { name: "Find your food order." }),
  ).toBeVisible();
  await expect(
    stranger.getByText("House 12, Example Estate, Test Road", { exact: false }),
  ).toHaveCount(0);
  await context.close();
});
