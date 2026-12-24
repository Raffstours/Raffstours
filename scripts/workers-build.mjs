import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

// Workers Builds currently goes straight from npm install to wrangler deploy.
// Prepare its disposable checkout only. Never deploy from an install hook.
if (process.env.WORKERS_CI === "1") {
  await import("./check-release.mjs");
  const sha = process.env.WORKERS_CI_COMMIT_SHA;
  if (!/^[0-9a-f]{40}$/i.test(sha ?? "")) throw Error("Missing build commit");
  const path = "wrangler.jsonc";
  const { env, ...base } = JSON.parse(readFileSync(path, "utf8"));
  if (process.env.WORKERS_CI_BRANCH === "main") {
    // The dashboard deploy command has no --env flag. Resolve the production
    // bindings here without changing local development or GitHub CI.
    writeFileSync(path, JSON.stringify({ ...base, ...env.production }, null, 2));
  }
  writeFileSync("public/release.json", JSON.stringify({ commit: sha }));
  execFileSync("npm", ["run", "build"], { stdio: "inherit" });
}
