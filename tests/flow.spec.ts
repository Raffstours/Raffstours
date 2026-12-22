import { test, expect } from "@playwright/test";
test("family quote", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.project.name + ".png" });
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.locator("[name=party]").selectOption("Family");
  await page.getByText("Find Trips").click();
  await expect(page).toHaveURL(/party=Family/);
  await page.locator(".card").first().click();
  await page.getByText("Request a quote").click();
  await expect(page.locator("[name=party]")).toHaveValue("Family");
  await page.locator("[name=name]").fill("Local Test");
  await page.locator("[name=contact]").fill("test@example.com");
  await page.getByText("Review request").click();
  await page.getByRole("checkbox").check();
  await page.getByText("Send request").click();
  await expect(page.getByRole("status")).toContainText("RF-");
});
test("empty results", async ({ page }) => {
  await page.goto("/packages?destination=Amboseli&duration=1+day");
  await expect(page.getByText(/No trips match/)).toBeVisible();
});
