---
type: epic
title: "Quieter Client Background Work"
parent: initiative-folk-hkmc
covers: ["R37", "R38", "R39"]
sources:
  - _bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/performance-responsiveness-epics.md
companions: []
after: []
status: in-progress
risk: low
---

# Quieter Client Background Work

## Description

The app reduces unnecessary timers and global polling while keeping live attendance, offline queueing, and staff UI state clear.

## Outcome

The app reduces unnecessary timers and global polling while keeping live attendance, offline queueing, and staff UI state clear.

## Requirements

- R1 (parent R37): One-second UI timers in live dashboard and sessions manager must be replaced with deadline-based or lower-frequency state changes where second-level precision is not user-visible.
- R2 (parent R38): Service-worker pending-count checks must stop polling every 5 seconds globally and instead update on meaningful events such as app load, online, visibility change, queued request, and manual sync.
- R3 (parent R39): Public attendance and registration offline behavior must continue to queue supported requests and show clear queued states after timer and API-flow changes.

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
