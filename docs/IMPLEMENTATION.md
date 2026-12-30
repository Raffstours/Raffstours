# Raffs implementation tracker

Baseline commit `56353ef`. Source of requirements is the owner’s December 2026 Master Implementation Prompt, sections 1–10. Follow the numbered rows below in conjunction with [the audit](PHASE-0.md), [operations guide](../OPERATIONS.md) and [previous release checks](../AUDIT.md). No release approval is implied. A push to main publishes automatically.

**Working** means an existing path with evidence. **Partial** names the usable portion first and lists the remaining gap. **Missing** means no end-to-end path was found. **Blocked** identifies an outside input. Status is local unless public is specified. A test of one UI state does not validate all the commercial rules behind it.

See [Phase 1 discovery](PHASE-1.md) for the latest checkpoint. See [P0 booking acceptance and configuration](P0-BOOKING.md) for the current workflow. Phase 0 results below are historical.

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
| 2.1 publishing | Partial | migrations 0002–0004, work.ts, admin/page.tsx, catalog.ts. Slugs, draft/live JSON, translations, media, archive, audit, parties/months and dated departures. Add stable relationship IDs instead of title joins, ownership and verification fields, linked policy versions and scheduling. |
| 2.1 trip fields | Partial | stories/[id]/page.tsx parses days by line. Structure nights, route, highlights, meals, lodge/room, accessibility, drive estimates, alternatives, airport transfers, luggage, private/shared, vehicle, guide, language, group/age limits and supplier confirmation. |
| 2.1 pricing | Partial | Integer KES flat per person or quote. Missing occupancy, child, residency, seasons, supplements, mandatory taxes/fees, optional items, verified validity and currency rules. Never infer unknown costs. |
| 2.2 | Partial | data.ts has 12 sample concepts and a day-trip route. Proposed Kenya wildlife, Rift, coast, adventure, community, first-timer, specialist, occasion, local and group lines need private editorial drafts. Mara Explorer, Great Rift Valley Escape, Big Five Expedition, Bush & Beach and East African Grand Safari are concepts only. Cross-border products, vouchers, campaigns and deals blocked by supplier and commercial approval. |
| 2.3 | Partial | Eight region-linked pages and related trips, optional weather in guide.tsx. Need original verified guides, season/length/access notes, map and list, transfers, attractions, dated fees, tips, combinations and FAQs. No wildlife coordinates. |
| 2.4 | Partial | Sample and CMS pages show title, days, image, cancellation, conditional rate/departure, save and quote. Need visible breadcrumb, sticky summary, at-a-glance and 2.1 detail fields, pickup, changes, insurance, related reviews/FAQs, print and comparison. |
| 2.5 media/editorial | Partial | Library, Zoom, Clip, published.tsx, blog and CMS. Need category refinement, rights/withdrawal, source, author, review date, transcripts and long-form navigation. Draft queue covers costs, tiers, seasons, duration, Kenya/Tanzania, packing, family, drives, honeymoon, solo, accessible trips, weekends, bush/coast, ethics, entry and transfers. Verify changing claims before publication. |
| 2.5 trust | Blocked | About copy, FAQ and testimonial types exist. Founder, team, fleet, credentials, policies, guest permissions and review sources require owner evidence. Missing verified-trip review, moderation, replies, complaints, help centre and accessibility statement. |

## 3 · Enquiries to reservations

| Ref | Status | Evidence and remaining requirements |
|---|---|---|
| 3.1.1–4 | Partial | booking.tsx and request.tsx. Trip, date, month, party, adults, child bands, notes, extras and phone or email. Added pickup, style, contact timing and a distinct general enquiry locally. P0 adds year, end date, accommodation, currency and a per-person or group budget. International formatting is accepted for phone numbers. Automatic phone verification remains outside this workflow. Marketing consent is separate. |
| 3.1.5–7 | Partial | api/request/route.ts, migrations 0005–0007, portal.tsx. Origin check, validation, consent, human verification, rate cap, hashed submission, durable reference and follow-up notes. Guest-to-staff handoff, source type, self-assignment and verified tracking are now tested locally. General reassignment and campaign attribution remain open. No outbound acknowledgement without approval. |
| 3.2 | Partial | work.ts and quotes table store itemized immutable KES snapshots with expiry, portal shows newest. P0 adds approval of the latest unexpired version for availability checks. Need version history UI, draft/revise/decline, contractual acceptance, protected PDF/sharing, itinerary and party assumptions, taxes, supplements, terms, deposit and balance schedule. |
| 3.3 | Partial | inventory.ts, work.ts and holds triggers. Dated capacity, 15-minute seat hold, release, oversell guard, status changes. Migration 0007 checks approval, supplier evidence and final-day eligibility. Need manual bookings, consultant outcome reasons, supplier/room/guide constraints, waitlist and commitment-aware disruption handling. |
| 3.4 | Blocked | Ledger and private invoice are not payment processing. Merchant selection, fees, currencies, authorisation and policy pending. Missing hosted gateway, event authentication and deduplication, deposits, balance, receipts, return status, timeout/retry, reconciliation, refunds, disputes and finance roles. Require full sandbox matrix before live sign-off. |
| 3.5 | Partial | notifications.ts, api/jobs, subscribe.ts and ticket messages. Status notifications, retries, consent and opt-out exist. Need lifecycle templates, complaint routing, human handoff and verified escalation hours/channels. No emergency claims. |

## 4 · Accounts and operations

| Ref | Status | Evidence and remaining requirements |
|---|---|---|
| 4.1 | Partial | sign-in.ts, store.ts and security.ts. Email challenge, MFA, DB sessions, logout/revoke, role and object checks. Password reset N/A for code login. Need staff lifecycle, scoped revocable guest links, retention, broader isolation tests and configured sender. |
| 4.2 | Partial | /account, /account/export, /files/[id]. Trip grouping, saved trips, itinerary, messages, verified claims, private invoice and export. Need timeline, proposals and revisions, approved changes, co-travellers, vouchers, logistics, offline documents, reminders, transaction history, privacy/deletion requests and post-trip feedback. |
| 4.3.1–3 | Partial | Admin tabs use live counts, search, pagination, flagged reporting, CMS, follow-up and quotes. Need consultant pipeline, source attribution, history, scheduled publication, validation and safe exports. |
| 4.3.4–6 | Partial | Dates and capacities editable. Missing full manual reservations, 2.1 pricing, supplier contracts, staff availability, rooming, manifests, vehicle checks, logistics and restricted incident response. |
| 4.3.7 | Missing | Finance permissions, verified settlement, costs, margins by currency and accounting exports depend on approved payment process. |
| 4.3.8–11 | Partial | Inbox, opt-in, feature settings, audit and activity counts. Need case resolution, reviews, campaigns, attribution, role invitations/removal, auth logging, conversion definitions and date/region/source/consultant reports. |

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
