# Raffs Tours and Safaris website audit

The review uses the supplied master prompt with two owner decisions. The canonical host is raffstours.com. Payment integration starts after the domain purchase.

## Public preview deployment

The [Cloudflare preview](https://raffstours.mapichacosmo.workers.dev) uses Worker version `34af5f99-fa73-405a-abd3-46680ae8e8b1` and a new D1 database with migrations 0001–0005. The release was deployed directly from an isolated source copy. It excludes local credentials and local seed records. A clean npm install reported zero vulnerabilities. All 11 public checks in scripts/verify-release.mjs returned HTTP 200, including the sign-in pages. Sign-in itself requires configuration. Enquiries are by phone during prelaunch. See OPERATIONS.md for the remaining service and domain setup.

## What to review locally

| Area | Implemented behaviour and review notes |
| --- | --- |
| Identity and homepage | The supplied logo, slogan, Kenyan telephone links, slideshow, finder, featured catalogue and family and custom trips are available. Preview artwork must be replaced with approved photographs before release. Testimonials require published content. |
| Catalogue | Destinations group by region. Published packages use one non-empty itinerary line per day. One day uses the one-day section. The source itinerary determines the URL for all languages. Published entries have canonical routes and sitemap entries. Catalogue filters retain party and month. Unknown prices require a quote. |
| Editorial pages | Staff can publish destination, package, experience, blog, gallery, hotel, FAQ, testimonial and page content. Shared page slugs and album instructions are in OPERATIONS.md. Legal copy remains a draft. Contact uses the custom enquiry form and telephone links. |
| Reservations | Guests and signed-in travellers can review an enquiry. A departure uses its current integer KES minor-unit rate per traveller. Extras are quoted separately. The server checks child age-band totals and contact method, issues references and deduplicates retries. A price change invalidates the review. Controlled departures use 15-minute holds. Other requests need staff review. |
| Accounts | Email codes, verified guest linking, saved plans, favourites, request history, messages, invoice downloads, account export and session revocation use local bindings for testing. Staff use a second factor and role checks. Staff actions include requests, follow-ups, quotes, publication and settings. |
| Content and media | Draft and live versions are separate. Albums use the existing media library. Private draft images require staff access. Invoice files use a separate bucket and ownership checks. Failed invoice database writes check for an existing record before removing an orphaned file. |
| Languages and accessibility | English, Kiswahili and French are available. Translations of CMS titles, body, details, alt text and captions are entered by editors. Untranslated fields fall back to the source. The mobile menu moves keyboard focus and restores it on Escape. The hero keeps its text and actions when the photo fails. |
| Optional services | Local and staging options include the planner, estimator, hotel requests, accessibility controls, inbox and reports. Referrals and consent records are stored locally. External sending, remote weather and exchange rates, analytics, chat and social links require approved configuration. Reward issuance and deposits stay disabled. |
| Infrastructure | OpenNext, Wrangler, numbered D1 migrations and separate public and private R2 bindings are configured. Scripts, CI, backup instructions, training and release decisions are in OPERATIONS.md. Local tests use synthetic records. |

## Limits of the review

- The CMS uses editorial text for route notes, pickups, accommodation, age rules, group limits, inclusions and exclusions. An editor must verify each offering. Publishing does not establish that a supplier has confirmed availability. Departure prices are flat per traveller. Custom pricing requires a staff quote.
- Live booking availability is read from D1. Public pages are rendered dynamically. No separate shared HTML cache or paid image delivery service was activated.
- No external payment sandbox or live payment service was tested. Payment adapters, callbacks, refunds, receipts, deposit collection and payment reporting are deferred together. An invoice is a request for payment only.
- Domain and DNS, remote Cloudflare resources, sender and anti-abuse credentials, WhatsApp, office location, social profiles, captions, photo rights, approved package data and policies remain launch dependencies. Do not enable rewards without eligibility and reversal rules.
- Browser checks cover selected journeys. They do not certify WCAG conformance, legal compliance, real-world performance percentiles, translation quality, provider delivery or recovery from a production outage.


## Local verification results

| Check | Result |
| --- | --- |
| Lint, TypeScript and Git whitespace checks | Passed |
| SQLite migrations and database invariants | 6 passed including seat expiry, price changes, uniqueness, quote protection and consent history |
| Chrome on Next.js with local D1 and R2 | 8 passed. Both viewport sizes covered Kiswahili, French and account boundaries. Staff publishing, the last-seat race and private downloads ran on desktop. |
| Next.js production build and OpenNext bundle | Passed. Wrangler served the built Worker on loopback port 8792. |
| Chrome on the local Worker | 9 passed. Mobile and desktop covered enquiry review and recovery, missing hero on a throttled connection, family quote submission and empty results. Duplicate submission ran on desktop. |
| Worker link crawl | 46 unique local paths checked with no failures after the final build. The crawler excludes framework bundles, external URLs and query variations. |

The three skipped mobile cases are desktop-only tests described above. The publishing test used the local administrator and a single cover image. It did not exercise every editor role, album combination or supplier workflow. The tests created local demonstration enquiries and media. Do not copy the local database into production.
