---
type: epic
title: "A caller can work the whole queue without losing an outcome"
parent: initiative-folk-hkmc
covers: ["R51"]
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
after: ["epic-campaign-setup"]
risk: low
---

# A caller can work the whole queue without losing an outcome

## Description

**Epic goal.** Any staff member with an active caller profile opens Assignments,
sees only their own queue, calls through `tel:` with a clipboard fallback,
paces with a countdown that cannot drift, skips or pauses without wedging the
session, records one of 13 statuses plus notes and the conditional survey in one
transaction, survives reload/offline/refusal states, and finishes with a summary
that re-queues their own unreachable contacts.

**Requirements:** FR1–FR4, FR25–FR39, FR44 (caller), FR46, FR47 (caller); AD-1,
AD-2, AD-6, AD-7, AD-9, AD-10, AD-12, AD-16; UX-DR1–UX-DR8, UX-DR11, UX-DR12,
UX-DR14–UX-DR16, UX-DR19–UX-DR23, UX-DR25–UX-DR28, UX-DR31.

## Outcome

Any staff member with an active caller profile opens Assignments, sees only their own queue, calls through `tel:` with a clipboard fallback, paces with a countdown that cannot drift, skips or pauses without wedging the session, records one of 13 statuses plus notes and the conditional survey in one transaction, survives reload/offline/refusal states, and finishes with a summary that re-queues their own unreachable contacts.

## Requirements

- R1 (FR1, parent R51): A signed-in staff member with an active `dialer_callers` profile can open `/campaigns/assignments` and receives only their own `PENDING` assignments on `ACTIVE` campaigns, scoped to their program.
- R2 (FR2, parent R51): Every caller read resolves `dialer_assignments → dialer_callers` by `caller_id`, `user_id = staff.userId` and `program_id`; a missing assignment and another caller's assignment both return `404` with no row and no id.
- R3 (FR3, parent R51): A caller with no prior configuration lands on a usable queue once assigned; there is no separate caller setup, invite or activation step.
- R4 (FR4, parent R51): The caller id used by any read or write comes from `getStaffContext()`, never from the request payload.
- R5 (FR8, parent R51): A campaign's survey is free-form: `TEXT`, `DROPDOWN`, `RADIO`, `MULTI_SELECT`, `DATE` questions with ordered options; a choice question with zero options is rejected; `is_required` is enforced; a question with responses is retired, never deleted.
- R6 (FR25, parent R51): The caller session has one primary action per phase, labelled with its consequence: `Call <name>` → `I'm back` → `Save & continue` → `Next call in Ns`.
- R7 (FR26, parent R51): The call action opens `tel:` and copies the number to the clipboard; an empty phone number produces a visible failure, never silence.
- R8 (FR27, parent R51): The queue shows the whole queue with the current row marked, the next row below it, and jump-to-row; it is a virtualised window with an honest `Showing X of Y` count.
- R9 (FR28, parent R51): Gap duration is per campaign (5–300 s; presets 5/10/20/30/60; default 20), admin-settable, derived from `Date.now()` against a target timestamp, gates the call button rather than navigation, and renders a visible countdown.
- R10 (FR29, parent R51): Pause and Skip are reachable from every live state; Pause reads as a normal state; Skip writes `SKIPPED` and is bounded; another campaign opens only when the caller taps it.
- R11 (FR30, parent R51): A finished campaign says so and offers to call those who did not pick up again. From the queue a caller can put back their own finished contacts by status, one or all, and take them out again. Anyone who asked not to be called in any campaign, an uncorrected wrong number, and anyone who missed `max_attempts` calls in a row are refused, and shown with the reason.
- R12 (FR31, parent R51): A second tab on the same queue is refused loudly; `unique (assignment_id, attempt)` is the database guarantee.
- R13 (FR32, parent R51): Session position and the in-flight draft survive a reload or tab loss: same contact, same answers, resumed from the URL plus a re-fetch.
- R14 (FR33, parent R51): The call card shows the contact's last N prior calls across campaigns in the program, read-only and contact-scoped, directly above the call button.
- R15 (FR34, parent R51): The disposition screen records exactly one `disposition_status` from the design's 13 chips plus notes; notes always render; the campaign survey renders only for a reached call (`status_group` not `NOT_REACHABLE`/`WRONG_NUMBER`).
- R16 (FR35, parent R51): `Save & continue` commits in one transaction: call log (with `dial_phone` snapshot), survey responses and assignment status; idempotent on `(assignment_id, attempt)`; same payload `200`, different payload `409`, never `500`.
- R17 (FR36, parent R51): The disposition screen shows a persistent receipt: `Saving…`, `Saved HH:MM`, `Queued — will send`, or `Save failed — session paused`.
- R18 (FR37, parent R51): A failed save keeps every answer and pauses the session; a queued write is a success state; a network gap never produces a false `Save failed`.
- R19 (FR38, parent R51): A permanently refused replay (reassigned, deactivated, cancelled) returns `409` and drains the service-worker queue; the local draft survives and is surfaced next session as a call that could not be saved.
- R20 (FR39, parent R51): Cross-tab refusal, inactive caller, reassigned assignment and cancelled campaign each render a named blocking state, pause the session and keep answers.
- R21 (FR43, parent R51): A queued disposition is not counted until its replay lands.
- R22 (FR44, parent R51): Every empty state names the next action: no campaigns → create one; no assignments → ask an admin; empty queue → the summary; no report data → the action that creates data.
- R23 (FR46, parent R51): An Assistant who cannot correct a wrong number sees `Ask an Admin or Preacher`, not a control that fails.
- R24 (FR47, parent R51): Every Campaign control is labelled and keyboard-reachable; paused, queued and failed states are communicated in text, not colour alone.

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
