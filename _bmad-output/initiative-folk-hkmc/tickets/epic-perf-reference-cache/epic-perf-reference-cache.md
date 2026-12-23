---
type: epic
title: "Cached Reference Data For Staff Workflows"
parent: initiative-folk-hkmc
covers: ["R28", "R29", "R30", "R31", "R40", "R41"]
sources:
  - _bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/performance-responsiveness-epics.md
companions: []
after: []
status: in-progress
risk: low
---

# Cached Reference Data For Staff Workflows

## Description

Staff contact and session screens load stable Airtable reference data faster through safe server-side caching for Locations and active Preachers, while sensitive writes and duplicate checks remain fresh.

## Outcome

Staff contact and session screens load stable Airtable reference data faster through safe server-side caching for Locations and active Preachers, while sensitive writes and duplicate checks remain fresh.

## Requirements

- R1 (parent R28): Airtable `Locations` reads must be cached for 20 minutes for server-side reference-data usage.
- R2 (parent R29): Airtable active Preacher reads must be cached for 20 minutes for server-side reference-data usage.
- R3 (parent R30): Cache behavior must preserve Airtable as the source of truth and must never cache writes, duplicate contact checks, attendance duplicate checks, attendance writes, contact writes, registration writes, or invite writes.
- R4 (parent R31): Cache invalidation or bypass paths must be available for code paths that mutate related data or require freshest data during administrative operations.
- R5 (parent R40): The application must keep current role boundaries intact: Volunteers can create contacts only, Preachers and Admins can manage sessions and dashboard reads, and Admins retain full scoped access.
- R6 (parent R41): The performance changes must be delivered without moving Airtable secrets into client code or allowing browser code to call Airtable directly.

## Constraints

- NFR1: Responsiveness improvements must reduce user-visible waiting on protected page loads and session-backed registration without weakening authorization.
- NFR2: Staff authorization freshness must favor security over long caching; normal page loads should use Supabase `staff_profiles`, while Airtable staff status changes may require explicit sync or short-cache expiry.
- NFR3: Reference-data caches for `Locations` and active Preachers must use a 20-minute TTL and must be implemented server-side through Next.js caching or an equivalent server-only cache.
- NFR4: Cached data must not include secrets and must not be exposed to unauthenticated browser code.
- NFR5: Attendance and registration writes must remain safe to retry and must continue to prevent duplicates.
- NFR6: Timer reductions must not make the live dashboard stale beyond the existing 20-second attendance polling behavior.
- NFR7: Offline/PWA behavior must remain deliberate and visible; staff contact writes must remain online-only.
- NFR8: TypeScript strictness must be maintained for new server helpers, cache wrappers, and route payloads.
- NFR9: The implementation must preserve current route contracts where possible, especially `/attendance` for public attendance and dashboard reads.
- NFR10: The implementation must not overwrite or regress completed features captured in the implementation artifacts, including scoped contact locations, analytics links, staff-only PWA prompt, Manage tab behavior, and fast contact entry feedback.

## Done when

- Every requirement above holds, as its stories' criteria check it.

## References

- parent — `_bmad-output/initiative-folk-hkmc/initiative-folk-hkmc.md`, Requirements
- source — `_bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/performance-responsiveness-epics.md`
