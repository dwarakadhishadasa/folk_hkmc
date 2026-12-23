---
type: epic
title: "Trust under failure — no leak, no lost answer"
parent: initiative-folk-hkmc
covers: ["R53"]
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
after: ["epic-campaign-reports"]
risk: low
---

# Trust under failure — no leak, no lost answer

## Description

**Epic goal.** Prove the boundary and the recovery paths hold across every role
and route, grade the surfaces against the design, and report the release on
real evidence. This epic adds no capability; it is the gate the rest of the
feature is judged by.

**Requirements:** verification of FR2, FR30, FR38, FR39, FR45, FR46; NFR3,
NFR11, NFR14; AD-7, AD-8, AD-14; UX-DR27, UX-DR29.

## Outcome

Prove the boundary and the recovery paths hold across every role and route, grade the surfaces against the design, and report the release on real evidence. This epic adds no capability; it is the gate the rest of the feature is judged by.

## Requirements

- R1 (FR2, parent R53): Every caller read resolves `dialer_assignments → dialer_callers` by `caller_id`, `user_id = staff.userId` and `program_id`; a missing assignment and another caller's assignment both return `404` with no row and no id.
- R2 (FR13, parent R53): The Callers screen lists the roster in the viewer's scope with per-campaign performance: Admin = the program; Preacher = staff whose `assigned_preacher_id` is the Preacher, plus themselves; Assistant = their preacher's assignees, plus themselves.
- R3 (FR16, parent R53): An Admin can deactivate a caller; an inactive caller disappears from assignment pickers and is refused at the disposition write; history is retained.
- R4 (FR17, parent R53): The roster and assignment picker exclude inactive callers and anyone outside the viewer's assignable set.
- R5 (FR30, parent R53): A finished campaign says so and offers to call those who did not pick up again. From the queue a caller can put back their own finished contacts by status, one or all, and take them out again. Anyone who asked not to be called in any campaign, an uncorrected wrong number, and anyone who missed `max_attempts` calls in a row are refused, and shown with the reason.
- R6 (FR38, parent R53): A permanently refused replay (reassigned, deactivated, cancelled) returns `409` and drains the service-worker queue; the local draft survives and is surfaced next session as a call that could not be saved.
- R7 (FR39, parent R53): Cross-tab refusal, inactive caller, reassigned assignment and cancelled campaign each render a named blocking state, pause the session and keep answers.
- R8 (FR41, parent R53): Reporting is scoped exactly as assignment is; a Preacher or Assistant never widens to program scope; a scope with no id returns zero rows, never program scope.
- R9 (FR45, parent R53): The header Campaign item is visible to Admin/Preacher/Assistant always (`/campaigns`) and to a Volunteer only with an active caller profile (`/campaigns/assignments`); the Assignments sub-nav item appears only for an active caller.
- R10 (FR46, parent R53): An Assistant who cannot correct a wrong number sees `Ask an Admin or Preacher`, not a control that fails.
- R11 (FR47, parent R53): Every Campaign control is labelled and keyboard-reachable; paused, queued and failed states are communicated in text, not colour alone.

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
