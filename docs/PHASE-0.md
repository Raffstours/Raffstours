# Phase 0 · Raffs Tours and Safaris

Scope is Git commit 56353ef and the [public preview](https://raffstours.mapichacosmo.workers.dev/). The preview reports that same revision at /release.json. This is an audit of the existing app, not approval to launch. See [requirements and backlog](IMPLEMENTATION.md). The only applicable repository instructions are in the root AGENTS.md. The working tree was clean at intake.

## Findings that change priorities

1. The quote form, data store and sign-in already exist. The public /book and /contact had zero request forms and directed visitors to call. In app/booking.tsx a non-loopback request without either Turnstile key renders this fallback. app/store.ts also rejects unverified remote submissions. The previous deployment had DB, assets and STAGE=prelaunch. Even after Turnstile is set, SITE_URL must match the actual origin rather than the default canonical host. Require a private session key and authorised staff handling before activation. Do not weaken verification to expose the form.
2. Both public sign-in screens displayed the configuration message. app/login.tsx checks for a session and, outside the development inbox, RESEND_KEY, MAIL_FROM and both Turnstile settings. app/store.ts requires SESSION_KEY of at least 32 characters. Staff additionally need an existing role and matching MFA secret. No private environment values were retrieved from the public site. R2 is not a prerequisite for D1 enquiries.
3. Existing lead flow has a real reference, review and account claim. However, the contact route shares a full safari form, the review does not explain secure tracking, and a staff member can mark an ordinary lead completed without confirming it. A repeated submission returns a reference but the client infers a hold from its earlier selection. The existing tests do not prove the complete guest-to-staff handoff in a single journey. Prioritise that proof before new commercial features.
4. No broken linked HTML routes were found. Sample content and account readiness are the main conversion gaps. Four AI scenes appear 74 times across audited main elements, including hidden lightboxes. The fourth appears 40 times. They are illustrations, not evidence of suppliers or trips. Family and unique collections show identical cards. Month and KES budget are preferences on samples, not inventory filters. Published items use configured month/party lists and optional numeric rates. Trip identity currently depends on a title. Multi-day status comes from line count.
5. Existing advantages include a working responsive menu, locale persistence, native dialog, labelled inputs, reduced motion handling, reading controls and a stable HTML slogan. Gaps include a missing skip link, h2 substitutes for main headings, small touch targets, inconsistent display of international numbers, no public alternative to account saves and wording that can imply instant booking. Desktop Chrome emulation does not certify mobile Safari, contrast, WCAG or real-user performance.

## Runtime and data map

Next.js 16.5.3 App Router with React 19, strict TypeScript, server components, client widgets and server actions. npm and package-lock.json, Node 26, webpack, Tailwind/PostCSS and app/style.css plus portal.css. OpenNext Cloudflare 1.21.2 and Wrangler 4.177.0 package the Worker. Local fonts, logo and preview WebP files ship as assets. getCloudflareContext supplies server-only bindings. See [operations](../OPERATIONS.md) for setup, role provisioning, deployment, backup and recovery commands.

| Public surface | Baseline behaviour in Chrome and source |
|---|---|
| / | Three sample cards, hero and finder. app/page.tsx, ui.tsx, layout.tsx and published.tsx combine local data with published D1 records. |
| /packages | Twelve concepts. Checked maasai-mara-safari, amboseli-safari, diani-beach-escape, tsavo-discovery and highland-retreat under /packages/. Five detail pages all returned 200. |
| /one-day-trips | Seven details returned 200 under this prefix. nairobi-national-park, lake-naivasha, hells-gate, scenic-road-trip, cultural-road-trip, corporate-team-building and school-outing. Group CTA links to planner. |
| /destinations | Eight regional detail links returned 200. maasai-mara, amboseli, coastal-kenya, tsavo, central-kenya, nairobi, lake-naivasha and hells-gate respectively linked 1, 1, 1, 1, 3, 2, 2 and 1 sample trips. |
| /family-safaris, /unique-packages, /about | Catch-all route with short placeholder editorial copy, replaceable through approved CMS page slugs. No verified team credentials. |
| /blog and /gallery | Library client search and four illustrations. Four article URLs returned 200 under /blog/ for planning-a-safari-with-children, a-morning-in-amboseli, visiting-with-care and a-day-on-two-wheels. Album dialog opens and Escape closes. |
| /book, /contact, /account, /admin | All returned 200 with the gates described above. A successful HTTP response is not a login or an enquiry. |
| /terms, /privacy, /cancellations | All draft pages returned 200. Require business and legal approval. |
| Other paths | /stories/[id] resolves live CMS items. catalog.ts maps published posts, hotels, gallery, experience, destinations, policy and package slugs. /hotels is optional. /referrals requires identity. /newsletter handles consent tokens. These conditional paths were not part of the 40-page public crawl. |

**Writes and privacy.** app/api/request/route.ts validates guest input using Zod, origin, Turnstile and a per-network limit, then batches D1 enquiries, optional holds and quotes. Dates are Nairobi calendar dates. Stored timestamps are UTC and prices are integer KES minor units. Migrations 0001–0005 add the inbox, users, sessions, content, media, plans, messages, referrals, consent, audit, settings, jobs and integrity triggers. app/sign-in.ts uses an email challenge with expiry and attempt limits, iron-session plus D1 session records and staff TOTP. work.ts and inventory.ts enforce roles. Account queries, /account/export and /files/[id] use verified identity. /media/[id] checks live references or editorial permissions. MEDIA and PRIVATE_DOCS are separate locally and absent from the public Worker. Keep local_mail, .dev.vars, .env.local and local.sql out of production. /api/jobs processes queued delivery using JOB_SECRET. No external service was used for test messages.

**Configuration.** See .env.example and OPERATIONS.md. Required names include SESSION_KEY, SITE_URL, TURNSTILE_SITE, TURNSTILE_SECRET, RESEND_KEY, MAIL_FROM and MFA_<STAFF_ID>. Optional features use STAGE, JOB_SECRET, SMS_URL, SMS_TOKEN, GA_ID, FX_URL, WEATHER_URL, CHAT_URL, WHATSAPP and approved social URLs. DEV_INBOX and MFA_LOCAL are test-only. Confirm both +254 112 634 313 and +254 790 277 008 before marketing. Do not enable WhatsApp by inference.

## Reproduction and scope

From an isolated clean checkout, use npm ci, npm run build, npm run setup, then npx wrangler dev --ip 127.0.0.1 --port 8795. Build before creating local secrets. Use a temporary path without a hash character on Windows. In the same checkout set BASE_URL to http://127.0.0.1:8795 and run npm test -- --workers=1, node --test scripts/database.test.mjs, npm run lint and npx tsc --noEmit. Never run the write suite against a remote URL. For read-only inspection use node scripts/phase-audit.mjs https://raffstours.mapichacosmo.workers.dev. Screenshots go into test-results.

Public Chrome checked 40 distinct linked paths, all 200. No reported page errors or horizontal overflow across home, catalogue, Mara detail, book, contact, account, admin and gallery at 360, 390, 768, 1024 and 1440 CSS pixels. Previous/next, contrast, larger text, reload persistence, Kiswahili, French, English and gallery Escape passed. This measures layout overflow, not every possible overlap. Clean npm installation reported zero vulnerabilities and a deprecation warning for ESLint 9.39.5.

## Change and launch protocol

Keep this work local. Main pushes trigger Workers Builds independently of GitHub Actions. For an approved release, review changes on an isolated branch, test a clean copy, export and restore D1 into a disposable database, compare counts/permissions, apply only reviewed additive migrations and verify old code tolerates them. Roll back application changes using the last compatible Worker version. Preserve new records, avoid dropping columns or indiscriminately restoring old data. Reconcile media keys against protected backups. A remote recovery rehearsal is still required.

For a separately approved domain move, verify control and rights to raffstours.com, zone records, branded email authentication and TLS. Rehearse on independent staging bindings. Configure SITE_URL, Turnstile hostnames, canonical/OG/sitemap, redirects preserving path and safe query strings, private noindex and sender verification together. Keep preview non-indexable. Test HTTPS, legacy URLs and mail before cutover, retain prior routing for rollback, and enable indexing only after approved content and policies replace drafts. No DNS, charges, real mail, approval or remote migration in this phase.


## Phase 0 local results

Using the isolated commit and port 8795, npm ci, npm run build, npm run setup, npm run lint and tsc --noEmit passed. The Worker completed six database tests and 17 browser checks. Three desktop-only cases were skipped on mobile. These included form failure/edit, duplicate submission, missing media under throttling, guest family quote, empty results, both additional locales, account boundaries, MFA, content publication, seat contention and private invoices. This baseline predates the new lead migration. No public form was submitted.

The next checkpoint is a single verified journey across guest, staff and account contexts with two negative controls. An unrelated verified email cannot claim the reference, and a customer cannot retrieve the staff note from either account HTML or the export.
