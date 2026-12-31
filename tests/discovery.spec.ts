import { test, expect } from "@playwright/test";
test("catalogue search, sorting, chips, dates and enquiry handoff", async ({
  page,
}) => {
  await page.goto("/packages");
  const cards = page.locator(".catalogue .card");
  await page.locator(".discover input[type=search]").fill("masai");
  await page.locator(".discover button").click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Maasai Mara Safari");
  await page.locator(".chips a").first().click();
  await expect(cards).toHaveCount(12);
  await page.locator("[name=sort]").selectOption("Longest");
  await page.locator(".discover button").click();
  await expect(cards.first()).toContainText("4 days");
  await page.goto("/packages?search=Amboseli");
  await expect(
    page.locator('main a[href="/blog/a-morning-in-amboseli"]'),
  ).toBeVisible();
  await expect(
    page.locator('main a[href="/destinations/amboseli"]'),
  ).toBeVisible();
  await page.goto("/packages?date=2001-01-01");
  await expect(page.locator("main [role=alert]")).toBeVisible();
  await expect(cards).toHaveCount(0);
  await page.goto(
    "/packages?activity=Beach&adults=3&children=2&budget=5000&currency=EUR&basis=Per+person&date=2090-10-04",
  );
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Request a quote");
  await cards.first().click();
  await expect(page.locator(".return")).toHaveAttribute(
    "href",
    /activity=Beach/,
  );
  await page.locator(".quote-action").click();
  for (const [name, value] of Object.entries({
    trip: "Diani Beach Escape",
    adults: "3",
    children: "2",
    budget: "5000",
    currency: "EUR",
    basis: "Per person",
    month: "October",
    date: "2090-10-04",
    year: "2090",
  }))
    await expect(page.locator("[name=" + name + "]")).toHaveValue(value);
  await expect(page.locator("[name=ages]")).toHaveCount(3);
});
test("guest favourites, three-way comparison, canonical sharing and keyboard navigation", async ({
  page,
}, info) => {
  await page.goto("/");
  if (info.project.name === "mobile") await page.locator(".menu").click();
  const menu = page.locator(".more-nav summary");
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".more-nav a").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.goto("/packages?budget=4455");
  const tools = page.locator(".journey .trip-tools");
  await tools.first().getByText("Save trip", { exact: true }).click();
  await page.reload();
  await expect(tools.first()).toContainText("Saved on this device");
  for (let i = 0; i < 4; i++)
    await tools.nth(i).getByText("Compare", { exact: true }).click();
  await expect(tools.nth(3)).toContainText("up to three");
  await page.locator(".compare-bar a").click();
  expect(page.url()).not.toContain("4455");
  await expect(page.locator(".matrix thead a")).toHaveCount(3);
  await expect(page.locator(".matrix")).toContainText("Confirm with Raffs");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  // The matrix is server-rendered. The selected-trip count appears once browser storage is loaded.
  await expect(page.locator(".compare-bar a")).toContainText("3/3");
  if (info.project.name === "desktop") {
    await page.evaluate(() => {
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async ({ url }: ShareData) => {
          document.documentElement.dataset.link = url;
        },
      });
    });
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-link", page.url());
    await page.evaluate(() => {
      Object.defineProperty(navigator, "share", { value: undefined });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (url: string) => {
            document.documentElement.dataset.copied = url;
          },
        },
      });
    });
    await page.getByRole("button", { name: "Share", exact: true }).click();
    await expect(page.getByText("Link copied")).toBeVisible();
    expect(await page.locator("html").getAttribute("data-copied")).toBe(
      page.url(),
    );
  }
  await page.locator(".compare-bar button").click();
  await expect(page.locator(".compare-bar")).toHaveCount(0);
  await page.goto("/one-day-trips?activity=Cycling");
  await expect(page.locator(".catalogue .card")).toHaveCount(1);
  await page.locator(".catalogue .card").click();
  await expect(page.locator(".return")).toHaveAttribute(
    "href",
    /one-day-trips/,
  );
});
