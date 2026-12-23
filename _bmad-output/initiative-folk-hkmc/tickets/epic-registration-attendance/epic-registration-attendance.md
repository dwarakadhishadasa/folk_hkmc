---
type: epic
title: "Public Registration And Session Attendance"
parent: initiative-folk-hkmc
covers: ["R11", "R12", "R13", "R15"]
sources:
  - _bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/epics.md
companions: []
after: ["epic-readiness-gates"]
status: in-progress
risk: low
---

# Public Registration And Session Attendance

## Description

Public visitors and attendees can register, mark Session attendance by mobile number, recover from unknown-mobile handoff, and rely on offline queueing where supported.

## Outcome

Public visitors and attendees can register, mark Session attendance by mobile number, recover from unknown-mobile handoff, and rely on offline queueing where supported.

## Requirements

- R1 (parent R11): Epic 3 - Public registration.
- R2 (parent R12): Epic 3 - Session-backed registration handoff.
- R3 (parent R13): Epic 3 - Session attendance capture.
- R4 (parent R15): Epic 3 - Offline public registration and attendance queue.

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

- Every requirement above holds, as its stories' criteria check it.

## References

- parent — `_bmad-output/initiative-folk-hkmc/initiative-folk-hkmc.md`, Requirements
- source — `_bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/epics.md`
