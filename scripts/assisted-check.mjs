// Requires a fresh local Worker launched with --persist-to .assisted
import { chromium, expect } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { TOTP } from "otpauth";
import { readFileSync, readdirSync } from "node:fs";
const baseURL = process.argv[2];
expect(baseURL).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
const root = ".assisted/v3/d1/";
const db = new DatabaseSync(
  root +
    readdirSync(root, { recursive: true }).find(
      (f) => f.endsWith(".sqlite") && !f.includes("metadata"),
    ),
  { readOnly: true },
);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const step = Number(
    db.prepare("SELECT last_step FROM users WHERE id='local'").get()?.last_step,
  );
  if (step === Math.floor(Date.now() / 30000) || Date.now() % 30000 > 24000)
    await page.waitForTimeout(31000 - (Date.now() % 30000));
  await page.goto("/admin");
  await page.locator("[name=email]").fill("owner@example.invalid");
  await page.getByText("Send sign-in code").click();
  await page.locator("[name=code]").waitFor();
  const mail = db
    .prepare(
      "SELECT body FROM local_mail WHERE email='owner@example.invalid' ORDER BY rowid DESC LIMIT 1",
    )
    .get();
  await page.locator("[name=code]").fill(mail.body.match(/\d{6}/)[0]);
  await page.locator("[name=mfa]").fill(
    new TOTP({
      secret: readFileSync(".dev.vars", "utf8").match(/MFA_LOCAL=(\w+)/)[1],
    }).generate(),
  );
  await page.getByText("Verify and sign in").click();
  await expect(page.locator("h2").first()).toHaveText("Safari operations");
  await page.goto("/admin?tab=dates");
  const trip = "Maasai Mara Safari",
    day =
      "2099-09-" +
      String(
        10 + Number(db.prepare("SELECT count(*) n FROM departures").get().n),
      );
  await page.locator("select[name=trip]").selectOption(trip);
  for (const [key, value] of Object.entries({
    day,
    start_time: "09:30",
    resource0: "2",
    resource1: "1",
    resource2: "3",
    capacity: "1",
    price: "100",
  }))
    await page
      .locator("form.panel [name=" + key + "]")
      .first()
      .fill(value);
  await page.getByText("Add departure", { exact: true }).click();
  await expect(page.getByText(/Schedule refreshed/)).toBeVisible();
  await page.goto("/admin?tab=requests");
  await page.getByText("Assisted enquiry", { exact: true }).click();
  await expect(page.locator(".request button.btn")).toBeEnabled();
  await page.locator("select[name=trip]").selectOption(trip);
  await page.locator("select[name=assisted]").selectOption("Office");
  await page.locator("[name=adults]").fill("1");
  await page
    .locator("[name=departure]")
    .selectOption(
      String(
        db
          .prepare("SELECT id FROM departures WHERE day=? AND trip=?")
          .get(day, trip).id,
      ),
    );
  await expect(page.locator("[name=departure]")).toContainText("09:30 EAT");
  await page.locator("[name=name]").fill("Local traveller");
  await page.locator("[name=contact]").fill("assisted@example.invalid");
  await page.locator("[name=duration]").fill("3");
  await page.locator("[name=dropoff]").fill("Local station");
  await page.locator("[name=interests]").fill("Bird watching");
  const submit = async (p) => {
    await p.locator(".request button.btn").click();
    await p.locator(".request input[type=checkbox]").check();
    await p.locator(".request button.btn").click();
    await expect(p.locator("main [role=status]")).toContainText("RF-");
    return (await p.locator("main [role=status] b").innerText()).trim();
  };
  const ref = await submit(page);
  const record = db
    .prepare(
      "SELECT uid,consultant,request,status FROM enquiries WHERE reference=?",
    )
    .get(ref);
  expect(record.uid).toBeNull();
  expect(record.consultant).toBe("local");
  expect(record.status).toBe("held");
  expect(JSON.parse(record.request)).toMatchObject({
    assisted: "Office",
    dropoff: "Local station",
    interests: "Bird watching",
    duration: "3",
  });
  await page.getByText("Open enquiry", { exact: true }).click();
  await page.locator(".ticket > summary").click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  const guest = await browser.newPage({
    baseURL,
    viewport: { width: 320, height: 780 },
  });
  await guest.goto("/book?assisted=1&trip=" + encodeURIComponent(trip));
  await expect(guest.locator("[name=assisted]")).toHaveCount(0);
  await expect(guest.locator("[name=waitlist]")).toHaveValue("");
  await expect(guest.locator(".request button.btn")).toBeEnabled();
  await guest.locator("[name=waitlist]").selectOption(day);
  await guest.locator("[name=name]").fill("Waiting guest");
  await guest.locator("[name=contact]").fill("waiting@example.invalid");
  const req = guest.waitForRequest((r) => r.url().endsWith("/api/request"));
  const waiting = await submit(guest);
  expect(
    db.prepare("SELECT ref FROM waiting_list WHERE ref=?").get(waiting).ref,
  ).toBe(waiting);
  expect(
    db
      .prepare("SELECT count(*) n FROM holds WHERE ref IN (?,?)")
      .get(ref, waiting).n,
  ).toBe(1);
  const spoof = await guest.request.post("/api/request", {
    headers: { Origin: baseURL },
    data: {
      ...(await req).postDataJSON(),
      assisted: "Office",
      submission: crypto.randomUUID(),
    },
  });
  expect(spoof.status()).toBe(403);
  await page.goto("/admin?tab=requests&status=waiting");
  await expect(
    page.locator(".ticket > summary").filter({ hasText: waiting }),
  ).toHaveCount(1);
  await page.goto("/admin?tab=requests&q=" + ref);
  await page.locator(".ticket > summary").click();
  for (const [key, value] of Object.entries({
    finish: day,
    route: "Local day trip",
    stay: "Lunch only",
    ride: "Local transport",
    fees: "Included",
    extras: "None",
    basis: "Single traveller",
    policy: "Test cancellation v1",
    deposit: "0",
    balanceBy: day,
  }))
    await page.locator(".quote-editor [name=" + key + "]").fill(value);
  await page.locator("button[value=quote]").click();
  await expect(page.locator("[role=status]")).toContainText("Request updated");
  for (const [lang, title] of [
    ["fr", "Devis"],
    ["sw", "Bei iliyopendekezwa"],
    ["en", "Quote"],
  ]) {
    await page
      .context()
      .addCookies([{ url: baseURL, name: "lang", value: lang }]);
    await page.goto("/admin?tab=requests&q=" + ref);
    await page.locator(".ticket > summary").click();
    await expect(page.locator(".statement h3").first()).toContainText(title);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
  }
  await page.locator("[name=reason]").fill("Supplier unavailable");
  await page.locator("button[value=withdraw]").click();
  await expect(page.locator("[role=status]")).toContainText("Request updated");
  expect(db.prepare("SELECT outcome FROM quote_closures").get().outcome).toBe(
    "withdrawn",
  );
  expect(errors).toEqual([]);
  console.log(
    "Assisted enquiry, assignment, resource allocation, EAT schedule, mobile layout, waitlist, staff filter and impersonation rejection passed.",
  );
} finally {
  db.close();
  await browser.close();
}
