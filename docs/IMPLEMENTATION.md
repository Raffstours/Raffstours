# Raffs implementation tracker

Baseline commit `56353ef`. Source of requirements is the owner’s December 2026 Master Implementation Prompt, sections 1–10. Follow the numbered rows below in conjunction with [the audit](PHASE-0.md), [operations guide](../OPERATIONS.md) and [previous release checks](../AUDIT.md). No release approval is implied. A push to main publishes automatically.

**Working** means an existing path with evidence. **Partial** names the usable portion first and lists the remaining gap. **Missing** means no end-to-end path was found. **Blocked** identifies an outside input. Status is local unless public is specified. A test of one UI state does not validate all the commercial rules behind it.

The deployed pre-launch baseline is `6937dba`, including [Phase 3](PHASE-3.md), [Phase 4](PHASE-4.md) and restricted authentication. The [reply update](#reply-attribution-and-email-notifications) is local on `codex/reply-notifications`. See [Phase 1 discovery](PHASE-1.md) for the preceding release candidate. See [P0 booking acceptance and configuration](P0-BOOKING.md) for the current workflow. Phase 0 results below are historical.

## Order and exit conditions

| Priority | Next checkpoint | Evidence required |
|---|---|---|
| P0 | Preserve baseline, test responsive layouts and isolate the test DB | Phase 0 report and rerunnable checks |
| P0 | Guest enquiry and contact through staff follow-up | One reference per submission, actual D1 write, staff retrieval, private notes excluded from customer view, verified account link, status and reply survive reload |
| P0 | Public readiness | Turnstile, matching site origin, separate secrets, verified staff sign-in and an owner-approved process for responding. Fail closed and keep phone fallback until ready |
| P1 | Navigation, discovery, trustworthy catalogue, legal and international content | Locales, filters and details agree, approved content only, no false costs or availability, assistive technology review |
| P1 | Quotes, inventory and portals | Authorised revision, exact version acceptance, approved conditions, expiry and competing reservation tests |
| P1 gated | Payment and launch | Signed sandbox events, settlement and reconciliation evidence, legal review and separate approval |
| P2 | Planner, matching, comparisons and seasonality | Verified route, rate and supplier inputs, private drafts, useful fallback and CRM handoff |
| P3 | Groups, support, memories, operations and growth | Privacy, permissions, monitoring, staffing and commercial rules |

## 1 · Brand and discovery

| Ref | Status | Evidence and remaining requirements |
|---|---|---|
| 1.1 | Partial | discovery.css adds shared card, panel, radius, spacing and elevation rules. Existing type, brand, keyboard focus, reading preferences, hero, motion and gallery controls retained. Review with assistive technology and real devices before launch. |
| 1.1 imagery | Blocked | Preview disclosure retained. New catalogue uses responsive published media via Photo and lazy WebP samples. Need original licensed, location-matched photos, captions, credits and rights. |
| 1.2 | Partial | Existing routes, keyboard menu, Explore submenu, account, footer links and contextual mobile quote action. Verify operating hours, official email, WhatsApp and other channels before publication. |
| 1.3.1–4 | Local implementation | Slogan and hero preserved. Destination, month, party and year in finder. Counts in expanded filters. Factual planning strip and curated cards with durations, itinerary highlights and conditional KES/quote display. |
| 1.3.5–9 | Partial | Destination explorer, six experience links, custom itinerary request and process explanation. Only real active departure records can show inventory. Additional collections need approved content and supplier evidence. |
| 1.3.10–12 | Partial | Existing published stories, gallery, travel guide links, practical FAQ, newsletter flag and footer. Await verified stories, media rights and sender setup. |
| 1.4 filters | Local implementation | explore.tsx combines samples in preview with published trips. URL filters, date validation, party counts, scheduled capacity, KES basis, region, style, accommodation, activity, conditional pickup and accessibility. Admin Trip information stores optional verified fields in existing versioned JSON. Unknown rates stay quote-only. |
| 1.4 discovery | Partial | Cross-catalogue search, synonyms, counts, sorting, chips, three-trip comparison, device shortlist, account merge, safe share and print. Existing analytics gate includes catalogue, detail and enquiry events. Verified branded PDFs, production metrics and real catalogue acceptance remain open. |

## 2 · Catalogue and evidence

| Ref | Status | Evidence and remaining requirements |
|---|---|---|
| 2.1 publishing | Local implementation | Existing keyed draft/live snapshots with dated verification, evidence confined to draft, separate publication attestation, audit, public source and up to 16 linked published IDs. Published package day-class changes blocked. Existing title-based departure joins still need ID migration. |
| 2.1 trip fields | Local implementation | product.ts, product-fields.tsx, product-view.tsx, story route. Day rows, meals, rooms, vehicle, guide, suitability, activities, schedule alternatives, logistics, inclusions and policy version fields. Additional editorial text uses its supplied language. Staff to supply approved translations and details. |
| 2.1 pricing | Partial | Dated per-person KES reference rates and conditional seasonal unit subtotals in KES, USD, EUR and GBP, with required terms, charges and eligibility. Scheduled flat KES holds stay separate. Automated age, occupancy, residency and supplement calculation needs approved commercial rules. |
| 2.2 | Private drafts | 0008 seeds 12 current itineraries, 39 private proposals including five signature concepts, and 15 guide drafts without altering existing records. No new inventory. Commercial campaigns, vouchers and cross-border offers remain gated. |
| 2.3 | Partial | Eight preview introductions, regional list, related trips, CMS destination facts, optional public map link, dated entry and transfer fields. Owner-approved geography, map pins, media and verified fees still needed. |
| 2.4 | Local implementation | Shared trip template, breadcrumb, at-a-glance summary, ordered days, downloaded text, print, save, compare, share, linked material, desktop summary, mobile quote and scheduled inventory. Staff must populate individual products. |
| 2.5 media/editorial | Partial | Category, destination, activity and search filters, source/date, author, outline for long posts, video transcript requirement, permission evidence, media credit, private draft and archive. No media licensed during this phase. |
| 2.5 trust | Partial | Help centre, accessibility statement, private feedback route, optional company facts, owner-only completed trip submissions with consent, staff moderation and response, withdrawal and source labels. Credentials, published feedback, complaint service levels and owner content still need evidence. |

See [Phase 2 catalogue operations and verification](PHASE-2.md).

## 3 · Enquiries to reservations

| Ref | Status | Evidence and remaining requirements |
|---|---|---|
| 3.1.1–4 | Partial | Guest and assisted forms retain discovery context, dates, day count, pickup and drop-off, interests, party, age bands, accommodation, extras, budget and contact timing. Phone verification remains external. |
| 3.1.5–7 | Partial | Validated, rate-limited and idempotent intake, separate contact flow, consent, tracking, assignment and staff response verified locally. Verified account acknowledgements use the existing optional job queue. Guest receipts remain on screen. Delivery and staffed coverage require acceptance. |
| 3.2 | Partial | Immutable KES versions, private draft, itinerary, deadline, party, fees, exclusions, policy snapshot, deposit and balance calculation, approval, decline, revision, withdrawal, verified read access and browser PDF printing. Owner approval of legal terms, direct PDF downloads, verified seasonal ranges and binding multi-currency pricing remain open. |
| 3.3 | Partial | Timed departures and minimum allocations, atomic seat guards, assisted intake, waiting list, supplier checks, confirmation evidence, date protections and cancellation reason. Cross-departure resources, post-confirmation amendments, disruption automation and instant booking remain open. |
| 3.4 | Blocked | Offline hosted-provider contract and decision tests cover amounts, partial settlement, duplicates and mismatches. No live or sandbox provider. Need merchant approval, authenticated callbacks, durable ledger, returns, retry, receipts, reconciliation, disputes, refunds, security review and full sandbox matrix. |
| 3.5 | Partial | Message threads, sender attribution, change requests, complaints and staff reply requirement. Local reply notices use the retry queue. Live reply delivery and separate marketing remain open. Verify delivery, reminder scheduling, escalation hours, emergency channels and payment-specific messages before launch. |

## 4 · Accounts and operations

| Ref | Status | Evidence and remaining requirements |
|---|---|---|
| 4.1 | Partial | Passwordless accounts, MFA and verified quote access. Phase 4 adds scoped grants, invitation expiry, session rotation, revocation, authentication audit and role checks. Configure real MFA, recovery and retention procedures separately. |
| 4.2 | Partial | Trip filters, change topics, activity, shared proposals, print, owner-only offline briefing, checklist, profile, reminders, export and privacy review. Financial documents depend on verified payments. No automated erasure or unverified vouchers. |
| 4.3.1–3 | Partial | Database-driven overview, queues, consultant assignment, intake tags and scheduled CMS publication. Full campaign attribution, policy history and external scheduling remain open. |
| 4.3.4–6 | Partial | Assisted reservations and inventory, dated dispatch, seat and conflict checks, assigned team, lodging, pickup and operations notes. Need supplier contracts, fleet records, emergency procedures and shared room inventory. |
| 4.3.7 | Partial | Finance access, KES contract and expense report by departure, estimated margin and restricted CSV. Payment reconciliation, bank imports, refunds and accounting sign-off remain gated. |
| 4.3.8–11 | Partial | Support claim, resolution, sender-aware first reply reporting, preferences, reply notifications, reminders and governance. More attribution and campaign tools, verified contacts and external services remain open. |

## 5–7 · Planning, international readiness and quality

| Ref | Status | Evidence and remaining requirements |
|---|---|---|
| 5.1 | Partial | widgets.tsx and plans table support saved, reorderable day lists and a quote link. Need guided inputs, verified route/transfer and age constraints, travel pace, pricing assumptions, map/list, protected sharing and draft PDF. |
| 5.2–3 | Missing | Explainable catalogue match, surprise alternatives, true-cost comparison, dates and compatible price bases, restart and private shortlist. |
| 5.4–5 | Missing | Weather hook and chat URL are not a sourced season explorer or grounded help tool. Require reviewed conditions, date/source, variability, escalation and privacy. |
| 5.6–7 | Missing | Scoped group links, RSVP, redacted aggregates, revocation, individual liability, passport, journal and consent-based recommendations. Existing referral ledger does not authorise rewards. |
| 6.1 | Partial | wrangler.jsonc and OPERATIONS.md. Worker active, separate staging ID unresolved. Domain ownership, redirects, TLS, sender DNS, Search Console and remote recovery exercise blocked. |
| 6.2 | Partial | locale.ts, translate.ts, dictionary.json and guide.tsx. Three cookie locales, optional indicative USD/EUR and KES records. Need editorial review, consistent locale formatting, hreflang, supported currencies/GBP, arrival and sourced planning centre including travel, entry, accessibility, insurance and health links. |
| 6.3 | Blocked | Draft policies exist. Company evidence, complaints, privacy, retention, transfers, children, breach procedure, responsible practices and reviewed terms/consent versions required. |
| 6.4 | Partial | layout metadata, sitemap, robots, JSON-LD and consent-controlled analytics. Need real heading hierarchy, richer social cards, schema validation, preview exclusion for events, privacy-safe funnel, approved campaign links, international/local content and verified review profiles. |
| 7.1 | Partial | Strict TS, prepared D1 statements, session roles, private download checks, media validation, headers and responsive styles. Need query batching, upload moderation, auth audit, retention, restore drills, assistive tech and measured field performance. No field scores inferred from Chrome. |
| 7.2 | Partial | tests and scripts/database.test.mjs cover selected journeys. See test register. No sandbox, real Safari, screen reader, full permission matrix or disaster exercise claimed. |
| 7.3–4, 8–10 | Partial | See operations checklist and Phase 0 report. Before launch verify contacts, staffing, rates, media, policies, approval gates, monitoring, outage/escalation process, rollback and owner training. No automatic approval for production. |


## Verification register

- [x] Chrome read-only preview crawl, responsive sample, locale and reading preference persistence, gallery close, next/previous (scripts/phase-audit.mjs).
- [x] Clean Worker build, local migrations and isolated SQLite unit tests for expiry, capacity, concurrency guards, price changes, immutability, consent and referrals.
- [x] Guest handoff from filtered card to live local staff reply, private follow-up and correct account ownership.
- [x] Separate contact request, realistic follow-up, no invented travel party.
- [ ] Full discovery, media rights and editorial review, private sharing, maps, content verification, eligibility and quote acceptance.
- [ ] Expired invitation links, role matrix including finance, support and operations, staff lifecycle, structured reporting.
- [ ] Planner constraints, international settings, field performance, accessibility assistive technology, schema, privacy review, restore and incident rehearsal.
- [ ] Merchant approval, provider sandbox, callback mismatch/replay, partial collection, refunds, disputes and reconciliation. Do not enable payment.
- [ ] Owner-approved release, independent staging, production smoke checks and monitoring sign-off.

## Historical Phase 0 checkpoint

- Baseline build, setup, six SQLite tests, 17 browser checks, lint and type checks passed. Three mobile duplicates were skipped. See PHASE-0.md for scope.
- Updated code uses the existing request endpoint and D1 transaction. app/request.tsx accepts travel style, pickup and contact time and switches to a shorter message-only form at /contact. The message is not a reservation. Validation rejects missing submission identifiers, invalid dates, travel fields on general enquiries and an empty message. Reloading the page starts a new form. Retrying on the same review screen reuses the identifier. The server returns the stored timestamp and current unexpired hold on repeat requests.
- app/store.ts and booking.tsx require the matching HTTPS origin, session key and human verification keys off loopback. The older prelaunch Worker is unchanged. app/lead.ts and work.ts restrict actions based on request type and status. The button for assignment is a staff self-claim, not a general staff reassignment system. The account owner can claim an email enquiry with the reference and a verified matching address. No public lookup by reference is offered.
- Migration 0006 is additive. Existing local D1 was exported to the ignored .wrangler directory before upgrade. In a separate in-memory SQLite connection, foreign key checks were suspended only during import because the export refers to users before creating it. Checks were enabled before upgrade. Comparing reference, status and request before and after the upgrade matched, and PRAGMA foreign_key_check returned no violations. The seven database tests include competing assignment and expired quote rejection. A remote recovery drill is still pending.
- Keyboard skip, carousel, reading preferences, editorial search, empty state, locale reload, gallery Escape and a simulated invalid response were tested in Chrome. New tests are in tests/audit.spec.ts and tests/portal.spec.ts. The second read-only crawl on the updated local Worker found 40 linked pages and no horizontal overflow on the five-width sample.
- Before any remote change obtain release approval and a tested backup. Apply 0006 to the approved target before the automatic main deployment. Keep the existing phone fallback until actual staff access and response ownership are ready. Operator instructions are in OPERATIONS.md.

### Recorded results for the enquiry checkpoint

The initial local build flagged an untyped JSON response. A runtime shape check was added and the rebuilt OpenNext Worker passed. On loopback port 8796 the updated suite passed seven database tests and 19 browser cases with five desktop-only tests skipped on mobile. Two further Chrome cases passed separately with the keyboard skip test filter, bringing the browser total to 21. Lint, TypeScript and whitespace checks passed. The full suite now includes those two cases. Use a fresh test database for repeated runs to avoid the ten-request rate cap.

The desktop handoff test selected the Amboseli sample with June, Family and a budget preference. It submitted the guest request and a separate phone contact message. An unrelated verified address could not claim the reference. The correct address could. MFA-authenticated staff resolved the contact message, took the safari lead, wrote a private note, set reviewing and replied. The traveller saw the reply after reload. The private note appeared in neither customer HTML nor the export. These were synthetic inputs and a local inbox, with no external email, real reservations or payment activity.

Recommended after P0 owner review is Phase 1 discovery. Preserve the guest handoff while adding explicit unknown-rate handling, query-safe search, count and sorting, contextual calls to action and distinct experience collections. Gate comparisons on compatible fields. Review content and assets with the owner before publication.

## Current P0 milestone · Local acceptance

- [x] Preserve the existing architecture, brand, routes and historical records. Local D1 backup and 0007 upgrade verified against 25 records with no foreign-key errors.
- [x] Complete guest package and contact journeys, structured preferences, review and receipt, assignment, verified tracking and staff replies.
- [x] Return authoritative retry state. Test simultaneous duplicates, conflicting payloads, seat contention, expiry, confirmation and cancellation.
- [x] Require current customer approval, supplier evidence and assignment for confirmation. Require confirmed travel, recorded end date and staff attestation for completion.
- [x] Test unrelated claims, private notes, invoice authorisation, origin, consent, rate limit, MFA rejection and session invalidation.
- [x] Pass OpenNext build, local setup, 9 database tests, 21 Chrome cases plus one separate MFA/session test, route audit, narrow-screen checks, ESLint, TypeScript and whitespace check. Five desktop-only cases were skipped on mobile in the main run.
- [ ] Obtain owner sign-off on supplier and identity verification, support coverage, policies, content and quote terms. Test real devices and assistive technology.
- [ ] After separate approval, validate external settings and operational recovery in restricted staging. No release or Phase 1 work included.

See [the detailed acceptance register and setup](P0-BOOKING.md). The local evidence supersedes the historical Phase 0 counts above.

## Phase 1 · Local verification

- [x] Preserve P0 at f8e7bad under tag raffs-p0-local. Git bundle verified and local D1 export restored in memory with 25 enquiries.
- [x] Update homepage, navigation, mobile enquiry action, catalogue search, filter state, comparison and guest/account saves on codex/phase-1-discovery.
- [x] Test the revised build with 26 passing browser cases, 6 intentional mobile skips, 9 passing database tests, 41 linked endpoints, 12 filter scenarios and multilingual layout checks. OpenNext, setup, ESLint, TypeScript and whitespace checks passed. See [Phase 1 results](PHASE-1.md) for issues found and retests.
- [ ] Collect approved media, operating information, trip specifications and verified commercial terms. Complete device and staging acceptance before release. No push or deployment performed.

## Phase 2 · Local verification

- [x] Preserve prior URLs, local P1 commit and existing D1 data. Migration rehearsal and local upgrade preserved 25 enquiries and 6 content records. All 66 additions were private.
- [x] Add structured product and destination editing, evidence checks, itinerary downloads, article and gallery navigation, help and accessibility routes, and a consent-based review workflow.
- [x] Test OpenNext, 11 database cases, 30 browser scenarios with 8 intentional mobile skips, 43 linked endpoints, the language and layout matrix, the intake limit and five supplemental template types. See [Phase 2](PHASE-2.md) for the scope, fixes and limitations.
- [ ] Supply verified product facts, originals, map links, permissions, approved rates and policies. Complete translation review, operational checks and acceptance on real devices. Obtain separate approval before external changes.

## Phase 3 · Local verification

- [x] Keep main at edbd218 and develop on codex/phase-3-quotations. Rehearse 0009 in memory and on isolated local Workers. Preserve 25 enquiries and 72 catalogue entries in the upgrade rehearsal.
- [x] Verify new quote terms, negotiation, approval, sharing and revocation, print, supervised booking, assisted intake, capacity and waitlist consent. See [Phase 3 scope and evidence](PHASE-3.md).
- [x] Final build, setup, 17 database and calculation tests, 30 passing Playwright cases and eight intentional mobile skips. Mobile assisted test passed after correcting form targeting. Local layout, language, 12 filters, rate cap, five template types, lint and TypeScript passed.
- [ ] Verify business policies, real supplier commitments, customer communication, production configuration and accessibility on actual devices. Complete approved payment sandbox testing, signed provider callbacks and financial audit before enabling collection. No deployment approval requested or assumed.

## Phase 4 · Local verification

- [x] Keep Phase 3 at feb50d5 and work locally on codex/phase-4-operations. Rehearse migration through 0010 on a local copy. Preserve 25 enquiries and 72 catalogue records, integrity OK and no foreign-key errors.
- [x] Exercise customer trip history, profile and privacy review, checklist, briefing isolation, scoped quote sharing and expiry. Require verified staff identity, MFA and role checks. Test expired invitations, role denial, removal and session invalidation.
- [x] Verify consultant assignment, dispatch, restricted notes, support response, cost entry and CSV restrictions, reporting filters, scheduled publishing and reminder deduplication on isolated local data. See the [Phase 4 report](PHASE-4.md).
- [x] Fix booking form initialization and verify special requests with delayed scripts at mobile and desktop widths.
- [x] Final OpenNext build, setup, ESLint, TypeScript, 20 database tests, 30 browser passes with eight intentional mobile skips, 43 routes, seven viewport widths, three languages, 12 filters, five templates and HTTP 429 rate cap passed.
- [ ] Finish supplier, fleet, shared accommodation inventory, passenger and emergency contact workflows, campaign management, settings and historical reporting. Obtain verified business details and agree data minimization and retention rules first.
- [ ] Validate external delivery, staff provisioning, recovery and real devices in an approved environment. Payment and reconciliation workflows remain gated. No remote migration, deployment or push.

## Reply attribution and email notifications

Live baseline 6937dba reproduced the defect when the administrator owned the same internal enquiry they answered. Both posts appeared as Traveller. A pre-launch test verified email sign-in and MFA, assignment, two saved messages, resolution and zero quotes, holds and invoices. Sign-in delivery is separate from reply mail.

- [x] Local 0011 stores the context of each new message. My Raffs writes traveller messages only for owned records. Reservations and support replies require server-authorized staff actions. Rendering, authored-message exports, the first staff reply metric and the case closure check use the stored context.
- [x] Old non-owner replies and identifiable traveller entries are classified during migration. Uncertain historical entries display “Previous message”. The [optional internal correction](../scripts/repair-prelaunch-thread.sql) checks the exact two messages and timestamps, owner, assignment, source and resolved state before relabelling. Replaying it sends no mail.
- [x] Local reply notices in both directions with a unique job per eligible message, an immediate delivery attempt, scheduled or manual retry and recipient revalidation. English, Kiswahili and French templates contain a sign-in link and reference. Message text, staff notes and financial details stay out of email. See [Operations](../OPERATIONS.md#reply-email-and-sender-migration).
- [x] Clean offline install, OpenNext build, local D1 setup through 0011, ESLint and TypeScript passed. All 26 database and access tests passed, including upgrade integrity, exact-match correction, rollback, consent, opt-outs, assignment changes, self-mail suppression and metrics.
- [x] Playwright passed 30 cases, with eight desktop-only cases intentionally skipped on mobile. The additional Chrome role suite verified both labels after reload in both portals, distinct customer and staff inboxes, a French customer alert, no self-email, private content exclusion, opt-out before retry and unrelated-user isolation. A supplemental local support session verified a Kiswahili alert in each direction and a single claim across two concurrent job runs.
- [ ] Production release requires separate approval, a backup, migration 0011 and deployment. The two historical test labels on the live site have not changed. The optional correction and live email delivery still require verification after release.
- [ ] Verify a sending domain and approve separate test recipients before provider testing. Current pre-launch mail is limited to the designated account, which cannot receive its own reply alerts. Check the email switch, staff routing, customer consent, scheduler and retry monitoring before rollout. No payment changes.
