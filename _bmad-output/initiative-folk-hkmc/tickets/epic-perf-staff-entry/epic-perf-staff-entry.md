---
type: epic
title: "Fast Staff Entry Into Protected Pages"
parent: initiative-folk-hkmc
covers: ["R23", "R24", "R25", "R26", "R27", "R40", "R41"]
sources:
  - _bmad-output/initiative-folk-hkmc/archive-v6/planning-artifacts/performance-responsiveness-epics.md
companions: []
after: []
status: in-progress
risk: low
---

# Fast Staff Entry Into Protected Pages

## Description

Staff can open protected pages without repeated Airtable profile synchronization or duplicate auth hydration work, while role boundaries remain intact.

## Outcome

Staff can open protected pages without repeated Airtable profile synchronization or duplicate auth hydration work, while role boundaries remain intact.

## Requirements

- R1 (parent R23): Normal staff page authorization must stop calling Airtable on every page load and must read the existing Supabase `staff_profiles` bridge for the hot path.
- R2 (parent R24): Staff profile synchronization from Airtable must remain available for login, invite confirmation, explicit refresh, and administrative changes, but must be removed from routine `getStaffContext()` reads.
- R3 (parent R25): If Airtable staff lookup caching is added around `findStaffUserByEmail()` or `findStaffUserById()`, it must be a short backup cache of 30-60 seconds and must not become the normal page authorization mechanism.
- R4 (parent R26): Protected pages that already resolve staff context server-side must avoid immediately duplicating the same staff fetch through the global client `/api/auth/me` hydration path.
- R5 (parent R27): The authenticated header and staff-only PWA prompt must still render correct role-aware state after the duplicate `/api/auth/me` hot-path work is removed or seeded.
- R6 (parent R40): The application must keep current role boundaries intact: Volunteers can create contacts only, Preachers and Admins can manage sessions and dashboard reads, and Admins retain full scoped access.
- R7 (parent R41): The performance changes must be delivered without moving Airtable secrets into client code or allowing browser code to call Airtable directly.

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
