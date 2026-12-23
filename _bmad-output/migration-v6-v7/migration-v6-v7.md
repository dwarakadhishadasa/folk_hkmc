---
type: migration
title: Move folk_hkmc v6 planning files into the v7 initiative layout
status: done
created: 2026-12-23
---

# Migration plan

Approved and carried out on 2026-12-23. Results are at the end. Backup (449 files, plus the old `_bmad/` files):
`.v6-v7-migration-backup-20261223-2218/` (git ignores it).

## Proposed layout

- One initiative, `initiative-folk-hkmc/`, made from `planning-artifacts/`. Its documents move whole.
- Epics:

| Source | Becomes |
|---|---|
| `planning-artifacts/epics.md` (gates plus epics 1-6) | one epic each |
| `specs/spec-autodialer` (`epics.md`, 4 epics, 20 stories) | 4 epics |
| `specs/spec-airtable-to-supabase` | 1 epic |
| `specs/spec-contacts-date-types` | 1 epic |
| `specs/spec-contacts-premium-grid` (9 stories) | 1 epic |
| `specs/spec-grid-keyboard-editors-and-theme` | 1 epic |
| `specs/spec-manage-dashboard-grid` | 1 epic |
| `specs/spec-playwright-test-foundation` | 1 epic |

- The 8 spec folders without `stories.yaml` move into the initiative as documents.
- `implementation-artifacts/spec-*.md` standalone build records go to `backlog/` when they are tracked work, else stay as they are.
- Old tracking files (`sprint-status.yaml`, `epics.md`, `stories.yaml`) are kept unchanged in `archive-v6/`.
- `test-artifacts/`, `C-UX-Scenarios/`, `D-Design-System/`, `E-Assets/`, `_progress/`, `evolution/` stay where they are.

## Stories that do not read as finished

| Story | Recorded status |
|---|---|
| airtable-to-supabase 6 (in-app manage portal) | awaiting-operator |
| airtable-to-supabase 7-8 (hosted project and preview) | awaiting-operator |
| contacts-premium-grid 5 (one scroll container) | in-progress |
| contacts-premium-grid 4 (cell metrics) | `doneS` (typo, treated as done) |
| manage-dashboard-grid 2 (grid refactor) | in-review |

`sprint-status.yaml` marks every epic and story it lists for the autodialer work as `backlog`, although the story files say `done`. Story files win.

## Files outside `_bmad-output/` to update with the move

- `scripts/verify-program-readiness.mjs` reads a PRD path. CI runs it, so it must change in the same commit.
- `scripts/verify-local-stack-readiness.mjs`, `scripts/seed-local-fixtures.mjs`, `lib/contacts/metrics.ts`, `lib/contacts/metrics.test.ts`: paths in comments and messages.
- `.hedgehog/core.yaml`, `.hedgehog/intents/`, `.hedgehog/overrides/`: story scopes.
- `AGENTS.md`, `CLAUDE.md`, `docs/`: documented paths.
- Comments in applied `supabase/migrations/` files stay unchanged.

## Questions and answers

1. Approve this layout? **Yes** ("approve migration plan").
2. Finish the unfinished stories in v6 first? **No.** Recorded statuses are kept.

## Result

23 epics, 102 entries, 84 build plans. Entry states: 39 done, 41 in review, 4 in progress (2 of them blocked), 18 planned.
Of 449 v6 files, 38 are archived unchanged, 213 moved and 198 stayed in place. Every old and new path is in `path-map.tsv`.

### Added to or different from the approved plan

- `planning-artifacts/performance-responsiveness-epics.md` was missing from the plan. It holds 6 epics and 13 stories, which are now epics 8-13 (`epic-perf-*`). Its records share numbers with the Gita Life ones, so they were matched by title.
- Four build records had no v6 entry. Three became entries of `epic-campaign-setup` (10, 11, 12). The Waydroid check sits beside `epic-campaign-caller-session`.
- Epic numbers are unique across the initiative. Each entry keeps its v6 number in `v6_key`.
- `awaiting-operator` became `blocked`, with the v6 status as the reason.
- Moved spec folders keep the name `SPEC.md`, with an `index.md` as the way in. BMAD treats a folder holding `spec-<slug>.md` as a 6.13 pre-release spec.
- The standalone `implementation-artifacts/spec-*.md` records stayed. No tracker lists them, so none went to `backlog/`.
- Epic-level `after` was added wherever a story waits on a story in another epic.

### Left in place

- `implementation-artifacts/spec-*.md`: untracked standalone build records. Their links keep the old paths, as BMAD's guide asks; use `path-map.tsv`.
- `test-artifacts/`: owned by the test architect module.
- `C-UX-Scenarios/`, `D-Design-System/`, `E-Assets/`, `_progress/`, `evolution/`: owned by WDS or not recognized by BMAD.
- Comments in applied `supabase/migrations/` files.

### Checklist

| # | Item | Result |
|---|---|---|
| 1 | Every v6 file accounted for | Pass, 449 of 449 |
| 2 | Document folders whole, with a main file or router | Pass |
| 3 | Dated versions all present | Pass |
| 4 | `tickets.py status` exits 0 and counts match | Pass |
| 5 | One entry per story, one plan per built story | Pass |
| 6 | Acceptance criteria compared with the backup | Pass. 186 story texts compared by script. Story 1-8 differs only in a renamed file's path |
| 7 | Epic status matches its stories | Pass |
| 8 | Plan types and statuses mapped | Pass. 28 plans have no baseline commit because v6 recorded none |
| 9 | Requirement coverage | Pass, with 3 parked: keyboard CAP-8 and date-types CAP-6 (no v6 story names them), premium-grid CAP-5 (withdrawn in v6) |
| 10 | No 6.13 pre-release spec folders | Not applicable |
| 11 | Live paths resolve | Pass. 44 references were already dead in v6, mostly to `_bmad-output/project-context.md` |
| 12 | External readers | Pass for `verify-program-readiness.mjs` and the guardrails. The others are comments, messages or Hedgehog scopes. Hedgehog itself is not installed here and was not run |
| 13 | Active initiative | Pass. Also found without the setting |
| 14 | Module paths | Pass. None pointed inside the moved folder |
| 15 | Git | Changes are uncommitted in the project repository |
| 16 | Backup complete and ignored | Pass, 449 files |
| 17 | Plan records answers and results | Pass |

### To look at

- Campaign story 1-2, epic 2 and epic 4 have no v6 build record, so they read as planned. The commit log and Hedgehog notes show that work on 1-2 and epic 2 was done. Correct the statuses after a check.
- `sprint-status-archive-2026-06.yaml` calls Airtable stories 7-6 and 7-8 done, while their story files say `awaiting-operator`. The story files were followed.
