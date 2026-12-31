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
  await page.goto("/packages");
  await page
    .locator(".journey")
    .first()
    .getByText("Save trip", { exact: true })
    .click();
  await expect(page.locator(".journey").first()).toContainText(
    "Saved on this device",
  );
  await login(page, "traveller@example.invalid");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("raffsGuestTrips")))
    .toBe("[]");
  await page.goto("/account?tab=saved");
  await expect(
    page.locator('main a[href="/packages/maasai-mara-safari"]'),
  ).toBeVisible();
  await page.goto("/packages");
  await expect(
    page.locator(".journey").first().getByText("Saved", { exact: true }),
  ).toBeVisible();
  await page
    .locator(".journey")
    .first()
    .getByText("Saved", { exact: true })
    .click();
  await expect(
    page.locator(".journey").first().getByText("Save trip", { exact: true }),
  ).toBeVisible();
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
    const schedule =
      "/packages?availability=Scheduled&date=" +
      day +
      "&destination=Maasai+Mara";
    await buyer.goto(schedule + "&budget=99&basis=Per+person");
    await expect(buyer.locator(".journey")).toHaveCount(0);
    await buyer.goto(schedule + "&budget=100&basis=Per+person");
    await expect(buyer.locator(".journey")).toHaveCount(1);
    await buyer.locator(".journey .card").click();
    await buyer.locator(".quote-action").click();
    await expect(buyer.locator("[name=departure]")).toHaveValue(dep);
    await expect(buyer.locator("[name=date]")).toHaveValue(day);
    await buyer.goto(schedule + "&adults=2");
    await expect(buyer.locator(".journey")).toHaveCount(0);
    const ids = [crypto.randomUUID(), crypto.randomUUID()];
    const submit = (p: Page, reviewedPrice = 10000) =>
      p.request.post("/api/request", {
        headers: { Origin: baseURL! },
        data: {
          name: "Local family",
          contact: "local@example.invalid",
          trip,
          departure: dep,
          submission: ids[p === buyer ? 0 : 1],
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
    expect(await (await submit(a)).json()).toMatchObject({
      reference: ref,
      held: true,
      status: "held",
      holdStatus: "held",
      repeated: true,
    });
    const last = Number(
      db.prepare("SELECT last_step FROM users WHERE id='local'").get()
        ?.last_step,
    );
    if (last === Math.floor(Date.now() / 30000) || Date.now() % 30000 > 25000)
      await page.waitForTimeout(31000 - (Date.now() % 30000));
    await login(page, "owner@example.invalid", true);
    await page.goto("/admin?tab=requests&q=" + ref);
    await page.locator(".ticket summary").click();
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
    db.prepare("UPDATE holds SET expires=unixepoch()-5 WHERE ref=?").run(ref);
    db.prepare("UPDATE departures SET active=0 WHERE id=?").run(dep);
    expect(await (await submit(a)).json()).toMatchObject({
      reference: ref,
      status: "expired",
      held: false,
      holdStatus: "expired",
      expires: null,
    });
    expect(
      db.prepare("SELECT count(*) AS n FROM holds WHERE departure=?").get(dep)
        ?.n,
    ).toBe(1);
    await page.goto("/admin?tab=media");
    await page.locator("[name=photo]").setInputFiles("public/hero.webp");
    await page.locator("[name=alt]").fill("Local photo " + dep);
    await page.getByText("Upload photo").click();
    await expect(page.getByText("Photo saved")).toBeVisible({ timeout: 15000 });
    await page.goto("/admin?tab=content");
    await page.locator("[name=slug]").fill(dep);
    await page.locator("[name=title]").fill("Local publication test");
    await page
      .locator("details")
      .filter({ hasText: "Trip information" })
      .locator("summary")
      .first()
      .click();
    await page.locator("[name=access][value='Step-free access']").check();
    await page.locator("[name=style][value=Private]").check();
    await page.locator("[name=pickup]").fill("Test station");
    await page.locator("[name=body]").fill("Local test only");
    await page
      .locator("[name=media]")
      .selectOption({ label: "Local photo " + dep });
    await page.getByText("Save draft").click();
    await expect(page.getByText("Private draft preview")).toBeVisible();
    const photo = await page.locator("article img").getAttribute("src");
    expect((await b.request.get(photo!)).status()).toBe(404);
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByText(/supply evidence/)).toBeVisible();
    await page.getByText("Editorial review", { exact: true }).click();
    await page.locator("[name=profile_checked]").fill("2026-01-01");
    await page.locator("[name=profile_credit]").fill("Local synthetic test");
    await page.locator("[name=profile_summary]").fill("Local overview");
    await page.getByText("Price conditions", { exact: true }).click();
    for (const key of ["fees", "occupancy", "policy"])
      await page
        .locator("[name=profile_" + key + "]")
        .fill("Local test " + key);
    await page.locator("[name=profile_validUntil]").fill("2090-01-01");
    await page
      .getByText("Day details, seasonal rates and FAQ", { exact: true })
      .click();
    await page
      .locator("[name=profile_rates]")
      .fill("Test season|2080-01-01|2080-06-01|KES|120|person|Adults");
    await page
      .locator("[name=profile_daily]")
      .fill("Test route|Two hours|Test activity");
    await page
      .locator("[name=profile_faq]")
      .fill("Local question?|Test answer");
    await page.locator("[name=evidence]").fill("Private test reference");
    await page.locator("[name=attest]").check();
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByText("View published entry")).toBeVisible();
    expect((await b.request.get(photo!)).status()).toBe(200);
    expect((await b.request.get(photo! + "?w=640")).status()).toBe(200);
    const live = await b.request.get("/one-day-trips/" + dep);
    expect(live.status()).toBe(200);
    const rendered = await live.text();
    expect(rendered).toContain("Local publication test");
    expect(rendered).not.toContain("Private test reference");
    await b.goto("/one-day-trips/" + dep);
    await expect(b.locator(".day-list")).toContainText("Test activity");
    await expect(b.locator(".itinerary")).toContainText("Local question?");
    await b.locator(".subtotal input").fill("3");
    await expect(b.locator(".subtotal output")).toContainText("360.00");
    await b.goto(
      "/packages?access=Step-free+access&style=Private&pickup=Test+station",
    );
    await expect(b.locator(".journey")).toHaveCount(1);
    await expect(b.locator(".journey")).toContainText("Local publication test");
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

test("guest enquiry, staff assignment, verified claim and private follow-up", async ({
  request,
  page,
  browser,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(300000);
  const email = "enquiry-" + crypto.randomUUID() + "@example.invalid";
  const staff = await browser.newPage({ baseURL });
  const outsider = await browser.newPage({ baseURL });
  try {
    await page.goto(
      "/packages?destination=Amboseli&month=June&party=Family&budget=250000",
    );
    await page.locator(".card").first().click();
    await page.locator('main a[href^="/book"]').first().click();
    await expect(page.locator("[name=trip]")).toHaveValue("Amboseli Safari");
    await expect(page.locator("[name=month]")).toHaveValue("June");
    await expect(page.locator("[name=party]")).toHaveValue("Family");
    await expect(page.locator("[name=budget]")).toHaveValue("250000");
    await page.locator("[name=date]").fill("2090-06-03");
    await page.locator("[name=endDate]").fill("2090-06-07");
    await page.locator("[name=accommodation]").selectOption("Tented camp");
    await page.locator("[name=notes]").fill("Window seat requested");
    await expect(page.locator("[name=notes]")).toHaveValue(
      "Window seat requested",
    );
    await page.locator("[name=pickup]").fill("Sample pickup location");
    await page.locator("[name=style]").selectOption("Private");
    await page.locator("[name=name]").fill("Test guest");
    await page.locator("[name=contact]").fill(email);
    const submit = async (general = false) => {
      await page.locator(".request button.btn").click();
      if (!general)
        await expect(page.locator(".request")).toContainText(
          "Window seat requested",
        );
      await page.locator(".request input[type=checkbox]").check();
      await page.locator(".request button.btn").click();
      await expect(page.locator("main [role=status]")).toContainText(
        general ? "review your message" : "not a confirmed booking",
      );
      return (await page.locator("main [role=status] b").innerText()).trim();
    };
    const submitted = page.waitForRequest(
      (r) => r.url().endsWith("/api/request") && r.method() === "POST",
    );
    const ref = await submit();
    const original = (await submitted).postDataJSON();
    const retry = async () =>
      (
        await request.post("/api/request", {
          headers: { Origin: baseURL! },
          data: original,
        })
      ).json();
    expect(ref).toMatch(/^RF-/);
    await page.goto("/contact");
    await expect(page.locator("[name=adults]")).toHaveCount(0);
    await page.locator("[name=name]").fill("Test caller");
    await page.locator("[name=contact]").fill("+44 (7700) 900-000");
    await page.locator("[name=preference]").selectOption("Phone");
    await page.locator("[name=callback]").fill("Afternoon EAT");
    await page.locator("[name=notes]").fill("Test callback request");
    const contact = await submit(true);
    expect(contact).not.toBe(ref);
    await login(outsider, "other-claim@example.invalid");
    const claim = async (p: Page) => {
      await p.locator('input[placeholder^="RF-"]').fill(ref);
      await p.locator("button[value=claim]").click();
    };
    await claim(outsider);
    await expect(outsider.getByText(/No unlinked request/)).toBeVisible();
    await expect(outsider.locator(".ticket")).toHaveCount(0);
    await login(page, email);
    await claim(page);
    await expect(page.locator(".ticket summary")).toContainText(ref);
    const root = ".wrangler/state/v3/d1/";
    const db = new DatabaseSync(
      root +
        readdirSync(root, { recursive: true }).find(
          (f) => f.endsWith(".sqlite") && !f.includes("metadata"),
        )!,
      { readOnly: true },
    );
    const last = Number(
      db.prepare("SELECT last_step FROM users WHERE id='local'").get()
        ?.last_step,
    );
    db.close();
    if (last === Math.floor(Date.now() / 30000) || Date.now() % 30000 > 25000)
      await staff.waitForTimeout(31000 - (Date.now() % 30000));
    await login(staff, "owner@example.invalid", true);
    const open = async (value: string) => {
      await staff.goto("/admin?tab=requests&q=" + value);
      await expect(staff.locator(".ticket")).toHaveCount(1);
      await staff.locator(".ticket > summary").click();
    };
    await open(contact);
    await expect(staff.locator(".ticket")).toContainText(
      "Test callback request",
    );
    await expect(staff.locator(".ticket")).toContainText("Afternoon EAT");
    await expect(staff.locator("button[value=confirmed]")).toHaveCount(0);
    await staff.locator("button[value=resolved]").click();
    await expect(staff.locator(".ticket .pill")).toHaveText("Enquiry resolved");
    await open(ref);
    await expect(staff.locator(".ticket")).toContainText(
      "Sample pickup location",
    );
    for (const detail of [
      "Tented camp",
      "2090-06-07",
      "Window seat requested",
      "250000",
      "KES",
    ])
      await expect(staff.locator(".ticket")).toContainText(detail);
    await staff.locator("button[value=take]").click();
    await expect(staff.getByText("Assigned to you")).toBeVisible();
    await open(ref);
    await expect(staff.locator(".ticket")).toContainText(
      "owner@example.invalid",
    );
    await staff.locator("[name=memo]").fill("Internal only note");
    await staff.locator("button[value=followup]").click();
    await expect(staff.getByText("Follow-up saved")).toBeVisible();
    await open(ref);
    await staff.locator("button[value=reviewing]").click();
    await expect(staff.locator(".ticket .pill")).toHaveText("Under review");
    await open(ref);
    await staff
      .locator("textarea[name=body]")
      .fill("Please confirm your preferred pickup.");
    await staff.getByText("Send message", { exact: true }).click();
    await expect(staff.getByText("Message saved")).toBeVisible();
    await page.reload();
    await page.locator(".ticket > summary").click();
    await expect(page.locator(".ticket .pill")).toHaveText("Under review");
    await expect(page.locator(".ticket")).toContainText(
      "Please confirm your preferred pickup.",
    );
    expect(await page.content()).not.toContain("Internal only note");
    expect(
      await (await page.request.get("/account/export")).text(),
    ).not.toContain("Internal only note");
    await open(ref);
    await staff
      .locator("[name=items]")
      .fill("Test safari | 145000.25\nPark fees | 4999.75");
    for (const [key, value] of Object.entries({
      route: "Local itinerary",
      stay: "Test lodging",
      ride: "Test pickup",
      fees: "Park fees included",
      extras: "No extras",
      basis: "Two resident adults",
      policy: "Test policy v1",
      deposit: "50000.25",
      depositBy: "2090-01-01",
      balanceBy: "2090-05-01",
    }))
      await staff.locator(".quote-editor [name=" + key + "]").fill(value);
    await staff.locator("button[value=draft]").click();
    await expect(staff.locator("[role=status]")).toContainText(
      "Private draft saved",
    );
    await page.reload();
    expect(await page.content()).not.toContain("Test policy v1");
    await open(ref);
    await expect(staff.locator("[name=policy]")).toHaveValue("Test policy v1");
    await staff.locator("button[value=quote]").click();
    await expect(staff.locator(".ticket .pill")).toHaveText("Quote prepared");
    await open(ref);
    await expect(staff.locator("[value=confirmed]")).toHaveCount(0);
    await page.reload();
    const reopen = async () => {
      await page.goto("/account");
      await page.locator(".ticket > summary").first().click();
    };
    await reopen();
    await expect(page.locator(".statement")).toContainText("99,999.75");
    const print = await page
      .locator('a[href^="/account/quote/"]')
      .first()
      .getAttribute("href");
    expect((await outsider.request.get(print!)).status()).toBe(404);
    await page.getByText("Share this version", { exact: true }).click();
    await page.locator("[name=reader]").fill("other-claim@example.invalid");
    await page.locator("[value=share]").click();
    await expect(page.getByText("Quote access updated")).toBeVisible();
    await outsider.goto(print!);
    await expect(outsider.locator(".statement")).toContainText(
      "Test policy v1",
    );
    expect(await outsider.content()).not.toMatch(
      /Internal only note|Window seat requested|Sample pickup location/,
    );
    await expect(outsider.locator("[name=approval]")).toHaveCount(0);
    await outsider.emulateMedia({ media: "print" });
    await expect(outsider.locator(".statement")).toBeVisible();
    expect((await outsider.pdf()).length).toBeGreaterThan(5000);
    await reopen();
    await page.locator("[value=revoke]").click();
    await expect(page.getByText("Quote access updated")).toBeVisible();
    expect((await outsider.request.get(print!)).status()).toBe(404);
    await reopen();
    await page.locator("[name=reason]").fill("Please change policy");
    await page.locator("[value=decline]").click();
    await expect(page.locator("[role=status]")).toContainText("Quote declined");
    await open(ref);
    await expect(staff.locator(".quote-panel")).toContainText(
      "Please change policy",
    );
    await staff.locator("[name=policy]").fill("Test policy v2");
    await staff.locator("button[value=quote]").click();
    await expect(staff.locator("[role=status]")).toContainText(
      "Request updated",
    );
    await reopen();
    await expect(page.locator(".statement").first()).toContainText(
      "Test policy v2",
    );
    await expect(page.locator("[name=approval]")).toHaveCount(1);
    await page.locator("[name=approval]").check();
    await page.locator("button[value=approve]").click();
    await expect(page.getByText(/Awaiting availability checks/)).toBeVisible();
    await open(ref);
    await expect(staff.locator("[value=confirmed]")).toHaveCount(0);
    await staff.locator("[value=checking]").click();
    await expect(staff.locator("[role=status]")).toContainText(
      "Request updated",
    );
    await open(ref);
    await staff
      .locator("[name=supplier_reference]")
      .fill("PRIVATE-SUPPLIER-42");
    await staff.locator("[name=travel_end]").fill("2090-06-07");
    await staff.locator("[name=verified]").check();
    await staff.locator("button[value=confirmed]").click();
    await expect(staff.locator(".ticket .pill")).toHaveText(
      "Reservation confirmed",
    );
    await open(ref);
    await expect(staff.locator("button[value=completed]")).toHaveCount(0);
    await page.reload();
    await expect(page.locator(".ticket .pill")).toHaveText(
      "Reservation confirmed",
    );
    expect(await retry()).toMatchObject({
      reference: ref,
      repeated: true,
      status: "confirmed",
      held: false,
    });
    for (const content of [
      await page.content(),
      await (await page.request.get("/account/export")).text(),
    ])
      expect(content).not.toMatch(/PRIVATE-SUPPLIER-42|Internal only note/);
    await staff.locator("button[value=invoice]").click();
    await expect(staff.getByText("Request updated")).toBeVisible();
    await page.reload();
    const link = await page
      .locator('a[href^="/files/"]')
      .first()
      .getAttribute("href");
    const invoice = await page.request.get(link!);
    expect(invoice.status()).toBe(200);
    expect(await invoice.text()).not.toMatch(
      /PRIVATE-SUPPLIER-42|Internal only note/,
    );
    await open(ref);
    await reopen();
    await page.locator("[name=category]").selectOption("change");
    await page.locator("textarea[name=body]").fill("Please reschedule");
    await page.getByText("Send message", { exact: true }).click();
    await expect(page.getByText("Message saved")).toBeVisible();
    await open(ref);
    await staff.locator("[value=closeCase]").click();
    await expect(
      staff.getByText("Reply before closing this case."),
    ).toBeVisible();
    await open(ref);
    await staff.locator("textarea[name=body]").fill("Discussing new dates");
    await staff.getByText("Send message", { exact: true }).click();
    await expect(staff.getByText("Message saved")).toBeVisible();
    await open(ref);
    await staff.locator("[value=closeCase]").click();
    await expect(staff.locator("[role=status]")).toContainText(
      "Request updated",
    );
    await open(ref);
    await staff
      .locator("summary")
      .filter({ hasText: "Cancel request" })
      .click();
    await staff.locator("[name=lostReason]").fill("Synthetic cancellation");
    await staff.locator("button[value=cancelled]").click();
    await expect(staff.locator(".ticket .pill")).toHaveText("Cancelled");
    expect(await retry()).toMatchObject({
      reference: ref,
      repeated: true,
      status: "cancelled",
      held: false,
    });
  } finally {
    await staff.close();
    await outsider.close();
  }
});

test("staff email code alone cannot grant access and logout invalidates the session", async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "desktop");
  const email = "owner@example.invalid";
  await page.goto("/admin");
  await page.locator("[name=email]").fill(email);
  await page.getByText("Send sign-in code").click();
  await expect(page.locator("[name=code]")).toBeVisible();
  const root = ".wrangler/state/v3/d1/";
  const db = new DatabaseSync(
    root +
      readdirSync(root, { recursive: true }).find(
        (f) => f.endsWith(".sqlite") && !f.includes("metadata"),
      )!,
    { readOnly: true },
  );
  const message = db
    .prepare(
      "SELECT body FROM local_mail WHERE email=? ORDER BY rowid DESC LIMIT 1",
    )
    .get(email);
  db.close();
  await page
    .locator("[name=code]")
    .fill(String(message?.body).match(/\d{6}/)![0]);
  const totp = new TOTP({
    secret: readFileSync(".dev.vars", "utf8").match(/MFA_LOCAL=(\w+)/)![1],
  });
  const wrong = [0, 1, 2]
    .map((n) => String(n).padStart(6, "0"))
    .find((token) => totp.validate({ token, window: 1 }) === null)!;
  await page.locator("[name=mfa]").fill(wrong);
  await page.getByText("Verify and sign in").click();
  await expect(page.getByText("Invalid or expired code")).toBeVisible();
  await expect(page.getByText("Safari operations")).toHaveCount(0);
  expect((await page.request.get("/account/export")).status()).toBe(401);
  const guest = await browser.newPage({ baseURL });
  try {
    await login(guest, "signout@example.invalid");
    expect((await guest.request.get("/account/export")).status()).toBe(200);
    const cookies = await guest.context().cookies();
    await guest.getByRole("button", { name: "Sign out" }).click();
    await expect(guest).toHaveURL(baseURL! + "/");
    await guest.context().addCookies(cookies);
    expect((await guest.request.get("/account/export")).status()).toBe(401);
  } finally {
    await guest.close();
  }
});

test("completed guest consents, staff moderates and traveller withdraws a review", async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(160000);
  const email = "review-" + crypto.randomUUID() + "@example.invalid";
  await login(page, email);
  const root = ".wrangler/state/v3/d1/";
  const db = new DatabaseSync(
    root +
      readdirSync(root, { recursive: true }).find(
        (f) => f.endsWith(".sqlite") && !f.includes("metadata"),
      )!,
  );
  const ref = crypto.randomUUID();
  const staff = await browser.newPage({ baseURL });
  try {
    db.prepare(
      "INSERT INTO enquiries(reference,ip_hash,request,uid,status) SELECT ?,'test',?,id,'completed' FROM users WHERE email=?",
    ).run(
      ref,
      JSON.stringify({ trip: "Amboseli Safari", name: "Test" }),
      email,
    );
    await page.reload();
    await page.locator(".ticket summary").first().click();
    await page.getByText("Review your trip", { exact: true }).click();
    await page.locator("[name=alias]").fill("Local test only");
    await page
      .locator("[name=review]")
      .fill("Synthetic critical feedback for local checks");
    await page.locator("input[name=consent]").check();
    await page.getByText("Submit for review", { exact: true }).click();
    await expect(page.getByText("Review updated")).toBeVisible();
    const visible = async () =>
      (
        await (await page.request.get("/packages/amboseli-safari")).text()
      ).includes("Synthetic critical feedback");
    expect(await visible()).toBe(false);
    const last = Number(
      db.prepare("SELECT last_step FROM users WHERE id='local'").get()
        ?.last_step,
    );
    if (last === Math.floor(Date.now() / 30000) || Date.now() % 30000 > 24000)
      await staff.waitForTimeout(31000 - (Date.now() % 30000));
    await login(staff, "owner@example.invalid", true);
    await staff.goto("/admin?tab=content");
    await staff
      .locator("summary")
      .filter({ hasText: "Traveller reviews" })
      .click();
    await staff.locator("[name=reply]").fill("Synthetic reply");
    await staff.locator("[name=moderated]").check();
    await staff.getByText("Publish review", { exact: true }).click();
    await expect(staff.getByText("Review updated")).toBeVisible();
    expect(await visible()).toBe(true);
    await page.reload();
    await page.locator(".ticket summary").first().click();
    await page.getByText("Review your trip", { exact: true }).click();
    await page.getByText("Withdraw review", { exact: true }).click();
    await expect.poll(visible).toBe(false);
  } finally {
    db.prepare(
      "UPDATE traveller_reviews SET state='withdrawn' WHERE ref=? AND state!='withdrawn'",
    ).run(ref);
    db.close();
    await staff.close();
  }
});
