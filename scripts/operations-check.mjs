// Run inside a separate disposable desk-test checkout, never against a production tenant.
import { chromium, expect } from "@playwright/test";
import { DatabaseSync } from "node:sqlite";
import { TOTP } from "otpauth";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
const baseURL = process.argv[2];
assert.match(baseURL, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(path.basename(process.cwd()), "desk-test");
assert(!existsSync(".git"));
const vars = readFileSync(".dev.vars", "utf8");
assert.match(vars, /DEV_INBOX=1/);
const root =
  process.argv[3] === "roles" ? ".roles/v3/d1/" : ".wrangler/state/v3/d1/";
const db = new DatabaseSync(
  root +
    readdirSync(root, { recursive: true }).find(
      (f) => f.endsWith(".sqlite") && !f.includes("metadata"),
    ),
);
const secret = (k) => vars.match(new RegExp("^" + k + "=(.+)$", "m"))[1].trim();
const email = (id) => (id === "local" ? "owner" : id) + "@example.invalid";
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
const session = async (id, staff = false) => {
  const p = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(staff ? "/admin" : "/account");
  await p.locator("[name=email]").fill(email(id));
  await p.getByText("Send sign-in code").click();
  await p.locator("[name=code]").waitFor();
  const mail = db
    .prepare(
      "SELECT body FROM local_mail WHERE email=? ORDER BY rowid DESC LIMIT 1",
    )
    .get(email(id));
  await p.locator("[name=code]").fill(mail.body.match(/\d{6}/)[0]);
  if (staff) {
    const last = db
      .prepare("SELECT last_step FROM users WHERE id=?")
      .get(id).last_step;
    if (last === Math.floor(Date.now() / 30000) || Date.now() % 30000 > 26000)
      await p.waitForTimeout(31000 - (Date.now() % 30000));
    await p
      .locator("[name=mfa]")
      .fill(new TOTP({ secret: secret("MFA_" + id.toUpperCase()) }).generate());
  }
  await p.getByText("Verify and sign in").click();
  await expect(p.locator("main h2").first()).toHaveText(
    staff ? "Safari operations" : "My journeys",
    { timeout: 15000 },
  );
  return p;
};
async function posted(p, selector) {
  await p.locator(selector).click();
  await expect(p.locator(".portal [role=status]").first()).toBeVisible({
    timeout: 15000,
  });
}
const size = async (p) => {
  await p.evaluate(() => document.fonts.ready);
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    "overflow " + p.url(),
  );
};
try {
  for (const id of [
    "ops",
    "fin",
    "help",
    "content",
    "expired",
    "client",
    "other",
  ])
    db.prepare("INSERT OR IGNORE INTO users(id,email,code) VALUES(?,?,?)").run(
      id,
      email(id),
      id,
    );
  const admin = await session("local", true);
  const invite = async (id, role) => {
    await admin.goto("/admin?tab=team");
    await admin.locator("[name=inviteEmail]").fill(email(id));
    await admin.locator("[name=duty]").selectOption(role);
    await posted(admin, "[value=invite]");
    assert.equal(
      db.prepare("SELECT duty FROM staff_grants WHERE uid=?").get(id).duty,
      role,
    );
  };
  await invite("expired", "finance");
  db.exec(
    "DELETE FROM staff_grants WHERE uid='expired';INSERT INTO staff_grants VALUES('expired','finance','local',unixepoch()-1,NULL)",
  );
  const expired = await session("expired");
  await expired.goto("/account?tab=profile");
  await expect(expired.locator("[value=accept]")).toHaveCount(0);
  const elevate = async (id, role) => {
    await invite(id, role);
    const traveller = await session(id);
    await traveller.goto("/account?tab=profile");
    await traveller.locator("[value=accept]").click();
    await traveller.waitForURL("**/admin");
    assert.equal(
      (await traveller.request.get("/account/export")).status(),
      401,
    );
    await traveller.close();
    return session(id, true);
  };
  const ops = await elevate("ops", "operations"),
    fin = await elevate("fin", "finance"),
    support = await elevate("help", "support"),
    editor = await elevate("content", "editor");
  console.log(
    "Verified role acceptance with session invalidation, MFA and expired invitation",
  );
  const client = await session("client"),
    other = await session("other");
  const tagged = await other.request.post("/api/request", {
    headers: { Origin: baseURL },
    data: {
      name: "Local enquiry",
      contact: email("other"),
      trip: "Maasai Mara Safari",
      submission: crypto.randomUUID(),
      adults: 2,
      children: 0,
      party: "Family",
      month: "Flexible",
      preference: "Email",
      consent: true,
      attribution: {
        utm_source: "Local",
        utm_campaign: "April",
        region: "Test Region",
      },
    },
  });
  assert.equal(tagged.status(), 200);
  const lead = (await tagged.json()).reference;
  assert.equal(
    db.prepare("SELECT campaign FROM channel_tags WHERE ref=?").get(lead)
      .campaign,
    "April",
  );
  await admin.goto(
    "/admin?tab=reports&source=Local&campaign=April&region=Test+Region",
  );
  await expect(admin.locator(".desk-stats strong").first()).toHaveText("1");
  await admin.goto("/admin?tab=requests&q=" + encodeURIComponent(lead));
  await admin.locator(".ticket > summary").click();
  await admin.locator("[name=consultant]").selectOption("local");
  await admin.getByText("Assign consultant", { exact: true }).click();
  await expect
    .poll(
      () =>
        db
          .prepare("SELECT consultant FROM enquiries WHERE reference=?")
          .get(lead).consultant,
    )
    .toBe("local");
  db.prepare("UPDATE enquiries SET status='quoted' WHERE reference=?").run(
    lead,
  );
  db.prepare(
    `INSERT INTO quotes(id,ref,items,total,expires) VALUES('short-lived',?,'[{"label":"Test","amount":200}]',200,unixepoch()+15)`,
  ).run(lead);
  db.prepare(
    "INSERT INTO quote_terms(quote_id,author,document) VALUES('short-lived','local',?)",
  ).run(
    JSON.stringify({
      scope: {},
      adults: 2,
      children: 0,
      trip: "Local safari",
      deposit: 0,
      start: "2099-01-02",
      finish: "2099-01-03",
    }),
  );
  db.prepare("INSERT INTO quote_readers VALUES('short-lived',?)").run(
    email("client"),
  );
  const sharedURL = "/account/quote/short-lived";
  assert.equal((await client.request.get(sharedURL)).status(), 200);
  const start = db
    .prepare("SELECT date('now','+3 hours','+3 days') day")
    .get().day;
  const request = {
    name: "Fixture guest",
    trip: "Fixture safari",
    adults: 2,
    children: 0,
    contact: email("client"),
    date: start,
    source: "Safari enquiry",
    party: "Family",
  };
  db.prepare(
    "INSERT INTO enquiries(reference,ip_hash,request,uid,status,consultant,staff_note) VALUES('RF-OPS','loopback',?,'client','quoted','local','PRIVATE RESERVATIONS')",
  ).run(JSON.stringify(request));
  db.exec(`INSERT INTO quotes(id,ref,items,total,expires) VALUES('opsquote','RF-OPS','[{"label":"Camp","amount":205000}]',205000,unixepoch()+3600);
 INSERT INTO quote_approvals(quote_id,customer) VALUES('opsquote','client');
 UPDATE enquiries SET status='confirmed',supplier_reference='SUPPLIER-PRIVATE',confirmed_quote='opsquote',travel_end=date('now','+3 hours','+6 days') WHERE reference='RF-OPS';`);
  for (const p of [client, other, ops, support, editor, expired])
    assert.equal((await p.request.get("/admin/export")).status(), 403);
  for (const p of [ops, fin, support, editor]) {
    await p.goto("/admin?tab=requests");
    await expect(p.locator(".ticket")).toHaveCount(0);
    assert.ok(!(await p.content()).includes("PRIVATE RESERVATIONS"));
    await p.goto("/admin?tab=team");
    await expect(p.locator("[name=inviteEmail]")).toHaveCount(0);
  }
  await ops.goto("/admin?tab=operations&day=" + start);
  await ops.locator("main details summary").first().click();
  for (const [name, v] of Object.entries({
    pickup: "08:30 EAT · Test reception",
    driver: "Driver X",
    guide: "Guide Y",
    languages: "French",
    vehicle: "V11",
    stay: "Test camp",
    brief: "Check pickup",
    seats: "3",
  }))
    await ops.locator("main [name=" + name + "]").fill(v);
  await ops.locator("[name=verified]").check();
  await posted(ops, "[value=assign]");
  assert.equal(
    db.prepare("SELECT guide FROM dispatch WHERE ref='RF-OPS'").get().guide,
    "Guide Y",
  );
  await ops.goto("/admin?tab=operations");
  await ops.locator("main details summary").first().click();
  await size(ops);
  await ops.locator("[name=detail]").fill("PRIVATE INCIDENT");
  await posted(ops, "[value=note]");
  await fin.goto("/admin?tab=finance");
  await fin.locator("main details summary").first().click();
  await fin.locator("[name=amount]").fill("10.25");
  await fin.locator("[name=verified]").check();
  await posted(fin, "form:has([name=costType]) button");
  const file = await fin.request.get("/admin/export");
  assert.equal(file.status(), 200);
  const csv = await file.text();
  assert.match(csv, /1025/);
  assert.doesNotMatch(csv, /PRIVATE|example.invalid|Fixture guest/);
  assert.equal(
    (await other.request.get("/account/brief/RF-OPS")).status(),
    404,
  );
  const brief = await client.request.get("/account/brief/RF-OPS");
  assert.equal(brief.status(), 200);
  assert.match(await brief.text(), /Guide Y/);
  for (const text of [
    await brief.text(),
    await (await client.request.get("/account/export")).text(),
  ])
    assert.doesNotMatch(text, /PRIVATE|SUPPLIER|1025/);
  console.log(
    "Manifest and staff allocation, private cost capture, protected CSV and briefing isolation passed",
  );
  await client.goto("/account?tab=profile");
  await client.locator("[name=display]").fill("Test name");
  await client.locator("[name=zone]").fill("Europe/Paris");
  await client.locator("[name=reminders]").check();
  await client.locator("[name=updates]").uncheck();
  await posted(client, "[value=preferences]");
  await client.goto("/account?tab=profile");
  await expect(client.locator("[name=display]")).toHaveValue("Test name");
  await client.locator("[name=review]").check();
  await posted(client, "[value=privacy]");
  await admin.goto("/admin?tab=team");
  await admin.locator("[name=outcome]").fill("Synthetic retention review");
  await posted(admin, "button[value=review]");
  await client.goto("/account?tab=profile");
  await expect(client.getByText(/Synthetic retention review/)).toBeVisible();
  const ticket = async () => {
    await client.goto("/account?filter=confirmed");
    await client.locator(".ticket > summary").click();
  };
  await ticket();
  await size(client);
  await expect(client.locator(".steps")).toContainText(
    "Travel briefing updated",
  );
  await client.locator("[name=check]").first().check();
  await posted(client, ".checklist button");
  await ticket();
  await expect(client.locator("[name=check]").first()).toBeChecked();
  await client.locator("[name=category]").selectOption("complaint");
  await client.locator("[name=body]").fill("Test complaint");
  await posted(client, "form:has(textarea[name=body]) button");
  await support.goto("/admin?tab=support");
  await expect(support.getByText("Test complaint")).toHaveCount(0);
  await posted(support, "[value=take]");
  await support.goto("/admin?tab=support");
  await expect(support.getByText("Test complaint")).toBeVisible();
  await support.locator("[name=reply]").fill("Resolved locally");
  await support.locator("[name=resolve]").check();
  await posted(support, "[value=reply]");
  await ticket();
  await expect(client.locator(".ticket")).toContainText("Resolved locally");
  assert.doesNotMatch(
    await client.content(),
    /PRIVATE INCIDENT|PRIVATE RESERVATIONS|SUPPLIER-PRIVATE/,
  );
  console.log(
    "Profile, privacy review, checklist persistence, complaint ownership and reply passed",
  );
  await admin.goto("/admin?tab=reports&trip=Fixture");
  await expect(admin.locator(".desk-stats")).toContainText("Bookings");
  await size(admin);
  await admin.goto("/admin?tab=team");
  await posted(admin, "form.desk-row:has(input[value=fin]) button");
  assert.equal((await fin.request.get("/admin/export")).status(), 403);
  assert.equal((await fin.request.get("/account/export")).status(), 401);
  const task = () =>
    admin.request.post("/api/jobs", {
      headers: { authorization: "Bearer " + secret("JOB_SECRET") },
    });
  assert.equal((await admin.request.post("/api/jobs")).status(), 403);
  db.exec(
    "INSERT INTO settings(name,value) VALUES('email','on') ON CONFLICT(name) DO UPDATE SET value='on'",
  );
  for (let i = 0; i < 2; i++) assert.equal((await task()).status(), 200);
  assert.equal(
    db
      .prepare(
        "SELECT count(*) n FROM jobs WHERE reminder_ref='RF-OPS' AND state='sent'",
      )
      .get().n,
    1,
  );
  await editor.goto("/admin?tab=content");
  await editor.locator("[name=kind]").selectOption("faq");
  await editor.locator("[name=slug]").fill("scheduled-check");
  await editor.locator("[name=title]").fill("Local scheduled question");
  await editor.locator("textarea[name=body]").fill("Local test answer");
  await editor.getByText("Editorial review", { exact: true }).click();
  await editor.locator("[name=profile_checked]").fill("2026-01-01");
  await editor.locator("[name=evidence]").fill("HIDDEN EVIDENCE");
  await editor.locator("[name=attest]").check();
  await editor.locator("[name=publishAt]").fill("2099-05-01T12:30");
  await posted(editor, "button[value=schedule]");
  assert.equal(
    db.prepare("SELECT live FROM content WHERE id='faq-scheduled-check'").get()
      .live,
    null,
  );
  db.exec(
    "UPDATE publication_queue SET due=unixepoch()-1 WHERE id='faq-scheduled-check'",
  );
  assert.equal((await (await task()).json()).published, 1);
  assert.equal((await (await task()).json()).published, 0);
  const published = db
    .prepare("SELECT live FROM content WHERE id='faq-scheduled-check'")
    .get().live;
  assert.match(published, /Local test answer/);
  assert.doesNotMatch(published, /HIDDEN EVIDENCE/);
  console.log("Validated publication window and evidence exclusion");
  await expect
    .poll(async () => (await client.request.get(sharedURL)).status(), {
      timeout: 20000,
    })
    .toBe(404);
  assert.equal((await other.request.get(sharedURL)).status(), 200);
  console.log(
    "Expiring companion access closes while owner history remains accessible",
  );
  // One dual-role account plus two distinct identities, on a local Worker only.
  db.exec(`UPDATE traveller_profiles SET updates=1 WHERE uid='client';
    UPDATE enquiries SET consent=CURRENT_TIMESTAMP, language='fr' WHERE reference='RF-OPS';
    INSERT INTO enquiries(reference,ip_hash,request,uid,consultant,consent) VALUES('RF-SELF','loopback','{"source":"General enquiry","name":"Local owner","contact":"owner@example.invalid"}','local','local',CURRENT_TIMESTAMP);`);
  const thread = async (p, ref, team) => {
    await p.goto(team ? "/admin?tab=requests&q=" + ref : "/account");
    const card = p.locator(".ticket").filter({ hasText: ref });
    await card.locator(":scope > summary").click();
    return card;
  };
  const reply = async (p, ref, team, text) => {
    const card = await thread(p, ref, team);
    await card.locator("textarea[name=body]").fill(text);
    await card
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    await expect(p.getByText("Message saved", { exact: true })).toBeVisible({
      timeout: 20000,
    });
  };
  const checkChat = async (p, team) => {
    const c = await thread(p, "RF-SELF", team);
    await expect(
      c.getByText("PRIVATE from reservations", { exact: false }).locator("b"),
    ).toHaveText("Raffs");
    await expect(
      c.getByText("PRIVATE from owner", { exact: false }).locator("b"),
    ).toHaveText("Traveller");
  };
  const sent = () =>
    db
      .prepare(
        "SELECT j.recipient,j.state,l.body FROM jobs j LEFT JOIN local_mail l ON l.id=j.id WHERE j.reply_id IS NOT NULL ORDER BY j.rowid",
      )
      .all();
  await reply(admin, "RF-SELF", true, "PRIVATE from reservations");
  await reply(admin, "RF-SELF", false, "PRIVATE from owner");
  await checkChat(admin, true);
  await checkChat(admin, false);
  assert.equal(sent().length, 0);
  console.log(
    "Dual-role sender labels persisted in both portals. No self mail.",
  );
  await reply(client, "RF-OPS", false, "PRIVATE test client message");
  await reply(admin, "RF-OPS", true, "PRIVATE test consultant message");
  const mails = sent();
  assert.deepEqual(
    mails.map((m) => [m.recipient, m.state]),
    [
      [email("local"), "sent"],
      [email("client"), "sent"],
    ],
  );
  assert.match(mails[0].body, /admin\?tab=requests&q=RF-OPS/);
  assert.match(mails[1].body, /Raffs a répondu/);
  assert.match(mails[1].body, /\/account/);
  assert.doesNotMatch(JSON.stringify(mails), /PRIVATE|SUPPLIER|Fixture guest/);
  const customerCard = await thread(client, "RF-OPS", false);
  await expect(customerCard).toContainText(
    "Raffs · PRIVATE test consultant message",
  );
  await expect(customerCard).toContainText(
    "Traveller · PRIVATE test client message",
  );
  await other.goto("/account");
  await expect(other.locator("main")).not.toContainText("PRIVATE test");
  db.exec(`INSERT INTO messages(ref,author,sender,body) VALUES('RF-OPS','local','staff','PRIVATE deferred');
    UPDATE traveller_profiles SET updates=0 WHERE uid='client';`);
  await reply(admin, "RF-OPS", true, "PRIVATE opted out");
  for (let i = 0; i < 2; i++) assert.equal((await task()).status(), 200);
  assert.deepEqual(
    sent().map((m) => m.state),
    ["sent", "sent", "suppressed"],
  );
  assert.equal(sent()[2].body, null);
  console.log(
    "Distinct staff and customer notices delivered once, restricted content excluded, opt-out and retry checks passed.",
  );

  assert.deepEqual(errors, []);
  console.log(
    "Report, immediate staff revocation and one local reminder after two job runs passed",
  );
} finally {
  db.close();
  await browser.close();
}
