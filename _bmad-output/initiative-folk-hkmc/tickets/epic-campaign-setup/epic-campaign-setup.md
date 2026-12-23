---
type: epic
title: "An admin can prepare a campaign and put it in callers' hands"
parent: initiative-folk-hkmc
covers: ["R50"]
sources:
  - _bmad-output/initiative-folk-hkmc/spec-autodialer/SPEC.md
  - _bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md
companions:
  - _bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md
  - _bmad-output/initiative-folk-hkmc/spec-autodialer/architecture.md
  - _bmad-output/initiative-folk-hkmc/spec-autodialer/calling-mechanism.md
  - _bmad-output/initiative-folk-hkmc/spec-autodialer/data-model.md
  - _bmad-output/initiative-folk-hkmc/spec-autodialer/design-coverage.md
  - _bmad-output/initiative-folk-hkmc/spec-autodialer/diagrams.md
  - _bmad-output/initiative-folk-hkmc/spec-autodialer/parity-matrix.md
  - _bmad-output/initiative-folk-hkmc/spec-autodialer/ux-flows.md
after: []
status: in-progress
risk: low
---

# An admin can prepare a campaign and put it in callers' hands

## Description

**Epic goal.** A staff Admin, Preacher or Assistant signs in, finds Campaign as
a first-class destination, creates a campaign with a free-form survey, a gap
duration and an attempt cap, assigns a scoped batch of contacts across one or
more callers with every conflict named before a write, starts it, and sees live
progress. A Volunteer without a caller profile never sees the item; an assigned
caller reaches an actionable state rather than a dead link.

**Requirements:** FR5–FR24, FR40, FR41, FR43, FR44 (admin), FR45, FR47 (admin);
AD-1, AD-2, AD-3, AD-8, AD-11, AD-12, AD-13, AD-14, AD-16; UX-DR9, UX-DR10,
UX-DR17, UX-DR18, UX-DR24, UX-DR28, UX-DR29, UX-DR32.

## Outcome

A staff Admin, Preacher or Assistant signs in, finds Campaign as a first-class destination, creates a campaign with a free-form survey, a gap duration and an attempt cap, assigns a scoped batch of contacts across one or more callers with every conflict named before a write, starts it, and sees live progress. A Volunteer without a caller profile never sees the item; an assigned caller reaches an actionable state rather than a dead link.

## Requirements

- R1 (FR1, parent R50): A signed-in staff member with an active `dialer_callers` profile can open `/campaigns/assignments` and receives only their own `PENDING` assignments on `ACTIVE` campaigns, scoped to their program.
- R2 (FR2, parent R50): Every caller read resolves `dialer_assignments → dialer_callers` by `caller_id`, `user_id = staff.userId` and `program_id`; a missing assignment and another caller's assignment both return `404` with no row and no id.
- R3 (FR4, parent R50): The caller id used by any read or write comes from `getStaffContext()`, never from the request payload.
- R4 (FR5, parent R50): An Admin, Preacher or Assistant can create a campaign with name, description, campaign date/time, gap duration (5–300 s), and `max_attempts` (1–10); it is created in `DRAFT`.
- R5 (FR6, parent R50): Campaign detail shows the campaign's identity, status, survey, assignments and progress, and offers exactly the lifecycle actions legal from its current status.
- R6 (FR7, parent R50): The only lifecycle transitions are `DRAFT → ACTIVE`, `ACTIVE → COMPLETED`, `ACTIVE → CANCELLED`, `DRAFT → CANCELLED`; `COMPLETED` and `CANCELLED` are terminal in v1, and nothing auto-activates or auto-completes.
- R7 (FR8, parent R50): A campaign's survey is free-form: `TEXT`, `DROPDOWN`, `RADIO`, `MULTI_SELECT`, `DATE` questions with ordered options; a choice question with zero options is rejected; `is_required` is enforced; a question with responses is retired, never deleted.
- R8 (FR9, parent R50): Assignments and survey edits are allowed in `DRAFT`; the queue offers only `PENDING` assignments on `ACTIVE` campaigns; a disposition, Skip or recall against any non-`ACTIVE` campaign returns a terminal `409`.
- R9 (FR10, parent R50): The target audience is selected at assignment time from `dialer_contact_profiles` facets; no `audience_filter` is stored on the campaign.
- R10 (FR11, parent R50): The Campaign surface reuses the existing `contacts` table and `/manage` create/edit; it creates no contacts, keeps no second contact store, and has no contact CSV import/export in v1.
- R11 (FR12, parent R50): `dialer_contact_profiles` adds exactly `centre`, `level`, `gender`, `language` (all nullable) plus `program_id`; a contact with no profile row is fully callable.
- R12 (FR13, parent R50): The Callers screen lists the roster in the viewer's scope with per-campaign performance: Admin = the program; Preacher = staff whose `assigned_preacher_id` is the Preacher, plus themselves; Assistant = their preacher's assignees, plus themselves.
- R13 (FR14, parent R50): Any staff role can be a caller; there is no invite, add or import control, and no dialer path creates `public.users` or `auth.users`.
- R14 (FR15, parent R50): First assignment of an eligible staff user auto-promotes them to a `dialer_callers` row with `promoted_by` = assigner; an existing inactive caller is refused, never reactivated.
- R15 (FR16, parent R50): An Admin can deactivate a caller; an inactive caller disappears from assignment pickers and is refused at the disposition write; history is retained.
- R16 (FR17, parent R50): The roster and assignment picker exclude inactive callers and anyone outside the viewer's assignable set.
- R17 (FR18, parent R50): An admin-surface user can select contacts in their scope, choose a campaign and one or more callers, and request a batch assignment.
- R18 (FR19, parent R50): Before any write, the server names every selected contact already assigned in that campaign; the assigner chooses **skip** or **move**; nothing is written until that choice.
- R19 (FR20, parent R50): The write is one transaction: it re-runs the pre-check, inserts exactly the confirmed set, and reports offending rows by name with no partial success.
- R20 (FR21, parent R50): `unique (contact_id, campaign_id)` makes assignment a move, never a second row for the same contact in one campaign.
- R21 (FR22, parent R50): Weights distribute `N = selected − skipped` by floor division plus largest remainder (ties: higher weight, then list order); counts are whole numbers summing to `N`; no weight is stored.
- R22 (FR23, parent R50): A destination caller outside the assigner's assignable set is rejected by name, not silently dropped.
- R23 (FR24, parent R50): The assignment grid offers pagination-aware selection with an explicit hidden-selected count, and facets derived from the whole contact set, not the current page.
- R24 (FR31, parent R50): A second tab on the same queue is refused loudly; `unique (assignment_id, attempt)` is the database guarantee.
- R25 (FR35, parent R50): `Save & continue` commits in one transaction: call log (with `dial_phone` snapshot), survey responses and assignment status; idempotent on `(assignment_id, attempt)`; same payload `200`, different payload `409`, never `500`.
- R26 (FR40, parent R50): One `campaign_progress` read returns the funnel (Assigned, Attempted, Reached, Confirmed, Never attempted), outcome mix by `status_group`, per-caller rollup, the session-summary counts, and recent activity.
- R27 (FR41, parent R50): Reporting is scoped exactly as assignment is; a Preacher or Assistant never widens to program scope; a scope with no id returns zero rows, never program scope.
- R28 (FR43, parent R50): A queued disposition is not counted until its replay lands.
- R29 (FR44, parent R50): Every empty state names the next action: no campaigns → create one; no assignments → ask an admin; empty queue → the summary; no report data → the action that creates data.
- R30 (FR45, parent R50): The header Campaign item is visible to Admin/Preacher/Assistant always (`/campaigns`) and to a Volunteer only with an active caller profile (`/campaigns/assignments`); the Assignments sub-nav item appears only for an active caller.

## Constraints

- The constraints in `spec-autodialer/SPEC.md` bind every story.


## Done when

- Every requirement above holds, as its stories' criteria check it.

## References

- parent — `_bmad-output/initiative-folk-hkmc/initiative-folk-hkmc.md`, Requirements
- source — `_bmad-output/initiative-folk-hkmc/spec-autodialer/SPEC.md`
- source — `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md`
- companion — `_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md`
- companion — `_bmad-output/initiative-folk-hkmc/spec-autodialer/architecture.md`
- companion — `_bmad-output/initiative-folk-hkmc/spec-autodialer/calling-mechanism.md`
- companion — `_bmad-output/initiative-folk-hkmc/spec-autodialer/data-model.md`
- companion — `_bmad-output/initiative-folk-hkmc/spec-autodialer/design-coverage.md`
- companion — `_bmad-output/initiative-folk-hkmc/spec-autodialer/diagrams.md`
- companion — `_bmad-output/initiative-folk-hkmc/spec-autodialer/parity-matrix.md`
- companion — `_bmad-output/initiative-folk-hkmc/spec-autodialer/ux-flows.md`
