import { test, expect } from "@playwright/test";
test("home renders seeded room and venue data, without horizontal overflow", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "A little escape.A feeling of home.",
  );
  await expect(
    page.getByRole("heading", { name: "Standard Room" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Garden Pavilion" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const images = page.locator("img");
  for (const image of await images.all()) {
    await expect(image).toHaveAttribute("alt", /.+/);
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveJSProperty("complete", true);
    expect(
      await image.evaluate(
        (element) => (element as HTMLImageElement).naturalWidth,
      ),
    ).toBeGreaterThan(0);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath("home.png"),
    fullPage: true,
  });
});
test("room search shows live availability for the chosen guests", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Adults" }).selectOption("4");
  await page.getByRole("button", { name: "Check availability" }).click();
  await expect(page).toHaveURL(/\/book\/room\?.*adults=4/);
  await expect(
    page.getByRole("heading", { name: "Executive Suite" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Standard Room" }),
  ).toHaveCount(0);
  await expect(page.getByText("USD", { exact: false }).first()).toBeVisible();
  await page.goto("/rooms/executive-suite");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Executive Suite",
  );
  await page.getByRole("link", { name: "Book this room" }).click();
  await expect(
    page.getByRole("heading", { name: "Review your booking" }),
  ).toBeVisible();
});
test("navigation and page links work at the selected viewport", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  if (isMobile) {
    await page.getByLabel("Toggle navigation").click();
    await page
      .getByRole("navigation", { name: "Mobile navigation" })
      .getByRole("link", { name: "Dine", exact: true })
      .click();
    await expect(
      page.getByRole("navigation", { name: "Mobile navigation" }),
    ).toBeHidden();
  } else {
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Dine", exact: true })
      .click();
  }
  await expect(page).toHaveURL(/#dine$/);
  await page.getByRole("link", { name: "Book your stay" }).click();
  await expect(page).toHaveURL(/\/rooms$/);
});
