import { test, expect } from "@playwright/test";
test.skip(
  ({ baseURL }) => !baseURL?.startsWith("http://127.0.0.1:"),
  "Disposable local catalogue only",
);
test("unpublished products and articles stay private across all public interfaces", async ({
  request,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "desktop");
  for (const path of [
    "/stories/package-the-mara-explorer",
    "/packages/the-mara-explorer",
    "/one-day-trips/the-mara-explorer",
    "/blog/what-does-a-kenyan-safari-cost",
    "/stories/post-what-does-a-kenyan-safari-cost",
  ]) {
    expect((await request.get(path)).status()).toBe(404);
  }
  for (const path of ["/packages", "/book", "/sitemap.xml", "/blog"]) {
    const html = await (await request.get(path)).text();
    expect(html).not.toMatch(
      /the-mara-explorer|The Mara Explorer|Planning concept only|what-does-a-kenyan-safari-cost/,
    );
  }
  const res = await request.post("/api/request", {
    headers: { Origin: baseURL! },
    data: {
      trip: "The Mara Explorer",
      name: "Local test",
      contact: "test@example.invalid",
      party: "Flexible",
      month: "Flexible",
      adults: 1,
      children: 0,
      preference: "Email",
      consent: true,
      submission: crypto.randomUUID(),
    },
  });
  expect(res.status()).toBe(400);
});
test("itinerary download, planning help, accessible gallery and category filters", async ({
  page,
}) => {
  await page.goto("/packages/maasai-mara-safari?budget=13579");
  await expect(page.locator(".day-list li")).toHaveCount(3);
  await expect(page.locator(".itinerary")).toContainText("Sample itinerary");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download itinerary/ }).click();
  const file = await pending;
  const stream = await file.createReadStream();
  let text = "";
  for await (const chunk of stream) text += chunk.toString();
  expect(text).toContain("Day 3");
  expect(text).not.toContain("13579");
  await page.locator(".itinerary a[href='/help']").click();
  await page.locator(".help summary").first().click();
  await expect(page.locator(".help details[open]")).toContainText("Sign in");
  await page.locator(".help a[href='/accessibility']").click();
  await expect(page.locator("main a[href='/contact']")).toBeVisible();
  await page.goto("/destinations/amboseli");
  await expect(page.locator(".destination-intro")).toContainText("marshes");
  await page.goto("/gallery");
  await page.locator(".library-filter select").selectOption("Amboseli");
  await expect(page.locator(".photo")).toHaveCount(1);
  await page.locator(".photo").click();
  await expect(page.locator("dialog[open]")).toContainText(
    "Illustrative preview",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator(".photo")).toBeFocused();
  await page.goto("/blog");
  await page.locator(".library-filter select").selectOption("Culture");
  await expect(page.locator(".photo")).toHaveCount(1);
});
