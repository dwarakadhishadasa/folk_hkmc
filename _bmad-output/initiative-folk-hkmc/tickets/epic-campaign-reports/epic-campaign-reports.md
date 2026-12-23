---
type: epic
title: "The team can see and export what the campaign achieved"
parent: initiative-folk-hkmc
covers: ["R52"]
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
after: ["epic-campaign-setup", "epic-campaign-caller-session"]
status: done
risk: low
---

# The team can see and export what the campaign achieved

## Description

**Epic goal.** An Admin, Preacher or Assistant can answer, from the reports
screen alone, how many people were assigned, attempted, reached, confirmed and
never attempted, what the outcomes were, and who was never called — then export
those exact numbers. The phone gets the funnel including Confirmed and says
plainly which parts are desktop detail.

**Requirements:** FR42, and the consumption half of FR40, FR41 and FR43;
FR44 (report); FR47 (report); AD-3, AD-5, AD-16; UX-DR24, UX-DR29, UX-DR30.

## Outcome

An Admin, Preacher or Assistant can answer, from the reports screen alone, how many people were assigned, attempted, reached, confirmed and never attempted, what the outcomes were, and who was never called — then export those exact numbers. The phone gets the funnel including Confirmed and says plainly which parts are desktop detail.

## Requirements

- R1 (FR40, parent R52): One `campaign_progress` read returns the funnel (Assigned, Attempted, Reached, Confirmed, Never attempted), outcome mix by `status_group`, per-caller rollup, the session-summary counts, and recent activity.
- R2 (FR41, parent R52): Reporting is scoped exactly as assignment is; a Preacher or Assistant never widens to program scope; a scope with no id returns zero rows, never program scope.
- R3 (FR42, parent R52): The reports screen shows the funnel with Never attempted distinct, the outcome mix, a caller leaderboard ranked on completed attempts with no quality claim, and the people called with their latest status and call note; `Export CSV` downloads the same numbers and people.
- R4 (FR43, parent R52): A queued disposition is not counted until its replay lands.
- R5 (FR44, parent R52): Every empty state names the next action: no campaigns → create one; no assignments → ask an admin; empty queue → the summary; no report data → the action that creates data.
- R6 (FR47, parent R52): Every Campaign control is labelled and keyboard-reachable; paused, queued and failed states are communicated in text, not colour alone.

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
