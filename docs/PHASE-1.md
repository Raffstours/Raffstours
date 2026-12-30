# Phase 1 · Premium discovery and safari catalogue

## Local rollback point

Before any Phase 1 edits, the complete tracked P0 application, migrations, tests and audit documents were committed locally as f8e7bad18b5957ba97adcc70671a46e9558bbaa1 on codex/p0-checkpoint. The tag is raffs-p0-local. Git verified a complete history bundle in .git/raffs-p0.bundle. The ignored local snapshot .wrangler/raffs-p0-f8e7bad.sql was restored into memory with 25 enquiries and 7 migrations. Integrity and foreign-key checks passed. Neither backup should be published. Secrets and object storage are outside Git. Phase 1 uses no new D1 migration and all synthetic data and object writes went to disposable emulators.

Use a separate worktree to inspect or run P0 without losing Phase 1 files.

```powershell
git worktree add --detach ../Raffs-P0 raffs-p0-local
```

Use a new isolated database for restore rehearsals. Keep the current database intact. Do not run the seed or restore scripts against a live environment. The main branch remains at 56353ef. No public release was requested.

## What to review

1. Start at / and check the original hero and brand, the finder, planning features, featured routes, destination cards, collections, itinerary enquiry, guides and FAQs. The Explore submenu includes family and special trips, saved journeys, planning help and a phone link.
2. At /packages, try Masai, bike and Amboseli. Search uses prefixes, synonyms, linked places, experiences and posts. Set region, exact date or month/year, party, counts, activity and budget. Use the chips to remove individual criteria. /one-day-trips uses the same engine with a one-day restriction.
3. A date on an on-request itinerary expresses a preference. Scheduled results use active dates and subtract confirmed seats and unexpired holds. Unknown prices stay visible as quote requests. Budget checks use the next matching departure's flat per-person KES rate. A group comparison requires an explicit adult count. No foreign exchange conversion is assumed. Review final terms with staff.
4. Open a result, return to the same filters, print the itinerary or request a quote. Guest favourites are stored by trip name on this device. On signing in and loading /account, valid names merge into existing favourites. Unavailable titles remain local. Comparison uses a maximum of three public paths. Shared links use public paths and omit personal criteria. Browser print can save a PDF where supported. No formal branded quotation document is issued here.
5. In the existing staff content editor, expand Trip information. Only select verified travel style, lodging, activity and accessibility options. Add pickup, transport, group size, country and inclusion details when documented. Use draft review and the existing publication workflow. These optional fields live in the existing JSON snapshots. They do not grant capacity. Unknown attributes never satisfy a specific feature filter. Pickup choices appear once supplied.
6. Existing consent-gated analytics can record catalogue, item, booking and successful request events. No external analytics destination was configured or tested.

## Outstanding owner inputs

Supply licensed, destination-specific images and credits, actual itineraries, accessibility and vehicle specifications, supplier-backed availability and price conditions, reviewed cancellation and booking terms, authorized customer stories and verified contact hours. The preview catalogue remains illustrative. No fabricated credentials, savings or reviews were added. Real-device, assistive technology, production analytics and staging integration checks remain open.


## Test procedure

Run in a clean disposable checkout on loopback only with no real credentials. Install from the lockfile and run npm run build, then npm run setup and npx wrangler dev --ip 127.0.0.1 --port 8799. Set BASE_URL to http://127.0.0.1:8799. Use a fresh emulator per suite. The fixtures consume up to ten successful enquiries per ten minutes and include MFA replay checks.

- node --test scripts/database.test.mjs exercises database and booking invariants.
- npm test -- --workers=1 runs Chrome mobile and desktop projects. The discovery tests capture the URL passed to browser share and clipboard adapters without sending it to another person. The staff publication test uses a synthetic live record in the emulator, checks its attributes in public results and archives the fixture.
- node scripts/discovery-check.mjs http://127.0.0.1:8799 checks locales, print, mobile action visibility and filter outcomes. Use the seeded catalogue before adding any departures or publications.
- node scripts/phase-audit.mjs http://127.0.0.1:8799 checks linked routes, controls, locale persistence and widths. Inspect output for overflow warnings.
- Run node scripts/p0-check.mjs http://127.0.0.1:8799 last. This check intentionally fills any remaining rate allowance.
- Run npm run lint, npx tsc --noEmit and git diff --check.

### Findings during development

The first 320px run showed a horizontal scroll caused by the translated custom quote button in French and Kiswahili. Updated wrapping and mobile grid sizing. The expanded header introduced a second summary element, so the staff test now selects the enquiry ticket explicitly. The browser sharing test now distinguishes native sharing and clipboard fallback. One early mobile Kiswahili journey logged a React connection error. The regression suite keeps the browser error assertion and includes route and stack details for diagnosis.

### Verified local results

The corrected OpenNext build and setup passed. Nine database tests passed. The link crawl covered 40 pages and the XML sitemap. The responsive sample covered ten routes or filter states at 320, 360, 390, 768, 1024, 1280 and 1440 CSS pixels. No horizontal overflow was reported and the browser error list was empty. The three-language check passed for the homepage, filtered results, trip detail and comparison at five widths each, including the print style and mobile action checks. All 12 additional filter scenarios passed. The initial connection error did not recur during the next mobile Kiswahili booking journey or a separate 27-visit Kiswahili mobile run. Its underlying cause was not isolated. With browser storage unavailable, saving reported an error and the quote action remained usable.

Playwright finished with 26 passed, 6 intentional skips for desktop-only scenarios on mobile, and 0 failures. This included guest saving, comparison limits, sharing URL checks with browser adapters stubbed, account synchronization and removal, conditional pricing and remaining seats, exact scheduled departure handoff, private documents, published feature filters, correct-email ownership, consultant assignment, quote approval, confirmation, cancellation, staff MFA and logout. Both 320px P0 form checks passed and the next synthetic submission correctly returned HTTP 429 after the local allowance was exhausted.
The final ESLint, TypeScript no-emit and Git whitespace checks passed.
