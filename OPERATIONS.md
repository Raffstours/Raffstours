# Raffs Tours and Safaris · operator handbook

## Run locally

Node 26.15.1 and npm 11 were installed machine-wide. Open PowerShell in the project folder. Use fake identities and dummy records only. Do not expose development servers or development inboxes to a network.

```powershell
npm.cmd ci
npm.cmd run setup
npm.cmd run dev -- --hostname 127.0.0.1 --port 3010
```

Setup generates private local secrets in .env.local and .dev.vars when neither exists, runs all numbered D1 migrations and adds the local owner. It never provisions a production identity. Preserve both files across restarts. Start from a fresh terminal to pick up the global Node installation.

## Try the accounts

1. Open http://127.0.0.1:3010/admin and enter owner@example.invalid.
2. After requesting a code run `npm.cmd run inbox` in another terminal in the same folder. Use the newest matching email code and current authenticator code. The email code expires after ten minutes. The authenticator changes every 30 seconds and cannot be reused. Run the command again for a fresh authenticator code. Never send these codes to anyone.
3. In a separate private browser window visit /account and use a different test address, for example family@example.invalid. Request the code and use the inbox command again. This passwordless flow handles both sign up and returning users. Regain access with a fresh code sent to the verified inbox.
4. Save an itinerary or favourite a package. Open a trip, review the quote request and submit it. In My journeys expand the request to contact staff. Guest records require both the reference and a verified matching email. Phone-only requests stay with staff.
5. In Admin → Requests search the reference. Open the row to follow up or send a message. Enter one quote item per line as `description | amount` using KES. Each quote creates a new snapshot with seven days of validity. Create an invoice for a linked account with a current quote. It is a private text document, never a payment receipt.
6. Admin → Dates creates a flat per-traveller departure price and seat limit. Only use approved prices. A scheduled request obtains a 15-minute hold with a quote calculated by the server. Expired holds no longer count towards capacity. Staff must confirm before expiry. Other requests need manual confirmation and carry no guarantee.
7. In Media upload approved photos with alt text and attribution. In Content choose a type, a unique lowercase hyphenated slug and a photo. Save a draft to preview. Publish to list it on the relevant page. Editing a published item and saving a draft keeps the old public version until publication. Archive removes it. A gallery entry accepts an 11-character YouTube video ID in the extra field. Only use approved captioned videos. Hotels take the numeric star rating in that field.
8. In Content open Translations and enter the Kiswahili and French titles, body and details. Blank translations use the source content. The Trip information panel sets eligible months and party types. Leave both empty for unrestricted discovery. Staff-written notes, trip names supplied by the owner, quote line items and messages are preserved exactly as entered. Use Media → Translations for alt text and captions. Wide photos produce a 640-pixel WebP variant for mobile where supported.
9. Expand a departure to update capacity, price or availability. Existing quotes remain unchanged. Expand a request for a private note and a follow-up date. Choose Follow-ups due in the requests filter to view reminders. Sign in under Account → Profile for JSON export and session revocation. Invoices use the request language and remain available only to the owner.
10. Editors manage content, media and departures. Booking agents manage enquiries and quotes. Administrators additionally manage settings and audit history. Sign out before switching roles.

## Verification

Use the installed Chrome browser. The Playwright tests write fake data to the local D1 and R2 emulators. The staff workflow waits for a new authenticator time step if necessary. Run the suite with one worker. Never direct tests to a live tenant.

```powershell
$env:BASE_URL='http://127.0.0.1:3010'
node --test scripts/database.test.mjs
npm.cmd test -- --workers=1
npm.cmd run lint
npx.cmd tsc --noEmit
$env:TEMP=$env:TMP=(New-Item -Force -ItemType Directory .local-build).FullName
npm.cmd run worker
npx.cmd wrangler dev --port 8791 --ip 127.0.0.1
```

Use a temporary path without # on Windows. Prefer Linux CI for release builds.

## Cloudflare staging

Create isolated D1 databases and MEDIA and PRIVATE_DOCS R2 buckets with the names in wrangler.jsonc. Keep both private. Set the two real database IDs. Set STAGE to staging only on staging. Restrict staging to authorised reviewers. Verify SITE_URL including scheme, without a trailing slash. Configure Workers Secrets per environment with `npx wrangler secret put NAME --env staging`. Never deploy .env.local, .dev.vars, local.sql, DEV_INBOX or local credentials.

- SESSION_KEY needs a unique random value of at least 32 characters per environment. RESEND_KEY and MAIL_FROM require a verified sender. TURNSTILE_SITE and TURNSTILE_SECRET must correspond to the same approved hostname. Remote sign-in and request verification fail closed without the required configuration.
- Provision staff after verifying identity. Have the person sign in via /account first. A trusted D1 operator checks the email and account ID. Store a unique Base32 TOTP secret in their authenticator and a Worker secret named MFA_ followed by the uppercase user ID with hyphens converted to underscores. Use SHA-1, six digits and 30 seconds. Update users.role to editor, agent or admin by exact ID and delete that user's sessions. Revoke staff by deleting sessions and changing the role to traveller. Replace lost authenticators only after independent identity verification.
- Optional variables are listed in .env.example. WHATSAPP needs a verified 254 number. Social and CHAT_URL links require approved HTTPS URLs. GA_ID is opt-in. SMS_URL must accept authenticated JSON POST with to and text and honour Idempotency-Key. Set SMS_TOKEN separately. Require a server scheduler to POST /api/jobs with Bearer JOB_SECRET every five minutes for delivery retries, or use the dashboard retry button. Check failed jobs manually. The dashboard’s retry action also works with the local inbox. Never use the local inbox in staging.
- FX_URL should return numeric usd and eur per KES and ISO time. WEATHER_URL accepts a {place} placeholder and returns numeric c, summary and ISO time. Stale responses are hidden. The header language picker uses the lang cookie to select English, Kiswahili or French. The original trip identifiers, month names and party values stay stable in stored records. The text in app/dictionary.json and app/translate.ts covers built-in content and controls. Review the translated legal drafts before publishing.

```powershell
npx.cmd wrangler d1 migrations apply DB --env staging --remote
npx.cmd wrangler d1 execute DB --env staging --remote --file=staging.sql
npm.cmd run worker
npx.cmd wrangler deploy --env staging
```

Staging seed is optional and contains labelled demonstration content. Never use it on production. Do not change DNS or release to production until the owner approves. Review storage, Worker, email, SMS and scheduler charges before enabling.

## Schema and recovery

```mermaid
erDiagram
 users ||--o{ sessions : authenticates
 users ||--o{ favourites : saves
 users ||--o| plans : drafts
 users ||--o{ referrals : invites
 users ||--o{ points : earns
 users ||--o{ audit : changes
 users ||--o{ media : uploads
 users o|--o{ enquiries : owns
 enquiries ||--o{ messages : contains
 enquiries ||--o| holds : reserves
 departures ||--o{ holds : limits
 enquiries ||--o{ quotes : prices
 quotes ||--o{ invoices : documents
 enquiries ||--o{ ledger : tracks
```

Content stores separate draft and live JSON. Media IDs reference R2 objects. Invoice keys are served only after a live ownership check. Challenges, subscriptions, jobs and settings are separate tables. Dates use Nairobi calendar days and database timestamps use UTC.

Before migrations export D1 to an encrypted location outside the repository with `npx wrangler d1 export DB --env staging --remote --output backup.sql`. Restore to a fresh isolated database, compare counts, references and object permissions before switching bindings. Keep separately protected R2 originals, invoice backups and metadata. Recover by matching object keys and validating MIME types and ownership. Monitor 5xx rates, failed notifications, D1 capacity and R2 errors. Roll back to the previous compatible Worker version via Cloudflare, then restore data separately if necessary.

## Release checklist

- Verify domain ownership, logo, orange, phone numbers, WhatsApp, office and social links. Obtain rights for real photography and remove generated previews. Review every itinerary, rate, inclusion, age limit and hotel. Confirm team story, testimonials and editorial translations.
- Replace legal drafts after Kenyan and applicable GDPR review. Agree retention periods for enquiries, auth records, marketing consent, audit history and backups. Verify identity before any export or correction. Search by verified user ID and linked references, redact third-party messages, log the request, remove applicable D1 rows and private files, and track backup expiry. Restrict access to authorised staff.
- Verify sender, Turnstile, analytics consent, notification retry schedule, accessibility, performance and disaster recovery against staging. Recheck private downloads and staff roles there. Live integrations remain unverified.
- Payments, payment reporting, refunds, deposits, reward credits and reversals remain off. No live payment credentials are needed yet. Reward rules and deposit schedules need approval. The proposed development timeline, testing window and support period are commercial proposals only.


## Catalogue publishing checklist

1. In Content, create a package and write one non-empty line per day in Body. Use the same day count for each translation. A single day appears under /one-day-trips/{slug}. Multiple days use /packages/{slug}. Changing the day count across this boundary changes the URL. Keep the source title consistent with scheduled departures.
2. Enter verified pickup times, group limits, stays, child policies, inclusions and exclusions in Details. Use the destination field consistently across packages, destinations and related articles. For a destination outside the built-in regions, enter its region in Extra.
3. Select a cover and up to 12 additional images under Gallery. Review translated captions, check the private preview, publish and use View published entry. Test the enlarged photos with Enter and Escape. Archive withdraws the listing. Cached public media may remain visible for five minutes.
4. Use type Page and one of the slugs about, privacy, terms, cancellations, family-safaris or unique-packages to replace the introductory page. Get legal approval for policies. Check each language after publishing.
5. Apply migration 0005 with the other migrations before deploying the updated booking form. Test a controlled departure with two separate browsers. A 409 indicates insufficient availability. A 412 requires a fresh price review. Retry an interrupted submission on the same review screen to reuse its reference.
6. For a Worker link check, wait for the build to finish, start the local Worker, then set $env:BASE_URL='http://127.0.0.1:8791' and run node scripts/links.mjs in another terminal. Rebuilding replaces the generated assets, so do not crawl while a build is running.

## Cloudflare Workers release

The existing Worker is named raffstours. The production environment binds the dedicated raffs-production database. Migrations 0001 through 0005 have been applied remotely. Do not run the local or staging seed against it.

Use a clean checkout without dotenv files. Run npm ci and npm run deploy. This runs the OpenNext build before targeting production explicitly. For the connected Cloudflare Workers Builds project, keep main as the production branch, the build command empty and the deploy command set to npx wrangler deploy. During npm installation on Workers Builds only, scripts/workers-build.mjs runs the OpenNext build and writes the source commit to /release.json. On main it resolves the production bindings in the disposable checkout. Keep npm lifecycle scripts enabled. Apply any new D1 migrations separately before pushing code that depends on them. The normal build command compiles the adapter, which calls build:next internally. Keep the top-level Wrangler configuration for local development.

The public workers.dev preview uses STAGE=prelaunch to show the sample catalogue and exclude the site from indexing. Do not accept online reservations until SITE_URL matches the public origin and both Turnstile keys are installed. Without them the site directs visitors to call. Sign-in also requires a Worker SESSION_KEY, RESEND_KEY and verified MAIL_FROM. Never use local credentials remotely.

Before enabling staff uploads and invoices, enable R2 and create the separate private buckets raffs-production-media and raffs-production-private-docs. Bind them as MEDIA and PRIVATE_DOCS in env.production.r2_buckets. Deploy again and check file access. Once the company has approved the catalogue and policies and the domain is ready, set STAGE to production, configure SITE_URL and check all canonical URLs and robots rules before launch.

## Local enquiry update

Read [the P0 walkthrough and setup gates](docs/P0-BOOKING.md) before upgrades. Apply both 0006 and 0007 for this version. Migration 0006 adds a nullable consultant and protects lead outcomes. Back up D1 before upgrades. Test migrations against an isolated database, then apply locally using npx wrangler d1 migrations apply DB --local. Do not release code to main until the approved target database is ready. The new admin query reads the consultant column. If rolling back keep the column, index and trigger, verify compatibility with the old workflow and preserve any resolved messages. No downgrade should erase enquiries.

Use separate browser profiles for a guest and staff. Select a sample itinerary, enter an address ending in .invalid, review and submit. Save the RF reference. For private tracking, sign in with the matching verified email and link the guest request. A phone-only message requires manual follow-up. Under Requests search by reference. Assign to me claims an unassigned lead. Follow-up date and private note are internal. Use the conversation after account linking for replies. General enquiries can be reviewed and resolved, never confirmed as trips. Migration 0007 also requires consultant assignment, traveller approval of the current unexpired quote, an active hold where applicable, a supplier reference and an end date. Only the assigned consultant can attest to confirmation or completion. Independently check supplier evidence. No payment or legal acceptance is inferred. Never issue an invoice as a receipt.

Remote forms require an exact HTTPS SITE_URL, SESSION_KEY and TURNSTILE_SITE plus TURNSTILE_SECRET. Keep them unavailable until the team can sign in and follow up. In addition configure RESEND_KEY, MAIL_FROM, staff roles and individual MFA secrets. Provide secrets via the environment manager, never in tickets or chat. Verify support numbers, handling hours and contact consent text. No response-time guarantee or automated customer mail is part of this test.

## Phase 2 content and reviews

See [the staff publishing and rollback guide](docs/PHASE-2.md). This build requires migration 0008 before it serves the homepage. The 66 seed records are private editorial drafts. Use the existing Content tab, retain the original slugs, save a draft first and verify rights and rates before any approval. The preview website remains separate from the live catalogue. Manage customer reviews under Content. Reviews require affirmative consent from the owner of a completed trip, then explicit moderation. Archived pages and deleted links do not revoke rights for a file still used by a different live entry. Review all uses when withdrawing media.

## Phase 3 local workflow

See [Phase 3](docs/PHASE-3.md) for migration 0009, local test setup, quote approvals, assisted requests, waiting lists and cases. For this version, assign the ticket before preparing terms, capture the complete itinerary and policy, and begin supplier checks after traveller approval. Scheduled seat estimates require written terms before approval. Private invoice files are pro forma only. No payment processor is connected.

## Phase 4 local operations

Follow [Phase 4 staff and traveller instructions](docs/PHASE-4.md). Roles added through Team use the existing MFA binding and a verified account. Review people with legacy roles separately. Confirm access from a separate browser after any staff change. Internal expenses are denominated in KES and do not constitute payment events. Treat downloaded reports as private. Run the protected jobs endpoint only from an authorized scheduler, as it now also checks due publications and opted-in reminders.

For local acceptance, use a fresh disposable checkout named desk-test without a .git directory, local credentials or data from another environment. Install the locked dependencies, build before local setup and use a dedicated .roles persistence directory for the additional test. The script needs the setup-generated development inbox plus separate synthetic MFA values. Never copy these values to staging or production. Start Chrome tests from a second terminal in the same temporary directory.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run setup
node -e "const fs=require('fs'),{Secret}=require('otpauth');for(const id of ['OPS','FIN','HELP','CONTENT','EXPIRED'])fs.appendFileSync('.dev.vars','MFA_'+id+'='+new Secret().base32+'\n');fs.appendFileSync('.dev.vars','JOB_SECRET='+require('crypto').randomUUID()+'\n')"
npx.cmd wrangler d1 migrations apply DB --local --persist-to .roles
npx.cmd wrangler d1 execute DB --local --persist-to .roles --file=local.sql
npx.cmd wrangler dev --ip 127.0.0.1 --port 8808 --persist-to .roles
node scripts/operations-check.mjs http://127.0.0.1:8808 roles
```

Use a fresh disposable directory for each run. The checks create synthetic users, cases, bookings, cost entries, local messages and a scheduled FAQ. The original browser suite and database tests are separate. Never run automated form submissions against the public site.

## Reply email and sender migration

On an approved release, back up D1 and rehearse 0011_reply_notifications.sql on a recovery copy. Apply it before deploying the updated Worker. Avoid sending messages during cutover. An older Worker can still insert a message without sender context, which will have a neutral label and no reply job. Do not drop the new columns on rollback. Once migrated, inspect the original internal test thread and, if its two messages match, run scripts/repair-prelaunch-thread.sql on the approved database. Expect exactly two rows changed once and zero on a repeat. Verify labels and unchanged message and job counts. Other uncertain rows require independent evidence. Never infer a role from the user's current privileges alone.

- Under Staff → Settings, inbox must be enabled for messaging and email must explicitly be on for delivery. Enabling email also affects other existing transactional jobs. Review queued work before changing this switch. Leave payments and deposits disabled.
- A traveller reply targets the assigned reservations consultant. With no assignment, one administrator is selected by ascending ID. Keep queues assigned to monitored accounts. Invalid or revoked assignments do not receive mail. A staff or support reply targets the verified owner with recorded consent, excluding phone-only requests. A typed guest contact never receives a thread notification. Old replies are not replayed when the guest links later.
- The same author and recipient, an opt-out from booking updates, and a disallowed preview recipient suppress delivery. Use My Raffs → Profile to manage booking updates. The inbox remains authoritative. Thread messages have a 30 per user per 10 minute limit. The support dashboard retains its separate limit.
- Each eligible message and its delivery job commit together. The immediate attempt processes only that message. Recipients are checked again at dispatch. A reassignment invalidates a queued job for the old consultant. Read the thread directly after reassignment. The existing job runner leases attempts for five minutes and marks a job failed after six unsuccessful sends. A sent job means provider acceptance, not confirmed inbox delivery. Monitor the provider and run the protected scheduler or use Retry due notifications. Do not put credentials or full message bodies in logs.
- Confirm SITE_URL, MAIL_FROM and RESEND_KEY in the relevant environment. Keep the pre-launch mailbox restriction until a verified domain and approved rollout exist. To verify both directions use separate authorized staff and traveller identities. Send one message each way, reload both views and verify labels, reference, links, no private text and delivery status. Test a phone-only enquiry and opt-out. Check that retrying jobs does not duplicate mail. Never use real customer records for the automated suite.
