import { test, expect } from "@playwright/test";
test("keyboard menu and a family review", async ({ page }, info) => {
  await page.goto("/");
  if (info.project.name === "mobile") {
    const toggle = page.locator(".menu");
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("nav a").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(toggle).toBeFocused();
  }
  await page.goto("/book?party=Family");
  await page.locator("[name=children]").fill("2");
  await page.locator("[name=name]").fill("Test Parent");
  await page.locator("[name=contact]").fill("parent@example.invalid");
  await page.locator(".request button.btn").click();
  await expect(
    page.getByRole("alert").filter({ hasText: /child/i }),
  ).toBeVisible();
  await page.locator("[name=ages]").nth(1).fill("2");
  await page.locator(".request button.btn").click();
  await expect(page.locator(".request")).toContainText("0,2,0");
  await page.route("**/api/request", (r) => r.fulfill({ status: 503 }));
  await page.locator(".request input[type=checkbox]").check();
  await page.locator(".request button.btn").click();
  await expect(page.locator(".request [role=alert]")).toContainText(
    "Could not save",
  );
  await page.getByText("Edit details").click();
  await expect(page.locator("[name=name]")).toHaveValue("Test Parent");
});
test("same submission returns the same reference", async ({
  request,
  baseURL,
}, info) => {
  test.skip(
    info.project.name !== "desktop" || !baseURL?.startsWith("http://127.0.0.1"),
  );
  const data = {
    name: "Test Parent",
    contact: "parent@example.invalid",
    trip: "Maasai Mara Safari",
    adults: 1,
    children: 2,
    ages: "0,1,1",
    month: "Flexible",
    party: "Family",
    preference: "Email",
    consent: true,
    submission: crypto.randomUUID(),
  };
  const send = () =>
    request.post("/api/request", { data, headers: { Origin: baseURL! } });
  const a = await send(),
    b = await send();
  expect(a.status()).toBe(200);
  expect(b.status()).toBe(200);
  expect((await a.json()).reference).toBe((await b.json()).reference);
});

test("the main actions survive a missing hero on a slow connection", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/hero.webp", (route) => route.abort());
  const session = await page.context().newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: 400000,
    uploadThroughput: 140000,
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".hero h1")).toBeVisible();
  await expect(page.locator(".hero a[href='/book']")).toBeVisible();
  await expect(page.locator(".hero a[href='/packages']")).toBeVisible();
  await session.detach();
});
