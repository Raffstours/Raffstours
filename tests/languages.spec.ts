import { test, expect } from "@playwright/test";
for (const [lang, home, trip, review, login, staff] of [
  [
    "sw",
    "Tafuta safari",
    "Safari ya Maasai Mara",
    "Kagua ombi",
    "Safari yako inaanzia hapa",
    "Ingia kama mfanyakazi",
  ],
  [
    "fr",
    "Rechercher",
    "Safari au Maasai Mara",
    "Vérifier la demande",
    "Votre safari commence ici",
    "Connexion du personnel",
  ],
]) {
  test(
    lang + " complete booking and account navigation",
    async ({ page }, info) => {
      test.setTimeout(240000);
      const errors: string[] = [];
      page.on("pageerror", (err) =>
        errors.push(page.url() + " " + err.message + " " + err.stack),
      );
      await page.goto("/");
      await page.locator("select.locale").selectOption(lang);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator(".finder button")).toHaveText(home);
      await page.screenshot({
        path: "test-results/" + lang + info.project.name + ".png",
      });
      await page.locator("[name=party]").selectOption("Family");
      await page.locator(".finder button").click();
      await expect(page).toHaveURL(/party=Family/);
      await page.locator(".card").first().click();
      await expect(page.locator("main h2").first()).toHaveText(trip);
      await page.locator('main a[href^="/book"]').first().click();
      await expect(page.locator("[name=party]")).toHaveValue("Family");
      await expect(page.locator("[name=trip]")).toHaveValue(
        "Maasai Mara Safari",
      );
      await page.locator("[name=name]").fill("Test Local");
      await page.locator("[name=contact]").fill("test@example.invalid");
      await page.getByText(review, { exact: true }).click();
      await expect(page.locator(".request")).toContainText(trip);
      await page.locator(".request input[type=checkbox]").check();
      await page.locator(".request button.btn").click();
      await expect(page.getByRole("status")).toContainText("RF-", {
        timeout: 60000,
      });
      for (const path of [
        "/account",
        "/admin",
        "/blog",
        "/gallery",
        "/destinations",
        "/one-day-trips",
        "/privacy",
        "/terms",
        "/cancellations",
        "/about",
        "/family-safaris",
        "/contact",
      ]) {
        const r = await page.goto(path);
        expect(r?.status(), path).toBe(200);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        if (path === "/account" || path === "/admin")
          await expect(page.locator("main h2").first()).toHaveText(
            path === "/account" ? login : staff,
          );
        expect(
          await page.evaluate(() => document.body.scrollWidth - innerWidth),
          path,
        ).toBeLessThanOrEqual(1);
      }
      expect(errors).toEqual([]);
    },
  );
}
