# Phase 4 · My Raffs and staff operations

Built locally on `codex/phase-4-operations` from Phase 3 commit `feb50d5`. The remote site remains at Phase 2. This milestone includes no external publication, live email, payment credentials or remote migration.

## Traveller guide

- Use the verified login at /account. Trips includes status filters, a dated activity history, proposals, messages and links to the existing private documents. The timeline starts with the real submission date. Event collection for later changes starts with migration 0010. Earlier activity is not reconstructed. Original quotes retain their snapshots.
- Use Profile to change the preferred name and IANA time zone, choose optional booking updates and request a three-day reminder. Scheduled departures and pickup times remain in Nairobi time. Email choices do not change authentication messages or newsletter consent. A reminder requires both a confirmed trip with a known date and working email jobs.
- Changes, cancellations, quote revisions, accessibility and dietary requests go through the message thread. Submitting a request leaves the agreed trip intact. Only send relevant information. Confirmed travellers can check off preparations and download a private text briefing. When logistics change, download a new copy. A saved copy is outside the account's control. The commercial quote remains printable from its own protected page. Companion access to a shared quote does not include the briefing, checklist, messages or invoices.
- A deletion request goes to an administrator for retention review. A recorded decision does not erase data or cancel a trip. Use the existing export and sign-out-everywhere tools as needed. The operator must review legal holds, applicable retention rules, backups, third-party records and identity before any erasure.

## Staff access

1. Keep the original owner bootstrap out of the web interface. Use the approved process in [Operations](../OPERATIONS.md). Have the invited person verify their email as a traveller. Confirm their identity separately. A trusted administrator provisions the individual Worker MFA binding using their exact account ID. Never place an authenticator seed, delivery credential or session key in a URL, ticket, repository or message.
2. From Team, an administrator invites the existing address to a single role. The recipient opens Profile within 48 hours. Acceptance invalidates existing sessions and challenges. The person must then sign into /admin with a new email code and the configured authenticator. Invitations are delivered inside the account. There is no invitation email. Admin grants remain outside self-service.
3. Remove access in Team to end active staff sessions and release outstanding consultant and support assignments. Reassign outstanding work explicitly. Rotate or remove the MFA binding through the approved process. Never reuse another person's authenticator. Existing grants expire only when revoked. Invitation expiry applies before acceptance.
4. Session creation, early revocation and consequential operations are logged. Profile, team, assignment, support, dispatch and expense actions use a per-user limit of 40 per area per ten minutes. Finance file downloads are capped at ten per ten minutes. Existing email challenge, MFA and public intake controls remain active.

| Role | Staff workspace |
| --- | --- |
| Administrator | Full existing controls plus team access, consultant reassignment, privacy reviews, dispatch, cases and costs |
| Agent | Requests, assigned commercial workflow and enabled sales reports |
| Editor | Existing catalogue, media, moderation, departure dates and publication schedule |
| Operations | Confirmed manifest, lead contact, allocation and private operations log |
| Support | Open case references, assigned case text, customer reply and resolution |
| Finance | Confirmed or completed contract values, recorded expenses and restricted CSV |
| Traveller | Own account and explicitly shared current quote only |

## Operating instructions

**Reservations.** Overview counts reflect the local database. Open the related queue to act. Accepted historical proposals in the quoted queue may have expired. Check validity on each ticket. Admin reassignment changes ownership without replacing a quote. Use the private note and record only information needed to operate the itinerary.

**Dispatch.** Select a date in Nairobi time. Use stable unique identifiers for vehicles and team members. Assign only after verifying maintenance, seat capacity and supplier availability. An assignment occupies the full date range including both endpoints. Case-insensitive matches on vehicle or staff identifiers block concurrent use. Driver and guide may be the same person on one trip. Pickup and all briefing fields are customer-visible. Never put private supplier references, financial details, incidents or medical information there. Use the restricted log sparingly, with permission. Changes to contracted travel terms require a fresh agreement.

**Support.** Claim a case to view its opening message. Reply through the ticket and choose closure when resolved. Only necessary case text is exposed to the support role. Reservations staff retain the original ticket workflow. The summary and closure appear in the traveller's account.

**Finance.** Enter only expenses checked against source documents. Costs use integer KES cents. The filter uses departure dates. Contract value includes confirmed and completed work. Cancellation removes a trip from this view but leaves recorded expenses in storage. Estimated margin subtracts recorded costs only. The CSV contains reference, dates, contract amount, expense total and entry count. No receipt or payment is inferred. These figures are not a general ledger or cash reconciliation.

**Reports.** The conversion panel filters by enquiry date in Nairobi time, trip, region tag, source, campaign and consultant email. A proposal counts a distinct safari reference with written terms. Bookings count references with a confirmed quote, including subsequent cancellations. Repeat customers are verified owners with at least two booked references within the selection. Older activity and quote history remain separate all-time sections. Source, region and campaign are unverified labels supplied at intake. First reply measures hours to the first recorded staff message among references with replies. The schedule section shows the next twelve departures and separates held seats from confirmed occupancy. Direct means no accepted source tag was present. No tracking cookies were added.

**Content.** Choose a future publication time in Nairobi time, complete the normal evidence checks and schedule. Existing publication remains visible until the scheduled item is processed. Saving another draft or archiving cancels its queue entry. Use Process due publications or the existing authenticated jobs endpoint. Verify delayed items if the editor lost permissions, commercial validity lapsed or the title conflicts. Review queued items after restoring any editor's access.

## Release gates

Deployment needs separate approval and a fresh backup. The deployed baseline would require migrations 0009 and 0010 in order. Rehearse against a recovery copy, verify counts and integrity and retain the original data. Do not roll an older application over active grants, scheduled items or unresolved cases. Public rollout still requires production configuration, verified identities, MFA enrollment, job scheduling, delivery tests, approved retention and escalation procedures, real business data and independent device testing. Keep external payment collection disabled pending the authorized provider process.

## Remaining work

No live reconciliation, refunds, bank or gateway settlement, automatic receipts, unrestricted traveller erasure or public guest links. Access stays bound to verified accounts. The manifest is a lead-contact and party-count manifest. Named passenger and emergency contact rosters, fleet maintenance records, structured supplier contracts, room inventory across departures and granular guide-only permissions need further work. Full campaign landing-page attribution, historical occupancy reports, editable branded notification templates and additional business settings also remain open. No external role directory or staff invitation email is connected.

## Local verification record

The in-memory upgrade replay used a private local snapshot followed by the catalogue, quote and operations migrations. It preserved the 25 existing enquiries, 72 catalogue rows and the compared users, sessions, messages, holds, invoices and quotes. SQLite reported integrity OK and zero foreign-key violations. This does not certify a future production migration.

The first local integration run found that D1 counted both the publication and the trigger that removed its queue row. The job now counts each successful content update once. The first lint run also flagged reading the current time while rendering invitation status. The database now calculates expiry. Both changes were included in a new offline build.

The separate local role suite used a second D1 persistence directory and synthetic MFA bindings. It exercised the following paths.

- Verified recipient acceptance, forced session invalidation, email plus authenticator, an expired invitation and removal of an active finance role.
- Unrelated traveller denial for a confirmed briefing, finance export denial for other roles and verified companion access before and after actual quote expiry. The owner retained historical access.
- Tagged intake, campaign and region filtering, administrator assignment, dispatch, private incident logging, exact KES expense capture, export field restrictions, privacy review, saved preferences, checklist persistence, support ownership and reply.
- A scheduled FAQ stayed private before processing. Only the approved public fields were published. The first due job reported one publication and the next reported zero. An unauthenticated job request was rejected. Repeating the authenticated job delivered only one reminder to the synthetic local inbox.

Use the [local operator procedure](../OPERATIONS.md) for the separate role exercise. All records are test fixtures. No production inbox, supplier, payment, storage or real identity was used.

A regression run exposed a timing issue when a traveller typed a special request while the booking form was still loading. The destination default could replace their text. The form now disables the editable fieldset until React is ready. A local Chrome check held JavaScript back at 390 and 1440 pixels, verified the disabled state, released the scripts and verified that the request remained intact after another field was edited. The main browser test also checks the entered value and review text before submission, then checks the staff view.

## Operator acceptance before launch

1. Verify contacts, supplier confirmation practices and which staff may read each type of operational information. Agree retention periods and the process for privacy decisions, escalations and incident handling.
2. Assign named staff on an approved staging environment. Verify sign-in, recovery, immediate removal, job authentication, backup restoration and the restricted finance export with the people responsible.
3. Check customer-facing wording and documents in English, Kiswahili and French on real phones. Use approved test addresses for delivery checks only after authorizing the mail service.
4. Keep migration, publication and payment approval separate. There is no need for live payment credentials to review this local milestone.

## Final local regression results

- OpenNext build, fresh local setup, ESLint and TypeScript passed. All 20 database and calculation tests passed.
- Playwright passed 30 cases with zero failures. Eight desktop-only scenarios were intentionally skipped on mobile. The full guest-to-staff test passed with the special request preserved and outsider access denied.
- The 43-route audit and seven width checks from 320 to 1440 pixels passed. The browser reported no page errors. English, Kiswahili and French layout and print checks, 12 filter outcomes and five catalogue template types passed.
- At 320 pixels both booking and contact passed field label, international telephone, editing and review checks. The exhausted public intake limit returned HTTP 429 with no additional write.
- The separate role test ran on the preceding local build. The only later application adjustment was the booking form readiness guard. Chrome emulation does not certify physical devices or assistive technologies.
