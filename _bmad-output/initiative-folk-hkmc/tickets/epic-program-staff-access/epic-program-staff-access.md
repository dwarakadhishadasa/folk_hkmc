---
type: epic
title: "Program-Scoped Staff Access And Data Trust"
parent: initiative-folk-hkmc
covers: ["R4", "R5", "R6", "R7", "R8", "R9", "R10"]
sources:
  - _bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/epics.md
companions: []
after: ["epic-readiness-gates"]
status: in-progress
risk: low
---

# Program-Scoped Staff Access And Data Trust

## Description

Staff can sign in with one shared identity, land in the correct Program/Role surface, and trust that access, Airtable mapping, sync status, and audit behavior are Program-scoped.

## Outcome

Staff can sign in with one shared identity, land in the correct Program/Role surface, and trust that access, Airtable mapping, sync status, and audit behavior are Program-scoped.

## Requirements

- R1 (parent R4): Epic 2 - Single staff identity across Programs.
- R2 (parent R5): Epic 2 - Airtable-backed staff profile/membership mirror.
- R3 (parent R6): Epic 2 - Role-aware staff routing.
- R4 (parent R7): Epic 2 - Access revocation and stale-sync fail-closed behavior.
- R5 (parent R8): Epic 2 - Separate Airtable Base mapping.
- R6 (parent R9): Epic 2 - Scoped Airtable credentials.
- R7 (parent R10): Epic 2 - Critical operation status and audit visibility.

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
