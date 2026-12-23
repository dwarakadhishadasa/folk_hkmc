---
type: epic
title: "Performance Measurement And Regression Safety"
parent: initiative-folk-hkmc
covers: ["R40", "R42"]
sources:
  - _bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/performance-responsiveness-epics.md
companions: []
after: []
status: in-progress
risk: low
---

# Performance Measurement And Regression Safety

## Description

Developer agents prove the responsiveness changes with before/after call-count evidence and smoke tests, without regressing completed auth, contact, sessions, PWA, and Airtable behavior.

## Outcome

Developer agents prove the responsiveness changes with before/after call-count evidence and smoke tests, without regressing completed auth, contact, sessions, PWA, and Airtable behavior.

## Requirements

- R1 (parent R40): The application must keep current role boundaries intact: Volunteers can create contacts only, Preachers and Admins can manage sessions and dashboard reads, and Admins retain full scoped access.
- R2 (parent R42): Developer verification must include `pnpm exec tsc --noEmit`, `pnpm build`, and manual smoke tests for login, `/contact`, `/sessions`, `/attend`, session-backed `/register`, live dashboard refresh, and offline queue behavior.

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
