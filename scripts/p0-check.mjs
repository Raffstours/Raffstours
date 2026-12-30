// Run last, only on a disposable loopback Worker. Consumes the remaining local allowance.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
const origin = process.argv[2];
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    baseURL: origin,
    viewport: { width: 320, height: 700 },
  });
  for (const path of ["/book", "/contact"]) {
    await page.goto(path);
    const form = page.locator(".request");
    await form.locator("button.btn").waitFor();
    assert.equal(
      await form.evaluate(
        (f) =>
          Array.from(f.querySelectorAll("select,input,textarea")).filter(
            (el) => !el.labels.length,
          ).length,
      ),
      0,
    );
    await form.locator("[name=name]").fill("Local Traveller");
    await form.locator("[name=contact]").fill("+44 (7700) 900-000");
    await form.locator("[name=notes]").fill("Window seat request");
    if (path === "/book") {
      await form.locator("[name=budget]").fill("3500");
      await form.locator("[name=currency]").selectOption("EUR");
      await form.locator("[name=basis]").selectOption("Per person");
      await form.locator("[name=accommodation]").selectOption("Lodge");
      await form.locator("[name=year]").fill("2090");
    }
    await form.locator("button.btn").click();
    await form.getByText("Review your request", { exact: true }).waitFor();
    assert.match(await form.innerText(), /\+447700900000/);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    await form.getByText("Edit details").click();
    assert.equal(
      await form.locator("[name=notes]").inputValue(),
      "Window seat request",
    );
    if (path === "/book")
      for (const [name, value] of Object.entries({
        budget: "3500",
        currency: "EUR",
        basis: "Per person",
        accommodation: "Lodge",
        year: "2090",
      }))
        assert.equal(
          await form.locator("[name=" + name + "]").inputValue(),
          value,
        );
    console.log(
      path,
      "320px review, field labels, international phone and editing passed",
    );
  }
  const send = (data) =>
    page.request.post("/api/request", {
      headers: { Origin: origin },
      data,
      maxRedirects: 0,
    });
  let saved;
  for (let i = 0; i <= 10; i++) {
    const data = {
      name: "Local check",
      source: "General enquiry",
      contact: "rate@example.invalid",
      preference: "Email",
      notes: "Synthetic rate validation",
      consent: true,
      submission: crypto.randomUUID(),
    };
    const r = await send(data);
    if (r.status() === 429) {
      if (saved)
        assert.equal(
          (await (await send(saved.data)).json()).reference,
          saved.reference,
        );
      console.log("Rate cap returned 429 after", i, "additional writes");
      break;
    }
    assert.equal(r.status(), 200);
    assert.ok(i < 10, "Rate cap did not apply");
    saved = { data, reference: (await r.json()).reference };
  }
} finally {
  await browser.close();
}
