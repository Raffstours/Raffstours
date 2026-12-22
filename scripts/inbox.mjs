import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { TOTP } from "otpauth";
const root = ".wrangler/state/v3/d1/";
const db = new DatabaseSync(
  root +
    readdirSync(root, { recursive: true }).find(
      (f) => f.endsWith(".sqlite") && !f.includes("metadata"),
    ),
  { readOnly: true },
);
console.table(
  db
    .prepare("SELECT email,body FROM local_mail ORDER BY rowid DESC LIMIT 5")
    .all(),
);
console.log(
  "Local staff authenticator",
  new TOTP({
    secret: readFileSync(".dev.vars", "utf8").match(/MFA_LOCAL=(\w+)/)[1],
  }).generate(),
);
