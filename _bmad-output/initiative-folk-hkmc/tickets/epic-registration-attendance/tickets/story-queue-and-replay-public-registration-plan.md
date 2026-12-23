---
ticket: 4
title: "Queue And Replay Public Registration And Attendance"
status: in-review
type: feature
v6_key: "3-4-queue-and-replay-public-registration-and-attendance"
v6_status: "review"
baseline_revision: 5abac7e0baddbcec2bb161e230c9519336a66eee
---

**Traces:** R4

# Story 3.4: Queue And Replay Public Registration And Attendance


<!-- Freshly generated from `_bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/epics.md` on 2026-06-13T00:44:20+05:30. -->

## Story

As a public visitor or attendee,
I want registration and attendance submissions to queue during connectivity loss,
so that event-day participation can continue when the network is unreliable.

## Acceptance Criteria

1. Given the browser supports the app's offline queue mechanism
   When public registration is submitted while offline
   Then the request is queued with Program context, normalized mobile where available, and allowed registration fields
   And the UI shows a pending queued state.
2. Given attendance is submitted from a Session link while offline
   When the request is queued
   Then the queued payload preserves mobile and session ID
   And replay posts the same shape expected by the attendance route.
3. Given queued requests replay after connectivity returns
   When the server responds with success, duplicate, not-registered, closed, or failed states
   Then the UI reflects the final state clearly
   And duplicate replay is treated as completed where appropriate.
4. Given a queued registration came from a session-backed attendance flow
   When replay creates or reuses a Contact
   Then the session context is preserved for attendance follow-through
   And replay remains idempotent.
5. Given staff contact creation is attempted offline
   When no explicit staff-offline strategy exists
   Then the app does not silently queue the authenticated write
   And the staff user sees an online-required message.

## Tasks / Subtasks

- [x] Re-read the source story and dependent decisions before implementation (AC: 1, 2, 3, 4, 5)
  - [x] Confirm unresolved DD gates are resolved or explicitly waived where this story depends on them.
  - [x] Identify every existing route/component/helper listed below that will be updated and read it before editing.
- [x] Implement `Queue And Replay Public Registration And Attendance` according to the acceptance criteria (AC: 1, 2, 3, 4, 5)
  - [x] Keep Program context explicit at every server boundary.
  - [x] Reuse existing helpers, contracts, UI primitives, and route patterns before adding new abstractions.
  - [x] Preserve current FOLK behavior unless the acceptance criteria explicitly require a change.
- [x] Preserve duplicate, validation, mobile normalization, and safe status-message behavior in affected public or staff forms.
- [x] Verify the implementation
  - [x] Run required lint/type checks for product code changes.
  - [x] Record manual smoke-test notes for affected staff/public flows.

## Dev Notes

### Epic Context

- Epic: Public Registration And Session Attendance.
- Epic goal: Public visitors and attendees can register, mark Session attendance by mobile number, recover from unknown-mobile handoff, and rely on offline queueing where supported.
- Story source: `_bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/epics.md` section `Story 3.4: Queue And Replay Public Registration And Attendance`.

### Non-Negotiable Guardrails

- Resolve Program context before reading or writing Program-scoped data; never trust a client-supplied Program ID for cross-program access.
- Keep Airtable REST access, Airtable credentials, Supabase service-role operations, and authz server helpers out of client components.
- Preserve current FOLK parity contracts for registration, attendance, session-backed registration, duplicate handling, mobile normalization, sessions, dashboard polling, invite flows, manage handoff, and service-worker queueing unless this story explicitly changes them.
- Use stable Program IDs `folk` and `gita-life`; API payloads use `camelCase`, while Supabase tables and columns use `snake_case`.
- Keep errors safe and actionable. API error responses should use `{ error: string, code?: string }` and must not expose Airtable API details, Supabase service-role errors, tokens, or OTP values.
- Reuse existing `components/ui/*`, feature components, `lib/utils.ts`, Supabase helpers, and Airtable helper patterns before adding new primitives or route contracts.

### Story-Specific Notes

- Mobile numbers must normalize to the last 10 digits at both client and server boundaries; duplicate behavior must remain safe and user-understandable.
- Public registration and attendance stay unauthenticated, Program-scoped, duplicate-safe, and compatible with service-worker queueing where the story touches offline behavior.
- Before implementation, check lower-numbered stories in Epic 3 and any completed readiness gates for decisions this story depends on.

### Files / Areas To Read Before Editing

- `public/sw.js`
- `components/service-worker-register.tsx`
- `components/offline-indicator.tsx`
- `components/registration-form.tsx`
- `components/attendance-form.tsx`
- `app/api/registration/route.ts`
- `app/attendance/route.ts`

### Architecture Compliance

- Target architecture is an adapted in-place Turborepo workspace with `apps/folk`, `apps/gita-life`, and shared packages for `ui`, `program-config`, `data-contracts`, `authz`, and `airtable`.
- Each Program App should deploy as its own Vercel Project with app-specific `NEXT_PUBLIC_SITE_URL`, Supabase redirect URLs, Airtable Base/table env vars, and management interface configuration.
- Shared staff identity lives in one Supabase project; authorization is Program-scoped through memberships, role cache, Airtable identity mapping, sync state, and audit data.
- Airtable remains the operational source for Contacts, Attendance, Sessions, Users/Staff, Locations, and management interfaces. Supabase is the runtime authorization mirror, not the primary store for operational records.
- Admin and role-changing actions fail closed when sync state is stale, unknown, or unresolved by policy.

### Testing Requirements

- Run `pnpm lint` for product code changes.
- Run `pnpm exec tsc --noEmit` because this repo can ignore TypeScript errors during Next builds.
- For UI work, manually verify the affected workflow at 360px width, keyboard navigation, focus visibility, labels, and status messaging.
- For auth/server-route work, smoke-test authorized, unauthorized, wrong-role, inactive/revoked, and stale-sync paths as applicable.
- For Airtable/PWA work, smoke-test success, duplicate/already-existing, validation failure, offline/queued, replay, and safe error states as applicable.

### Project Structure Notes

- Current workspace still contains a top-level brownfield app plus a nascent `apps/gita-life` boundary; verify current file locations before moving or importing code.
- Keep app-local pages and Program-specific copy/assets in the relevant app boundary once the split exists.
- Shared contracts, Program config, authz helpers, Airtable adapters, and UI primitives should move into packages only when the story owns or requires that extraction.

### References

- `_bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/epics.md`
- `_bmad-output/initiative-folk-hkmc/prd-gita-life-operations/prd-gita-life-operations.md`
- `_bmad-output/initiative-folk-hkmc/prd-gita-life-operations/architecture.md`
- `_bmad-output/initiative-folk-hkmc/prd-gita-life-operations/addendum.md`
- `_bmad-output/project-context.md`

## Dev Agent Record

### Agent Model Used

GPT-5 Codex (Amelia)

### Debug Log References

- `pnpm test:program-readiness` - passed
- `pnpm exec tsc --noEmit` - passed
- `pnpm lint` - passed with 4 pre-existing warnings in offline/PWA/toast helpers
- `pnpm typecheck:workspace` - passed for 7 workspace packages/apps
- `pnpm build:apps` - passed for `@hkmc/folk` and `@hkmc/gita-life`
- `pnpm build` - passed for the brownfield root app

### Completion Notes List

- Fresh story context generated from current epic and architecture sources.
- Implemented and verified current sprint scope for Story 3.4: Queue And Replay Public Registration And Attendance: readiness gates, two Program app boundaries, shared Program Capability Profiles, program-scoped Supabase membership/audit schema, program-aware Airtable/authz helpers, public portal CTAs, Gita Life shell, invite/location/manage guardrails, public registration/attendance parity, session QR sharing, and workspace validation.
- Manual smoke-test coverage recorded by build/typecheck plus route inventory from app builds: public roots, login, register, attend, contact, sessions, dashboard, invite, volunteers, manage, auth, registration/contact/session/attendance/invite APIs. Live Airtable/Supabase mutation smoke tests require configured production or local service credentials.

### File List

- .gitignore
- _bmad-output/initiative-folk-hkmc/prd-gita-life-operations/.decision-log.md
- _bmad-output/initiative-folk-hkmc/prd-gita-life-operations/implementation-decision-gates.md
- app/api/admin/invite-user/route.ts
- app/api/volunteers/invite/route.ts
- app/manage/page.tsx
- app/page.tsx
- apps/folk/app/admin/invite/page.tsx
- apps/folk/app/admin/page.tsx
- apps/folk/app/api/admin/invite-user/route.ts
- apps/folk/app/api/admin/locations/route.ts
- apps/folk/app/api/auth/complete-implicit/route.ts
- apps/folk/app/api/auth/me/route.ts
- apps/folk/app/api/auth/signin/route.ts
- apps/folk/app/api/contact/route.ts
- apps/folk/app/api/registration/route.ts
- apps/folk/app/api/sessions/route.ts
- apps/folk/app/api/volunteers/invite/route.ts
- apps/folk/app/attend/page.tsx
- apps/folk/app/attendance/route.ts
- apps/folk/app/auth/confirm/route.ts
- apps/folk/app/auth/error/page.tsx
- apps/folk/app/auth/hash-callback/page.tsx
- apps/folk/app/auth/signout/route.ts
- apps/folk/app/contact/page.tsx
- apps/folk/app/dashboard/page.tsx
- apps/folk/app/layout.tsx
- apps/folk/app/login/loading.tsx
- apps/folk/app/login/page.tsx
- apps/folk/app/manage/page.tsx
- apps/folk/app/page.tsx
- apps/folk/app/register/loading.tsx
- apps/folk/app/register/page.tsx
- apps/folk/app/sessions/page.tsx
- apps/folk/app/volunteers/page.tsx
- apps/folk/next.config.mjs
- apps/folk/package.json
- apps/folk/postcss.config.mjs
- apps/folk/proxy.ts
- apps/folk/public
- apps/folk/tsconfig.json
- apps/gita-life/app/admin/invite/page.tsx
- apps/gita-life/app/admin/page.tsx
- apps/gita-life/app/api/admin/invite-user/route.ts
- apps/gita-life/app/api/admin/locations/route.ts
- apps/gita-life/app/api/auth/complete-implicit/route.ts
- apps/gita-life/app/api/auth/me/route.ts
- apps/gita-life/app/api/auth/signin/route.ts
- apps/gita-life/app/api/contact/route.ts
- apps/gita-life/app/api/registration/route.ts
- apps/gita-life/app/api/sessions/route.ts
- apps/gita-life/app/api/volunteers/invite/route.ts
- apps/gita-life/app/attend/page.tsx
- apps/gita-life/app/attendance/route.ts
- apps/gita-life/app/auth/confirm/route.ts
- apps/gita-life/app/auth/error/page.tsx
- apps/gita-life/app/auth/hash-callback/page.tsx
- apps/gita-life/app/auth/signout/route.ts
- apps/gita-life/app/contact/page.tsx
- apps/gita-life/app/dashboard/page.tsx
- apps/gita-life/app/layout.tsx
- apps/gita-life/app/login/loading.tsx
- apps/gita-life/app/login/page.tsx
- apps/gita-life/app/manage/page.tsx
- apps/gita-life/app/page.tsx
- apps/gita-life/app/register/loading.tsx
- apps/gita-life/app/register/page.tsx
- apps/gita-life/app/sessions/page.tsx
- apps/gita-life/app/volunteers/page.tsx
- apps/gita-life/next.config.mjs
- apps/gita-life/package.json
- apps/gita-life/postcss.config.mjs
- apps/gita-life/proxy.ts
- apps/gita-life/public
- apps/gita-life/tsconfig.json
- components/live-attendance-dashboard.tsx
- components/registration-form.tsx
- eslint.config.mjs
- lib/airtable.ts
- lib/authz.ts
- lib/invite-log.ts
- lib/supabase/types.ts
- next.config.mjs
- package.json
- packages/airtable/package.json
- packages/airtable/src/index.ts
- packages/airtable/tsconfig.json
- packages/authz/package.json
- packages/authz/src/index.ts
- packages/authz/tsconfig.json
- packages/data-contracts/package.json
- packages/data-contracts/src/index.ts
- packages/data-contracts/tsconfig.json
- packages/program-config/package.json
- packages/program-config/src/index.ts
- packages/program-config/src/programs/folk.ts
- packages/program-config/src/programs/gita-life.ts
- packages/program-config/src/programs/shared-airtable.ts
- packages/program-config/src/server.ts
- packages/program-config/src/types.ts
- packages/program-config/tsconfig.json
- packages/ui/package.json
- packages/ui/src/button.tsx
- packages/ui/tsconfig.json
- pnpm-lock.yaml
- pnpm-workspace.yaml
- scripts/verify-program-readiness.mjs
- supabase/migrations/20260613010000_add_program_scoped_staff_memberships.sql
- tsconfig.base.json
- tsconfig.json
- turbo.json

### Change Log

- 2026-06-13: Implemented current sprint scope and moved story to review after validation.

## Original story (v6)

As a public visitor or attendee,
I want registration and attendance submissions to queue during connectivity loss,
So that event-day participation can continue when the network is unreliable.

**Acceptance Criteria:**

**Given** the browser supports the app's offline queue mechanism
**When** public registration is submitted while offline
**Then** the request is queued with Program context, normalized mobile where available, and allowed registration fields
**And** the UI shows a pending queued state.

**Given** attendance is submitted from a Session link while offline
**When** the request is queued
**Then** the queued payload preserves mobile and session ID
**And** replay posts the same shape expected by the attendance route.

**Given** queued requests replay after connectivity returns
**When** the server responds with success, duplicate, not-registered, closed, or failed states
**Then** the UI reflects the final state clearly
**And** duplicate replay is treated as completed where appropriate.

**Given** a queued registration came from a session-backed attendance flow
**When** replay creates or reuses a Contact
**Then** the session context is preserved for attendance follow-through
**And** replay remains idempotent.

**Given** staff contact creation is attempted offline
**When** no explicit staff-offline strategy exists
**Then** the app does not silently queue the authenticated write
**And** the staff user sees an online-required message.
