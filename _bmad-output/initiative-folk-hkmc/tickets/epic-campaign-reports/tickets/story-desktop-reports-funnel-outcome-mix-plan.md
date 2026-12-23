---
ticket: 1
status: done
type: feature
v6_key: "3-1-desktop-reports-funnel-outcome-mix-leaderboard-activity"
v6_status: "done"
title: 'Desktop reports: funnel, outcome mix, leaderboard, activity'
created: '2026-10-28'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/design-coverage.md'
  - '{project-root}/docs/architecture/testing.md'
---

**Traces:** R1, R2, R3, R4, R5

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `campaign_progress` has returned the funnel, outcome mix, caller rollup and recent activity since Story 1.9, but no screen rendered it. The Campaign sub-nav already linked to `/campaigns/reports`; the link landed on a refusal.

**Approach:** A server page at `/campaigns/reports` reads the campaign list and one campaign's `campaign_progress`, then renders frame 790's four cards. The campaign is chosen by `?campaign=` and defaults to the newest ACTIVE campaign, then the newest campaign. Every number is the RPC's payload; the screen arranges it and never recounts.

## Boundaries & Constraints

**Always:**
- One `campaign_progress` call per page render is the only source of the funnel, mix, leaderboard and activity.
- `requireCampaignAdmin` and `getStaffContext()` gate the page; a missing or foreign campaign id never widens to another program.
- Funnel rows are Assigned, Attempted, Reached, Confirmed and Never attempted, in AD-5's order.
- Outcome mix groups by `status_group` (six rows), never by the thirteen chips.
- The leaderboard ranks `calls_made` descending and prints the design's no-quality disclaimer.
- Zero assignments renders the empty state with the next action, not five zeroes.

**Never:**
- No percentage stored, computed or exported; the bar width is a display ratio only.
- No `call_duration` or other column the product cannot fill.
- No client-side tally of call logs, contacts or assignments.
- No per-screen dark override; `--primary`, `--card` and the chart tokens carry both themes.

</frozen-after-approval>

## Code Map

- `apps/folk/app/campaigns/reports/page.tsx` — the admin gate, campaign selection, empty state and desktop/mobile composition.
- `components/campaign/reports/report-card.tsx` — frame 790's title-band card.
- `components/campaign/reports/report-funnel-card.tsx` — five rows, widths over Assigned, amber Never attempted note.
- `components/campaign/reports/report-outcome-mix-card.tsx` — six `status_group` rows.
- `components/campaign/reports/report-leaderboard-card.tsx` — rank, initials, reached, completed attempts, disclaimer.
- `components/campaign/reports/report-activity-card.tsx` — log-grain recent rows.
- `components/campaign/reports/report-format.ts` — campaign date reuse and `HH:MM` activity time.
- `components/campaign/reports/report-toolbar.tsx` — campaign picker and the CSV control.
- `lib/dialer/reports.ts` — the bucket/group vocabulary, leaderboard sort and CSV builder.
- `e2e/specs/campaign-reports.spec.ts` — Admin and Preacher scope, empty state.

## Human Decisions

1. **A campaign picker is added.** Frame 790 names one campaign in the subtitle but draws no selector. `campaign_progress` answers one campaign at a time, so the screen needs a way to choose it; the choice lives in the URL like the Overview status filter, and an unknown or absent id falls back rather than 404s.
2. **Confirmed is a fifth funnel row.** Frame 790 draws four rows, but Story 3.1 requires Confirmed and AD-5 defines it as the latest reached log being `CONFIRMED`. It uses a distinct token so it is not confused with Attempted's green.
3. **The mix keeps the data model's labels.** The frame's source-app labels (Answered, Busy, No response) do not map to the six generated groups. The screen uses `STATUS_GROUP_LABELS`: Confirmed, May come, Deferred, No answer, Wrong number, Not interested.
4. **The leaderboard sorts on completed attempts.** `campaign_progress` returns callers ordered by assignment count; the screen re-sorts the same rows on `calls_made`, then `reached`, then name. It prints `reached` beside the name on desktop and the completed attempts as the ranked number.
5. **The empty state replaces the cards.** With zero assignments there is no funnel to draw. The action is `Assign contacts` for a DRAFT/ACTIVE campaign and `View campaigns` for a terminal one.
6. **Amber uses the exact design hue; the note's text uses the warning ink.** The Never attempted bar reads `--grid-warning-ink` (`#f97f29` in both themes), the same amber the design uses for this bucket. Its sentence switches to `--destructive` because 12px `#f97f29` on white is below AA contrast; the bar stays the frame's amber.
7. **Times are `HH:MM`, dates reuse the campaign formatter.** The campaign date goes through `formatCampaignDate` (UTC), so the subtitle cannot shift a day west of Greenwich. Activity times print the call log's local clock.

## Verification

**Commands run:**
- `pnpm test:static` — PASS, exit 0. Guardrails passed, six workspace typechecks Done, ESLint 17 warnings / 0 errors (all pre-existing).
- `pnpm test:unit` — PASS. Turbo package tests 2/2 tasks successful; root Vitest 4 files, 20 tests passed.
- `pnpm test:e2e campaign-` — PASS, **92 tests**, 7.3 min, one worker. The three new reports rows passed.
- `pnpm test:e2e dialer-route` — PASS, **112 tests**. The export route's sweep row is included.
- Visual pass: captured 1440×900 and 390×844, light and dark, against frames 790 and 1141. Layout, card bands, funnel series, amber bucket and the two-column split match; the picker is the documented addition.

**Not run:**
- `pnpm test:e2e:determinism` — deferred to Story 4.2's release gate.
- The full suite was not re-run for this story; the changed shared files were `lib/dialer/scope.ts` (pager import) and campaign-only components, and the campaign filter is the narrowest affected scope.

**Unproven:**
- Pixel-exact measurement of bar heights and card padding against the frame; the comparison was by eye.
- A campaign with more than 20 recent calls; the RPC caps the list at 20 by contract.

## Original story (v6)

As an Admin, Preacher or Assistant,
I want one reports screen that answers how many were assigned, called, reached, confirmed and never called,
So that I can see a stalled caller before the campaign ends.

**Requirements:** FR40 (consumption), FR41 (consumption), FR42, FR43, FR44 (report) · AD-3, AD-5 · UX-DR24, UX-DR29 · NFR9

**Design:** [`figcraft://node/790`](figcraft://node/790) (four-bucket funnel
with amber Never attempted, outcome mix, leaderboard disclaimer, recent
activity, Export CSV), [`figcraft://node/1141`](figcraft://node/1141) (dark
parity).

**Acceptance Criteria:**

**Given** the reports screen
**Then** the funnel shows Assigned, Attempted, Reached, Confirmed and Never attempted, with Never attempted visually distinct as designed.

**Given** the funnel definitions
**Then** they match AD-5 exactly: Attempted = at least one log; Reached = at least one log outside `NOT_REACHABLE`/`WRONG_NUMBER`; Confirmed = the latest reached log is `CONFIRMED`; Never attempted = assigned − attempted.

**Given** the outcome mix
**Then** it groups by `status_group` (six groups), never by the 13 chips.

**Given** the caller leaderboard
**Then** it ranks completed attempts and carries the design's no-quality-signal disclaimer.

**Given** recent activity
**Then** it is log-grain and scoped to the viewer's people.

**Given** a Preacher or Assistant
**Then** every number is scoped exactly as assignment is; a campaign row is visible but the counts include only their contacts.

**Given** a queued disposition
**Then** it is not counted until its replay lands.

**Given** zero data
**Then** the empty state names the next action (assign contacts, start the campaign).

**Given** dark theme
**Then** the screen matches frame 1141 using tokens only.

**Test scope:** `pnpm test:static`; `pnpm test:e2e campaign-reports`. Do **not**
re-assert the RPC's arithmetic here; story 1.9 owns the function and this story
asserts the screen's rendering and scope. Do **not** run `theme-switch`.

---

The desktop reports screen rendering campaign_progress: four-bucket funnel plus Confirmed, Never attempted distinct, outcome mix by status_group, leaderboard with the no-quality disclaimer, recent activity, and scoped numbers.

**Dispatch notes (v6):**

DESIGN LINKS (2 frames in campaign.figcraft): figcraft://node/790, figcraft://node/1141
Read SPEC.md CAP-8, ARCHITECTURE-SPINE.md AD-3, AD-5, data-model.md Reporting, ux-flows.md §11, and epics.md Story 3.1.
DESIGN: frame 790 is the accepted composition — funnel with the amber Never attempted bucket, outcome mix, leaderboard disclaimer, recent activity, Export CSV. Frame 1141 is dark parity. Do not add a fifth funnel bucket or a quality score.
RENDER, DO NOT RECOMPUTE. campaign_progress was built in Story 1.9 and is the only source of every number. Attempted/Reached/Confirmed/Never attempted must match its definitions exactly. Mix groups by status_group (six), not the 13 chips. Leaderboard ranks completed attempts and says it measures no quality signal.
SCOPE IS THE SAME PREDICATE AS ASSIGNMENT. A Preacher sees only their contacts; an Assistant only their preacher's. The campaign row is visible to both; the counts are not program-wide.
A queued disposition is excluded until replay; state that rather than letting the funnel look short. Zero data gets an actionable empty state.
Verify: pnpm test:static; pnpm test:e2e campaign-reports. Do NOT re-assert the RPC arithmetic; Story 1.9 owns it. Do NOT run theme-switch.
