// Only for the disposable, seeded local acceptance database.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const origin = process.argv[2];
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(readFileSync(".dev.vars", "utf8"), /^DEV_INBOX=1$/m);
const root = ".wrangler/state/v3/d1/";
const filename = readdirSync(root, { recursive: true }).find(
  (n) => n.endsWith(".sqlite") && !n.includes("metadata"),
);
const db = new DatabaseSync(root + filename);
assert.ok(
  db.prepare("SELECT 1 FROM users WHERE email='owner@example.invalid'").get(),
);
const slug = "local-" + crypto.randomUUID();
const fixtures = [
  [
    "destination",
    "Local destination",
    {
      why: "Local reason",
      entry: "Local entry check",
      map: "https://example.invalid/map",
      route: "Test point A to B",
    },
  ],
  ["experience", "Local activity", { level: "Local difficulty" }],
  [
    "post",
    "Local article",
    { author: "Local author", source: "https://example.invalid/source" },
  ],
  [
    "gallery",
    "Local gallery",
    { transcript: "Local transcript", credit: "Test credit" },
  ],
  [
    "package",
    "Local expired product",
    {
      validUntil: "2001-01-01",
      occupancy: "Test adults",
      policy: "Local test terms",
      fees: "Local test fees",
      rates: "Test|2000-01-01|2001-01-01|KES|66666|person|Test",
    },
  ],
];
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ baseURL: origin });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.setDefaultTimeout(8000);
  for (const [kind, title, extra] of fixtures) {
    const data = {
      title,
      place: "Local area",
      body: "Part A\nPart B\nPart C\nPart D",
      profile: { ...extra, checked: "2000-01-01", category: "Local category" },
      details: "",
      media: "",
      extra: kind === "gallery" ? "abcdefghijk" : "",
      price: kind === "package" ? 6666600 : 0,
      related: kind === "package" ? ["destination-" + slug] : [],
      traits: { activity: ["Wildlife"] },
    };
    db.prepare(
      "INSERT INTO content(id,kind,slug,draft,live,state) VALUES(?,?,?,?,?,'publish')",
    ).run(
      kind + "-" + slug,
      kind,
      slug,
      JSON.stringify({ ...data, evidence: "Private file" }),
      JSON.stringify(data),
    );
  }
  for (const [path, needle] of [
    ["destinations", "Local reason"],
    ["unique-packages", "Local difficulty"],
    ["blog", "Local author"],
    ["gallery", "Local transcript"],
    ["packages", "Local expired product"],
  ]) {
    const response = await page.goto("/" + path + "/" + slug);
    assert.equal(response.status(), 200);
    const html = await response.text();
    assert.ok(html.includes(needle), path);
    assert.ok(!html.includes("Private file"));
    if (path === "blog")
      assert.equal(await page.locator("a[href^='#section-']").count(), 4);
    if (path === "packages") {
      assert.doesNotMatch(
        await page.locator("main").innerText(),
        /66,666|66666/,
      );
      assert.equal(await page.locator(".subtotal").count(), 0);
      assert.equal(
        await page.locator('main a[href="/destinations/' + slug + '"]').count(),
        1,
      );
    }
    if (path === "gallery")
      assert.equal(await page.locator("iframe").count(), 0);
    console.log(path, "passed");
  }
  await page.goto("/gallery?theme=Wildlife&area=Local+area&tag=Local+category");
  assert.equal(
    await page.locator('main a[href="/gallery/' + slug + '"]').count(),
    1,
  );
  await page.goto("/gallery?theme=Beach");
  assert.equal(
    await page.locator('main a[href="/gallery/' + slug + '"]').count(),
    0,
  );
  assert.deepEqual(errors, []);
  console.log("gallery filters and browser errors passed");
} finally {
  for (const [kind] of fixtures)
    db.prepare("DELETE FROM content WHERE id=? AND slug=?").run(
      kind + "-" + slug,
      slug,
    );
  db.close();
  await browser.close();
}
