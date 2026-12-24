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
  db.exec("UPDATE holds SET expires=unixepoch()-60");
  assert.throws(
    () =>
      db.exec("UPDATE enquiries SET status='confirmed' WHERE reference='A'"),
    /Hold expired/,
  );
  db.exec(
    "UPDATE departures SET capacity=1; INSERT INTO holds VALUES('B','D',1,unixepoch()+60,'held'); UPDATE enquiries SET status='confirmed' WHERE reference='B'",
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
