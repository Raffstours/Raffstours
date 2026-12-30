import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const origin = process.argv[2];
const live = origin === "https://raffstours.mapichacosmo.workers.dev";
assert(live || /^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ baseURL: origin, reducedMotion: "reduce" });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const queue = new Set([
    "/",
    "/packages",
    "/one-day-trips",
    "/destinations",
    "/blog",
    "/gallery",
    "/book",
    "/contact",
    "/admin",
    "/account",
  ]);
  const images = new Map();
  for (const path of queue) {
    if (queue.size > 90) throw Error("Unexpected route count");
    const r = await p.goto(path, { waitUntil: "domcontentloaded" });
    const links = await p
      .locator("a[href]")
      .evaluateAll((nodes) => nodes.map((n) => n.href));
    for (const link of links) {
      const u = new URL(link);
      if (
        u.origin === origin &&
        !/\.(png|webp|jpg)$/.test(u.pathname) &&
        !u.pathname.startsWith("/media/")
      )
        queue.add(u.pathname);
    }
    if (path === "/sitemap.xml") {
      assert.equal(r.status(), 200);
      assert.match(await r.text(), /<urlset/);
      console.log(path, 200);
      continue;
    }
    const main = p.locator("main");
    const body = await main.innerText();
    const observation = await main.evaluate((m) => ({
      cards: m.querySelectorAll(".card").length,
      forms: m.querySelectorAll("form.request").length,
      images: [...m.querySelectorAll("img")].map((i) => i.getAttribute("src")),
    }));
    for (const src of observation.images)
      images.set(src, (images.get(src) || 0) + 1);
    console.log(
      path,
      r.status(),
      observation.cards,
      observation.forms,
      body.includes("awaiting server configuration") ? "unconfigured" : "",
      body.includes("Call our team") ? "call" : "",
    );
    assert.equal(r.status(), 200, path);
  }
  console.log(
    "Routes",
    queue.size,
    "Image instances",
    Object.fromEntries(images),
  );
  for (const width of [320, 360, 390, 768, 1024, 1280, 1440]) {
    await p.setViewportSize({ width, height: 844 });
    for (const path of [
      "/",
      "/packages",
      "/packages/maasai-mara-safari",
      "/book",
      "/one-day-trips",
      "/packages?style=Private&activity=Beach",
      "/contact",
      "/account",
      "/admin",
      "/gallery",
    ]) {
      await p.goto(path);
      await p.evaluate(() => document.fonts.ready);
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (overflow > 1) console.log("overflow", path, width, overflow);
      if (
        !live &&
        (width === 390 || width === 1440) &&
        ["/packages", "/packages/maasai-mara-safari"].includes(path)
      )
        await p.screenshot({
          path:
            "test-results/p1-" +
            (path === "/packages" ? "results" : "itinerary") +
            width +
            ".png",
        });
      if (path === "/" && (width === 360 || width === 1440))
        await p.screenshot({
          path:
            "test-results/" +
            (live ? "preview" : "local") +
            "-" +
            width +
            ".png",
        });
    }
    console.log("width", width);
  }
  await p.goto("/");
  await p.locator(".controls button[aria-label=Next]").click();
  await p.locator(".controls button[aria-label=Previous]").click();
  await p.getByText("Reading preferences", { exact: true }).click();
  await p.getByText("Larger text", { exact: true }).click();
  await p.getByText("High contrast", { exact: true }).click();
  await p.reload();
  await p.locator("html.large.contrast").waitFor();
  for (const lang of ["sw", "fr", "en"]) {
    await p.locator("select.locale").selectOption(lang);
    await p.locator("html[lang=" + lang + "]").waitFor();
    await p.reload();
    await p.locator("html[lang=" + lang + "]").waitFor();
    console.log(lang, await p.locator("h1").innerText());
  }
  await p.goto("/gallery");
  await p.locator(".photo").first().click();
  await p.locator("dialog[open]").waitFor();
  await p.keyboard.press("Escape");
  await p.locator("dialog[open]").waitFor({ state: "hidden" });
  console.log("page errors", errors);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
