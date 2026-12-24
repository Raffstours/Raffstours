import assert from "node:assert/strict";

const { origin, hostname, protocol } = new URL(process.argv[2]);
assert(
  protocol === "https:" &&
    (/^raffstours\.[a-z0-9-]+\.workers\.dev$/.test(hostname) ||
      hostname === "raffstours.com"),
);
for (const [path, expected] of [
  ["/", "text/html"],
  ["/packages", "text/html"],
  ["/destinations", "text/html"],
  ["/book", "text/html"],
  ["/contact", "text/html"],
  ["/account", "text/html"],
  ["/admin", "text/html"],
  ["/logo.png", "image/png"],
  ["/hero.webp", "image/webp"],
  ["/sitemap.xml", "application/xml"],
  ["/robots.txt", "text/plain"],
]) {
  const response = await fetch(origin + path, {
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  assert.equal(response.status, 200, path + " returned " + response.status);
  assert(response.headers.get("content-type")?.includes(expected), path);
  if (expected === "text/html") {
    const html = await response.text();
    assert(html.includes("Raffs Tours and Safaris"), path);
    assert(
      !html.includes("Application error:") &&
        !html.includes('id="__next_error__"'),
      path,
    );
    if (path === "/contact") assert(html.includes("tel:+254112634313"), path);
  } else {
    assert((await response.arrayBuffer()).byteLength > 0, path);
  }
  console.log(response.status, path);
}
