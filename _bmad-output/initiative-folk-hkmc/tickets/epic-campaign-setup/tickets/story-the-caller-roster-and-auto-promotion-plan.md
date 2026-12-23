---
ticket: 6
status: done
type: feature
v6_key: "1-6-the-caller-roster-and-auto-promotion-on-first-assignment"
v6_status: "done"
title: 'The scoped caller roster'
created: '2026-10-27'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/design-coverage.md'
  - '{project-root}/docs/architecture/testing.md'
---

**Traces:** R12, R13, R14, R15, R16

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `lib/dialer/callers.ts` and the two `/api/dialer/admin/callers` route
files can read the AD-3-scoped roster and switch one caller's `is_active`, but no
screen reaches them. The design's Callers frame (645) shows the roster with
per-campaign performance and an Admin status switch, and it also carries
`Import roster` and `Invite caller` buttons that were removed on purpose
(UX-DR32). The four performance columns need `campaign_progress` (Story 1.9), so
a screen that rendered them today would have to invent zeroes.

**Approach:** `/campaigns/callers` applies `requireCampaignAdmin`, reads
`listRoster(staff)`, and renders a server-side table of the two columns this
story can fill: **Caller** and **Status**. The header carries the design's
subtitle shape from the returned rows (`N active · N inactive · folk programme`).
A profile-less staff user reads `Not a caller` and has no control; an Admin gets
one `Deactivate`/`Reactivate` button per row that has a caller profile, mounted
as the layer's only client component. Deactivation confirms first; both switches
`PATCH` the caller route and refresh the page, and a refusal shows the server's
own message. A Preacher or Assistant sees the roster without any control, and a
Volunteer is refused before the read. An empty roster renders an actionable empty
state, never an empty table.

## Boundaries & Constraints

**Always:**
- `/campaigns/callers` stays a server component; only the row toggle is
  `"use client"`. The page applies `requireCampaignAdmin` before `listRoster`, so
  a Volunteer is refused before the roster is read.
- The subtitle counts come from the returned rows: `isActive` and `deactivated`
  are roster facts, not performance. A `Not a caller` row is counted in neither.
- The table renders exactly **Caller** and **Status**, plus the design's unlabelled
  action column. Contact / Campaigns / Calls made / Reached are **absent**, not
  zeroed.
- Status reads `Active` when a profile exists and is active, `Inactive` when the
  profile is deactivated, and `Not a caller` when the staff user has no profile.
  A deactivated row is dimmed but stays in the table.
- Only an Admin gets the status switch: the page passes `canManage` from
  `staff.role === "Admin"`, and the service behind the route refuses every other
  role anyway. A row with no `callerId` never renders a control.
- Deactivation confirms through the design system's `AlertDialog`; reactivation
  writes on the click. Both post `PATCH /api/dialer/admin/callers/<callerId>`
  with `{ isActive }` and call `router.refresh()` only on success. A refusal is
  shown in the server's words.
- The empty roster is a `CampaignEmptyState` that says what to do next — assign
  contacts from a campaign — and links to `/campaigns`.
- Shared primitives and programme tokens only; double quotes, the `@/*` alias.

**Never:**
- No `Import roster`, no `Invite caller`, and no add / invite / import /
  manage-user control anywhere on the screen (UX-DR32). The app header's own
  `Invite` nav item is the core staff path and stays untouched.
- No "make caller" control. Promotion happens by assignment (AD-13, Story 1.8),
  never from the roster.
- Do not render a performance column, a client-side count, or a second query
  shape for one. Those are Story 1.9's `campaign_progress` facts.
- Do not hide a deactivated caller or a profile-less staff user to make the table
  look tidy. History stays.
- Do not restate the role rule in the client: hiding the control is presentation;
  the route's `403` is the enforcement.
- Do not edit `lib/**`, `apps/folk/app/api/**`, `components/header.tsx`, the
  proxies, `public/sw.js`, `e2e/fixtures/**`, `e2e/auth/**`,
  `playwright.config.ts` or `package.json`.
- Do not weaken, delete or renumber an existing campaign assertion.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Admin opens the roster | Active staff, one active profile | `Callers` + `1 active · 0 inactive · folk programme`; one row per staff member | — |
| Admin row, active profile | `is_active = true` | `Active` pill, `Deactivate` button | — |
| Admin row, deactivated profile | `is_active = false` | `Inactive` pill on a dimmed row, `Reactivate` button; row retained | — |
| Admin row, no profile | Staff user with no `dialer_callers` row | `Not a caller` pill; no button | — |
| Admin deactivates | Click `Deactivate` | Confirmation dialog; `200 { caller }`, row reads `Inactive` and offers `Reactivate`; reload persists | Server message verbatim on refusal |
| Admin reactivates | Click `Reactivate` | No dialog; `200 { caller }`, row reads `Active`; reload persists | Server message verbatim on refusal |
| Preacher opens the roster | Preacher scope | Their own row and their assignees; another preacher's staff absent; no `Deactivate`/`Reactivate` anywhere | — |
| Assistant opens the roster | `assigned_preacher_id` set | The preacher's assignees plus the Assistant; no control | — |
| Volunteer opens the roster | No caller profile needed | Refused before the read; no table | `403` → `/auth/error?code=staff-authorization-failed` |
| No session | No cookie | Redirected to sign in, naming the path | `401` → `/login?redirect=/campaigns/callers` |
| Roster empty | Zero rows | Actionable empty state (`No callers in your scope yet`, `View campaigns`), not a table | — |
| Header | Any role | No `Import roster`, no `Invite caller`, no add/invite link inside the page | — |
| Columns | Any role | `Caller` and `Status` visible; no Contact / Campaigns / Calls made / Reached | — |

## Human Decisions

1. **Two columns now, six later.** The design's Contact / Campaigns / Calls made /
   Reached are `campaign_progress` facts that Story 1.9 creates. Rendering `0`
   would be a claim this screen cannot compute, so the columns are absent and the
   spec pins their absence. The table's grid is the shared `Table` primitive, so
   adding three or four columns later is markup, not a redesign.

2. **The status words are `Active`, `Inactive`, `Not a caller`, not the frame's
   upper-case `ACTIVE`/`INACTIVE`.** The story names those three values, and the
   design's capitals are its type treatment rather than a fourth state. The pills
   keep the design's sizes and tints; the words read as states in the subtitle's
   sentence and are assertable by role and text.

3. **`Not a caller` is neutral, not a lesser `Inactive`.** A staff user with no
   profile was never promoted, so no history is at stake and nothing can be
   switched off. Reusing the deactivation tint would suggest a deactivation that
   never happened.

4. **Only the toggle is client state.** The page and the table are server
   components; `CallerStatusControl` owns the dialog, the request and the error
   message. The roster is a server read, so a switch refreshes from the server
   rather than mutating a local copy and drifting from `listRoster`.

5. **Deactivation confirms; reactivation does not.** Deactivation removes the
   caller from every assignment picker and refuses their next disposition;
   reactivation restores a state the Admin explicitly chose to leave. The story
   asks for a confirmation on the first and only on the first.

6. **`canManage` is computed on the server from the role, and the route is still
   the enforcement.** A Preacher or Assistant's page renders no control at all —
   not disabled, not hidden-but-present — while `setCallerActive`'s `Admin` gate
   is what makes the absence safe if the client were bypassed.

7. **The Caller column shows the staff name, not `displayName`.** A caller profile
   names a person (`Divya Parthasarathy`), while the roster's identity is the
   staff account that can sign in and be assigned. `listRoster` sorts by
   `displayName` and includes both; the row shows the person, and the stored label
   stays available for Story 1.7's pickers.

8. **The e2e spec owns a disposable `dialer_callers` profile instead of toggling a
   seeded one.** Every seeded caller row belongs to another spec's inputs, and a
   deactivation left behind would flip the 1.3 spec's caller surfaces. The
   volunteer's profile is created through the service role and removed (or
   restored) in a `finally`, exactly as the 1.3 spec does it.

9. **The subtitle's expected counts are derived from the database, not typed into
   the spec.** The spec reads the programme's active staff and their profile
   flags, so the assertion proves the page's arithmetic against the roster's own
   facts and does not break if a future seed adds a staff row.

</frozen-after-approval>

## Code Map

- `apps/folk/app/campaigns/callers/page.tsx` — `requireCampaignAdmin`, `listRoster`, the subtitle counts, the empty state and the table mount; the 401/403 redirects.
- `components/campaign/caller-roster.tsx` — the server-rendered table: Caller, Status, the unlabelled action column, the dimmed deactivated row and the `canManage` gate.
- `components/campaign/caller-status-pill.tsx` — the three status pills and their tokens.
- `components/campaign/caller-status-control.tsx` — the only client component: the confirm dialog, the `PATCH`, `router.refresh()` and the server's message.
- `e2e/specs/campaign-callers.spec.ts` — five tests: Admin roster, deactivate, reactivate, Preacher scope, Volunteer refusal; one disposable profile per Admin/Preacher test with a loopback-guarded `finally`.
- `e2e/specs/campaign-surfaces.spec.ts`, `campaign-campaigns.spec.ts`, `campaign-survey.spec.ts` — unchanged, re-run and green (read-only here).
- `lib/dialer/callers.ts` — `listRoster`, `setCallerActive` and `CallerRosterEntry` (read-only here).
- `lib/dialer/scope.ts` — `requireCampaignAdmin` and `campaignScope` (read-only here).
- `apps/folk/app/api/dialer/admin/callers/{route.ts,[callerId]/route.ts}` — the `GET` and `PATCH` this page posts to (read-only here).
- `components/ui/{table,button,alert-dialog,empty}.tsx` — the primitives reused (read-only here).

## Tasks & Acceptance

**Execution:**
- [x] `apps/folk/app/campaigns/callers/page.tsx` — the gate, the roster read, the subtitle and the empty state.
- [x] `components/campaign/caller-roster.tsx` — Caller / Status / action columns, the dimmed deactivated row, the Admin-only control mount.
- [x] `components/campaign/caller-status-pill.tsx` — `Active`, `Inactive`, `Not a caller`.
- [x] `components/campaign/caller-status-control.tsx` — the deactivation confirmation, the `PATCH`, the refresh and the refusal message.
- [x] `e2e/specs/campaign-callers.spec.ts` — five tests with a disposable caller profile and an ordered cleanup.
- [x] `_bmad-output/initiative-folk-hkmc/tickets/epic-campaign-setup/tickets/story-the-caller-roster-and-auto-promotion-plan.md` — this record.

**Acceptance Criteria:**
- Given an Admin and the seeded programme, then `/campaigns/callers` lists every active staff user, one row each, with the subtitle's counts matching their profile states.
- Given a staff user with no caller profile, then the row reads `Not a caller` and offers no control.
- Given an Admin clicking `Deactivate`, then a confirmation appears; confirming turns the row `Inactive` on a dimmed row, offers `Reactivate`, and survives a reload.
- Given an Admin clicking `Reactivate`, then the row returns to `Active` and survives a reload.
- Given a Preacher, then the roster is their own row plus their assignees, the Admin is absent, and no `Deactivate`/`Reactivate` control renders anywhere.
- Given a Volunteer, then `/campaigns/callers` lands on `/auth/error?code=staff-authorization-failed` with no table.
- Given any viewer, then the page has no `Import roster`, `Invite caller`, invite or add control, and no Contact / Campaigns / Calls made / Reached column.
- Given `pnpm test:e2e campaign-`, then 33 tests run (4 role setups + 29 spec tests) and all pass.

## Implementation Notes

### The roster matrix

| Viewer | Rows | Status control |
|---|---|---|
| Admin | Every active staff user in the programme, plus any profile in the programme whose user is not in that set (including a non-Active staff user's profile) | `Deactivate` / `Reactivate` on every row with a `callerId` |
| Preacher | Active staff whose `assigned_preacher_id` is the Preacher, plus the Preacher | None |
| Assistant | Active staff whose `assigned_preacher_id` is the Assistant's preacher, plus the Assistant | None |
| Volunteer | Refused before the read | None |

On the seeded folk programme that is four rows for the Admin (`Kavitha Raman`,
`Anand Narayanan`, `Divya Parthasarathy`, `Suresh Kannan`), three for the Preacher
(himself and his two assignees) and two for the Assistant. The matrix is
`listRoster`'s; this layer renders whatever it returns and filters nothing.

### The subtitle

`<active> active · <inactive> inactive · folk programme`, where `active` counts
rows with `isActive` and `inactive` counts rows with `deactivated`. The label is
the existing campaign pages' literal scope line — `Campaigns · folk programme`,
`Campaign · folk programme` — rather than a lookup, because the folk app's
programme is fixed and the other campaign surfaces already spell it this way.

The counts are not performance numbers and are not called totals: with a
volunteer profile active and nothing else, the seeded programme reads
`1 active · 0 inactive · folk programme`, and the remaining three rows read
`Not a caller` without appearing in either count.

### The performance-column deferral

Story 1.9 creates `campaign_progress` and owns the four counts. The table
therefore declares two headers only, and the spec asserts the absence of
`Contact`, `Campaigns`, `Calls made` and `Reached` by column header. That
assertion is the guard against a later edit filling a column with a `0` or a
client-side tally — the honest form of "not yet" on this surface is not drawn.

### The UX-DR32 no-invite rule

Frame 645's header has `Import roster` and `Invite caller`; both were removed from
the design's intent (AD-2, UX-DR32), and AD-13's callers are existing staff users
promoted on first assignment. The page therefore has no action button at all —
not on the header, not on a row, not in the empty state — and the empty state's
only action is `View campaigns`, which names the next step without offering to
create a person.

The absence assertions are scoped to `main` on purpose: the app's own header
legitimately carries the core staff `Invite` nav item for an Admin, and a
page-wide `/invite/` query would either fail for the wrong reason or force the
test to depend on a header decision the chrome layer still owns.

### Tokens

| Element | Design | Shipped |
|---|---|---|
| `Active` pill | `#e8f5ec` fill, `#15803d` ink | `--success` mixed 12% into `--card`, `--success` ink |
| `Inactive` pill | `#fdeee7` fill, `#c2410c` ink | `--destructive` mixed 10% into `--card`, `--destructive` ink |
| `Not a caller` pill | not drawn | `--muted` fill, `--muted-foreground` ink |
| Deactivated row name | not distinguished in the frame | `--muted-foreground` ink, row still present |
| Table shell | white fill, `#e2e8f0` border | `--card` fill, `--border` outline |

The two tinted pills reuse the campaign status pill's `color-mix` technique, so a
theme switch flips one token. No new palette entry was added.

### The confirmation copy

Deactivate: "Deactivate {name}? A deactivated caller keeps their history on this
roster, but leaves every assignment picker and cannot record a new call. You can
reactivate them later." The confirm button reads `Deactivate caller` and the
dismiss reads `Keep caller active`, so both options are named in the caller's own
terms rather than `OK`/`Cancel`.

### The e2e fixture and cleanup

The roster is a read of staff the seed already owns, so the only fixture is a
`dialer_callers` profile for the seeded Volunteer (Divya Parthasarathy). It is
created through the service role — `display_name` from `users.name` — and the
cleanup is the 1.3 spec's own pattern: an existing row is reactivated and then
restored to its original `is_active`/`display_name`, a row this run created is
deleted through the local stack's `/pg/query` endpoint, because `service_role`
holds no `DELETE` on `dialer_callers`. The credential comes from the app's env
file at runtime and the target is asserted loopback before any write or delete.

The pattern is copied into this spec rather than moved to `e2e/fixtures/`, because
that directory is outside this layer's scope and the API layer owns it. The
snapshot/restore shape is duplicated from `campaign-surfaces.spec.ts` deliberately:
two independent specs each leaving the volunteer as they found it is what keeps the
1.3 "Volunteer with no caller profile" row and the nav rows deterministic.

The Admin tests read the programme's active staff and profile flags through the
service role for the subtitle's expected counts. The helper mirrors the program
scope's active-staff half; a non-Active staff user holding a profile is the one
case it would undercount, and the seeded programme has none — the row-count
assertion would catch one arriving, because that row would be rendered without
appearing in the helper's staff list.

### The switch's failure path

A refused `PATCH` closes the dialog, keeps the rendered status and prints the
server's `{ error }` in a `role="alert"` paragraph, the same shape the campaign
lifecycle actions use. The page refreshes only after a successful response, so a
`403` or `404` cannot leave the table claiming a state the server refused.

## Spec Change Log

- No frozen intent changed. This layer is the UI half of Story 1.6; the service
  and route halves are `1-6-caller-roster-server.md` and
  `1-6-caller-roster-api.md`.

## Review Triage Log

## Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e campaign-` (the packet's VERIFICATION
  command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — `Monorepo guardrails passed.`,
    `[verify-dialer-route-coverage] All 9 route(s) covered by denial sweep.`, with
    the four pre-existing type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen
    pre-existing and in files this layer did not touch.
- `pnpm test:e2e --list campaign-callers` — `Total: 9 tests in 5 files`
  (4 role setups + 5 spec tests), so the story's filter selects real tests.
- `pnpm test:e2e:list campaign-` — `Total: 33 tests in 8 files`.
- `pnpm test:e2e campaign-` — **PASS**, exit 0. `33 passed (1.3m)` — the four
  role setup projects plus twenty-nine spec tests, with no `✘` mark anywhere.
- The chained command was run a second time, immediately after the first, as a
  repeatability check on the disposable profile: **PASS**, exit 0,
  `33 passed (1.3m)` again. The fixture never needed a database reset between
  runs.

**Spec tests added (`campaign-callers.spec.ts`):**
- `the Callers roster — an Admin › lists the programme's staff with the rows' own counts and no invite control`
- `the Callers roster — an Admin deactivating a caller › asks first, then keeps the row as Inactive and offers Reactivate`
- `the Callers roster — an Admin reactivating a caller › returns a deactivated row to Active`
- `the Callers roster — a Preacher › lists their own row and assignees only, with no status control`
- `the Callers roster — a Volunteer › is refused before the roster is read`

**Spec tests kept, unchanged:** the nine in `campaign-campaigns.spec.ts`, the six
in `campaign-surfaces.spec.ts` and the nine in `campaign-survey.spec.ts` all pass
inside the same run. No existing selector was renamed, scoped differently or
loosened.

**Visual pass:** a throwaway Playwright script (in `/tmp`, not committed) loaded
`/campaigns/callers` against the local app at 1440×900 as Admin and Preacher and
at 390×844 as Admin, with one active and one inactive fixture profile. The header,
subtitle, two-column table, tri-state pills and per-row controls render as
described; the mobile table fits at 390px and the Admin's controls stay on the
row. Light mode only.

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0
  without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `campaign-`, and
  the full suite belongs to the join layer.
- `pnpm test:e2e:determinism` was not run. The repository defers it to Epic 4,
  Story 4.2; every row this spec writes is deleted or restored, and the four
  dialer tables were confirmed back at zero rows after the gated run.
- `pnpm test:airtable-removal` was not run. It is a known pre-existing failure on
  this branch and is unrelated to these files.

**Post-run state:** `dialer_callers`, `dialer_campaigns`, `dialer_survey_questions`
and `dialer_survey_options` hold zero rows after the gated run.

## What this layer does not prove

- **The Assistant's rendered scope and absent control are code-only.** The packet's
  scenarios name Admin, Preacher and Volunteer, and those are what the spec
  asserts. The Assistant takes the same `canManage` branch as the Preacher and the
  same `campaignScope` path the API sweep exercises, but no browser test proves
  the Assistant sees exactly their preacher's assignees plus themselves.
- **The empty roster state is unasserted.** An Admin always has staff, and a
  Preacher or Assistant always has themselves, so the seeded programme cannot
  reach zero rows without deleting staff — which this layer may not do. The
  `CampaignEmptyState` branch is implemented and unreachable in a normal seed.
- **The switch's refusal message is not exercised in a browser.** As the only
  role that can reach the route, an Admin would need a caller row deleted between
  the read and the `PATCH`; the route layer's sweep owns the `403`/`404` codes and
  this layer renders whatever `{ error }` they return.
- **The design's four performance columns are absent by design, not computed.**
  Nothing here proves they will come from `campaign_progress`; Story 1.9 owns
  that read and must replace the column-absence assertions in
  `campaign-callers.spec.ts` with the real counts.
- **An inactive caller's exclusion from assignment pickers is not visible here.**
  The pickers do not exist until Story 1.7, and the exclusion is
  `campaignScope`'s service rule. This screen proves the row and the switch, not
  the picker.
- **Promotion on first assignment is not reachable from this layer.** Assigning an
  eligible staff user is Story 1.8's write; the roster deliberately offers no
  promote control, so the intent's promotion half has no UI surface here.
- **The `Preacher`/`Assistant` page gate's `campaign_scope_missing` refusal is
  unasserted.** An Assistant with no `assigned_preacher_id` is `403` in the
  service; the seed has no such fixture.
- **Dark mode was not checked.** No screenshot pass was made in the dark theme and
  no theme spec covers the campaign surfaces; the pills reuse the campaign status
  pill's tokens, which the theme-switch spec covers elsewhere.
- **The unauthenticated `401` redirect on this page is not asserted.** It follows
  the other campaign pages' pattern but no spec in this filter covers it.

## Original story (v6)

As an Admin, Preacher or Assistant,
I want to see the callers in my scope with their status and performance, and have an eligible staff member become a caller on first assignment,
So that calling starts without an invite flow and a deactivated caller cannot be handed more work.

**Requirements:** FR13, FR14, FR15, FR16, FR17 · AD-2, AD-3, AD-7, AD-13 · UX-DR32

**Design:** [`figcraft://node/645`](figcraft://node/645) (desktop roster,
active/inactive, all-roles copy, no invite), [`figcraft://node/2639`](figcraft://node/2639)
(mobile roster).
**Design contract:** no add, invite, import or manage-user control; both header
buttons were removed deliberately (UX-DR32).

**Acceptance Criteria:**

**Given** an Admin
**Then** the roster shows every active staff user in the program plus existing caller profiles with their status.

**Given** a Preacher
**Then** the roster contains staff whose `assigned_preacher_id` is the Preacher, plus the Preacher themselves.

**Given** an Assistant
**Then** the roster contains their preacher's assignees, plus themselves.

**Given** an `INACTIVE` caller
**Then** the status is shown, the row remains for history, and the caller is excluded from every assignment picker.

**Given** an Admin
**Then** they can deactivate and reactivate a caller
**And** a Preacher or Assistant never sees that control, because deactivation remains an Admin action.

**Given** an eligible staff user chosen for assignment
**Then** a `dialer_callers` row is created with `promoted_by` = the assigner
**And** no `public.users` or `auth.users` row is ever created by the dialer.

**Given** an inactive caller in a batch request
**Then** it is refused by name and never reactivated.

**Given** the roster's performance columns
**Then** they come from `campaign_progress`, not a client-side count.

**Given** no callers in scope
**Then** the empty state says what to do next, not a table of zeroes.

**Test scope:** `pnpm test:static`; `pnpm test:e2e campaign-callers`. Do **not**
re-run `smoke` for role access — the roster spec asserts scope and `smoke` already
owns sign-in.

---

Scoped caller roster with per-campaign performance, active/inactive status (an Admin action), auto-promotion of an eligible staff user on first assignment, no invite/add/import control, and no second identity table.

**Dispatch notes (v6):**

DESIGN LINKS (2 frames in campaign.figcraft): figcraft://node/645, figcraft://node/2639
Read SPEC.md CAP-4 and the no-invite constraint, ARCHITECTURE-SPINE.md AD-2, AD-3, AD-7, AD-13, data-model.md dialer_callers, ux-flows.md §8, and epics.md Story 1.6.
DESIGN: frame 645 is the desktop roster — Caller, Contact, Campaigns, Calls made, Reached, Status, a row menu, and the copy "All roles can be callers" and "Inactive means inactive ... refused at the disposition write". Frame 2639 is the phone roster. There is NO add, invite, import or manage-user control; both header buttons were removed on purpose (UX-DR32). Do not re-add one because a screenshot from the older set had it.
SCOPE: Admin = program; Preacher = staff with assigned_preacher_id = self, plus self; Assistant = their preacher's assignees, plus self. Inactive callers are excluded from pickers and batch requests, never reactivated. Deactivation/reactivation is an Admin action only.
PROMOTION: assigning an eligible staff user creates the dialer_callers row with promoted_by = assigner. Never create public.users or auth.users; the core invite path owns that.
Performance columns come from campaign_progress (Story 1.9), not a client-side count and not a second query shape.
Verify: pnpm test:static; pnpm test:e2e campaign-callers. Do NOT re-run smoke for role access.

## Prior builds

### 1-6-caller-roster-api.md

```yaml
title: 'Caller roster API routes'
type: 'feature'
created: '2026-10-27'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/design-coverage.md'
  - '{project-root}/docs/architecture/testing.md'
```

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

##### Intent

**Problem:** `lib/dialer/callers.ts` can list the AD-3-scoped roster and switch a caller's `is_active`, but nothing in the app reaches it. Without HTTP routes the Callers screen would import a `server-only` module into a client graph and re-invent the AD-2 split — Admin, Preacher and Assistant may read, only an Admin may deactivate — along with the roster scope and the "deactivated, never deleted" rule. The AD-8 denial sweep also has no row for the roster population, so the routes it will ship could exist without a boundary test.

**Approach:** Two route files under `/api/dialer/admin/callers` as thin delegates over the service: `GET` on the collection answers `200 { callers }` through `listRoster`; `PATCH` on `[callerId]` answers `200 { caller }` through `setCallerActive`. Every handler is `force-dynamic`, resolves `getStaffContext()` before anything else, reads the body through the shared `readJsonBody` (`400 invalid_body`, never a 500), and funnels every throw through `dialerErrorResponse`. No `DELETE` is exported: a caller is deactivated, never removed. The sweep gains two `kind: "admin"` rows whose owner cases pin a refusal, plus four payload-contract tests.

##### Boundaries & Constraints

**Always:**
- Every handler declares `export const dynamic = "force-dynamic"`, calls `await getStaffContext()` first, and returns `dialerErrorResponse(error)` from its catch.
- The gates are the service's own: `listRoster` opens with `requireCampaignAdmin` (AD-2) and `setCallerActive` opens with `requireRole(staff, ["Admin"])`, then checks the id shape, then the boolean. The routes add no role logic, no scope filter and no `isActive` validation.
- `GET` the collection answers `200 { callers }`; `PATCH` one caller answers `200 { caller }`.
- Next 16's dynamic `params` is a Promise: `const { callerId } = await context.params`.
- A body that is not a JSON object is `400 invalid_body` through `_lib/request-body.ts`, not a route-local parse.
- Every route file has a sweep row whose `route:` is exactly the guardrail's directory-derived path, brackets included. `[callerId]` carries a `PATCH` row whose `url` is a concrete id.
- Every existing sweep row stays, and `sweepRoute` stays one helper with two shapes (`kind: "caller"` / `kind: "admin"`).

**Never:**
- No create, invite, import, promote or manage-user route. Promotion is Story 1.8's assignment write; a roster route that writes a profile would be the invite flow AD-2 and UX-DR32 removed.
- No `DELETE` handler. Deactivation is the `is_active` switch, history stays, and no route removes a caller profile, a staff user or an auth user.
- No `/api/dialer/caller/**` route in this story.
- The sweep never creates or toggles a caller profile. Both owner rows pin a refusal, so no shared fixture state changes between runs.
- Do not edit `lib/**`, `components/**`, `apps/folk/app/campaigns/**`, `public/sw.js`, the proxies, the migrations or `package.json`.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| List as an Admin | Admin session, seeded program | `200 { callers: [...] }`, one row per in-scope staff user and profile | — |
| List as a Preacher | Preacher session | `200`, roster scoped to their assignees plus themselves | — |
| List as an Assistant | Assistant session with `assigned_preacher_id` | `200`, the preacher's assignees plus the Assistant | — |
| List as an Assistant without a preacher | `assigned_preacher_id` absent | No roster read | `403 campaign_scope_missing` |
| List as a Volunteer | Volunteer session | No read issued | `403 forbidden`, JSON body |
| List with no session | No cookie | No staff context resolved | `401 unauthenticated` |
| List, unsupported stored role | `users.role` outside `StaffRole` | No partial roster | `500 unsupported_role` |
| List, staff read fails | PostgREST error | No partial roster | `500 caller_roster_read_failed` / `dialer_roster_read_failed` |
| List, a read truncates | Full final page at the page budget | No short roster | `500 caller_roster_truncated` / `dialer_roster_truncated` |
| Deactivate | Admin, real caller id, `{ isActive: false }` | `200 { caller }` with `isActive: false` | — |
| Reactivate | Admin, real caller id, `{ isActive: true }` | `200 { caller }` with `isActive: true` | — |
| Deactivate as a Preacher | Any caller id | No read or write | `403 forbidden` |
| Deactivate as an Assistant | Any caller id | No read or write | `403 forbidden` |
| Deactivate as a Volunteer | Any caller id | No read or write | `403 forbidden` |
| Malformed caller id | `"abc"` | No read or write | `404 caller_not_found` |
| Absent or foreign caller id | Valid UUID with no row in `staff.programId` | No write | `404 caller_not_found` |
| Non-boolean flag | `"false"`, `null`, `1` | No write; checked before the lookup | `400 invalid_is_active` |
| Malformed JSON | `{not json`, `[]`, `null` | No service call | `400 invalid_body` |
| Absent id plus non-boolean flag | Both faults at once | The flag is the answer | `400 invalid_is_active` |
| Any route with no session | No cookie, any body or id | Nothing read | `401` regardless of body |
| `DELETE` any caller | Valid UUID | No handler exists | `405` from Next's method dispatch |
| Update rejected | Permission, constraint or transport error | No DTO returned | `500 caller_write_failed` |

##### Human Decisions

1. **Two route files, and no `DELETE`.** Deactivation is the switch; the "never removed" rule is structural — a method the file does not export — rather than a conditional the handler could lose. The sweep asserts Next's `405` so the absence is a documented contract, not a gap.
2. **The sweep's owner rows pin refusals, not a write.** A successful `PATCH` needs a real `dialer_callers` row, and every row in the shared seed belongs to another spec's fixture set: toggling one would change another spec's input and leave the flag flipped if a run aborted. The `404` row proves the Admin gate admitted the actor and that the missing row is reported as `caller_not_found`, which is the whole of this layer's refusal contract. The `200 { caller }` arm is left to the UI layer's `campaign-callers` spec, which can own a disposable caller.
3. **A Preacher read and a Preacher refusal are asserted explicitly.** The Volunteer `403` row cannot prove AD-2's split — it would also pass if the roster read were Admin-only. Only a Preacher that reads `200` and is then refused the status switch with `403 forbidden` shows the read and the write have different gates.
4. **The non-boolean row uses an absent caller id on purpose.** `setCallerActive` validates the flag before it reads a row, so a `400` proves the flag check ran rather than the row's absence. A pre-existing caller would make the same assertion prove less.
5. **`body.isActive` is forwarded unchecked.** The route casts the parsed field and lets `setCallerActive` own `invalid_is_active`; a route-local type check would be a second copy of a service rule, the same division the campaign routes use.
6. **No fixture campaign, and no new fixture.** The roster read has no parent row, and the status row is deliberately absent, so this route family adds nothing to `beforeAll`/`afterAll` and leaves the seeded database untouched.
7. **The roster's row order is not asserted here.** It is `listRoster`'s contract (active by display name, staff without a profile, then deactivated) and binds to a seed other specs change. This layer asserts the envelope and the gate; the UI layer asserts the rendered order.

</frozen-after-approval>

##### Code Map

- `apps/folk/app/api/dialer/admin/callers/route.ts` — `GET` list through `listRoster`.
- `apps/folk/app/api/dialer/admin/callers/[callerId]/route.ts` — `PATCH` status through `setCallerActive`.
- `apps/folk/app/api/dialer/_lib/request-body.ts` — the JSON-object body reader, reused unchanged.
- `e2e/specs/dialer-route-sweep.spec.ts` — two new admin rows, `ABSENT_CALLER_ID`, and four payload-contract tests.
- `scripts/verify-dialer-route-coverage.mjs` — read-only here; it needed no change (`All 9 route(s) covered`).
- `lib/dialer/callers.ts` — `listRoster`, `setCallerActive`, the DTOs and every named error (read-only here).
- `lib/dialer/scope.ts` — `requireCampaignAdmin`, `campaignScope`, `dialerErrorResponse` (read-only here).
- `lib/authz.ts` — `getStaffContext`, `AuthzError`, `authzErrorResponse` (read-only here).

##### Tasks & Acceptance

**Execution:**
- [x] `.../admin/callers/route.ts` — `GET` roster.
- [x] `.../admin/callers/[callerId]/route.ts` — `PATCH` status, no `DELETE`.
- [x] `e2e/specs/dialer-route-sweep.spec.ts` — two rows, `ABSENT_CALLER_ID`, four payload contracts.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-6-caller-roster-api.md` — this record.

**Acceptance Criteria:**
- Given an Admin, when they `GET /api/dialer/admin/callers`, then the answer is `200 { callers }`.
- Given a Preacher or Assistant, when they list the roster, then the answer is `200` for their scope; when they `PATCH` a caller, then the answer is `403 forbidden` with a JSON `code`.
- Given a Volunteer, when they call either route, then the answer is `403` before any read or write.
- Given no session, when either route is called, then the answer is `401` regardless of body or id.
- Given a body that is not a JSON object, then the answer is `400 invalid_body`.
- Given a non-boolean `isActive`, then the answer is `400 invalid_is_active` before the caller is looked up.
- Given an absent or malformed caller id with a valid boolean, then the answer is `404 caller_not_found` and nothing is written.
- Given `DELETE /api/dialer/admin/callers/[callerId]`, then the answer is `405`: there is no removal path.
- Given `pnpm test:e2e dialer-route`, then 55 tests run (4 role setups + 51 spec tests) and all pass.

##### Implementation Notes

###### Route table

| Method | Path | Gate | Success | Refusals |
|---|---|---|---|---|
| `GET` | `/api/dialer/admin/callers` | `getStaffContext()` → `requireCampaignAdmin` inside `listRoster`, then `campaignScope` | `200 { callers }` | `401 unauthenticated`; `403 forbidden`; `403 campaign_scope_missing`; `500 unsupported_role` / `caller_roster_read_failed` / `caller_read_failed` / `caller_roster_truncated` / `dialer_roster_read_failed` / `dialer_roster_truncated` |
| `PATCH` | `/api/dialer/admin/callers/[callerId]` | `getStaffContext()` → `requireRole(staff, ["Admin"])` inside `setCallerActive`, then the UUID shape, then the boolean | `200 { caller }` | `401 unauthenticated`; `400 invalid_body`; `400 invalid_is_active`; `403 forbidden`; `404 caller_not_found`; `500 caller_write_failed` |

There is no `DELETE` handler and no `/api/dialer/caller/**` route in this story.

**Order inside `PATCH`:** role → id shape → boolean → update. A Preacher or Volunteer sending a valid body gets `403 forbidden` even with a malformed id, and a caller with an invalid flag is `400` even when the id is absent. The one ordering the route controls is that the body is parsed before the service gate runs, so a malformed body from a non-Admin is `400 invalid_body`; that is the same order the campaign routes use and the reason the sweep's non-owner rows send a well-formed body.

**`dialerErrorResponse`, not a bare `Response.json`.** `caller_not_found` is a normal `AuthzError`, so the admin surface keeps its JSON `{ error, code }` body — AD-7's body-less 404 belongs only to `CallerAssignmentNotFoundError` on the caller path, which these routes do not reach.

###### Sweep rows

| Method | `route:` (guardrail) | `url:` (request) | Body | Owner statuses | Why that status |
|---|---|---|---|---|---|
| `GET` | `/api/dialer/admin/callers` | same | — | `[200]` | the roster read for the seeded program |
| `PATCH` | `/api/dialer/admin/callers/[callerId]` | `/api/dialer/admin/callers/00000000-0000-4000-8000-000000000002` | `{ isActive: false }` | `[404]` | `caller_not_found`: the Admin gate passed and the row is deliberately absent, so nothing is toggled |

The absent id is valid in shape and absent by construction — `dialer_callers.id` is generated with `gen_random_uuid()`, so neither the seed nor a prior run can hold it.

###### Payload contracts beside the rows

| Test | Asserts |
|---|---|
| `Caller roster list envelope › is `{ callers }` for a roster read` | the list answers a `callers` array, never a bare array or a different key |
| `Caller status: a flag that is not a boolean › is a 400 invalid_is_active` | `"false"` is refused by the service, before the caller lookup |
| `Caller roster: a Preacher reads it but cannot switch is_active › lists their scoped roster` | a Preacher's read is `200` (AD-2's read half) |
| `… › is refused a deactivation with 403 forbidden` | the same Preacher is `403 forbidden` on the switch (AD-2's write half) |
| `Caller status: a caller is deactivated, never removed › has no DELETE handler` | `405`; there is no removal path |

###### What this layer does not prove

- **`PATCH 200 { caller }` is unproven by the gate.** Both owner rows pin a refusal; a successful write needs a real `dialer_callers` row and none exists that this layer may own. Toggling a seeded caller would change another spec's input and could leave the flag flipped after an aborted run. The UI layer's `campaign-callers` spec is the natural owner, because it can create or take over a caller profile and restore it.
- **Roster row membership and order are not asserted.** The gate proves the envelope and that the Preacher/Assistant gate admits them; it does not prove that an Admin sees the program, a Preacher sees exactly their assignees, or that a deactivated caller sorts last. Those are `listRoster`'s contract (Story 1.6's server layer), and asserting them here would bind the sweep to a seed other specs mutate.
- **Promotion has no route in this story.** The intent's "assigning an eligible staff user creates the `dialer_callers` row with `promoted_by`" is Story 1.8's assignment write calling `promoteCaller`/`promoteCallers`; a roster route that promotes would be the invite flow AD-2 forbids. Until 1.8 lands, the promotion half of the intent has no HTTP surface.
- **No performance columns.** Contact / Campaigns / Calls made / Reached need `campaign_progress` (Story 1.9). The DTO carries no count and the route computes none.
- **No `/api/dialer/caller/**` route**, so the caller boundary and the inactive-caller refusal are not exercised by this layer's rows.
- **`pnpm test:e2e campaign-callers` matches no tests.** The story's test-scope line names a spec the UI layer has not written; the packet's own filter is `dialer-route`, which is what this layer ran.
- **`pnpm test:e2e:determinism` was not run.** The repository defers it to Story 4.2; this file creates and removes one campaign per run and never writes a caller row.

##### Spec Change Log

##### Review Triage Log

##### Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e dialer-route` (the packet's VERIFICATION command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — `[verify-dialer-route-coverage] All 9 route(s) covered by denial sweep.` and `Monorepo guardrails passed.`, with the same four pre-existing type-import warnings (`lib/auth-context.tsx`, `components/auth-hash-callback.tsx`, `components/invite-user-form.tsx`, `components/staff-auth-shell.tsx`).
  - `pnpm typecheck:workspace` — all six workspace projects `Done`, `apps/folk` included.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen warnings are pre-existing and in files this layer did not touch.
- `pnpm test:e2e dialer-route` — **PASS**, exit 0. `55 passed (29.4s)` — the four role setup projects plus fifty-one spec tests.

**Spec tests added:**
- `Denial sweep: GET /api/dialer/admin/callers — {unauthenticated, non-owner (volunteer), owner (admin)}`
- `Denial sweep: PATCH /api/dialer/admin/callers/[callerId] — {unauthenticated, non-owner (volunteer), owner (admin)}`
- `Caller roster list envelope › is `{ callers }` for a roster read`
- `Caller status: a flag that is not a boolean › is a 400 invalid_is_active, mapped from the service`
- `Caller status: a caller is deactivated, never removed › has no DELETE handler`
- `Caller roster: a Preacher reads it but cannot switch is_active › lists their scoped roster`
- `Caller roster: a Preacher reads it but cannot switch is_active › is refused a deactivation with 403 forbidden`

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `dialer-route`, and the full suite belongs to the join layer.
- `pnpm test:e2e campaign-callers` was not run: it selects no tests (see above).

**Post-run state:** the seeded database is unchanged — no caller profile was created or toggled, and the fixture campaign is the existing sweep's own row, created and removed per run.

**Scope note:** this story record sits at
`_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-6-caller-roster-api.md`, which the api layer's
entry in `.hedgehog/core.yaml` does not list (the schema and server layers both do). `hedgehog
verify` needs the path granted before it runs:

```bash
hedgehog override add STORY-1-6-CALLER-ROSTER-API \
  --scope '_bmad-output/initiative-folk-hkmc/tickets/**' \
  --reason 'api layer records its story beside the code, as every prior layer did'
```

The packet's FIRST ARRIVAL block says `apps/folk/app/api/dialer`, `e2e/auth` and `e2e/fixtures`
do not exist yet; all three were already present (campaign routes, role setups and fixtures), so
no package shell was created and nothing outside the packet's ALLOWED SCOPE was written.

### 1-6-caller-roster-server.md

```yaml
title: 'Caller roster service layer'
type: 'feature'
created: '2026-10-26'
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

**Problem:** `dialer_callers` exists and `campaignScope` already computes the AD-3 assignable set, but nothing in the server layer can list the roster, switch a caller's `is_active`, or promote an eligible staff user on first assignment. Without that service, the Callers screen and Story 1.8's assignment write would each re-implement the Admin/Preacher/Assistant scope, the row-retention rule that keeps a deactivated caller's history visible, and the never-reactivate rule that makes an inactive caller a refusal rather than a silent upsert. The screen also has no add, invite or import control (UX-DR32), so there is no creation path other than promotion.

**Approach:** Add one server-only module, `lib/dialer/callers.ts`, with four operations: list the scoped roster, set one caller profile's active flag (Admin only), promote one eligible staff user, and promote a batch. The roster reuses `campaignScope` for the active staff half and reads the `dialer_callers` profiles separately to add back the deactivated callers that the assignable set deliberately excludes. Promotion classifies every requested user before the first write: an inactive profile is `409 caller_inactive`, an id outside the assignable set is `403 caller_not_assignable`, an active profile is returned unchanged, and an absent profile is inserted with `promoted_by = staff.userId`. No `public.users` or `auth.users` row is created, no role is changed, and the batch has no partial success.

##### Boundaries & Constraints

**Always:**
- `listRoster`, `promoteCaller` and `promoteCallers` open with `requireCampaignAdmin(staff)`; `setCallerActive` opens with `requireRole(staff, ["Admin"])`. A Volunteer is refused before any read in every operation, and a Preacher or Assistant is refused by `setCallerActive` even though they may read the roster.
- The roster scope comes from `campaignScope(staff)`: Admin = the program, Preacher = `{ kind: "preacher", userId: staff.userId }`, Assistant = `{ kind: "preacher", userId: staff.assignedPreacherUserId }`. A Preacher or Assistant with no scope id keeps `campaignScope`'s `403 campaign_scope_missing` and is never widened to the program.
- The active staff half of the roster is `campaignScope(staff).assignableCallers`. The `dialer_callers` read then adds the profiles of everyone in the same scope, so a profile with `is_active = false` stays on the roster even though the assignable set excluded it. Deduplication is by `user_id`; a profile never produces a second row.
- Every read and write filters `program_id`; every profile read is by the user ids already established as in-scope. List reads page through `lib/supabase/paging.ts` (AD-16) and throw rather than return a short list.
- Roster order is deterministic: active callers first by `displayName` (falling back to the staff name), then staff without a profile by `name`, then deactivated callers by `displayName` (falling back to the staff name). Every group breaks ties on `name`, then `userId`.
- Each row is `userId, name, email, role, callerId?, displayName?, isActive, promotedAt?, deactivated`. `isActive` is true only when a profile exists **and** `is_active` is true; `deactivated` is true only when a profile exists with `is_active = false`; a staff user with no profile is neither.
- `setCallerActive` checks the UUID shape, maps a malformed id to `404 caller_not_found`, validates that `isActive` is a boolean, updates only `(id, program_id)`, returns the updated `CallerProfile`, and never touches another program's row. Malformed, missing and foreign ids are indistinguishable.
- `promoteCaller` / `promoteCallers` validate every id before writing. An inactive profile is `409 caller_inactive` and is never reactivated. An id outside the assignable set is `403 caller_not_assignable`. An active profile is returned unchanged (idempotent). An absent profile is inserted with `display_name` = the staff user's name (falling back to email), `promoted_by = staff.userId`, `promoted_at = now()` and `is_active = true`.
- `promoteCallers` deduplicates by user id, classifies the whole batch first, then writes all new profiles in one multi-row insert. It returns `{ promoted, existing }`, refusing the whole batch rather than reporting a partial success. A `23505` unique violation is re-read as an idempotent result only when every target is now an active profile; otherwise it is `500 caller_write_failed`.
- The module is `import "server-only"`, uses double quotes, `@/*` alias imports, the service-role client, `Database` row aliases and camelCase DTOs.

**Never:**
- Do not invent the Caller / Contact / Campaigns / Calls made / Reached columns. `campaign_progress` is created by Story 1.9; this layer returns roster facts only, and the UI shows no count columns yet. No client-side count and no second query shape is allowed.
- Do not add an invite, add, import, manage-user or reactivate-on-promotion path. The Import roster and Invite caller controls were removed deliberately (UX-DR32), and an inactive profile is never brought back by assignment.
- Do not create or update a `public.users` or `auth.users` row, and do not change a user's role. Promotion writes only `dialer_callers`.
- Do not add an `/api` route, page, component, migration, e2e spec, package manifest or Playwright config.
- Do not hard-delete a caller profile. Deactivation is the `is_active` switch; history stays.
- Do not return a `403` for an inactive profile on the promotion path or widen the roster scope to make an empty state look populated.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Roster, Admin, active staff only | Program with active staff, no caller profiles | One row per active staff user, any role; `isActive = false`, `deactivated = false` | — |
| Roster, Admin, active caller | Staff user with an active profile | Caller row first by `displayName`, `callerId`, `isActive = true` | — |
| Roster, Admin, deactivated caller | Staff user with a profile whose `is_active = false` | Row retained last, `callerId` set, `isActive = false`, `deactivated = true` | — |
| Roster, Admin, inactive staff with a profile | `users.status` not `Active`, profile exists | Row retained (history); active profile state is reported as stored | — |
| Roster, Admin, inactive staff without a profile | `users.status` not `Active`, no profile | Row omitted | — |
| Roster, Preacher | Preacher's assignees plus the Preacher | Assignees and the Preacher; another preacher's staff absent | — |
| Roster, Preacher, inactive assignee with a profile | Assignee `status` not `Active`, profile exists | Row retained last as deactivated or active per the profile | — |
| Roster, Preacher, inactive assignee without a profile | Assignee `status` not `Active`, no profile | Row omitted | — |
| Roster, Assistant | `assigned_preacher_id` set | The preacher's assignees plus the Assistant themselves; the preacher is not added unless assigned to themselves | — |
| Roster, Assistant without a preacher | `assigned_preacher_id` absent | No roster read | `403 campaign_scope_missing` |
| Roster, Volunteer | Any staff role without admin access | No read | `403 forbidden` |
| Roster, unsupported stored role | `users.role` outside `StaffRole` | No partial roster | `500 unsupported_role` |
| Roster, staff read fails | PostgREST error | No partial roster | `500 caller_roster_read_failed` |
| Roster, profile read fails | PostgREST error | No partial roster | `500 caller_read_failed` |
| Roster, a read truncates | Full final page at the page budget | No short roster | `500 caller_roster_truncated` |
| Roster, `campaignScope` read fails | Its own staff or profile read fails | No roster | `500 dialer_roster_read_failed` / `500 dialer_roster_truncated` |
| Roster, two people share a display name | Equal sort names | Stable order | `userId` tie-break |
| Roster only, no performance asked | A caller with history | No Contact / Campaigns / Calls made / Reached field is returned | — |
| Set active, Admin deactivates | Valid caller id in the program, `false` | Updated `CallerProfile`, `isActive = false` | — |
| Set active, Admin reactivates | Valid caller id in the program, `true` | Updated `CallerProfile`, `isActive = true` | — |
| Set active, Preacher or Assistant | Any caller id | No read or write | `403 forbidden` |
| Set active, Volunteer | Any caller id | No read or write | `403 forbidden` |
| Set active, malformed id | `"abc"` | No read or write | `404 caller_not_found` |
| Set active, missing or foreign id | Valid UUID, no row in `staff.programId` | No write | `404 caller_not_found` |
| Set active, non-boolean flag | `"true"`, `null`, `1` | No write | `400 invalid_is_active` |
| Set active, update rejected | Any update error | No DTO returned | `500 caller_write_failed` |
| Set active, row vanishes | Update matches no row | No DTO returned | `404 caller_not_found` |
| Set active, same value twice | `true` on an already-active row | Row returned; no second row | — |
| Promote one, absent profile | Eligible user in the assignable set, no profile | One insert with `promoted_by`, `promoted_at`, `is_active = true`, `display_name` from the user | — |
| Promote one, active profile | Eligible user, profile `is_active = true` | The existing `CallerProfile`, unchanged | — |
| Promote one, inactive profile | Eligible user, profile `is_active = false` | No write, no reactivation; message names the caller when they are in the requester's roster scope | `409 caller_inactive` |
| Promote one, out of the assignable set | In-scope staff user not assignable | No write; message names the user when in roster scope, otherwise the id | `403 caller_not_assignable` |
| Promote one, inactive staff, no profile | `users.status` not `Active` | No write | `403 caller_not_assignable` |
| Promote one, malformed id | `"abc"` | No profile read | `403 caller_not_assignable` |
| Promote one, Volunteer | Any id | No read or write | `403 forbidden` |
| Promote one, Assistant without a preacher | Any id | No write | `403 campaign_scope_missing` |
| Promote one, self | Preacher or Assistant promoting themselves | Eligible; insert or existing profile | — |
| Promote batch, all new | Several eligible users, no profiles | One multi-row insert; every row gets `promoted_by`; `{ promoted: [...], existing: [] }` | — |
| Promote batch, mixed | One new user, one active profile | `{ promoted: [new], existing: [active] }`; two DTOs, no duplicate | — |
| Promote batch, duplicate ids | The same id twice | One profile and one DTO | — |
| Promote batch, one inactive | One inactive profile among eligible users | No insert for any id; the inactive caller is named | `409 caller_inactive` |
| Promote batch, one out of scope | One id outside the assignable set | No insert for any id; in-scope offenders are named, out-of-scope ids are not | `403 caller_not_assignable` |
| Promote batch, mixed refusals | One inactive and one out-of-scope | No insert for any id; message names both groups | `403 caller_not_assignable` |
| Promote batch, non-list input | `"a,b"`, `{}` | No read or write | `400 invalid_user_ids` |
| Promote batch, empty list | `[]` | `{ promoted: [], existing: [] }` after the role and scope gates | — |
| Promote batch, concurrent duplicate | Insert returns `23505`, every target now active | All targets returned as `existing`; no duplicate row | — |
| Promote batch, concurrent duplicate with a gap | `23505`, not every target active | No row from this call; no partial success | `500 caller_write_failed` |
| Promote batch, insert returns short | Insert succeeds but a target row is absent | No partial result | `500 caller_write_failed` |
| Promote batch, any other insert error | Permission, constraint or transport error | No row from this call | `500 caller_write_failed` |

##### Human Decisions

1. **The roster is the assignable set plus the deactivated rows the set excludes.** `campaignScope` returns only active staff without a deactivated profile, which is exactly right for a picker and exactly wrong for a history screen. `listRoster` therefore takes its active staff from `assignableCallers` and then reads the `dialer_callers` profiles for the same scope, adding back only users the set omitted. Re-deriving the active set from `users` would let the roster and the picker drift.
2. **The inactive-profile refusal comes before set membership in promotion.** An inactive profile is, by definition, absent from `assignableCallers`; checking membership first would make `409 caller_inactive` unreachable and report the wrong refusal. The state check is scoped first, so an out-of-scope inactive profile is still `403 caller_not_assignable` by id, not a named `409` that would disclose another preacher's staff.
3. **A mixed batch is `403`, not `409`.** If any id is outside the assignable set, authorization has failed for the whole batch and `caller_not_assignable` wins; only an all-inactive batch is `409 caller_inactive`. Both messages name every offender, but an out-of-scope user is named by id only.
4. **Deactivation is `requireRole(staff, ["Admin"])`, not `requireCampaignAdmin`.** A Preacher or Assistant may read the scoped roster; only an Admin may switch `is_active` off or on. Reactivation is an explicit Admin action here and only here.
5. **No performance columns in this layer.** The design's Contact / Campaigns / Calls made / Reached columns need `campaign_progress`, which Story 1.9 creates. This layer returns roster facts only; the UI layer must not render those columns yet, and must not compute them from client-side call or assignment reads.
6. **`isActive` and `deactivated` describe the caller profile, not the staff account.** A staff user with no profile is neither active nor deactivated; a staff user with an active profile is reported active even if their `users.status` later changes, because the dialer's own switch is the only status this screen owns. Sign-in is still refused for a non-Active staff account by `lib/authz.ts`.
7. **`promoteCaller` delegates to `promoteCallers`.** Single and batch cannot disagree about the inactive, idempotent and insert paths. Duplicate ids collapse to the first occurrence, so a batch never creates two profiles for one user.
8. **A non-list `userIds` is `400 invalid_user_ids`.** The API layer owns body parsing; this layer still refuses the wrong shape rather than iterating it.
9. **A concurrent duplicate insert is idempotent only when it is complete.** On `23505`, the service re-reads every target; if all are now active profiles, they are returned as `existing`. If any is missing or inactive, the answer stays `500 caller_write_failed` and this call has written nothing.
10. **Promotion never writes a user row and never changes a role.** `public.users` and `auth.users` are the core app's staff invite path; a `users` row without a matching `auth.users` row cannot sign in, so this layer only attaches the calling profile.

</frozen-after-approval>

##### Code Map

- `lib/dialer/callers.ts` — `listRoster`, `setCallerActive`, `promoteCaller`, `promoteCallers`, the roster/profile DTOs, the scope-aware reads, the deterministic roster order and the batch refusal planner.
- `lib/dialer/scope.ts` — `campaignScope`, `requireCampaignAdmin` and the `AssignableCaller` DTO, reused as the scope and active-staff source (read-only here).
- `lib/supabase/paging.ts` — `collectPagedRows`, AD-16's shared pager, used by every list and by-id read (read-only here).
- `lib/supabase/admin.ts` — `createSupabaseAdminClient`, the service-role client (read-only here).
- `lib/supabase/types.ts` — the generated `users` and `dialer_callers` row aliases (read-only here).
- `lib/authz.ts` — `AuthzError`, `requireRole`, `StaffContext` and `StaffRole` (read-only here).
- `supabase/migrations/20261025000000_create_dialer_tables.sql` — `dialer_callers` columns, the `(program_id, user_id)` unique key and the `ON DELETE RESTRICT` user reference this layer writes against (read-only here).
- `_bmad-output/E-Assets/page-designs/campaign/document.json` — node 645, the desktop Callers frame; the two header buttons are deliberately not modelled (read-only here).
- `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-6-caller-roster-server.md` — this record.

##### Tasks & Acceptance

**Execution:**
- [x] `lib/dialer/callers.ts` — `listRoster` with the AD-3 scope, the profile-retention read, the dedupe and the deterministic sort.
- [x] `lib/dialer/callers.ts` — `setCallerActive` with the Admin-only gate, the UUID and boolean checks, and the program-filtered update.
- [x] `lib/dialer/callers.ts` — `promoteCaller` and `promoteCallers` with the inactive-profile refusal, the assignable-set refusal, the idempotent existing path, the single multi-row insert and the `{ promoted, existing }` result.
- [x] `lib/dialer/callers.ts` — the exported `CallerRosterEntry`, `CallerProfile` and `PromoteCallersResult` DTOs.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-6-caller-roster-server.md` — this record.

**Acceptance Criteria:**
- Given an Admin, when they list the roster, then every active staff user in the program appears, every existing caller profile in the program appears, and a deactivated caller is retained last with `isActive = false` and `deactivated = true`.
- Given a Preacher, when they list the roster, then their assignees and themselves appear and another preacher's staff do not; the same holds for an Assistant against their preacher's assignees and themselves, and an Assistant without a preacher is `403 campaign_scope_missing`.
- Given a Volunteer, when any operation runs, then `403 forbidden` is returned before a read or write.
- Given an Admin, when they deactivate or reactivate a caller, then the profile's `is_active` changes and the updated DTO is returned; a Preacher or Assistant gets `403 forbidden`.
- Given an eligible staff user with no profile, when they are promoted, then a `dialer_callers` row is created with `promoted_by = staff.userId`, `promoted_at` set and `is_active = true`, and no `public.users` or `auth.users` row is written.
- Given an existing active profile, when the same user is promoted again, then the profile is returned unchanged.
- Given an inactive profile, when the user is promoted singly or in a batch, then `409 caller_inactive` names the caller and nothing is reactivated or inserted.
- Given a batch with any id outside the assignable set, when promotion runs, then `403 caller_not_assignable` names every offender and no profile is written.
- Given a roster caller with call history, when the roster is listed, then no performance count is returned from this layer; those columns wait for Story 1.9's `campaign_progress`.

##### Implementation Notes

###### Exported surface

| Export | Signature |
|---|---|
| `CallerRosterEntry` | `{ userId; name; email; role; callerId?; displayName?; isActive; promotedAt?; deactivated }` |
| `CallerProfile` | `{ id; userId; displayName; isActive; promotedBy; promotedAt; createdAt; updatedAt }` |
| `PromoteCallersResult` | `{ promoted: CallerProfile[]; existing: CallerProfile[] }` |
| `listRoster` | `(staff: StaffContext) => Promise<CallerRosterEntry[]>` |
| `setCallerActive` | `(staff: StaffContext, callerId: string, isActive: boolean) => Promise<CallerProfile>` |
| `promoteCaller` | `(staff: StaffContext, userId: string) => Promise<CallerProfile>` |
| `promoteCallers` | `(staff: StaffContext, userIds: string[]) => Promise<PromoteCallersResult>` |

###### Roster scope matrix

| Viewer | Rows listed | May set `is_active` |
|---|---|---|
| Admin | Every active staff user in the program, plus every `dialer_callers` profile in the program whose user is not already listed (including users no longer `Active`) | Yes |
| Preacher | Active staff with `assigned_preacher_id = staff.userId`, plus the Preacher, plus the profiles of that scope (including inactive users) | No — `403 forbidden` |
| Assistant | Active staff with `assigned_preacher_id = staff.assignedPreacherUserId`, plus the Assistant, plus the profiles of that scope (including inactive users) | No — `403 forbidden` |
| Volunteer | None | No — `403 forbidden` |

The active staff half is `campaignScope(...).assignableCallers`; the profile half is the `dialer_callers` read. A `dialer_callers` profile with `is_active = false` is on the roster but not in the assignable set, which is what keeps history visible without making the caller assignable again.

###### Ordering

`rosterRank` is 0 for a profile with `is_active = true`, 1 for a staff user with no profile, and 2 for a profile with `is_active = false`. Within a rank the sort key is `displayName` (falling back to `name`) for a profile holder and `name` for a non-caller, then `name`, then `userId`. The last two comparisons make the order stable when two people share a display name.

###### Promotion decision table

| Target state | Classified as | Result |
|---|---|---|
| Inactive profile in the requester's roster scope | inactive | `409 caller_inactive`, named by `displayName` |
| Inactive profile outside the roster scope | not assignable | `403 caller_not_assignable`, named by id only |
| Not in `assignableCallers`, in roster scope | not assignable | `403 caller_not_assignable`, named by staff name |
| Not in `assignableCallers`, out of scope or unknown | not assignable | `403 caller_not_assignable`, named by id only |
| In `assignableCallers`, active profile | existing | Returned unchanged, no write |
| In `assignableCallers`, no profile | target | Inserted with `promoted_by`, `promoted_at`, `is_active = true` |

A batch runs the whole table for every id before writing. If any row is not assignable the batch is `403` (even when an inactive row is also present); if every offender is inactive the batch is `409`. `{ promoted, existing }` preserves the first-occurrence order of `userIds`.

###### Error codes

| Code | HTTP | Raised by | Trigger |
|---|---|---|---|
| `forbidden` | 403 | all four | Volunteer, or a Preacher/Assistant calling `setCallerActive` |
| `campaign_scope_missing` | 403 | list, promote | `campaignScope` refuses a Preacher/Assistant with no scope id |
| `caller_not_found` | 404 | set active | malformed id, no row in this program, or the row vanished before the update |
| `invalid_is_active` | 400 | set active | `isActive` is not a boolean |
| `invalid_user_ids` | 400 | promote batch | `userIds` is not a list |
| `caller_not_assignable` | 403 | promote | an id outside `assignableCallers`, including malformed ids |
| `caller_inactive` | 409 | promote | an existing profile with `is_active = false` |
| `unsupported_role` | 500 | list, promote | a stored `users.role` outside `StaffRole` (directly in the roster, or via `campaignScope`) |
| `caller_roster_read_failed` | 500 | list, promote | a `users` or scope-roster read failed |
| `caller_read_failed` | 500 | list, promote | a `dialer_callers` read failed |
| `caller_roster_truncated` | 500 | list, promote | a roster read hit the page budget |
| `caller_write_failed` | 500 | set active, promote | an update or insert failed, returned short, or lost the concurrent-duplicate race |
| `dialer_roster_read_failed` / `dialer_roster_truncated` | 500 | list, promote | inherited from `campaignScope`'s own assignable-set read |

###### The roster and the assignable set are not the same list

The picker and the roster answer different questions. The picker asks "who may receive work now?" and must exclude a deactivated caller; the roster asks "who has been a caller, and what is their state?" and must keep that person visible. `listRoster` therefore reads the scope twice: once through `campaignScope` for the active staff half, once through `dialer_callers` for the profile half. Both reads are `program_id`-bounded and the profile read is by user id, so an Admin cannot see another program's caller and a Preacher/Assistant cannot see another preacher's assignee.

###### The performance columns are deferred, not stubbed

The desktop frame shows Caller / Contact / Campaigns / Calls made / Reached / Status, but the counts come from `campaign_progress(campaign_id, scope_preacher_id, program_scope)`, the one reporting computation Story 1.9 creates (AD-5). This layer has no campaign id argument, no progress function and no dict of arrays to join. Returning `0` or a locally counted number would be a second computation with a different denominator, which AD-5 exists to prevent. The DTO therefore carries no count field; the UI layer shows the Caller and Status columns until 1.9 lands, and the "3 active · 1 inactive · folk programme" subtitle is derived from `isActive` / `deactivated` on the returned rows.

###### The never-reactivate rule

`dialer_callers.is_active = false` is a terminal state for promotion. The assignable set excludes the user, and `planPromotion` checks the stored profile before it checks membership, so the refusal is `409 caller_inactive` rather than `403 caller_not_assignable`. The only path back to active is `setCallerActive(staff, callerId, true)` with an Admin session. Nothing in the dialer inserts, updates or upserts a profile on the caller's behalf, and no staff-user or role write is possible here.

###### What this layer does not prove

There is no unit runner in this repo, no `/api/dialer/**` caller route calls these functions yet, and no seeded caller profile is exercised by an automated check. `pnpm test:static` proves types, import boundaries and lint only. The runtime behaviour described above is unproven until the API layer's route sweep and the UI layer's `campaign-callers` spec reach it.

The story's `pnpm test:e2e campaign-callers` scope belongs to the UI layer; this layer has no route or page and ran no e2e command.

Two things this layer deliberately cannot account for:

- **Performance columns.** Contact / Campaigns / Calls made / Reached need `campaign_progress`, which Story 1.9 creates. The UI must not add a count column or compute one from call logs until that function exists.
- **The assignment write's transaction.** Story 1.8 owns the pre-check and the transactional batch that calls `promoteCallers`. This layer re-checks the assignable set when it is called, but it cannot make the promotion and the assignment rows one transaction; Story 1.8 must call it inside its own write path and re-check after its conflict decision.

A smaller limitation is recorded as debt: the staff `status` is read during the `campaignScope` snapshot and is not re-read at insert time, so a user who becomes `Inactive` between those two moments can still receive a caller profile in this call. Story 1.8's write path should re-validate the set inside its transaction. A second small limit: `dialer_callers.user_id` has an `ON DELETE RESTRICT` FK to `users` but no composite same-program constraint, so an Admin roster would skip a profile whose user belongs to another program because the user read is program-filtered; no path in this app creates such a row.

##### Spec Change Log

##### Review Triage Log

##### Verification

**Commands run:**
- `pnpm test:static` — **PASS**, exit 0, at `8c2686e`.
  - `pnpm guardrails` — "Monorepo guardrails passed." with the four pre-existing type-import warnings in `lib/auth-context.tsx`, `components/auth-hash-callback.tsx`, `components/invite-user-form.tsx` and `components/staff-auth-shell.tsx`, and `[verify-dialer-route-coverage] All 7 route(s) covered by denial sweep.`
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — "✖ 16 problems (0 errors, 16 warnings)"; all sixteen warnings are pre-existing and in files this layer did not touch.
- `pnpm exec eslint lib/dialer/callers.ts` — no output, exit 0 (a targeted check before the full gate).

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- No e2e command was run. This layer has no route or page, and the story's `pnpm test:e2e campaign-callers` scope belongs to the UI layer.
- No runtime smoke test was possible: the module is `server-only`, has no route, and the repo has no unit runner. See "What this layer does not prove".

**Post-run state:** no database was contacted, so no caller profile, staff row or campaign row was created or changed.
