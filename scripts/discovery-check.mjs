import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const origin = process.argv[2];
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ baseURL: origin, reducedMotion: "reduce" });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  for (const lang of ["en", "sw", "fr"]) {
    await p.context().addCookies([{ name: "lang", value: lang, url: origin }]);
    for (const path of [
      "/",
      "/packages?region=South+Rift&date=2090-06-04",
      "/packages/maasai-mara-safari",
      "/packages?compare=/packages/maasai-mara-safari,/packages/diani-beach-escape",
    ]) {
      await p.goto(path);
      await p.evaluate(() => document.fonts.ready);
      assert.equal(await p.locator("html").getAttribute("lang"), lang);
      for (const width of [320, 390, 768, 1231, 1440]) {
        await p.setViewportSize({ width, height: 820 });
        const overflow = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (overflow > 1) errors.push([lang, path, width, overflow]);
        if (width === 390 && path === "/packages/maasai-mara-safari") {
          const box = await p.locator(".quote-action").boundingBox();
          assert.ok(box && box.y + box.height <= 820 && box.y > 680);
        }
      }
      if (path === "/packages/maasai-mara-safari") {
        await p.emulateMedia({ media: "print" });
        assert.equal(await p.locator(".quote-action").isVisible(), false);
        assert.equal(await p.locator(".itinerary").isVisible(), true);
        await p.emulateMedia({ media: "screen" });
      }
    }
    console.log(lang, "layout and print checked");
  }
  await p.context().clearCookies();
  for (const [q, size] of [
    ["region=Great+Rift+Valley", 3],
    ["duration=4+days", 2],
    ["search=bike", 1],
    ["search=coast", 1],
    ["destination=Amboseli&party=Family", 1],
    ["access=Step-free+access", 0],
    ["year=2090&date=2091-06-04", 0],
    ["availability=By+request", 12],
    ["adults=0", 0],
    ["style=Private", 0],
    ["accommodation=Lodge", 0],
    ["search=nonexistent", 0],
  ]) {
    await p.goto("/packages?" + q);
    assert.equal(await p.locator(".journey").count(), size, q);
  }
  console.log("12 filter outcomes", errors);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
