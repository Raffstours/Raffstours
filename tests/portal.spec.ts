import { test, expect, Page } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { TOTP } from "otpauth";
import { readFileSync, readdirSync } from "node:fs";
test.skip(
  ({ baseURL }) => !/^http:\/\/(127.0.0.1|localhost):/.test(baseURL || ""),
  "Local test accounts only",
);
async function login(page: Page, email: string, staff = false) {
  await page.goto(staff ? "/admin" : "/account");
  await page.locator("[name=email]").fill(email);
  await page.getByText("Send sign-in code").click();
  await expect(page.locator("[name=code]")).toBeVisible({ timeout: 25000 });
  const root = ".wrangler/state/v3/d1/";
  const db = new DatabaseSync(
    root +
      readdirSync(root, { recursive: true }).find(
        (f) => f.endsWith(".sqlite") && !f.includes("metadata"),
      ),
    { readOnly: true },
  );
  const mail = db
    .prepare(
      "SELECT body FROM local_mail WHERE email=? ORDER BY rowid DESC LIMIT 1",
    )
    .get(email);
  db.close();
  await page.locator("[name=code]").fill(String(mail?.body).match(/\d{6}/)![0]);
  if (staff)
    await page.locator("[name=mfa]").fill(
      new TOTP({
        secret: readFileSync(".dev.vars", "utf8").match(/MFA_LOCAL=(\w+)/)![1],
      }).generate(),
    );
  await page.getByText("Verify and sign in").click();
  await expect(page.locator("h2").first()).toHaveText(
    staff ? "Safari operations" : "My journeys",
    { timeout: 18000 },
  );
}
test("traveller access and staff boundaries", async ({ page }) => {
  await login(page, "traveller@example.invalid");
  await page.goto("/admin");
  await expect(
    page.getByText("This account does not have staff access."),
  ).toBeVisible();
  await page.goto("/account?tab=itinerary");
  await page.getByText("+ Add day").click();
  await page.getByText("Save itinerary").click();
  await expect(page.getByText("Changes saved")).toBeVisible();
  for (const [code, heading] of [
    ["sw", "Safari zangu"],
    ["fr", "Mes voyages"],
  ]) {
    await page.locator("select.locale").selectOption(code);
    await expect(page.locator("main h2").first()).toHaveText(heading);
    await page.goto("/account?tab=profile");
    const exported = await page.request.get("/account/export");
    expect(exported.status()).toBe(200);
    expect((await exported.json()).email).toBe("traveller@example.invalid");
    await expect(page.locator('a[href="/account/export"]')).toHaveText(
      code === "fr" ? "Télécharger mes données ↓" : "Pakua taarifa zangu ↓",
    );
  }
});
test("staff dashboard and content", async ({ page }, info) => {
  test.setTimeout(160000);
  test.skip(info.project.name !== "desktop");
  await login(page, "owner@example.invalid", true);
  await page.screenshot({ path: "test-results/admin.png" });
  await page.goto("/admin?tab=content");
  await page.locator("[name=slug]").fill("test-route");
  await page.locator("[name=title]").fill("Local test route");
  await page.locator("[name=body]").fill("Local test only");
  await page.getByText("Save draft").click();
  await expect(page.getByText("Private draft preview")).toBeVisible();
  for (const [code, heading, save] of [
    ["sw", "Usimamizi wa safari", "Hifadhi rasimu"],
    ["fr", "Gestion des safaris", "Enregistrer le brouillon"],
  ]) {
    await page.locator("select.locale").selectOption(code);
    await expect(page.locator("main h2").first()).toHaveText(heading);
    await expect(page.locator('button[value="draft"]')).toHaveText(save);
    await page.screenshot({ path: "test-results/admin-" + code + ".png" });
  }
});
test("last seat, private invoices and publication", async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(175000);
  const buyer = await browser.newPage({ baseURL }),
    other = await browser.newPage({ baseURL });
  await login(buyer, "owner-of-trip@example.invalid");
  await login(other, "another-traveller@example.invalid");
  const root = ".wrangler/state/v3/d1/";
  const db = new DatabaseSync(
    root +
      readdirSync(root, { recursive: true }).find(
        (f) => f.endsWith(".sqlite") && !f.includes("metadata"),
      ),
  );
  const dep = crypto.randomUUID(),
    trip = "Maasai Mara Safari";
  const day = new Date(Date.UTC(2080, 1, Math.floor(Math.random() * 6000)))
    .toISOString()
    .slice(0, 10);
  db.prepare(
    "INSERT INTO departures(id,trip,day,capacity,price) VALUES(?,?,?,?,?)",
  ).run(dep, trip, day, 1, 10000);
  try {
    const submit = (p: Page, reviewedPrice = 10000) =>
      p.request.post("/api/request", {
        headers: { Origin: baseURL! },
        data: {
          name: "Local family",
          contact: "local@example.invalid",
          trip,
          departure: dep,
          reviewedPrice,
          adults: 1,
          children: 0,
          party: "Family",
          month: "Flexible",
          preference: "Email",
          consent: true,
        },
      });
    expect((await submit(buyer, 1)).status()).toBe(412);
    const results = await Promise.all([submit(buyer), submit(other)]);
    expect(results.map((r) => r.status()).sort()).toEqual([200, 409]);
    const won = results[0].ok() ? 0 : 1;
    const ref = (await results[won].json()).reference;
    const [a, b] = won ? [other, buyer] : [buyer, other];
    const last = Number(
      db.prepare("SELECT last_step FROM users WHERE id='local'").get()
        ?.last_step,
    );
    if (last === Math.floor(Date.now() / 30000))
      await page.waitForTimeout(31000 - (Date.now() % 30000));
    await login(page, "owner@example.invalid", true);
    await page.goto("/admin?tab=requests&q=" + ref);
    await page.locator("summary").click();
    await page.getByText("Create invoice").click();
    await expect(page.getByText("Request updated")).toBeVisible({
      timeout: 12000,
    });
    await a.goto("/account");
    const invoice = await a
      .locator('a[href^="/files/"]')
      .first()
      .getAttribute("href");
    expect((await a.request.get(invoice!)).status()).toBe(200);
    expect((await b.request.get(invoice!)).status()).toBe(404);
    await page.goto("/admin?tab=media");
    await page.locator("[name=photo]").setInputFiles("public/hero.webp");
    await page.locator("[name=alt]").fill("Local photo " + dep);
    await page.getByText("Upload photo").click();
    await expect(page.getByText("Photo saved")).toBeVisible({ timeout: 15000 });
    await page.goto("/admin?tab=content");
    await page.locator("[name=slug]").fill(dep);
    await page.locator("[name=title]").fill("Local publication test");
    await page.locator("[name=body]").fill("Local test only");
    await page
      .locator("[name=media]")
      .selectOption({ label: "Local photo " + dep });
    await page.getByText("Save draft").click();
    await expect(page.getByText("Private draft preview")).toBeVisible();
    const photo = await page.locator("article img").getAttribute("src");
    expect((await b.request.get(photo!)).status()).toBe(404);
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByText("View published entry")).toBeVisible();
    expect((await b.request.get(photo!)).status()).toBe(200);
    expect((await b.request.get(photo! + "?w=640")).status()).toBe(200);
    const live = await b.request.get("/one-day-trips/" + dep);
    expect(live.status()).toBe(200);
    expect(await live.text()).toContain("Local publication test");
    await page.getByRole("button", { name: "Archive" }).click();
    await expect(page.getByText("Saved as archive")).toBeVisible();
  } finally {
    db.prepare(
      "UPDATE content SET live=NULL,state='archive' WHERE id=? AND json_extract(draft,'$.title')='Local publication test'",
    ).run("package-" + dep);
    db.prepare("UPDATE departures SET active=0 WHERE id=?").run(dep);
    db.close();
    await buyer.close();
    await other.close();
  }
});
