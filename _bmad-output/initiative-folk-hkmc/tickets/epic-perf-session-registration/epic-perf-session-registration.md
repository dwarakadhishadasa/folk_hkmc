---
type: epic
title: "Single-Step Session Registration And Attendance"
parent: initiative-folk-hkmc
covers: ["R32", "R33", "R34", "R39", "R41"]
sources:
  - _bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/performance-responsiveness-epics.md
companions: []
after: []
status: in-progress
risk: low
---

# Single-Step Session Registration And Attendance

## Description

Participants registering from a session attendance link complete registration and attendance through one browser-facing call with safe retry behavior.

## Outcome

Participants registering from a session attendance link complete registration and attendance through one browser-facing call with safe retry behavior.

## Requirements

- R1 (parent R32): Session-backed registration must complete contact creation and attendance marking through a single browser-facing API request instead of requiring the browser to call `/api/registration` and then `/attendance`.
- R2 (parent R33): The combined registration-attendance path must remain idempotent: retries must find an existing contact and complete or report attendance without creating duplicates.
- R3 (parent R34): Session-backed registration must still use the linked session preacher and location for new contact assignment.
- R4 (parent R39): Public attendance and registration offline behavior must continue to queue supported requests and show clear queued states after timer and API-flow changes.
- R5 (parent R41): The performance changes must be delivered without moving Airtable secrets into client code or allowing browser code to call Airtable directly.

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
