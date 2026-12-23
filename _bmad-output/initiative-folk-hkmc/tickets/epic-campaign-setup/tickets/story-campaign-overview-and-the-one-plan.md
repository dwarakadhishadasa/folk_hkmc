---
ticket: 9
status: done
type: feature
v6_key: "1-9-campaign-overview-and-the-one-progress-computation"
v6_status: "done"
title: 'Campaign overview and the roster performance columns'
created: '2026-10-27'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/tickets/epic-campaign-setup/tickets/story-the-caller-roster-and-auto-promotion-plan.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-9-campaign-overview-server.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-9-campaign-overview-api.md'
  - '{project-root}/docs/architecture/testing.md'
---

**Traces:** R26, R27, R28, R29

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `/campaigns` still renders the 1.4 list — Campaign, End Date, Status
and a row count — because no screen could compute a funnel count when it was
written. `campaign_progress` and `listCampaignsWithProgress` now exist, so the
Overview is the last place where AD-5's five definitions are missing: an admin
cannot see a stalled campaign, the five tiles frame 32 draws are absent, and
`/campaigns/callers` still withholds the four performance columns frame 645
draws. Both screens were left saying a zero would be a lie; now it is a
measurement.

**Approach:** `apps/folk/app/campaigns/page.tsx` calls
`listCampaignsWithProgress(staff)` instead of `listCampaigns(staff)` and renders
three sibling surfaces from the one result: five stat tiles summed across the
visible campaigns' summaries, the campaign table with the four count columns, and
— below `md` — frame 1752's arrangement (five tiles in two rows of two plus one,
an `Active` section of campaign cards, then a compact list for the other
statuses). The footer reads `N campaigns · X draft · Y cancelled` from the rows in
hand, a line under the tiles states that queued dispositions are not counted
until their replay lands, and zero campaigns keeps UX-DR24's `Create campaign`
empty state instead of five zeroes. `apps/folk/app/campaigns/callers/page.tsx`
calls `getRosterProgress(staff)` and hands the map to `caller-roster.tsx`, which
gains Contact, Campaigns, Calls made and Reached.

## Boundaries & Constraints

**Always:**
- Every number on both screens comes from `campaign_progress` through
  `listCampaignsWithProgress` / `getRosterProgress`. The tiles are sums of the
  rows' own `summary`; the table cells are each row's `summary`; the roster cells
  are `RosterProgress` keyed by `CallerRosterEntry.callerId`. No count is derived
  from a call-log read, a contact count or a client-side tally.
- The five buckets are Assigned, Attempted, Reached, Confirmed and Never
  attempted, and Never attempted keeps a tile of its own (assigned − attempted).
- A Preacher's campaign rows stay visible; only their counts narrow, because the
  server already scoped the summary. No row is filtered on the client.
- Desktop (`md` and up) is frame 32: one row of five tiles and the seven-column
  table. Below `md` it is frame 1752: tiles two per row, no table, campaign cards.
- The empty state is the whole body when there are no campaigns: no tiles, no
  table, no footer of zeroes — `CampaignEmptyState` with `Create campaign`.
- The queued-disposition line is a statement about the numbers. There is no
  queue yet, so it carries no count.
- A roster row with no caller profile has no key in the map and reads `0` in the
  three count columns — a measured zero, because such a staff user cannot hold an
  assignment.
- Existing tokens only (`--card`, `--border`, `--muted`, `--muted-foreground`,
  `--program-text`, `--program-accent`); server components for the pages, with
  `"use client"` only where a control already needed it.
- `pnpm test:static` and `pnpm test:e2e campaign-` both pass, and
  `campaign-campaigns`, `campaign-callers`, `campaign-assign-*` and
  `campaign-survey` keep passing.

**Never:**
- No second funnel computation, no per-screen definition, no percentage derived
  from two rounded counts.
- Never render a count the surface cannot compute: a missing progress entry on a
  roster row is `0` only because the row provably cannot own an assignment.
- No `use client` page, no new dependency, no `Date.now()` in a component.
- Do not touch `lib/**`, `apps/folk/app/api/**`, `components/header.tsx`, the
  proxies, `public/sw.js`, `e2e/fixtures/**`, `e2e/auth/**`,
  `playwright.config.ts` or `package.json`.
- Do not weaken a passing assertion. Two pinned absences become pinned presences
  in the same change, because they were pinned to fail when this layer landed.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| No campaigns | Admin, program empty | `No campaigns yet`, `Create campaign` → `/campaigns/new`; no totals region, no table | — |
| One DRAFT campaign, 3 assignments, 1 `CONFIRMED` log | Admin | Tiles 3 / 1 / 1 / 1 / 2; row `3 · 1 · 1 · 2`; footer `1 campaign · 1 draft · 0 cancelled` | — |
| Never attempted | Same fixture | Its own tile reads `2`, not folded into Attempted | — |
| Queued disposition | Any | Footnote only — no queued number anywhere | — |
| Phone, 390 px | DRAFT campaign | Tiles in rows of 2/2/1 (Assigned, Attempted / Reached, Never attempted / Confirmed), no table, `Other campaigns` compact list | — |
| Phone, ACTIVE campaign | After `start` | `Active` heading + card with all five counts; no compact list; footer `0 draft` | — |
| Phone, CANCELLED campaign | After `cancel` | `Active` absent; compact list row reads `CANCELLED`; footer `0 draft · 1 cancelled` | — |
| Dark | Toggle theme | All five tiles still render; table and cards unchanged (tokens only) | — |
| Preacher, one in-scope and one out-of-scope assignment | Preacher session | Campaign row visible; Assigned `1`, Never attempted `1`; two rows exist in the table | — |
| Roster, promoted caller with 3 assigned and 1 call | Admin | Contact = email, Campaigns `3`, Calls made `1`, Reached `1` | — |
| Roster, profile-less staff row | Admin | Contact = email; Campaigns / Calls made / Reached all `0` | — |
| Zero campaigns on the roster | Admin | 1.6's `No callers in your scope yet` state, unchanged | — |
| Roster read while campaigns fail | Any | The page throws to the error boundary | `500` |
| Signed out | Any | Redirect to `/login?redirect=…` | `401` |
| Not an admin role | Volunteer | Redirect to `/auth/error?code=staff-authorization-failed` | `403` |

## Human Decisions

1. **Never attempted's tile is neutral, not amber.** Frame 32 tints the value
   `#F97F29`, but the packet assigns that amber bucket to the Reports screen
   (node 790). This screen uses `--program-text` like the other four tiles, so
   the tile says "this is a bucket" and not "this is a warning" until Reports
   defines the warning.

2. **No percentage captions.** The frame shows `74% of assigned`, `61% of
   attempted`, `65% of reached` and `26% of assigned`. Each would be a fifth
   number derived from two displayed ones, with its own rounding and its own
   division-by-zero state. The captions instead state the AD-5 definition in
   words — `With at least one call`, `Outside not-reachable`, `Latest reached is
   confirmed`, `Assigned − attempted` — so the tile explains its bucket without
   inventing a metric nobody asked for.

3. **Phone order is 2/2/1, with Confirmed last.** Frame 1752's second row is
   Reached and Never attempted; five tiles cannot fill two columns evenly, so the
   odd one out is Confirmed — the bucket the phone frame omits entirely. The DOM
   order stays frame 32's (`Assigned, Attempted, Reached, Confirmed, Never
   attempted`) and two `order` utilities move Never attempted to 4 and Confirmed
   to 5 below `md`, reset at `md` so the desktop row is untouched. The compact
   list below the Active cards carries the design's three cells plus Attempted
   and Confirmed in one line, because the phone is the only Overview some roles
   see and it may not show fewer numbers than the table.

4. **The empty state replaces the tiles.** Five zeroes above "No campaigns yet"
   would be a screen of zeroes with an apology under it. The action is the
   answer; the tiles appear with the first campaign.

5. **`Contact` is the staff email; the three counts are the packet's zeros.** The
   packet says a profile-less row "renders 0 in all four", but Contact is not a
   count — a staff user without a caller profile still has an email, and printing
   `0` there would be false. The row shows the email and `0` in Campaigns, Calls
   made and Reached, which is the true zero: without a `dialer_callers` row it
   cannot hold an assignment.

6. **`Campaigns` is the assignment-grain `assigned` count.** Frame 645's cell is a
   pill naming one campaign, i.e. a per-campaign row the roster does not have.
   `getRosterProgress` returns one aggregate per caller across every visible
   campaign, so the column header keeps the design's word and the number is
   `assigned` — the count of contacts assigned to that caller. A per-campaign
   breakdown would need a second shape from the service, which this layer cannot
   add.

7. **The queued line is a statement, not a badge.** AD-5 says a queued
   disposition is not counted until its replay lands. No queue exists before
   Story 2.3, so the sentence sits under the tiles and shows no number; a `0
   queued` would be a claim about a system that does not run yet.

8. **Both fixture-bearing specs start from zero campaigns.** The overview's tiles
   are a sum across every visible campaign, so the expected numbers can only be
   the fixture's if the program holds nothing else. The seed has no campaigns;
   the spec deletes them first, exactly as the 1.4 empty-state row does, and every
   row it creates is removed in its own `finally`.

9. **Two pinned absences become pinned presences.** `campaign-campaigns.spec.ts`
   pinned the four count columns' absence and `campaign-callers.spec.ts` pinned
   the four performance columns' absence — both were written to go red when this
   layer landed (the roster record says so). They now assert the columns exist,
   read the row's measured values, and the old footer regex became the exact
   three-part footer. Nothing else in either spec was loosened or deleted.

</frozen-after-approval>

## Code Map

- `apps/folk/app/campaigns/page.tsx` — `listCampaignsWithProgress`, the draft and
  cancelled counts, the tiles / footnote / table / cards / footer composition,
  the empty state.
- `components/campaign/campaign-overview-stats.tsx` — new: the five tiles as a
  `<dl>` inside `section[aria-label="Campaign totals"]`, each marked
  `data-campaign-stat` for the spec, summed from the entries' summaries, with the
  phone order utilities.
- `components/campaign/campaign-overview-cards.tsx` — new: frame 1752's phone
  arrangement — `Active` section of cards carrying all five counts, then an
  `Other campaigns` compact list for DRAFT / COMPLETED / CANCELLED.
- `components/campaign/campaign-list.tsx` — rewritten: frame 32's seven columns
  over `CampaignOverviewEntry[]`, desktop-only, the table-only file (the footer
  moved to the page).
- `components/campaign/caller-roster.tsx` — Contact / Campaigns / Calls made /
  Reached, read from `RosterProgress` by `callerId`; the status pill and the
  Admin-only switch are unchanged.
- `apps/folk/app/campaigns/callers/page.tsx` — `getRosterProgress(staff)` and the
  one new prop.
- `e2e/specs/campaign-overview.spec.ts` — new: five tests over a disposable
  campaign, three assignments and one inserted `CONFIRMED` log.
- `e2e/specs/campaign-campaigns.spec.ts` — the four-column presence assertion,
  the row's four zero cells and the exact footer.
- `e2e/specs/campaign-callers.spec.ts` — the four-column presence assertion, the
  fixture row's email and its three zero cells; the file header no longer says
  the columns are withheld.
- `lib/dialer/progress.ts` — `listCampaignsWithProgress`, `getRosterProgress`,
  the DTOs and the summary keys (read-only here).
- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/progress/route.ts` — the
  route the numbers arrive through (read-only here).
- `e2e/fixtures/dialer-campaign.ts` — `createDisposableCampaign` /
  `deleteDisposableCampaign` (read-only here).

## Tasks & Acceptance

**Execution:**
- [x] `components/campaign/campaign-overview-stats.tsx` — the five tiles.
- [x] `components/campaign/campaign-overview-cards.tsx` — the phone sections.
- [x] `components/campaign/campaign-list.tsx` — the seven columns.
- [x] `apps/folk/app/campaigns/page.tsx` — the page over
      `listCampaignsWithProgress`, the footnote and the footer.
- [x] `components/campaign/caller-roster.tsx` and
      `apps/folk/app/campaigns/callers/page.tsx` — the four performance columns
      from `getRosterProgress`.
- [x] `e2e/specs/campaign-overview.spec.ts` — five tests, fixture and ordered
      cleanup.
- [x] `e2e/specs/campaign-campaigns.spec.ts` — absence → presence, exact footer.
- [x] `e2e/specs/campaign-callers.spec.ts` — absence → presence, fixture zeros.
- [x] `_bmad-output/initiative-folk-hkmc/tickets/epic-campaign-setup/tickets/story-campaign-overview-and-the-one-plan.md` —
      this record.

**Acceptance Criteria:**
- Given no campaigns, then the page shows `No campaigns yet` with a `Create
  campaign` link to `/campaigns/new`, and no totals region and no table.
- Given one campaign with 3 assignments and one `CONFIRMED` log, then the tiles
  read Assigned 3, Attempted 1, Reached 1, Confirmed 1, Never attempted 2, the
  row's four count cells read `3 · 1 · 1 · 2`, and the footer reads `1 campaign ·
  1 draft · 0 cancelled`.
- Given the same state, then Never attempted is its own tile reading `2`.
- Given the same state, then the queued-disposition sentence is visible and no
  queued count exists on the page.
- Given a 390 px viewport with a DRAFT campaign, then the five tiles occupy rows
  of two, two and one in the order Assigned/Attempted, Reached/Never attempted,
  Confirmed; there is no table; and the compact list names the campaign's counts.
- Given that campaign started, then the `Active` heading and a card with the same
  five counts replace the compact list.
- Given that campaign cancelled, then the compact list returns, reads `CANCELLED`
  and the footer reads `0 draft · 1 cancelled`.
- Given a dark theme, then the five tiles still render.
- Given a Preacher with two assignments of which one is outside their scope, then
  the campaign row is visible and reads Assigned 1 / Never attempted 1.
- Given the roster as Admin after 3 assignments and one call to one caller, then
  Contact shows the email, Campaigns `3`, Calls made `1`, Reached `1`; a
  profile-less row shows its email and `0 · 0 · 0`.
- Given `pnpm test:e2e campaign-`, then 58 tests run (4 role setups + 54 spec
  tests) and all pass.

## Implementation Notes

### The five definitions come from the function

Nothing on either screen decides what "attempted" means. `listCampaignsWithProgress`
returns one `CampaignProgressSummary` per campaign and `getRosterProgress`
aggregates the per-caller rollup of the same RPC results; the page sums the keys
it displays and the roster reads the keys by `callerId`. The five buckets are
therefore the SQL function's own `assigned`, `attempted`, `reached`, `confirmed`
and `never_attempted`, and the roster's `callsMade` is the function's log-grain
count, so the roster cannot disagree with the campaign table beside it.

`CampaignOverviewStats` sums the entries it is given — that is composition, not a
second definition, and it happens on the server. Nothing is summed in a client
component, and no component reads a call log.

### The phone arrangement

Frame 1752 shows four tiles in two rows — Assigned / Attempted, then Reached /
Never attempted — and no Confirmed tile. The story requires all five, so the
fifth is Confirmed alone on the row beneath, and the two `order` utilities move it
and Never attempted into that order below `md` only. Above `md` the reset returns
the DOM order, which is frame 32's own.

The table is a `hidden md:block` sibling rather than a client-side viewport
branch, so the page stays a server component and a phone has no table in the
accessibility tree at all. The cards are its `md:hidden` counterpart: a card per
ACTIVE campaign with a 3-column count grid, then one compact list for every other
status. The e2e pins the arrangement geometrically (two tiles share a `y`, two
share an `x`, the fifth sits below) rather than by class name.

### The roster column change and its spec update

`caller-roster.tsx` is still a server component — it renders `CallerStatusControl`,
which is the client boundary — so the `RosterProgress` `Map` crosses no
serialisation boundary. A row's progress is `progress.get(entry.callerId)`; an
entry without a `callerId` has no key and falls back to `0` for the three counts,
which is the service's own stated invariant (no profile, no assignment).

`campaign-callers.spec.ts` pinned all four headers absent because Story 1.6 could
not compute them (its record says Story 1.9 must replace the assertion). The four
now assert `toBeVisible()`, the promoted fixture row shows its email and three
`0` cells, and the file header says so. `campaign-campaigns.spec.ts` had the same
pin on Assigned / Reached / Confirmed / Never attempted; it now asserts the four
headers, the row's four `0` cells and the exact new footer. Both replacements are
the change the previous layers asked for, not a loosening.

### The queued footnote

`Queued dispositions are not counted until their replay lands.` sits directly
under the tiles. It has no number beside it: the queue is Story 2.3's, its replay
is Story 2.3's, and a count of a queue that does not exist would be a zero that
reads like a measurement.

### The e2e fixture and cleanup order

The API layer could only read a campaign with nothing assigned into it, so this
spec owns the first non-zero funnel: a campaign through the admin route, three
assignments through the real assignment route (which also auto-promotes the
caller), and one `CONFIRMED` call log inserted as the service role — there is no
disposition route until Story 2.3, and `status_group` is generated, so the
insert writes `disposition_status`.

`dialer_assignments.campaign_id` and `dialer_callers.user_id` are `ON DELETE
RESTRICT`, so the cleanup order is fixed and runs in a `finally` (and in the
fixture's own failure path): call logs → assignments for the campaign → the caller
profiles whose `user_id` was absent before the test → the campaign. All four go
through the loopback-guarded `POST /pg/query` because `service_role` holds no
`DELETE` on the dialer tables.

The Preacher's test adds the one assignment the route cannot create — a contact
another preacher owns, inserted as the service role — so the call counts two rows
exist while the Preacher's row reads one. The roster test reads the profile-less
staff row from `users` minus `dialer_callers`, so it names a real row rather than
assuming which seeded role has no profile.

### Layout

`CampaignOverviewStats` uses `grid-cols-2 md:grid-cols-5` with a 4px-scaled gap
and the shared card surface; `CampaignList` keeps the 1.4 table's cell padding
and muted header row and adds four `tabular-nums` cells; the phone cards reuse
the same border, card and radius tokens. The roster's email cell is
`max-w-[180px] truncate`, which is what frame 645's `divya.parthasarathy@…`
illustrates, and the `Table` primitive's `overflow-x-auto` keeps the wider table
scrollable rather than breaking the page at 390 px.

## Spec Change Log

- Story 1.6's Human Decision 1 ("two columns now, six later") and its
  "performance-column deferral" are fulfilled here: the table now renders the
  four `campaign_progress` columns and the spec asserts their presence.
- Story 1.4's list assertion (`/^\d+ campaigns?$/` plus four absent count
  headers) is replaced by the same four headers present, their measured zeroes on
  an empty campaign, and the story's three-part footer.
- No frozen intent changed.

## Review Triage Log

## Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e campaign-` (the packet's VERIFICATION
  command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0, on the final tree.
  - `pnpm guardrails` — `Monorepo guardrails passed.` and
    `[verify-dialer-route-coverage] All 15 route(s) covered by denial sweep.`,
    with the four pre-existing `@/lib/authz` type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen
    pre-existing and in files this layer did not touch.
- `pnpm test:e2e:list campaign-overview` — `Total: 9 tests in 5 files` (4 role
  setups + 5 spec tests), so the story's filter selects real tests.
- `pnpm test:e2e campaign-overview` — **PASS**, 9 passed (33.0s), run three times
  as the fixture and the phone assertions were tightened.
- `pnpm test:e2e campaign-` — **PASS**, exit 0, `58 passed (2.2m)`: the four role
  setups, the five new tests, and the forty-nine campaign tests this layer
  touched or had to keep green (`campaign-campaigns` and `campaign-callers` with
  their updated assertions, `campaign-assign-select`, `campaign-assign-write`,
  `campaign-surfaces`, `campaign-survey`). No `✘` mark anywhere.
- `git rev-parse --short HEAD` at verification time: `51caf33`;
  `@playwright/test` `^1.62.0`; `baseURL` `http://127.0.0.1:3000`; workers `1`.

**Spec tests added (`campaign-overview.spec.ts`):**
- `the campaign overview — an Admin with no campaigns › offers Create campaign instead of a screen of zeroes`
- `the campaign overview — an Admin with one campaign › sums the five buckets into the tiles and the row, Never attempted included`
- `the callers roster — an Admin with one campaign of progress › fills the four performance columns from campaign_progress, zeros included`
- `the campaign overview — a phone › renders the tiles two by two, the Active card and no table`
- `the campaign overview — a Preacher › keeps the campaign row and counts only their own contacts`

**Post-run state:** `public.dialer_campaigns`, `public.dialer_assignments`,
`public.dialer_call_logs`, `public.dialer_callers` and
`public.dialer_survey_questions` each hold zero rows after the gated run.

**Not run:**
- `pnpm test` — it finds no test script in any package and exits 0 without
  running anything.
- The full `pnpm test:e2e` — the packet's filter is `campaign-`; the full suite
  belongs to the join layer.
- `pnpm test:e2e:determinism` — the repository defers it to Epic 4, Story 4.2.
  The full `campaign-` filter ran twice back to back with no reset and no
  leftover rows.

## What this layer does not prove

- **The roster's columns are only proved for an Admin.** The Preacher's campaign
  counts are proved; the roster's `getRosterProgress` narrowing for a Preacher or
  Assistant is not, because no row loads `/campaigns/callers` as a Preacher with
  a non-zero assignment. `campaign-callers` owns roster scope membership, and its
  fixture holds no assignments, so a Preacher's numbers there are all zero.
- **A deactivated caller's performance columns are unasserted.** Reading them
  would need a caller profile with history and then a deactivation; the callers
  spec covers deactivation without history, and this one covers history without a
  deactivation.
- **The `cancelled` footer counter is proved only at 1 and 0.** The cancelled case
  is exercised on the phone path; the desktop footer never renders a non-zero
  cancelled count in a test.
- **The dark assertion is the tiles' presence.** The table, the cards and the
  roster under `.dark` are not compared; they use the same tokens the theme
  switch already covers.
- **The 500 `campaign_progress_read_failed` arm is still unproven.** It needs a
  database fault or an unreadable payload, neither of which this fixture can
  inject (inherited from `1-9-campaign-overview-api`).
- **`403 campaign_scope_missing` remains unproven.** It needs an Assistant with a
  null `assigned_preacher_id` — a seeded-user mutation this layer may not make
  (inherited from `1-9-campaign-overview-api`).
- **The Assistant's read of the Overview is unasserted.** `campaign-surfaces`
  proves the page renders for the Assistant; no row reads its counts.
- **The roster's zero-row state is still unasserted** (an Admin always has staff),
  and the roster's `Campaigns` column is not proved to be the assignment-grain
  count rather than a campaign count, beyond the three assignments this spec
  creates in one campaign.
- **The phone cards for a COMPLETED campaign are unasserted.** The compact list is
  proved for DRAFT and CANCELLED; COMPLETED shares the branch by status filter.
- **The `Reports` tab and the amber Never-attempted bucket are untouched.** Story
  3.1 consumes `campaign_progress` and owns that screen.

## Original story (v6)

As an Admin, Preacher or Assistant,
I want the campaign list and Overview to show the funnel counts for my scope, computed once,
So that I can see a stalled campaign before it ends and every later screen agrees.

**Requirements:** FR40, FR41, FR43, FR44 (admin) · AD-5, AD-16 · UX-DR24, UX-DR29 · NFR9

**Design:** [`figcraft://node/32`](figcraft://node/32) (five stat cards
including Confirmed; campaign table with `CANCELLED`, no row actions),
[`figcraft://node/1752`](figcraft://node/1752) (phone Overview),
[`figcraft://node/961`](figcraft://node/961) (dark parity),
[`figcraft://node/790`](figcraft://node/790) (Never attempted is the amber
bucket).
**Design omission:** empty state for no campaigns (UX-DR24).

**Acceptance Criteria:**

**Given** `campaign_progress(campaign_id, scope_preacher_id, program_scope)`
**Then** it returns the funnel, outcome mix by `status_group`, per-caller rollup, summary counts and recent activity in one call
**And** it is `SECURITY INVOKER`, `SET search_path = public, pg_temp`, revoked from `PUBLIC`/`anon`/`authenticated` and granted to `service_role`.

**Given** `program_scope = false` with a null `scope_preacher_id`
**Then** the function raises; it never widens to the program.

**Given** an Assistant with no active preacher
**Then** the handler refuses before calling; no program data is returned.

**Given** the definitions
**Then** Attempted = assignments with at least one log, Reached = at least one log outside `NOT_REACHABLE`/`WRONG_NUMBER`, Confirmed = the latest reached log is `CONFIRMED`, Never attempted = assigned − attempted
**And** funnel/campaign counts are assignment-grain while leaderboard/activity are log-grain.

**Given** the Overview
**Then** the five stat cards and campaign table match frame 32, the phone view matches 1752, and dark matches 961 using tokens only.

**Given** `Never attempted`
**Then** it is a distinct bucket, not folded into another number.

**Given** a queued disposition
**Then** it is excluded until its replay lands, and the UI says queued work is not counted yet.

**Given** a Preacher
**Then** every count includes only their contacts, while the campaign row remains visible.

**Given** zero campaigns
**Then** the empty state offers `Create campaign`.

**Test scope:** `pnpm test:static`; `pnpm test:e2e campaign-overview`. Do **not**
re-test the reports screen; story 3.1 consumes this function and owns that
screen.

campaign_progress as the single source of funnel, mix, rollup, summary and activity numbers; the Overview stat cards and campaign table; scoped, fail-closed, queued-excluded.

**Dispatch notes (v6):**

DESIGN LINKS (4 frames in campaign.figcraft): figcraft://node/32, figcraft://node/790, figcraft://node/961, figcraft://node/1752
Read SPEC.md CAP-8 and reporting constraints, ARCHITECTURE-SPINE.md AD-5, AD-16, data-model.md Reporting, and epics.md Story 1.9.
DESIGN: frame 32 has five stat cards including Confirmed and the campaign table (CANCELLED, no row actions); 1752 is the phone Overview; 961 is dark parity; 790 shows Never attempted as the amber bucket. No campaign empty state is drawn — implement it (UX-DR24).
ONE FUNCTION, ONE SET OF DEFINITIONS. campaign_progress returns the funnel, outcome mix by status_group, per-caller rollup, summary counts and recent activity. Attempted = at least one log; Reached = at least one log outside NOT_REACHABLE/WRONG_NUMBER; Confirmed = latest reached log is CONFIRMED; Never attempted = assigned − attempted. Funnel/campaign counts are assignment-grain; leaderboard/activity are log-grain. Never recompute a definition in the client.
SECURITY: SECURITY INVOKER, SET search_path = public, pg_temp, EXECUTE revoked from PUBLIC/anon/authenticated, granted to service_role only. A program_scope=false with a null scope id raises; only Admin passes true. An Assistant with no preacher is refused before the call.
A QUEUED DISPOSITION IS NOT COUNTED until replay. Say so in the UI; do not let the funnel look short without explanation.
Verify: pnpm test:static; pnpm test:e2e campaign-overview. Do NOT re-test the reports screen — Story 3.1 consumes this function.

## Prior builds

### 1-9-campaign-overview-api.md

```yaml
title: 'Campaign progress API route'
type: 'feature'
created: '2026-10-27'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-9-campaign-overview-server.md'
  - '{project-root}/docs/architecture/testing.md'
```

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

##### Intent

**Problem:** `lib/dialer/progress.ts` now owns the only call site of `campaign_progress` — the function AD-5 names as the single funnel, outcome mix, caller rollup, summary and recent-activity computation — but no route reaches it. Without an HTTP surface the Overview screen would have to import a `server-only` module into the client graph, or call the RPC itself and reconstruct the scope argument, and the reconstruction is exactly where a Preacher's `p_scope_preacher_id` could become `null` and widen the read to the whole programme. The AD-8 sweep also has no row for the read, so the route the Overview will call could ship with no boundary test.

**Approach:** One route file under the campaign's `progress/` segment. `GET` is a thin delegate: `getStaffContext()` first, then `await context.params`, then `getCampaignProgress(staff, campaignId)`, answered as `200 { progress }` with the service DTO verbatim. Every throw — including the service's `403 forbidden`, `404 campaign_not_found`, `403 campaign_scope_missing` and `500 campaign_progress_read_failed` — funnels through `dialerErrorResponse`. The route validates nothing, resolves no scope and recomputes no count. The sweep gains one `kind: "admin"` row against a fourth disposable campaign with a real `[200]` owner case, and four payload contracts: the zeroed funnel on a campaign nothing is assigned into, a Preacher's `programScope: false`, the absent-campaign `404 campaign_not_found`, and the `405` that proves the file exports no second method.

##### Boundaries & Constraints

**Always:**
- The handler declares `export const dynamic = "force-dynamic"`, calls `await getStaffContext()` first, and returns `dialerErrorResponse(error)` from its catch.
- The gate order is the service's: `requireCampaignAdmin` (AD-2) → campaign id shape → `campaignScope` (AD-3) → `getCampaign` → the RPC. The route issues no read of its own, so it cannot reorder a refusal.
- The body is `{ progress }`, the `CampaignProgress` DTO verbatim: `campaignId`, `programId`, `programScope`, the eight-count `summary`, and the `outcomes`, `callers` and `recent` arrays.
- Every route file has a sweep row whose `route:` is exactly the guardrail's directory-derived path, brackets included. Every existing row stays.
- The owner sweep row runs against a campaign the fixture creates in `beforeAll` and removes in `afterAll` through `deleteDisposableCampaign`'s local `/pg/query` SQL, and pins `200` because a fresh campaign's summary is a true zero, not an error.
- `pnpm test:static` and `pnpm test:e2e dialer-route` both pass.

**Never:**
- No second scope resolution, funnel computation, status filter or list sort in the route.
- No route under `/api/dialer/caller/**` in this story, and no change to `lib/**`.
- The sweep never writes an assignment: `dialer_assignments.campaign_id` is `ON DELETE RESTRICT`, so a written row would block the fixture campaign's cleanup.
- Do not edit `components/**`, `apps/folk/app/campaigns/**`, `public/sw.js`, the proxies, the migrations, `playwright.config.ts` or `package.json`.
- Do not weaken a gate to make a run pass.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Progress as an Admin | Admin session, campaign in their program | `200 { progress }`, `programScope: true`, RPC called with a null scope id | — |
| Progress as a Preacher | Preacher session, same campaign | `200`, `programScope: false`, RPC called with that user id | — |
| Progress as an Assistant with an active preacher | Assistant session, same campaign | `200`, `programScope: false` | — |
| Progress as a Volunteer | Volunteer session | No read issued | `403 forbidden`, JSON body |
| Progress, no session | No cookie | No staff context resolved | `401 unauthenticated` |
| Progress, malformed campaign id | `"abc"` | No scope read, no RPC | `404 campaign_not_found` |
| Progress, missing or other-program campaign | Valid UUID with no row in `staff.programId` | No RPC | `404 campaign_not_found` |
| Progress, Assistant with no active preacher | No `assigned_preacher_id` | Scope resolved before the RPC | `403 campaign_scope_missing` |
| Progress, campaign removed between reads | RPC raises `P0002` | No payload | `404 campaign_not_found` |
| Progress, any other RPC failure | Unrecognised SQLSTATE or message | No payload | `500 campaign_progress_read_failed` |
| Progress, unreadable payload | A count missing or not an integer | No DTO | `500 campaign_progress_read_failed` (service parse) |
| Progress, fresh campaign | No assignment in scope | `200`, `summary` all eight zeroes, three empty arrays | — |
| Progress, any other method | `POST`, `PATCH`, `DELETE` | `405` | — |

##### Human Decisions

1. **The envelope is `{ progress }`, not a bare DTO.** The packet names it, and it matches the sibling routes' named objects (`{ campaign }`, `{ questions }`, `{ callers }`). The DTO inside is the service's own shape, unrenamed, so the Overview reads one contract and not a route-specific copy.
2. **The owner row is a real `200` on a fourth disposable campaign.** `getCampaignProgress` resolves the campaign through `getCampaign` before the RPC, so an absent id is `404` and would prove only that the gate admits the Admin before the lookup — which every `kind: "admin"` row already shares. A campaign with no assignments answers a measured zero, so a `200` row costs a fixture row and proves the route reaches `campaign_progress`.
3. **The zeroed funnel is the payload contract.** A fresh campaign is the only state this file can own without writing an assignment, and there every count's true answer is `0`. The test pins all eight summary keys and the presence of the three arrays, which is the half of the DTO that a route could silently wrap, drop or rename.
4. **A Preacher row pins `programScope: false`.** The counts cannot distinguish an Admin's read from a Preacher's on an empty campaign — both are zeros — so the payload's own `programScope` is the one visible evidence that `getStaffContext()`'s role reached `campaignScope` and travelled as an RPC argument. A route that dropped the scope would still pass the Admin row; it fails this one.
5. **The `405` test is how "no other method" is proven.** Next answers `405` for a method a route file does not export, so `POST` on this path is a contract assertion rather than an invented endpoint. The caller `[callerId]` row uses the same shape for its missing `DELETE`.
6. **The absent-campaign `404` is the progress route's own row, not the `[campaignId]` row's.** They read the same program-scoped lookup, but this one proves the refusal survives the progress handler's own prologue and that no RPC is called with a campaign the caller's programme does not hold.
7. **`scripts/verify-dialer-route-coverage.mjs` needed no change.** It enumerates route files and parses the spec as text, so one new file plus one new `sweepRoute()` call is the whole registration; it now reports `All 15 route(s) covered by denial sweep.`

</frozen-after-approval>

##### Code Map

- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/progress/route.ts` — `GET` through `getCampaignProgress`, answering `{ progress }`.
- `lib/dialer/progress.ts` — `getCampaignProgress`, the `CampaignProgress` DTO, the payload parser and the RPC error mapping (read-only here).
- `lib/dialer/scope.ts` — `dialerErrorResponse`, `requireCampaignAdmin`, `campaignScope` (read-only here).
- `lib/dialer/campaigns.ts` — `getCampaign`, the program-scoped campaign 404 (read-only here).
- `lib/authz.ts` — `getStaffContext`, `AuthzError`, `authzErrorResponse` (read-only here).
- `e2e/specs/dialer-route-sweep.spec.ts` — one admin row, a fourth fixture campaign pair, four payload-contract tests.
- `e2e/fixtures/dialer-campaign.ts` — reused unchanged (`createDisposableCampaign` / `deleteDisposableCampaign`).
- `scripts/verify-dialer-route-coverage.mjs` — read-only here; it needed no change (`All 15 route(s) covered`).
- `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-9-campaign-overview-api.md` — this record.

##### Tasks & Acceptance

**Execution:**
- [x] `.../campaigns/[campaignId]/progress/route.ts` — `GET` progress, staff context first, service result returned verbatim, `dialerErrorResponse` on every throw.
- [x] `e2e/specs/dialer-route-sweep.spec.ts` — one `kind: "admin"` row against a fourth disposable campaign with a `[200]` owner case, the fourth fixture pair, four payload contracts.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-9-campaign-overview-api.md` — this record.

**Acceptance Criteria:**
- Given an Admin and a campaign in their program, when they `GET` the progress, then the answer is `200 { progress }` with `programScope: true` and the eight-count summary.
- Given a Preacher, then the same route answers `200` with `programScope: false` — the scope is never widened to the programme.
- Given a campaign with no assignments in scope, then every summary count is `0` and `outcomes`, `callers` and `recent` are empty arrays.
- Given a valid UUID naming no campaign in the program, then the route answers `404 campaign_not_found` and calls no RPC.
- Given a Volunteer, then the route answers `403 forbidden` before any read.
- Given no session, then the route answers `401 unauthenticated`.
- Given any method other than `GET`, then the route answers `405`.
- Given `pnpm guardrails`, then it sees a sweep row for the new route file and prints `All 15 route(s) covered by denial sweep.`
- Given `pnpm test:e2e dialer-route`, then 88 tests run (4 role setups + 84 spec tests) and all pass.

##### Implementation Notes

###### Route table

| Method | Path | Gate | Success | Refusals |
|---|---|---|---|---|
| `GET` | `/api/dialer/admin/campaigns/[campaignId]/progress` | `getStaffContext()` → `getCampaignProgress`' `requireCampaignAdmin` (AD-2), then the campaign id's UUID shape, then `campaignScope` (AD-3), then `getCampaign` (404), then the `campaign_progress` RPC | `200 { progress }` — `campaignId`, `programId`, `programScope`, the eight-count `summary`, `outcomes[]`, `callers[]`, `recent[]` | `401 unauthenticated`; `403 forbidden`; `403 campaign_scope_missing`; `404 campaign_not_found`; `500 campaign_read_failed` / `dialer_roster_read_failed` / `dialer_roster_truncated` / `campaign_progress_read_failed` |

The file exports no other method; Next answers `405` for `POST`, `PATCH` and `DELETE`. `getStaffContext()` is the first statement, so an unauthenticated request is `401` before the campaign id is read.

###### Sweep row

| Method | `route:` (guardrail) | `url:` (request) | Owner statuses | Why that status |
|---|---|---|---|---|
| `GET` | `/api/dialer/admin/campaigns/[campaignId]/progress` | `/api/dialer/admin/campaigns/<fixture id>/progress` | `[200]` | the campaign exists, so the service resolves it and the function answers an all-zero summary for a campaign with no assignments — the row proves the route reaches the RPC, not just the gate |

The campaign is created in a fourth `beforeAll`/`afterAll` pair via `createDisposableCampaign(adminRequest, "campaign progress")` and removed with `deleteDisposableCampaign`. Nothing is assigned into it, so the delete cannot be blocked by `dialer_assignments.campaign_id`'s `ON DELETE RESTRICT`.

###### Payload contracts beside the rows

| Test | Asserts |
|---|---|
| `Campaign progress envelope › is { progress } with a zeroed funnel for a campaign nothing is assigned into` | the envelope is `{ progress }`; `campaignId` is the requested id; `programScope` is `true` for an Admin; all eight summary counts are `0`; the five funnel keys survive the route; `outcomes`, `callers` and `recent` are arrays, empty |
| `Campaign progress: the scope the function is called with › answers programScope false for a Preacher, never the programme` | the signed-in role reaches `campaignScope`: a Preacher's read is `200` with `programScope: false` |
| `Campaign progress: a read-only route › has no POST handler` | the file exports `GET` only — Next answers `405` |
| `Campaign progress: a campaign that is not in the program › is a 404 campaign_not_found naming no counts` | an absent UUID is refused by the program-scoped campaign read before any RPC, with the named code and no payload counts |

###### What this layer does not prove

- **Every non-zero funnel state is unasserted.** `assigned`, `attempted`, `reached`, `confirmed` and `neverAttempted` are all `0` in the only state this file can create, because an assignment row's `campaign_id` is `ON DELETE RESTRICT` and would block the fixture's cleanup. The definitions themselves — assignment-grain funnel against log-grain rollup, and the queued-disposition exclusion — are the UI layer's `campaign-overview` spec, which can own its fixture and delete in dependency order.
- **A Preacher's *counts* are unasserted.** The Preacher row pins `programScope: false`, which is the argument the function receives; it cannot show that the predicate excluded another preacher's contacts, because both roles read zeros on an empty campaign. Proving it needs assignments whose contacts carry different `assigned_preacher_id` values.
- **The state-bearing refusals are unasserted.** `403 campaign_scope_missing` needs an Assistant with no `assigned_preacher_id` (a seeded-user mutation this file may not make), and `500 campaign_progress_read_failed` needs a database fault the sweep cannot inject. The route forwards the staff context and returns the service's error unchanged; those branches are proven by reading `lib/dialer/progress.ts`, not by this gate.
- **`pnpm test:e2e campaign-overview` matches no tests.** The spec is the UI layer's; the packet's filter is `dialer-route`, which is what this layer ran.
- **The screen is not built here.** The five stat cards, the campaign table, the phone and dark parity, the no-campaign empty state (UX-DR24) and the queued-work notice are the ui and chrome layers' work. This layer supplies the numbers and the refusal states; it renders nothing.

##### Spec Change Log

None.

##### Review Triage Log

None.

##### Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e dialer-route` (the packet's VERIFICATION command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — `[verify-dialer-route-coverage] All 15 route(s) covered by denial sweep.` and `Monorepo guardrails passed.`, with the same four pre-existing type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen warnings are pre-existing and in files this layer did not touch.
- `pnpm test:e2e dialer-route` — **PASS**, exit 0. `88 passed (36.9s)` — the four role setup projects plus eighty-four spec tests. Run three times as the contract set grew: `87 passed` on the first two runs (three sweep cases and three payload tests), `88 passed` on the final run after the absent-campaign contract was added.
- `pnpm test:e2e:list dialer-route` — `Total: 88 tests in 5 files`, confirming the filter's scope before the run.

**Spec tests added (4):**
- `Campaign progress envelope › is { progress } with a zeroed funnel for a campaign nothing is assigned into`
- `Campaign progress: the scope the function is called with › answers programScope false for a Preacher, never the programme`
- `Campaign progress: a read-only route › has no POST handler`
- `Campaign progress: a campaign that is not in the program › is a 404 campaign_not_found naming no counts`

**Sweep rows added (1 row, 3 cases):**
- `Denial sweep: GET /api/dialer/admin/campaigns/[campaignId]/progress — {unauthenticated, non-owner (volunteer), owner (admin)}`

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `dialer-route`, and the full suite belongs to the join layer.
- `pnpm test:e2e:determinism` was not run: only one runner may be active, and this file creates and removes one more campaign per run and writes nothing else.

**Post-run state:** `public.dialer_campaigns` holds zero rows after the runs (`SELECT count(*) … WHERE name LIKE 'e2e-dialer-fixture-%'` → `0`), so all four fixture campaigns were removed in `afterAll`. No assignment, caller or contact row was created or changed.

**Scope note:** this story record sits at
`_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-9-campaign-overview-api.md`, which the api layer's
entry in `.hedgehog/core.yaml` does not list (the schema layer's does). `hedgehog verify`
needs the path granted before it runs:

```bash
hedgehog override add STORY-1-9-CAMPAIGN-OVERVIEW-API \
  --scope '_bmad-output/initiative-folk-hkmc/tickets/**' \
  --reason 'api layer records its story beside the code, as every prior layer did'
```

The packet's FIRST ARRIVAL block lists `apps/folk/app/api/dialer`, `e2e/auth` and `e2e/fixtures`
as absent; all three were already present, so no package shell was created and nothing outside
the packet's ALLOWED SCOPE was written.

### 1-9-campaign-overview-server.md

```yaml
title: 'Campaign overview and progress service layer'
type: 'feature'
created: '2026-10-27'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/data-model.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ux-flows.md'
  - '{project-root}/docs/architecture/testing.md'
```

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

##### Intent

**Problem:** The migration defines `campaign_progress(campaign_id, scope_preacher_id, program_scope)` as the one reporting computation, but nothing in the server layer calls it. The Overview page still lists campaigns with no counts, the roster still shows no performance columns (Story 1.6 deferred its AC to this story), and the Reports screen that follows has nowhere to read from. Without a service that resolves the AD-3 scope, calls the function with it, and parses its payload once, every screen would either compute its own funnel or pass a scope argument of its own invention — and `null` for a preacher is the exact value that widens a read to the whole programme.

**Approach:** A new `lib/dialer/progress.ts` owns the function's only call site. `getCampaignProgress` gates on the admin surface, checks the campaign id shape, resolves `campaignScope` **before** the RPC so an Assistant with no active preacher is refused with no program data read, resolves the campaign through `getCampaign` so a foreign program's id cannot reach the function, then calls the RPC once and parses the JSON into a camelCase DTO. `listCampaignsWithProgress` resolves the scope once and calls the same per-campaign helper for each campaign `listCampaigns` returns, keeping a Preacher's campaign row visible with a true-zero summary. `getRosterProgress` reuses those same per-campaign results and sums each caller's rollup by `dialer_callers.id`, so the roster's four performance columns have one source and no client-side count.

##### Boundaries & Constraints

**Always:**
- All three entry points open with `requireCampaignAdmin(staff)`. A Volunteer is refused with `403 forbidden` before any read.
- `getCampaignProgress` checks the campaign id's UUID shape and answers `404 campaign_not_found` for a malformed id before any read.
- `campaignScope(staff)` runs before the RPC in every path. `kind: "program"` sends `p_program_scope = true` and `p_scope_preacher_id = null`; `kind: "preacher"` sends `false` and the scope's `userId`. Nothing else is ever sent: no null preacher with `program_scope = false`, no `program_scope = null`.
- `getCampaignProgress` resolves the campaign with `getCampaign(staff, campaignId)` before the RPC. A malformed, missing or other-program campaign is `404 campaign_not_found`; the function derives its program from the campaign row, so this is the only check that stops a foreign program's aggregates being returned for an Admin.
- The RPC is called through `createSupabaseAdminClient().rpc("campaign_progress", { p_campaign_id, p_scope_preacher_id, p_program_scope })`. This module issues no PostgREST insert, update or delete.
- RPC failures map on message and SQLSTATE: `campaign_not_found` (code `P0002`) → `404 campaign_not_found`; `scope_preacher_required` (code `22023`) → `403 campaign_scope_missing`; anything else, including `invalid_scope`, → `500 campaign_progress_read_failed`. The mapping never reads the HTTP status, because PostgREST answers `P0002` with HTTP 500.
- The RPC payload is parsed field by field, never cast. A missing, null or non-numeric count throws `500 campaign_progress_read_failed`; it is never replaced by `0`.
- `listCampaignsWithProgress` returns `{ campaigns: [{ campaign, summary }] }` for every row `listCampaigns` returns. A campaign stays in the list when the caller's scope holds none of its contacts; its summary is then true zeros.
- `getRosterProgress` returns a `Map` keyed by `dialer_callers.id`, the id `CallerRosterEntry.callerId` carries. Each caller's counts are the sum of that caller's row across every visible campaign.
- One RPC call per campaign, reused for every caller in that campaign. At most `PROGRESS_CAMPAIGN_CONCURRENCY = 4` calls are in flight at once.
- The module stays `import "server-only"`, double quotes, `@/*` imports, and camelCase DTOs.

**Never:**
- Do not widen a Preacher or Assistant to program scope, and do not pass a null scope id with `program_scope = false`.
- Do not call the RPC before `campaignScope` has resolved, and do not derive a scope from a request body.
- Do not recompute a funnel, outcome mix, caller rollup or recent-activity list from assignments or call logs in this module or expose the raw snake_case payload.
- Do not filter, re-sort or truncate the function's lists. `recent` is already capped and ordered by the function.
- Do not translate the rollup to `users.id` with a second read; the key is the caller id.
- Do not read a roster entry's missing progress as anything but a true zero; a profile-less row has no caller id, so it cannot hold an assignment.
- Do not select campaigns by status for the roster aggregate: the row list is `listCampaigns`' list.
- Do not add an `/api` route, page, component, migration, e2e spec, package manifest or Playwright config.
- Do not modify `lib/dialer/callers.ts`; the roster-progress read lives here and the UI layer composes it.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Progress, Admin | Any campaign in their program | `p_program_scope = true`, `p_scope_preacher_id = null` | — |
| Progress, Preacher | Any campaign in their program | `p_program_scope = false`, `p_scope_preacher_id = staff.userId` | — |
| Progress, Assistant with an active preacher | Any campaign in their program | `p_program_scope = false`, `p_scope_preacher_id = assignedPreacherUserId` | — |
| Progress, Assistant with no preacher | Any campaign | No scope read, no RPC | `403 campaign_scope_missing` |
| Progress, Volunteer | Any request | No read | `403 forbidden` |
| Progress, malformed campaign id | `"abc"` | No scope read, no RPC | `404 campaign_not_found` |
| Progress, missing or other-program campaign | Valid UUID, no row in `staff.programId` | No RPC | `404 campaign_not_found` |
| Progress, campaign read fails | `getCampaign` read fails | No RPC | `500 campaign_read_failed` |
| Progress, campaign removed between reads | RPC raises `P0002 campaign_not_found` | No payload | `404 campaign_not_found` |
| Progress, scope id refused by the function | RPC raises `22023 scope_preacher_required` | No payload | `403 campaign_scope_missing` |
| Progress, null program scope | RPC raises `22023 invalid_scope` | No payload | `500 campaign_progress_read_failed` |
| Progress, any other RPC failure | Unrecognised SQLSTATE or message | No payload | `500 campaign_progress_read_failed` |
| Progress, unreadable payload | Not an object, or a count missing / not an integer | No DTO | `500 campaign_progress_read_failed` |
| Progress, campaign with no assignments | No assignments in scope | `summary` all zeroes, `outcomes`/`callers`/`recent` empty | — |
| Progress, deactivated caller with history | Rollup row for an inactive profile | Row returned with its counts | — |
| Overview, no campaigns | `listCampaigns` returns `[]` | `{ campaigns: [] }`, no RPC | — |
| Overview, Preacher with no contacts in a campaign | Campaign visible, scoped counts zero | Row stays, `summary` all zeroes | — |
| Overview, five campaigns | Five visible campaigns | Five RPCs, at most four concurrent | — |
| Overview, campaign vanishes | One RPC raises `campaign_not_found` | No overview | `404 campaign_not_found` |
| Roster, caller in two campaigns | Rollup rows in both | One entry, counts summed | — |
| Roster, caller with no assignments | No rollup row in any campaign | No key in the map (true zero) | — |
| Roster, staff user without a caller profile | `callerId` absent | No key in the map (true zero) | — |
| Roster, deactivated caller with history | Rollup row exists | Entry present with its counts | — |
| Roster, terminal campaign | `COMPLETED`/`CANCELLED` campaign | Its rollup still counts | — |
| Roster, no campaigns | `listCampaigns` returns `[]` | Empty map, no RPC | — |
| Roster, Volunteer | Any request | No read | `403 forbidden` |

##### Human Decisions

1. **`getCampaignProgress` resolves the campaign with `getCampaign` before the RPC, which the brief did not name.** `campaign_progress` reads `program_id` from the campaign row and scopes on that, not on the caller's program, so an Admin passing another programme's campaign id would receive that programme's funnel, outcome mix and recent activity. `getCampaign` is campaigns.ts's existing program-scoped 404, not a new predicate; the RPC's `P0002` mapping stays as the vanish-between-reads case.
2. **The per-caller rollup's `attempted`, `reached` and `confirmed` are counts, not booleans.** The brief described them as booleans on the per-caller rows; the installed migration computes them with `count(*) FILTER (WHERE …)::INT` in the `callers` CTE. The booleans exist only in the internal `stats` CTE and never reach the payload, so the DTO types them as integers.
3. **Roster progress is keyed by `dialer_callers.id`, not `users.id`.** The rollup carries `caller_id` and `caller_name` only — no staff user id — and `CallerRosterEntry.callerId` is already that id. Keying on the user id would need an extra profile read to translate, and the translation is where a caller and a user could diverge.
4. **The roster aggregate covers every campaign `listCampaigns` returns, terminal campaigns included.** A caller's completed work does not stop being true when a campaign is completed or cancelled, and excluding those rows would give the roster a different denominator than the Overview's table above it.
5. **An absent roster key is a measured zero, not an unavailable value.** A staff row with no caller profile cannot hold an assignment, so its true counts are all zero; a caller profile with no assignments in scope has the same true zero. The UI looks up `entry.callerId` and treats a miss as zero — the alternative, seeding every roster entry, would need `listRoster` inside this module and a second source of caller ids.
6. **The fan-out is bounded at four calls.** AD-5 requires one function call per campaign, and AD-16's pager does not apply to a list a SQL function returns. Four in flight keeps the pool small on the seeded programme without serialising the list; the bound is named rather than hidden in a `Promise.all` over every campaign.
7. **An unreadable payload is `500 campaign_progress_read_failed`, not a partial DTO.** The function always returns all eight summary counts and three arrays, so a missing count is a contract breach; defaulting it to `0` would render an unmeasured value as a measurement.
8. **`lib/supabase/types.ts` gains the `campaign_progress` Functions entry.** The migration is committed and the local database has the function, but the declared schema did not. The admin client is untyped today, so nothing changes at the call site; the entry keeps the declared schema truthful for the next typed read, as Story 1.8 did for `assign_dialer_contacts`.

##### Code Map

- `lib/dialer/progress.ts` — the three entry points, the camelCase DTOs, the payload parser, the per-campaign RPC helper and its bounded batch, and the RPC error mapper.
- `lib/dialer/scope.ts` — `campaignScope`, `requireCampaignAdmin` and `CampaignScope`, the AD-3 scope this module sends as arguments (read-only here).
- `lib/dialer/campaigns.ts` — `listCampaigns`, `getCampaign` and `CampaignRow`, the visible campaign list, the program-scoped 404 and the row the overview entry carries (read-only here).
- `lib/supabase/admin.ts` — `createSupabaseAdminClient`, the service-role client that calls the RPC (read-only here).
- `lib/supabase/types.ts` — the `campaign_progress` Functions entry, written here to match `20261027010000_campaign_progress.sql`.
- `supabase/migrations/20261027010000_campaign_progress.sql` — the function, its payload keys and the SQLSTATE contract this module maps (read-only here).
- `lib/authz.ts` — `AuthzError` and `StaffContext` (read-only here).
- `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-9-campaign-overview-server.md` — this record.

##### Tasks & Acceptance

**Execution:**
- [x] `lib/dialer/progress.ts` — `getCampaignProgress` with the admin gate, the UUID shape check, `campaignScope` before the RPC, the program-scoped campaign read, one RPC call and the camelCase parse.
- [x] `lib/dialer/progress.ts` — the RPC error mapper for `P0002 campaign_not_found`, `22023 scope_preacher_required` and the `campaign_progress_read_failed` fallback.
- [x] `lib/dialer/progress.ts` — `listCampaignsWithProgress`, reusing the per-campaign helper with the scope resolved once and keeping a zero-count campaign row.
- [x] `lib/dialer/progress.ts` — `getRosterProgress`, summing each campaign's caller rollup by `dialer_callers.id` across every visible campaign.
- [x] `lib/dialer/progress.ts` — the exported `CampaignProgressSummary`, `CampaignProgressOutcome`, `CampaignProgressCaller`, `CampaignProgressRecentCall`, `CampaignProgress`, `CampaignOverviewEntry`, `CampaignOverview`, `RosterCallerProgress` and `RosterProgress` DTOs.
- [x] `lib/supabase/types.ts` — the `campaign_progress` Functions entry.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-9-campaign-overview-server.md` — this record.

**Acceptance Criteria:**
- Given an Admin, when the progress is read, then the RPC is called with `p_program_scope = true` and a null scope preacher id.
- Given a Preacher or an Assistant with an active preacher, then the RPC is called with `p_program_scope = false` and that preacher's user id.
- Given an Assistant with no active preacher, then the request is `403 campaign_scope_missing` before the RPC, and no program count is read.
- Given a malformed, missing or other-program campaign id, then the request is `404 campaign_not_found` and the RPC is not called.
- Given a campaign with no assignments in scope, then the summary is zero, the three lists are empty, and the campaign still appears in the Overview.
- Given a Preacher with no contacts in a campaign, then the campaign row remains visible with a zero summary.
- Given the RPC raises `scope_preacher_required` or `campaign_not_found`, then the response is `403 campaign_scope_missing` or `404 campaign_not_found` respectively, keyed on the message, not the HTTP status.
- Given any other RPC failure or an unreadable payload, then the response is `500 campaign_progress_read_failed` and no value is defaulted to zero.
- Given the roster, then each caller's counts are the sum of that caller's rollup across every visible campaign, keyed by `dialer_callers.id`, with one RPC result per campaign.
- Given a roster entry with no caller profile, then it has no progress key, because zero assignments is its true state.

##### Implementation Notes

###### Exported surface

| Export | Signature |
|---|---|
| `CampaignProgressSummary` | `{ assigned: number; attempted: number; reached: number; confirmed: number; neverAttempted: number; completed: number; skipped: number; pending: number }` |
| `CampaignProgressOutcome` | `{ statusGroup: string; count: number; lastCalledAt: string \| null }` |
| `CampaignProgressCaller` | `{ callerId: string; callerName: string; assigned: number; attempted: number; reached: number; confirmed: number; neverAttempted: number; callsMade: number }` |
| `CampaignProgressRecentCall` | `{ id: string; calledAt: string; statusGroup: string; contactName: string; callerName: string }` |
| `CampaignProgress` | `{ campaignId: string; programId: string; programScope: boolean; summary: CampaignProgressSummary; outcomes: CampaignProgressOutcome[]; callers: CampaignProgressCaller[]; recent: CampaignProgressRecentCall[] }` |
| `CampaignOverviewEntry` | `{ campaign: CampaignRow; summary: CampaignProgressSummary }` |
| `CampaignOverview` | `{ campaigns: CampaignOverviewEntry[] }` |
| `RosterCallerProgress` | `{ assigned: number; attempted: number; reached: number; confirmed: number; neverAttempted: number; callsMade: number }` |
| `RosterProgress` | `Map<string, RosterCallerProgress>` keyed by `dialer_callers.id` |
| `getCampaignProgress` | `(staff: StaffContext, campaignId: string) => Promise<CampaignProgress>` |
| `listCampaignsWithProgress` | `(staff: StaffContext) => Promise<CampaignOverview>` |
| `getRosterProgress` | `(staff: StaffContext) => Promise<RosterProgress>` |

###### The RPC contract

```sql
public.campaign_progress(
  p_campaign_id        uuid,
  p_scope_preacher_id  uuid,     -- null only when p_program_scope is true
  p_program_scope      boolean   -- only an Admin sends true
) returns jsonb                  -- { campaignId, programId, programScope, summary, outcomes, callers, recent }
```

| SQLSTATE | Raised message | Meaning | Mapped to |
|---|---|---|---|
| `P0002` | `campaign_not_found` | No campaign with that id | `404 campaign_not_found` |
| `22023` | `scope_preacher_required` | `program_scope = false` with a null scope id | `403 campaign_scope_missing` |
| `22023` | `invalid_scope` | `program_scope` is null | `500 campaign_progress_read_failed` |
| anything else | — | Unrecognised failure | `500 campaign_progress_read_failed` |

The mapping reads the SQLSTATE and message, not the HTTP status: PostgREST answers `P0002` with HTTP 500 and the two `22023` raises with HTTP 400.

###### The grain the DTO carries

The function's funnel and campaign counts are assignment-grain: `assigned`, `attempted`, `reached`, `confirmed`, `neverAttempted`, `completed`, `skipped` and `pending` each count assignment rows, and `neverAttempted` is `assigned − attempted` computed inside the same aggregate. `callsMade` and `recent` are log-grain. A queued disposition is absent from every number because it has no call log until its replay lands; this module never adds one. None of these definitions is recomputed here — the parser renames keys and nothing else.

###### The Assistant refusal before the RPC

`campaignScope` is the AD-3 resolver, and it refuses a Preacher or Assistant who has no scope id with `403 campaign_scope_missing` rather than falling back to the programme. It runs before the RPC in all three entry points, so an Assistant with no active preacher causes zero `campaign_progress` calls and no count from the programme reaches the caller. The only other place that scope can be wrong is the RPC's own `scope_preacher_required` raise, which is mapped to the same `403` for the case where the two ever disagree.

###### The roster aggregation

`getRosterProgress` resolves the scope once, lists the campaigns once, then calls the per-campaign helper for each. Each result's `callers` array is walked once: `assigned`, `attempted`, `reached`, `confirmed`, `neverAttempted` and `callsMade` are added into the entry for `callerId`. The key is `dialer_callers.id` — the same id the assignment and call-log rows carry, and the same id `listRoster` returns as `CallerRosterEntry.callerId` — so the UI joins with a plain lookup and no second read. `listRoster` itself is untouched; this module adds the read and the UI layer composes it.

A caller with no assignment in any visible campaign has no rollup row, so the map has no key for them. That is the true zero, not an unavailable value, and it is the same answer for a staff user who has no caller profile at all: without a caller id they cannot hold an assignment. Deactivated callers are not filtered — the rollup includes every profile with history, which is why the roster's inactive rows keep their counts.

###### The campaign row that stays visible

`listCampaigns` is program-level, so a Preacher sees every campaign in the programme. Their summary is zero when none of the campaign's contacts carry their `assigned_preacher_id`. The module does not drop that row and does not substitute a programme-wide count: the row and its zero are both facts the Overview must show.

###### Added named failures

| Code | HTTP | Raised by | Trigger |
|---|---|---|---|
| `forbidden` | 403 | all three | Volunteer |
| `campaign_not_found` | 404 | progress, overview | malformed, missing or other-program campaign id, including the RPC's `P0002` |
| `campaign_scope_missing` | 403 | all three | Preacher/Assistant with no scope id, or the RPC's `scope_preacher_required` |
| `campaign_read_failed` | 500 | progress | `getCampaign`'s read failed |
| `campaign_progress_read_failed` | 500 | all three | any other RPC failure or an unreadable payload |
| `dialer_roster_read_failed` / `dialer_roster_truncated` | 500 | all three | inherited from `campaignScope` |
| `campaign_read_failed` / `campaign_list_truncated` | 500 | overview, roster | inherited from `listCampaigns` |

##### Spec Change Log

None.

##### Review Triage Log

None.

##### Verification

**Commands run:**
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — "Monorepo guardrails passed." with the four pre-existing type-import warnings in `lib/auth-context.tsx`, `components/auth-hash-callback.tsx`, `components/invite-user-form.tsx` and `components/staff-auth-shell.tsx`, and `[verify-dialer-route-coverage] All 14 route(s) covered by denial sweep.`
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — "✖ 16 problems (0 errors, 16 warnings)"; all sixteen pre-existing and in files this layer did not touch.
- `pnpm exec eslint lib/dialer/progress.ts lib/supabase/types.ts` — no output, exit 0.
- Read-only probes against the already-running local Supabase stack (service-role key from `apps/folk/.env.local`, `campaign_progress` is `STABLE`, no writes):
  - `POST /rest/v1/rpc/campaign_progress` with a campaign id that does not exist and `p_program_scope = true` → `500 {"code":"P0002","message":"campaign_not_found"}`. This is the evidence for mapping on message/SQLSTATE rather than HTTP status.
  - The same call with `p_program_scope = false` and a null preacher → `400 {"code":"22023","message":"scope_preacher_required"}`, the exact message the mapper keys on.
  - The same call with `p_program_scope = null` → `400 {"code":"22023","message":"invalid_scope"}`, which falls into the `500` bucket as documented.
  - `GET /rest/v1/dialer_campaigns?select=id,name,status,program_id&limit=5` → `[]`. The local database has no campaign, so the success payload's keys could not be probed without writing one; the shapes above come from reading the migration.

**Not run:**
- `pnpm test` was not run: no package defines a `test` script, so it would exit 0 without executing anything.
- No e2e command was run, per this layer's verification scope. `pnpm test:e2e campaign-overview` belongs to the API/UI layers: it needs a route, a screen and seeded campaigns, none of which exist yet.
- No successful `campaign_progress` call was made: the local database has no campaign row, and creating one is a write outside this layer.

##### What this layer does not prove

There is no unit runner in this repo and no `/api/dialer/**` route reaches this module yet, so `pnpm test:static` proves types, import boundaries and lint only. Everything with a branch in it — the scope-to-argument mapping, the parse of each payload field, the bounded batch, the roster summation and every row of the SQLSTATE table except the three probed above — is verified by reading the code and by the live PostgREST probes, not by an executed success path.

Three things this layer deliberately cannot account for:

- **The success payload's runtime keys.** The DTO's snake_case source keys and integer types come from the migration text, not from a live response: the local database has no campaign, so no payload was returned. The parser is strict on purpose — a wrong key fails loudly at the first call rather than rendering a zero — but the first real read is where it gets proved.
- **The screen and the route.** The stat cards, the campaign table's four count columns, the roster's performance columns, the empty state and the API surface are the downstream layers' work. This layer supplies the numbers and the zero-row rule; it does not render or serialize them.
- **The function's own definitions.** `campaign_progress` is a committed migration outside this layer's scope. This layer proves only that it calls it with the documented arguments and parses the documented shape; whether Attempted, Reached, Confirmed and Never attempted are computed correctly is the SQL's contract, and the e2e spec that watches them is the downstream layer's.
