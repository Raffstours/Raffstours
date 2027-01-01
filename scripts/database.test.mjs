import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";

function setup() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  for (const migration of readdirSync("migrations")
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    db.exec(readFileSync("migrations/" + migration, "utf8"));
  }
  db.exec(readFileSync("local.sql", "utf8"));
  db.exec(readFileSync("local.sql", "utf8"));
  db.exec(
    "INSERT INTO enquiries(reference,ip_hash,request) VALUES('A','local','{}'),('B','local','{}'); INSERT INTO departures(id,trip,day,capacity,price) VALUES('D','test','2099-01-01',1,100);",
  );
  return db;
}
test("a full departure refuses a second request until the hold expires", () => {
  const db = setup();
  db.exec("INSERT INTO holds VALUES('A','D',1,unixepoch()+60,'held')");
  const reserve = () =>
    db.exec("INSERT INTO holds VALUES('B','D',1,unixepoch()+60,'held')");
  assert.throws(reserve, /No seats/);
  db.exec("UPDATE holds SET expires=unixepoch()-1 WHERE ref='A'");
  reserve();
  assert.equal(
    db
      .prepare(
        "UPDATE holds SET state='confirmed' WHERE ref='A' AND expires>unixepoch()",
      )
      .run().changes,
    0,
  );
  db.close();
});
test("confirmation survives the timer and cancellation returns seats", () => {
  const db = setup();
  db.exec("INSERT INTO holds VALUES('A','D',1,unixepoch()-10,'confirmed')");
  const reserve = () =>
    db.exec("INSERT INTO holds VALUES('B','D',1,unixepoch()+60,'held')");
  assert.throws(reserve, /No seats/);
  db.exec("UPDATE holds SET state='released' WHERE ref='A'");
  reserve();
  db.close();
});
test("quote snapshots, referral identity and duplicate credits are protected", () => {
  const db = setup();
  db.exec(
    "INSERT INTO quotes(id,ref,items,total,expires) VALUES('Q','A','[]',100,unixepoch()+60)",
  );
  assert.throws(() => db.exec("UPDATE quotes SET total=5"), /Immutable quote/);
  assert.throws(
    () => db.exec("INSERT INTO referrals(uid,inviter) VALUES('local','local')"),
    /CHECK/,
  );
  db.exec("INSERT INTO points VALUES('id','local','event',1)");
  assert.throws(
    () => db.exec("INSERT INTO points VALUES('duplicate','local','event',1)"),
    /UNIQUE/,
  );
  db.close();
});
test("staff changes cannot oversell seats or confirm expired holds", () => {
  const db = setup();
  db.exec(
    "UPDATE departures SET capacity=2; INSERT INTO holds VALUES('A','D',2,unixepoch()+60,'held')",
  );
  assert.throws(() => db.exec("UPDATE departures SET capacity=1"), /No seats/);
  db.exec(
    "UPDATE enquiries SET uid='local',consultant='local',status='held'; INSERT INTO quotes(id,ref,items,total,expires) VALUES('QA','A','[]',100,unixepoch()+60),('QB','B','[]',100,unixepoch()+60);INSERT INTO quote_approvals(quote_id,customer) VALUES('QA','local'),('QB','local');UPDATE holds SET expires=unixepoch()-60",
  );
  assert.throws(
    () =>
      db.exec(
        "UPDATE enquiries SET status='confirmed',supplier_reference='ABC',travel_end='2099-01-01',confirmed_quote='QA' WHERE reference='A'",
      ),
    /Hold expired/,
  );
  db.exec(
    "UPDATE departures SET capacity=1; INSERT INTO holds VALUES('B','D',1,unixepoch()+60,'held'); UPDATE enquiries SET status='confirmed',supplier_reference='ABC',travel_end='2099-01-01',confirmed_quote='QB' WHERE reference='B'",
  );
  assert.equal(
    db.prepare("SELECT state FROM holds WHERE ref='B'").get().state,
    "confirmed",
  );
  db.close();
});
test("consent history preserves newsletter opt-in and withdrawal", () => {
  const db = setup();
  db.exec(
    "INSERT INTO subscriptions(email,token) VALUES('local@example.invalid','test'); UPDATE subscriptions SET state='active';UPDATE subscriptions SET state='unsubscribed'",
  );
  assert.deepEqual(
    db
      .prepare("SELECT choice FROM consent_history ORDER BY id")
      .all()
      .map((r) => r.choice),
    ["pending", "active", "unsubscribed"],
  );
  db.close();
});

test("a changed departure invalidates checkout before a hold is written", () => {
  const db = setup();
  db.prepare(
    "UPDATE enquiries SET submission=?, request=? WHERE reference='A'",
  ).run(
    "unique",
    JSON.stringify({ trip: "test", date: "2099-01-01", reviewedPrice: 100 }),
  );
  assert.throws(
    () =>
      db.exec("UPDATE enquiries SET submission='unique' WHERE reference='B'"),
    /UNIQUE/,
  );
  db.exec("UPDATE departures SET price=200 WHERE id='D'");
  const hold = () =>
    db.exec("INSERT INTO holds VALUES('A','D',1,unixepoch()+60,'held')");
  assert.throws(hold, /Changed departure/);
  db.exec("UPDATE departures SET price=100 WHERE id='D'");
  hold();
  db.exec(
    "INSERT INTO quotes(id,ref,items,total,expires) VALUES('Q','A','[]',100,unixepoch()+60)",
  );
  assert.throws(
    () => db.exec("DELETE FROM quotes WHERE id='Q'"),
    /Immutable quote/,
  );
  db.close();
});

test("0006 preserves existing enquiries, assignments and valid outcomes", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  for (const name of readdirSync("migrations")
    .filter((name) => name.endsWith(".sql") && name < "0006")
    .sort())
    db.exec(readFileSync("migrations/" + name, "utf8"));
  db.exec(readFileSync("local.sql", "utf8"));
  db.exec(
    "INSERT INTO enquiries(reference,ip_hash,request) VALUES ('old','test','{}')",
  );
  db.exec(readFileSync("migrations/0006_enquiry_progress.sql", "utf8"));
  assert.equal(
    db.prepare("SELECT consultant FROM enquiries WHERE reference='old'").get()
      .consultant,
    null,
  );
  const take = () =>
    db
      .prepare(
        "UPDATE enquiries SET consultant='local' WHERE reference='old' AND consultant IS NULL",
      )
      .run().changes;
  assert.equal(take(), 1);
  assert.equal(take(), 0);
  for (const status of ["confirmed", "completed"])
    assert.throws(
      () => db.prepare("UPDATE enquiries SET status=?").run(status),
      /Invalid lead transition/,
    );
  db.exec(
    "UPDATE enquiries SET status='quoted'; INSERT INTO quotes(id,ref,items,total,expires) VALUES ('expired','old','[]',100,unixepoch()-1)",
  );
  assert.throws(
    () => db.exec("UPDATE enquiries SET status='confirmed'"),
    /Invalid lead transition/,
  );
  db.exec(
    "INSERT INTO quotes(id,ref,items,total,expires) VALUES ('current','old','[]',200,unixepoch()+300); UPDATE enquiries SET status='confirmed'; UPDATE enquiries SET status='completed'",
  );
  assert.throws(
    () => db.exec("UPDATE enquiries SET status='reviewing'"),
    /Invalid lead transition/,
  );
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  db.close();
});

test("quote approval is tied to the traveller, current version, expiry and supplier evidence", () => {
  const db = setup();
  db.exec(
    "INSERT INTO users(id,email,code) VALUES('guest','guest@example.invalid','guest'); UPDATE enquiries SET uid='guest',consultant='local',status='quoted' WHERE reference='A'",
  );
  const issue = (id, ttl = 600) =>
    db
      .prepare(
        "INSERT INTO quotes(id,ref,items,total,expires) VALUES(?,'A','[]',100,unixepoch()+?)",
      )
      .run(id, ttl);
  const approve = (id, uid = "guest") =>
    db
      .prepare("INSERT INTO quote_approvals(quote_id,customer) VALUES(?,?)")
      .run(id, uid);
  const confirm = (id, supplier, end) =>
    db
      .prepare(
        "UPDATE enquiries SET status='confirmed',confirmed_quote=?,supplier_reference=?,travel_end=? WHERE reference='A'",
      )
      .run(id, supplier, end);
  issue("expired", -1);
  assert.throws(() => approve("expired"), /Quote no longer available/);
  issue("a");
  assert.throws(() => approve("a", "local"), /Quote no longer available/);
  approve("a");
  issue("b");
  for (const id of ["a", "b"])
    assert.throws(
      () => confirm(id, "LOCAL", "2099-01-01"),
      /Missing booking evidence/,
    );
  approve("b");
  assert.throws(
    () => confirm("b", " ", "2099-01-01"),
    /Missing booking evidence/,
  );
  assert.throws(
    () => confirm("b", "LOCAL", "2000-01-01"),
    /Missing booking evidence/,
  );
  confirm("b", "LOCAL", "2099-01-01");
  assert.throws(
    () =>
      db.exec("UPDATE enquiries SET status='completed' WHERE reference='A'"),
    /Missing booking evidence/,
  );
  assert.throws(
    () =>
      db.exec("UPDATE enquiries SET status='reviewing' WHERE reference='A'"),
    /Missing booking evidence/,
  );
  assert.equal(
    db
      .prepare("SELECT count(*) AS n FROM audit WHERE action='approve_quote'")
      .get().n,
    2,
  );
  db.close();
});
test("confirmed travel can close on its recorded final day and terminal states stay closed", () => {
  const db = setup();
  db.exec(
    "UPDATE enquiries SET uid='local',consultant='local',status='quoted' WHERE reference='A';INSERT INTO quotes(id,ref,items,total,expires) VALUES('current','A','[]',100,unixepoch()+600);INSERT INTO quote_approvals(quote_id,customer) VALUES('current','local');UPDATE enquiries SET status='confirmed',confirmed_quote='current',supplier_reference='TEST',travel_end=date('now','+3 hours') WHERE reference='A'; INSERT INTO service_cases(ref,author,category) VALUES('A','local','change')",
  );
  assert.throws(
    () =>
      db.exec("UPDATE enquiries SET status='completed' WHERE reference='A'"),
    /Missing booking evidence/,
  );
  db.exec(
    "UPDATE service_cases SET closed=CURRENT_TIMESTAMP,closed_by='local'; UPDATE enquiries SET status='completed' WHERE reference='A'",
  );
  assert.throws(
    () =>
      db.exec("UPDATE enquiries SET status='cancelled' WHERE reference='A'"),
    /Invalid lead transition/,
  );
  db.close();
});

test("0008 queues private concepts and guide drafts without overwriting existing publication", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  for (const name of readdirSync("migrations")
    .filter((n) => n.endsWith(".sql") && n < "0008")
    .sort())
    db.exec(readFileSync("migrations/" + name, "utf8"));
  db.exec(
    "INSERT INTO content(id,kind,slug,draft,live,state) VALUES('package-maasai-mara-safari','package','maasai-mara-safari','{}','{}','publish')",
  );
  db.exec(readFileSync("migrations/0008_catalogue.sql", "utf8"));
  assert.equal(
    db.prepare("SELECT count(*) n FROM content WHERE live IS NOT NULL").get().n,
    1,
  );
  assert.equal(
    db
      .prepare("SELECT live FROM content WHERE id='package-maasai-mara-safari'")
      .get().live,
    "{}",
  );
  assert.equal(
    db
      .prepare(
        "SELECT count(*) n FROM content WHERE state='draft' AND kind='post'",
      )
      .get().n,
    15,
  );
  assert.equal(
    db
      .prepare(
        "SELECT count(*) n FROM content WHERE live IS NULL AND json_extract(draft,'$.profile.conceptDays') IS NOT NULL",
      )
      .get().n,
    5,
  );
  assert.equal(db.prepare("SELECT count(*) n FROM departures").get().n, 0);
  db.close();
});
test("a review requires a completed trip owner, starts pending and cannot be revived after withdrawal", () => {
  const db = setup();
  db.exec(
    "INSERT INTO users(id,email,code) VALUES('other','other@example.invalid','other'); UPDATE enquiries SET uid='local' WHERE reference='A'",
  );
  const submit = (uid) =>
    db
      .prepare(
        "INSERT INTO traveller_reviews(ref,author,alias,body) VALUES('A',?,'Test','Synthetic only')",
      )
      .run(uid);
  assert.throws(() => submit("local"), /Completed trip required/);
  db.exec(
    "UPDATE enquiries SET status='quoted',consultant='local' WHERE reference='A';INSERT INTO quotes(id,ref,items,total,expires) VALUES('qa','A','[]',100,unixepoch()+900);INSERT INTO quote_approvals(quote_id,customer) VALUES('qa','local');UPDATE enquiries SET status='confirmed',confirmed_quote='qa',supplier_reference='TEST',travel_end=date('now','+3 hours') WHERE reference='A'; UPDATE enquiries SET status='completed' WHERE reference='A'",
  );
  assert.throws(() => submit("other"), /Completed trip required/);
  submit("local");
  assert.equal(
    db.prepare("SELECT state FROM traveller_reviews").get().state,
    "pending",
  );
  assert.throws(() => submit("local"), /UNIQUE/);
  assert.throws(
    () => db.exec("UPDATE traveller_reviews SET body='Changed'"),
    /Review protected/,
  );
  db.exec(
    "UPDATE traveller_reviews SET state='approved'; UPDATE traveller_reviews SET state='withdrawn'",
  );
  assert.throws(
    () => db.exec("UPDATE traveller_reviews SET state='approved'"),
    /Review protected/,
  );
  db.close();
});

test("Phase 3 exact cents, required terms and Nairobi payment deadlines", async () => {
  const { prepareQuote } = await import("../app/quotation.ts");
  const f = {
    items: "Transport | 123.45\nEntry | 0.05",
    deposit: "23.01",
    depositBy: "2090-01-02",
    balanceBy: "2090-01-03",
    start: "2090-01-04",
    finish: "2090-01-06",
    daysValid: "30",
    route: "A",
    stay: "B",
    ride: "C",
    fees: "D",
    extras: "E",
    basis: "F",
    policy: "V1",
  };
  const parse = (change) =>
    prepareQuote(
      { ...f, ...change },
      { trip: "test", adults: 1, children: 1 },
      "2090-01-01",
    );
  assert.equal(parse({}).total, 12350);
  assert.equal(parse({}).doc.deposit, 2301);
  assert.equal(parse({}).cutoff, Date.parse("2090-01-02T20:59:59Z") / 1000);
  for (const item of [
    { items: "Cost | 1.123" },
    { items: "Cost | 1e5" },
    { items: "bad | 3 | 4" },
    { policy: "" },
    { finish: "2089-12-31" },
    { deposit: "124" },
    { depositBy: "2090-01-04" },
    { balanceBy: "" },
    { daysValid: "0" },
  ])
    assert.equal(parse(item), null);
});
function written() {
  const db = setup();
  db.exec(`UPDATE enquiries SET uid='local',consultant='local',status='quoted' WHERE reference='A';
 INSERT INTO quotes(id,ref,items,total,expires) VALUES('one','A','[{"label":"Travel","amount":150}]',150,unixepoch()+600);
 INSERT INTO quote_terms VALUES('one','local',NULL,'{"start":"2099-01-01","finish":"2099-01-05"}');`);
  return db;
}
test("Phase 3 immutable decisions, stale revision and withdrawal", () => {
  const db = written();
  assert.throws(
    () => db.exec("UPDATE quote_terms SET document='{}'"),
    /Immutable/,
  );
  db.exec(
    "INSERT INTO quote_closures(quote_id,actor,outcome,reason) VALUES('one','local','withdrawn','test')",
  );
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO quote_approvals(quote_id,customer) VALUES('one','local')",
      ),
    /no longer/,
  );
  db.exec(
    `INSERT INTO quotes(id,ref,items,total,expires) VALUES('two','A','[{"amount":150}]',150,unixepoch()+600)`,
  );
  assert.throws(
    () => db.exec("INSERT INTO quote_terms VALUES('two','local',NULL,'{}')"),
    /no longer/,
  );
  db.exec("INSERT INTO quote_terms VALUES('two','local','one','{}')");
  assert.equal(
    db.prepare("SELECT version FROM quote_history WHERE id='two'").get()
      .version,
    2,
  );
  db.close();
});
test("Phase 3 requires supplier checks, agreed end date and no unresolved service cases", () => {
  const db = written();
  db.exec(
    "INSERT INTO quote_approvals(quote_id,customer) VALUES('one','local')",
  );
  assert.throws(() => db.exec("DELETE FROM quote_approvals"), /Immutable/);
  const confirm = (end) =>
    db
      .prepare(
        "UPDATE enquiries SET status='confirmed',supplier_reference='ABC',travel_end=?,confirmed_quote='one' WHERE reference='A'",
      )
      .run(end);
  assert.throws(() => confirm("2099-01-05"), /Missing booking/);
  db.exec("INSERT INTO supplier_checks(quote_id,actor) VALUES('one','local')");
  assert.throws(() => confirm("2099-01-06"), /Missing booking/);
  confirm("2099-01-05");
  assert.throws(
    () =>
      db.exec(
        "UPDATE enquiries SET travel_end=date('now') WHERE reference='A'",
      ),
    /Immutable confirmation/,
  );
  db.exec(
    "INSERT INTO service_cases(ref,author,category) VALUES('A','local','complaint')",
  );
  assert.throws(
    () =>
      db.exec("UPDATE enquiries SET status='completed' WHERE reference='A'"),
    /Missing booking/,
  );
  db.close();
});
test("Phase 3 smallest confirmed allocation caps a departure", () => {
  const db = setup();
  db.exec("UPDATE departures SET resources='[4,1,3]'");
  assert.throws(() => db.exec("UPDATE departures SET capacity=2"), /No seats/);
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO departures(id,trip,day,capacity,price,resources) VALUES('E','x','2099-01-01',3,100,'[3,3,2]')",
      ),
    /No seats/,
  );
  db.close();
});

test("offline settlement decisions only accept a matching final event once", async () => {
  const { paymentPlan, reconcile } = await import("../app/settlement.ts");
  const shared = { merchant: "local", quote: "Q", reservation: "A" };
  const account = {
    ...shared,
    total: 2301,
    deposit: 1001,
    receipts: [],
    confirmed: true,
  };
  const attempt = {
    ...shared,
    currency: "KES",
    amount: 1001,
    id: "one",
    mode: "deposit",
  };
  const event = {
    ...shared,
    currency: "KES",
    amount: 1001,
    event: "01",
    attempt: "one",
    transaction: "t1",
    state: "settled",
  };
  assert.equal(paymentPlan({ ...account, confirmed: false }, "deposit"), null);
  assert.equal(paymentPlan(account, "full"), 2301);
  assert.equal(reconcile(account, attempt, null).state, "review");
  for (const change of [
    { amount: 1000 },
    { currency: "USD" },
    { quote: "Q2" },
    { merchant: "x" },
    { attempt: "two" },
    { reservation: "B" },
  ])
    assert.equal(
      reconcile(account, attempt, { ...event, ...change }).state,
      "review",
    );
  for (const state of ["failed", "pending"])
    assert.deepEqual(reconcile(account, attempt, { ...event, state }), {
      state,
    });
  const partial = reconcile(account, attempt, event);
  assert.equal(partial.state, "partially paid");
  assert.equal(partial.balance, 1300);
  account.receipts.push(partial.receipt);
  assert.equal(reconcile(account, attempt, event).state, "duplicate");
  assert.equal(
    reconcile(account, attempt, { ...event, state: "failed", event: "02" })
      .state,
    "duplicate",
  );
  assert.equal(
    reconcile(account, attempt, { ...event, transaction: "t2" }).state,
    "review",
  );
  assert.equal(paymentPlan(account, "deposit"), null);
  const paid = reconcile(
    account,
    { ...attempt, id: "two", mode: "balance", amount: 1300 },
    { ...event, attempt: "two", transaction: "t2", event: "03", amount: 1300 },
  );
  assert.equal(paid.state, "paid");
  assert.equal(paid.balance, 0);
  account.receipts.push(paid.receipt);
  assert.equal(paymentPlan(account, "balance"), null);
});

test("waitlist requires explicit matching selection, records consent and consumes no seats", () => {
  const db = setup();
  const wait = () =>
    db.exec("INSERT INTO waiting_list(ref,departure) VALUES('B','D')");
  assert.throws(wait, /Changed departure/);
  db.exec("INSERT INTO holds VALUES('A','D',1,unixepoch()+60,'held')");
  assert.throws(wait, /Changed departure/);
  db.exec(
    `UPDATE enquiries SET request='{"trip":"test","waitlist":"2099-01-01"}' WHERE reference='B'`,
  );
  wait();
  assert.ok(db.prepare("SELECT consent FROM waiting_list").get().consent);
  assert.equal(db.prepare("SELECT count(*) AS n FROM holds").get().n, 1);
  db.close();
});

test("MFA role invitations expire, rotate sessions and revoke access", () => {
  const db = setup();
  db.exec(
    "INSERT INTO users(id,email,code) VALUES('candidate','role@example.invalid','role'); INSERT INTO sessions VALUES('s','candidate',unixepoch()+100,0)",
  );
  const role = () =>
    db.prepare("SELECT role FROM principals WHERE id='candidate'").get().role;
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO staff_grants VALUES('candidate','admin','local',unixepoch()+60,NULL)",
      ),
    /CHECK/,
  );
  db.exec(
    "INSERT INTO staff_grants VALUES('candidate','finance','local',unixepoch()-60,NULL)",
  );
  assert.throws(
    () => db.exec("UPDATE staff_grants SET accepted=CURRENT_TIMESTAMP"),
    /Invalid invitation/,
  );
  assert.equal(role(), "traveller");
  db.exec(
    "DELETE FROM staff_grants; INSERT INTO staff_grants VALUES('candidate','finance','local',unixepoch()+60,NULL);INSERT INTO sessions VALUES('fresh','candidate',unixepoch()+100,0); UPDATE staff_grants SET accepted=CURRENT_TIMESTAMP",
  );
  assert.equal(db.prepare("SELECT count(*) n FROM sessions").get().n, 0);
  assert.equal(role(), "finance");
  db.exec(
    "INSERT INTO sessions VALUES('mfa','candidate',unixepoch()+100,1);DELETE FROM staff_grants",
  );
  assert.equal(role(), "traveller");
  assert.equal(db.prepare("SELECT count(*) n FROM sessions").get().n, 0);
  db.close();
});
test("dispatch rejects overlapping assignments, unconfirmed work and insufficient seats", () => {
  const db = setup();
  const allocate = (ref, seats = 3, guide = "Guide", vehicle = "V1") =>
    db
      .prepare(
        "INSERT INTO dispatch(ref,start,finish,pickup,driver,guide,languages,vehicle,seats,stay,brief) VALUES(?,'2099-01-01','2099-01-04','Meet',?,?,'en',?,?,'Camp','Briefing')",
      )
      .run(ref, "Driver" + ref, guide, vehicle, seats);
  assert.throws(() => allocate("A"), /capacity/);
  for (const ref of ["A", "B"]) {
    db.prepare(
      "UPDATE enquiries SET uid='local',consultant='local',status='quoted',request=? WHERE reference=?",
    ).run(
      JSON.stringify({
        date: "2099-01-01",
        trip: "Test trip",
        adults: 2,
        children: 1,
      }),
      ref,
    );
    db.prepare(
      "INSERT INTO quotes(id,ref,items,total,expires) VALUES(?,?,'[]',10000,unixepoch()+600)",
    ).run(ref, ref);
    db.prepare(
      "INSERT INTO quote_approvals(quote_id,customer) VALUES(?,'local')",
    ).run(ref);
    db.prepare(
      "UPDATE enquiries SET status='confirmed',confirmed_quote=?,supplier_reference='SUP',travel_end='2099-01-04' WHERE reference=?",
    ).run(ref, ref);
  }
  assert.throws(() => allocate("A", 2), /capacity/);
  allocate("A");
  assert.throws(() => allocate("B", 3, "Other"), /conflict/);
  assert.throws(() => allocate("B", 3, "GUIDE", "V2"), /conflict/);
  allocate("B", 3, "Other", "V2");
  db.exec(
    "INSERT INTO expenses(id,actor,ref,description,amount) VALUES('E','local','A','Transport',1234)",
  );
  assert.equal(
    db.prepare("SELECT costs FROM cost_report WHERE ref='A'").get().costs,
    1234,
  );
  assert.equal(db.prepare("SELECT sum(won) n FROM pipeline").get().n, 2);
  db.exec("UPDATE enquiries SET status='cancelled' WHERE reference='A'");
  assert.equal(db.prepare("SELECT count(*) n FROM cost_report").get().n, 1);
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO expenses(id,actor,ref,description,amount) VALUES('E2','local','A','Transport',1234)",
      ),
    /No confirmed/,
  );
  db.close();
});
test("new drafts cancel queued publication, private reviews deduplicate and CSV neutralizes formulas", async () => {
  const db = setup();
  const { csv } = await import("../app/desk.ts");
  assert.equal(
    csv([["=1+2", " +test", 'a"b', 1]]),
    '"\'=1+2","\' +test","a""b","1"',
  );
  db.exec("INSERT INTO privacy_requests(id,uid) VALUES('A','local')");
  assert.throws(
    () => db.exec("INSERT INTO privacy_requests(id,uid) VALUES('B','local')"),
    /UNIQUE/,
  );
  db.exec(
    "INSERT INTO publication_queue SELECT id,'local',unixepoch(),'{}' FROM content LIMIT 1",
  );
  assert.equal(
    db.prepare("SELECT count(*) n FROM publication_queue").get().n,
    1,
  );
  db.exec(
    "UPDATE content SET draft='{}' WHERE id IN (SELECT id FROM publication_queue)",
  );
  assert.equal(
    db.prepare("SELECT count(*) n FROM publication_queue").get().n,
    0,
  );
  db.close();
});

test("prelaunch permits only the configured verified mailbox", async () => {
  const { allowedDuringPreview } = await import("../app/preview-access.ts");
  const config = { STAGE: "prelaunch" };
  const conf = (k) => config[k] || "";
  assert.equal(allowedDuringPreview(conf), false);
  assert.equal(allowedDuringPreview(conf, "tester@example.invalid"), false);
  config.PRELAUNCH_EMAIL = "Tester@example.invalid";
  assert.equal(allowedDuringPreview(conf), false);
  assert.equal(allowedDuringPreview(conf, "other@example.invalid"), false);
  assert.equal(allowedDuringPreview(conf, "tester@example.invalid"), true);
  for (const stage of ["production", "staging", ""]) {
    config.STAGE = stage;
    assert.equal(allowedDuringPreview(conf), true);
  }
});

function replyFixture() {
  const db = setup();
  db.exec(`INSERT INTO users(id,email,role,code) VALUES ('guest','guest@example.invalid','traveller','guest'),('agent','agent@example.invalid','agent','agent');
 UPDATE enquiries SET uid='guest', consultant='agent',consent=CURRENT_TIMESTAMP, request='{"preference":"Email","contact":"spoof@example.invalid"}' WHERE reference='A';
 INSERT OR REPLACE INTO settings VALUES('email','on')`);
  const post = (author, sender) =>
    db
      .prepare(
        "INSERT INTO messages(ref,author,body,sender) VALUES('A',?,'PRIVATE MESSAGE',?) RETURNING id",
      )
      .get(author, sender).id;
  const jobs = () =>
    db
      .prepare("SELECT * FROM jobs WHERE reply_id IS NOT NULL ORDER BY rowid")
      .all();
  return { db, post, jobs };
}
test("reply outbox routes both ways without copying private text, with unique jobs and rollback", () => {
  const { db, post, jobs } = replyFixture();
  const a = post("guest", "traveller"),
    b = post("agent", "staff");
  assert.deepEqual(
    jobs().map((j) => [j.recipient, j.reply_id]),
    [
      ["agent@example.invalid", a],
      ["guest@example.invalid", b],
    ],
  );
  assert.doesNotMatch(JSON.stringify(jobs()), /PRIVATE|spoof/);
  assert.throws(
    () =>
      db
        .prepare(
          "INSERT INTO jobs(id,recipient,body,reply_id) VALUES('other','x','x',?)",
        )
        .run(a),
    /UNIQUE/,
  );
  db.exec("BEGIN");
  post("agent", "staff");
  db.exec("ROLLBACK");
  assert.equal(jobs().length, 2);
  db.exec("UPDATE users SET role='traveller' WHERE id='agent'");
  assert.equal(
    db.prepare("SELECT count(*) n FROM reply_targets WHERE reply_id=?").get(a)
      .n,
    0,
  );
  db.exec("UPDATE enquiries SET consultant=NULL WHERE reference='A'");
  post("guest", "traveller");
  assert.equal(jobs().at(-1).recipient, "owner@example.invalid");
  db.close();
});
test("same identity keeps distinct roles and counts only staff responses, without self email", () => {
  const { db, post, jobs } = replyFixture();
  db.exec("UPDATE enquiries SET uid='agent' WHERE reference='A'");
  post("agent", "traveller");
  const first = () =>
    db.prepare("SELECT first_reply FROM pipeline WHERE reference='A'").get()
      .first_reply;
  assert.equal(first(), null);
  post("agent", "staff");
  assert.ok(first());
  assert.equal(jobs().length, 0);
  assert.deepEqual(
    db
      .prepare("SELECT sender FROM messages ORDER BY id")
      .all()
      .map((r) => r.sender),
    ["traveller", "staff"],
  );
  assert.throws(
    () => db.exec("UPDATE messages SET sender='traveller'"),
    /origin is fixed/,
  );
  db.close();
});
test("reply consent, phone preference, guest linking, opt-outs and module switch fail closed", () => {
  const { db, post, jobs } = replyFixture();
  for (const query of [
    "UPDATE settings SET value='off' WHERE name='email'",
    "UPDATE settings SET value='on' WHERE name='email';UPDATE enquiries SET consent=NULL",
    'UPDATE enquiries SET consent=CURRENT_TIMESTAMP,request=\'{"preference":"Phone"}\'',
    "UPDATE enquiries SET request='{}',uid=NULL",
    "UPDATE enquiries SET uid='guest';INSERT INTO traveller_profiles(uid,display_name,zone,updates,reminders) VALUES('guest','Tester','UTC',0,0)",
  ]) {
    db.exec(query);
    post("agent", "staff");
    assert.equal(jobs().length, 0, query);
  }
  db.exec("UPDATE traveller_profiles SET updates=1");
  post("agent", "staff");
  assert.equal(jobs().length, 1);
  db.exec("UPDATE traveller_profiles SET updates=0");
  assert.equal(db.prepare("SELECT count(*) n FROM reply_targets").get().n, 0);
  db.close();
});
test("0011 upgrades old conversations without sending mail or guessing a dual-role author", () => {
  const db = new DatabaseSync(":memory:");
  const apply = (n) => db.exec(readFileSync("migrations/" + n, "utf8"));
  const files = readdirSync("migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort();
  files.filter((n) => n < "0011").forEach(apply);
  db.exec(`INSERT INTO users(id,email,role,code) VALUES ('a','a@example.invalid','admin','a'),('b','b@example.invalid','traveller','b');
 INSERT INTO enquiries(reference,ip_hash,request,uid) VALUES('ONE','x','{}','a'),('TWO','x','{}','b');
 INSERT INTO settings VALUES('email','on');
 INSERT INTO messages(ref,author,body) VALUES('ONE','a','ambiguous'),('TWO','a','from staff'),('TWO','b','from owner');`);
  apply("0011_reply_notifications.sql");
  assert.deepEqual(
    db
      .prepare("SELECT sender FROM messages ORDER BY id")
      .all()
      .map((r) => r.sender),
    [null, "staff", "traveller"],
  );
  assert.equal(db.prepare("SELECT count(*) n FROM jobs").get().n, 0);
  assert.equal(
    db.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
  db.close();
});

test("one-time internal thread correction is exact, idempotent and silent", () => {
  const db = replyFixture().db;
  const repair = readFileSync("scripts/repair-prelaunch-thread.sql", "utf8");
  const fixture = { name: "Raffs Operations Test", source: "General enquiry" };
  db.prepare(
    "UPDATE enquiries SET request=?,uid='local',consultant='local' WHERE reference='A'",
  ).run(JSON.stringify(fixture));
  db.exec(
    "UPDATE enquiries SET status='reviewing' WHERE reference='A'; UPDATE enquiries SET status='resolved' WHERE reference='A'",
  );
  const add = db.prepare(
    "INSERT INTO messages(ref,author,body,created) VALUES('A','local',?,?)",
  );
  add.run(
    "Raffs has received and reviewed your internal test enquiry. Please confirm this reply appears in My Raffs. No booking was made and no payment is due.",
    "2027-01-01 08:49:42",
  );
  add.run(
    "Internal test confirmation. The staff reply is visible in My Raffs. Please resolve this enquiry.",
    "2027-01-01 08:50:00",
  );
  const roles = () =>
    db
      .prepare("SELECT sender FROM messages WHERE ref='A' ORDER BY id")
      .all()
      .map((r) => r.sender);
  db.exec(repair);
  assert.deepEqual(roles(), [null, null]);
  db.exec("UPDATE messages SET created='2027-01-01 08:50:01' WHERE id=2");
  db.exec(repair);
  db.exec(repair);
  assert.deepEqual(roles(), ["staff", "traveller"]);
  assert.equal(db.prepare("SELECT count(*) n FROM jobs").get().n, 0);
  db.close();
});
