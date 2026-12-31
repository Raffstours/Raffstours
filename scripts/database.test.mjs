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
    "UPDATE enquiries SET uid='local',consultant='local',status='quoted' WHERE reference='A';INSERT INTO quotes(id,ref,items,total,expires) VALUES('current','A','[]',100,unixepoch()+600);INSERT INTO quote_approvals(quote_id,customer) VALUES('current','local');UPDATE enquiries SET status='confirmed',confirmed_quote='current',supplier_reference='TEST',travel_end=date('now','+3 hours') WHERE reference='A'; UPDATE enquiries SET status='completed' WHERE reference='A'",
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
