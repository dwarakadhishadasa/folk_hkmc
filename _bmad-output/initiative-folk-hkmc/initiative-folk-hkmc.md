---
type: initiative
title: "folk_hkmc"
sources:
  - _bmad-output/initiative-folk-hkmc/prd-gita-life-operations/prd-gita-life-operations.md
  - _bmad-output/initiative-folk-hkmc/prd-folk-hkmc/prd-folk-hkmc.md
companions:
  - _bmad-output/initiative-folk-hkmc/architecture-folk-hkmc/architecture-folk-hkmc.md
  - _bmad-output/initiative-folk-hkmc/architecture-folk_hkmc-2026-11-03/architecture-folk_hkmc-2026-11-03.md
  - _bmad-output/initiative-folk-hkmc/architecture-folk_hkmc-2026-11-07/architecture-folk_hkmc-2026-11-07.md
  - _bmad-output/initiative-folk-hkmc/implementation-readiness-report-2026-06-12/implementation-readiness-report-2026-06-12.md
  - _bmad-output/initiative-folk-hkmc/nextjs-supabase-staff-auth-plan/nextjs-supabase-staff-auth-plan.md
  - _bmad-output/initiative-folk-hkmc/prd-folk-hkmc/prd-folk-hkmc.md
  - _bmad-output/initiative-folk-hkmc/prd-gita-life-operations/prd-gita-life-operations.md
  - _bmad-output/initiative-folk-hkmc/resident-sadhana-access-prd/resident-sadhana-access-prd.md
  - _bmad-output/initiative-folk-hkmc/spec-admin-assistants/SPEC.md
  - _bmad-output/initiative-folk-hkmc/spec-autodialer/SPEC.md
  - _bmad-output/initiative-folk-hkmc/spec-contact-record-access/SPEC.md
  - _bmad-output/initiative-folk-hkmc/spec-contacts-overview-reports/SPEC.md
  - _bmad-output/initiative-folk-hkmc/spec-contacts-section/SPEC.md
  - _bmad-output/initiative-folk-hkmc/spec-grid-find-in-view/index.md
  - _bmad-output/initiative-folk-hkmc/spec-program-dashboard/SPEC.md
  - _bmad-output/initiative-folk-hkmc/spec-saved-views/SPEC.md
  - _bmad-output/initiative-folk-hkmc/spec-sessions-flow/SPEC.md
  - _bmad-output/initiative-folk-hkmc/sprint-change-proposal-2026-06-12/sprint-change-proposal-2026-06-12.md
status: in-progress
risk: medium
---

# folk_hkmc

## Description

This PRD defines the product requirements for adding branded operations portals for Gita Life and FOLK as two program-specific Next.js applications. It is intended for product, UX, architecture, and implementation planning. The PRD captures user-facing behavior and operational requirements; deeper technical notes are kept in `addendum.md`. Requirements use stable FR IDs for downstream architecture, UX, and story creation. Assumptions are tagged inline and indexed in section 13. Final status means the product scope and core product decisions are ready for UX, architecture, and epic generation; implementation-specific decisions deferred by design are listed in section 12.

## Outcome

FOLK and Gita Life staff run registration, attendance, contacts, sessions and calling campaigns from their own program apps, on one Supabase backend.

## Requirements

- R1 (FR1): Epic 1 - Public page Portal button.
- R2 (FR2): Epic 1 - Program-specific subdomain support.
- R3 (FR3): Epic 1 - Program-branded landing page.
- R4 (FR4): Epic 2 - Single staff identity across Programs.
- R5 (FR5): Epic 2 - Airtable-backed staff profile/membership mirror.
- R6 (FR6): Epic 2 - Role-aware staff routing.
- R7 (FR7): Epic 2 - Access revocation and stale-sync fail-closed behavior.
- R8 (FR8): Epic 2 - Separate Airtable Base mapping.
- R9 (FR9): Epic 2 - Scoped Airtable credentials.
- R10 (FR10): Epic 2 - Critical operation status and audit visibility.
- R11 (FR11): Epic 3 - Public registration.
- R12 (FR12): Epic 3 - Session-backed registration handoff.
- R13 (FR13): Epic 3 - Session attendance capture.
- R14 (FR14): Epic 4 - Staff contact capture.
- R15 (FR15): Epic 3 - Offline public registration and attendance queue.
- R16 (FR16): Epic 4 - Staff contact ownership routing.
- R17 (FR17): Epic 5 - Scoped Session creation.
- R18 (FR18): Epic 5 - Live attendance monitoring.
- R19 (FR19): Epic 5 - Admin live attendance dashboard.
- R20 (FR20): Epic 5 - Admin Session management.
- R21 (FR21): Epic 6 - Staff invite, role, and location management.
- R22 (FR22): Epic 6 - Airtable management handoff.
- R23 (performance FR1): Normal staff page authorization must stop calling Airtable on every page load and must read the existing Supabase `staff_profiles` bridge for the hot path.
- R24 (performance FR2): Staff profile synchronization from Airtable must remain available for login, invite confirmation, explicit refresh, and administrative changes, but must be removed from routine `getStaffContext()` reads.
- R25 (performance FR3): If Airtable staff lookup caching is added around `findStaffUserByEmail()` or `findStaffUserById()`, it must be a short backup cache of 30-60 seconds and must not become the normal page authorization mechanism.
- R26 (performance FR4): Protected pages that already resolve staff context server-side must avoid immediately duplicating the same staff fetch through the global client `/api/auth/me` hydration path.
- R27 (performance FR5): The authenticated header and staff-only PWA prompt must still render correct role-aware state after the duplicate `/api/auth/me` hot-path work is removed or seeded.
- R28 (performance FR6): Airtable `Locations` reads must be cached for 20 minutes for server-side reference-data usage.
- R29 (performance FR7): Airtable active Preacher reads must be cached for 20 minutes for server-side reference-data usage.
- R30 (performance FR8): Cache behavior must preserve Airtable as the source of truth and must never cache writes, duplicate contact checks, attendance duplicate checks, attendance writes, contact writes, registration writes, or invite writes.
- R31 (performance FR9): Cache invalidation or bypass paths must be available for code paths that mutate related data or require freshest data during administrative operations.
- R32 (performance FR10): Session-backed registration must complete contact creation and attendance marking through a single browser-facing API request instead of requiring the browser to call `/api/registration` and then `/attendance`.
- R33 (performance FR11): The combined registration-attendance path must remain idempotent: retries must find an existing contact and complete or report attendance without creating duplicates.
- R34 (performance FR12): Session-backed registration must still use the linked session preacher and location for new contact assignment.
- R35 (performance FR13): Attendance submission must reduce redundant Airtable session and attendance reads while preserving session gates, scope checks, duplicate detection by Contact plus Session, and stable dashboard response shapes.
- R36 (performance FR14): Live dashboard session attendance polling must avoid fetching or processing more Airtable records than needed to show newly created attendance rows.
- R37 (performance FR15): One-second UI timers in live dashboard and sessions manager must be replaced with deadline-based or lower-frequency state changes where second-level precision is not user-visible.
- R38 (performance FR16): Service-worker pending-count checks must stop polling every 5 seconds globally and instead update on meaningful events such as app load, online, visibility change, queued request, and manual sync.
- R39 (performance FR17): Public attendance and registration offline behavior must continue to queue supported requests and show clear queued states after timer and API-flow changes.
- R40 (performance FR18): The application must keep current role boundaries intact: Volunteers can create contacts only, Preachers and Admins can manage sessions and dashboard reads, and Admins retain full scoped access.
- R41 (performance FR19): The performance changes must be delivered without moving Airtable secrets into client code or allowing browser code to call Airtable directly.
- R42 (performance FR20): Developer verification must include `pnpm exec tsc --noEmit`, `pnpm build`, and manual smoke tests for login, `/contact`, `/sessions`, `/attend`, session-backed `/register`, live dashboard refresh, and offline queue behavior.
- R43 (gates DD-1, DD-3, DD-6, DD-8, DD-9, DD-10): The schema, access, domain, privacy and retention decisions the Gita Life stories wait on are recorded or explicitly waived.
- R44 (spec-airtable-to-supabase): Migrate Backend from Airtable to Supabase
- R45 (spec-manage-dashboard-grid): /manage data grid and route-per-table portal
- R46 (spec-playwright-test-foundation): Local environment and Playwright test foundation
- R47 (spec-grid-keyboard-editors-and-theme): Grid keyboard completeness, typed editors, and a light/dark switch
- R48 (spec-contacts-date-types): Convert the contacts and session date columns to DATE
- R49 (spec-contacts-premium-grid): Premium Airtable-Style Contacts Grid
- R50 (campaign epic 1): A staff Admin, Preacher or Assistant signs in, finds Campaign as a first-class destination, creates a campaign with a free-form survey, a gap duration and an attempt cap, assigns a scoped batch of contacts across one or more callers with every conflict named before a write, starts it, and sees live progress. A Volunteer without a caller profile never sees the item; an assigned caller reaches an actionable state rather than a dead link.
- R51 (campaign epic 2): Any staff member with an active caller profile opens Assignments, sees only their own queue, calls through `tel:` with a clipboard fallback, paces with a countdown that cannot drift, skips or pauses without wedging the session, records one of 13 statuses plus notes and the conditional survey in one transaction, survives reload/offline/refusal states, and finishes with a summary that re-queues their own unreachable contacts.
- R52 (campaign epic 3): An Admin, Preacher or Assistant can answer, from the reports screen alone, how many people were assigned, attempted, reached, confirmed and never attempted, what the outcomes were, and who was never called — then export those exact numbers. The phone gets the funnel including Confirmed and says plainly which parts are desktop detail.
- R53 (campaign epic 4): Prove the boundary and the recovery paths hold across every role and route, grade the surfaces against the design, and report the release on real evidence. This epic adds no capability; it is the gate the rest of the feature is judged by.

## Constraints

- NFR1: Security - Airtable credentials, Supabase service keys, and privileged sync tokens must remain server-side only.
- NFR2: Authorization - Every Program App request must resolve active Program and verify Membership/Role through the shared Supabase mirror before returning Program-scoped data.
- NFR3: Program data isolation - Every shared Supabase table, API contract, cache key, and audit event must include Program scope where data is Program-specific; cross-program reads require explicit permission checks.
- NFR4: Performance - Normal portal navigation and authorization checks shall use Supabase/runtime cache paths; no normal page load or auth guard may depend on a live Airtable call.
- NFR5: Reliability - Public registration and attendance actions may queue during connectivity loss where browser support permits; role-changing actions, admin privilege checks, and sync-sensitive staff writes must fail closed when sync is stale.
- NFR6: Accessibility - Portal UI must meet WCAG 2.2 AA expectations for contrast, focus visibility, keyboard navigation, form labels, and status messaging.
- NFR7: Mobile-first operations - Public registration, attendance, staff contact capture, Sessions, live attendance, and invite surfaces must support 360px-wide mobile screens without horizontal scrolling or hidden primary actions.
- NFR8: Observability - Sync jobs, auth decisions, Airtable failures, queued writes, and role changes must be logged with Program, actor, Role, action, source record where relevant, sync state, and timestamp.
- NFR9: Cross-app consistency - Shared schemas, role semantics, audit events, and API contracts must remain consistent across both Program Apps.
- NFR10: Configurability - Program-specific modules, labels, fields, and dashboard widgets must be configurable without requiring duplicated business logic or unsafe one-off schema forks.
- NFR11: Vercel compatibility - New API routes in either app should remain Edge-compatible unless a Node-only dependency is intentionally introduced, documented, and verified.

## Done when

- Every epic in `tickets/tickets.toml` is done or dropped.

## References

- document — `_bmad-output/initiative-folk-hkmc/architecture-folk-hkmc/architecture-folk-hkmc.md`
- document — `_bmad-output/initiative-folk-hkmc/architecture-folk_hkmc-2026-11-03/architecture-folk_hkmc-2026-11-03.md`
- document — `_bmad-output/initiative-folk-hkmc/architecture-folk_hkmc-2026-11-07/architecture-folk_hkmc-2026-11-07.md`
- document — `_bmad-output/initiative-folk-hkmc/implementation-readiness-report-2026-06-12/implementation-readiness-report-2026-06-12.md`
- document — `_bmad-output/initiative-folk-hkmc/nextjs-supabase-staff-auth-plan/nextjs-supabase-staff-auth-plan.md`
- document — `_bmad-output/initiative-folk-hkmc/prd-folk-hkmc/prd-folk-hkmc.md`
- document — `_bmad-output/initiative-folk-hkmc/prd-gita-life-operations/prd-gita-life-operations.md`
- document — `_bmad-output/initiative-folk-hkmc/resident-sadhana-access-prd/resident-sadhana-access-prd.md`
- document — `_bmad-output/initiative-folk-hkmc/spec-admin-assistants/SPEC.md`
- document — `_bmad-output/initiative-folk-hkmc/spec-autodialer/SPEC.md`
- document — `_bmad-output/initiative-folk-hkmc/spec-contact-record-access/SPEC.md`
- document — `_bmad-output/initiative-folk-hkmc/spec-contacts-overview-reports/SPEC.md`
- document — `_bmad-output/initiative-folk-hkmc/spec-contacts-section/SPEC.md`
- document — `_bmad-output/initiative-folk-hkmc/spec-grid-find-in-view/index.md`
- document — `_bmad-output/initiative-folk-hkmc/spec-program-dashboard/SPEC.md`
- document — `_bmad-output/initiative-folk-hkmc/spec-saved-views/SPEC.md`
- document — `_bmad-output/initiative-folk-hkmc/spec-sessions-flow/SPEC.md`
- document — `_bmad-output/initiative-folk-hkmc/sprint-change-proposal-2026-06-12/sprint-change-proposal-2026-06-12.md`
- history — `_bmad-output/initiative-folk-hkmc/archive-v6/`, the unchanged v6 tracking files
- triage — `_bmad-output/initiative-folk-hkmc/deferred-work.md`

## Notes

- Assumption: requirements naming Airtable predate the move to Supabase (epic-airtable-to-supabase) and are kept as written.
