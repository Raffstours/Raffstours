import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { Secret } from "otpauth";
if (!existsSync(".dev.vars") && !existsSync(".env.local")) {
  const values =
    "SESSION_KEY=" +
    randomBytes(48).toString("hex") +
    "\nDEV_INBOX=1\nMFA_LOCAL=" +
    new Secret().base32 +
    "\n";
  for (const path of [".dev.vars", ".env.local"])
    writeFileSync(path, values, { flag: "wx" });
}
