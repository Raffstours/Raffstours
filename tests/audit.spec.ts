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
  const [a, b] = await Promise.all([send(), send()]);
  expect(
    (
      await request.post("/api/request", {
        data: { ...data, name: "Different" },
        headers: { Origin: baseURL! },
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await request.post("/api/request", {
        data,
        headers: { Origin: "https://other.example.invalid" },
      })
    ).status(),
  ).toBe(403);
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

test("invalid contact messages and past dates do not issue references", async ({
  request,
  baseURL,
}, info) => {
  test.skip(
    info.project.name !== "desktop" ||
      !baseURL?.startsWith("http://127.0.0.1:"),
  );
  const common = {
    name: "Local Guest",
    contact: "guest@example.invalid",
    preference: "Email",
    consent: true,
    submission: crypto.randomUUID(),
  };
  for (const fields of [
    { source: "General enquiry", notes: "Question", consent: false },
    { source: "General enquiry", notes: "Question", preference: "Phone" },
    { source: "General enquiry", notes: "Question", submission: "" },
    { source: "General enquiry", notes: "   " },
    { source: "General enquiry", notes: "Details", departure: "invented" },
    {
      trip: "Maasai Mara Safari",
      adults: 2,
      children: 0,
      party: "Family",
      month: "Flexible",
      date: "2000-01-01",
    },
  ]) {
    const res = await request.post("/api/request", {
      headers: { Origin: baseURL! },
      data: { ...common, ...fields },
    });
    expect(res.status()).toBe(400);
    expect(await res.text()).toBe("");
  }
});

test("keyboard skip, editorial search, enquiry fallback and invalid response", async ({
  page,
  baseURL,
}) => {
  test.skip(!baseURL?.startsWith("http://127.0.0.1:"));
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await expect(page.locator(".hero a[href='/book']")).toContainText(
    "Plan My Safari",
  );
  for (const path of ["/gallery", "/blog"]) {
    await page.goto(path);
    const box = page.locator("input[type=search]").first();
    await box.fill("Amboseli");
    await expect(page.locator(".photo")).toHaveCount(1);
    await box.fill("no-such-topic-test");
    await expect(page.locator(".photo")).toHaveCount(0);
    await box.clear();
    await expect(page.locator(".photo")).toHaveCount(4);
  }
  await page.goto("/contact");
  await page.route("**/api/request", (route) => route.fulfill({ json: {} }));
  await page.locator("[name=name]").fill("Local visitor");
  await page.locator("[name=contact]").fill("contact@example.invalid");
  await page.locator("[name=notes]").fill("Test message");
  await page.locator(".request button.btn").click();
  await page.locator(".request input[type=checkbox]").check();
  await page.locator(".request button.btn").click();
  await expect(page.locator(".request [role=alert]")).toContainText(
    "Could not save",
  );
  await expect(page.locator("main [role=status]")).toHaveCount(0);
});
