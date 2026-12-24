// Crawl only the loopback preview, never an external service.
const origin = process.env.BASE_URL || "http://127.0.0.1:3010";
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
  throw Error("Loopback preview only");
const queue = new Set(["/"]);
const missing = [];
const checked = new Set();
for (const path of queue) {
  if (checked.size > 150) throw Error("Unexpected crawl size");
  const target = new URL(path, origin);
  if (target.origin !== origin) continue;
  if (checked.has(target.pathname)) continue;
  checked.add(target.pathname);
  const res = await fetch(target, { redirect: "manual" });
  if (
    !res.ok &&
    !([303, 307].includes(res.status) && target.pathname === "/referrals")
  )
    missing.push([path, res.status]);
  if (!res.headers.get("content-type")?.includes("text/html")) continue;
  const html = await res.text();
  for (const m of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const link = new URL(m[1], origin);
    if (link.origin === origin && !link.pathname.startsWith("/_next/"))
      queue.add(link.pathname);
  }
}
console.log("Checked", checked.size, "local destinations and assets", missing);
if (missing.length) process.exitCode = 1;
