---
ticket: 4
status: done
type: feature
v6_key: "1-4-create-a-campaign-and-move-it-through-its-lifecycle"
v6_status: "done"
title: 'The campaign list, the create form and the lifecycle controls'
created: '2026-10-26'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/design-coverage.md'
  - '{project-root}/docs/architecture/testing.md'
---

**Traces:** R4, R5, R6, R8

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.3 shipped the Campaign shell with an unconditional empty state, and Story 1.4's service and routes could create and transition a campaign that no screen could reach. An admin could not see which campaigns exist, could not create one, and could not start, complete or cancel one. The frame that shows the list also shows four count columns and a survey step whose data and builder do not exist yet, so a literal build would have rendered zeros and dead controls as if they were facts.

**Approach:** `/campaigns` reads `listCampaigns` and branches between the existing empty state and a three-column table (`Campaign`, `End Date`, `Status`) whose rows link to a detail page. `/campaigns/new` is a server page behind `requireCampaignAdmin` holding one client form — hand-written state and `fetch` — with the design's three fields plus the gap duration and attempt cap the frame omits. `/campaigns/[campaignId]` is a server page behind the same gate that reads `getCampaign`, shows the campaign's settings, and mounts the only client lifecycle control: exactly the transitions AD-12 permits for the rendered status, each confirmed then POSTed, with a `409` shown in the server's own words and the rendered status left alone. An e2e spec establishes the empty state as a precondition, proves create, list and all four transitions, pins the count columns' absence, and deletes every row it creates.

## Boundaries & Constraints

**Always:**
- Every page is a server component. `requireCampaignAdmin(staff)` runs before any read on all three routes, and the server routes re-apply the same gate, so hiding a control is never the boundary.
- `/campaigns` keeps the existing title row ("Overview", "Campaigns · folk programme", "New campaign" → `/campaigns/new`) and the shared sub-nav, and keeps the existing "No campaigns yet" / "Create campaign" empty state when the program has no campaigns.
- With campaigns present, the table's columns are exactly **Campaign**, **End Date** and **Status**. The name cell links to `/campaigns/<id>`, the date is `campaign_date` formatted `14 Nov 2026` (UTC, so the picked day never shifts), and the status is a pill whose `DRAFT`, `ACTIVE`, `COMPLETED` and `CANCELLED` fills are visibly distinct.
- The footer names the row count the page actually listed ("1 campaign", "3 campaigns"). No draft/cancelled sub-counts are invented beyond what the listed rows contain.
- The create form captures **Campaign name**, **Description**, **Campaign end date**, **Time** (optional), **Gap duration** (presets 5/10/20/30/60 plus a numeric field, default 20) and **Max attempts** (1–10, default 3). It submits `{ name, description, campaignDate, campaignTime, gapDuration, maxAttempts }` to `POST /api/dialer/admin/campaigns`, disables the submit while in flight, keeps every entered value on a refusal, and shows the server's named message verbatim.
- A `201` navigates to `/campaigns/<id>` — the detail page — so the campaign's `DRAFT` status and its one legal action are visible immediately.
- The detail page shows name, description, end date, time, gap duration, max attempts and status, plus a link back to `/campaigns`.
- The lifecycle matrix is exactly: `DRAFT` → one **Start campaign**; `ACTIVE` → **Complete** and **Cancel**; `COMPLETED` and `CANCELLED` → no control at all. Each offered action opens a confirmation dialog, then POSTs `{ action }` to `/api/dialer/admin/campaigns/<id>/transition`, then refreshes the server render. A refused transition shows the server's message and does not change the rendered status.
- A missing, malformed or foreign campaign id renders Next's not-found page via `notFound()`, never a blank detail.
- Only a `403` is reported as `staff-authorization-failed`. A `500` from a read or a write keeps its own status and surfaces as an error, not as a role refusal.
- Shared primitives and tokens only: `Button`, `Table`, `Input`, `Textarea`, `Label`, `AlertDialog`, `--program-text`, `--muted`, `--card`, `--success`, `--info`, `--destructive`, `--grid-linked-fg`. Double quotes, the `@/*` alias, and `cn` from `@/lib/utils`.
- `pnpm test:e2e campaign-` selects and passes the new spec's nine tests plus the six 1.3 tests.

**Never:**
- Do not render Assigned, Reached, Confirmed or Never attempted, not even as `0` or `—`. Those are Story 1.9's `campaign_progress` counts; a placeholder would claim a measurement this surface cannot take.
- Do not render a survey section, an `Add question` control, a `Next` step or any other Story 1.5 control.
- Do not render a disabled or hidden lifecycle button as if it were an action, and do not invent a transition outside AD-12.
- Do not delete a campaign anywhere in the product — AD-12 cancels, never deletes. The spec's SQL delete is test cleanup, not a product path.
- Do not call `campaignScope(staff)` on these pages: campaign rows are program-level (AD-3) and `listCampaigns` already scopes by program.
- Do not add a dependency, a new palette token, or edit `lib/**`, `apps/folk/app/api/**`, `components/header.tsx`, the proxies, `public/sw.js`, `e2e/fixtures/**`, `e2e/auth/**`, `playwright.config.ts` or `package.json`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Admin opens `/campaigns`, program has none | Zero `dialer_campaigns` rows | "No campaigns yet" empty state with "Create campaign" → `/campaigns/new`; no table | — |
| Admin opens `/campaigns`, program has rows | One or more rows | Three-column table; the created row links to its detail and shows its pill; the footer names the count | — |
| Preacher or Assistant opens `/campaigns` | Any rows | The same table — campaign rows are program-level | — |
| Volunteer opens `/campaigns` | No caller profile | Refused before any read | `403` → `/auth/error?code=staff-authorization-failed` |
| Admin opens `/campaigns/new` | Active admin session | Title, subtitle, back link and the six-field form | — |
| Admin submits a valid form | Name, date, gap 30, attempts 5 | `201 { campaign }`, navigation to `/campaigns/<id>`, `DRAFT`, exactly one `Start campaign`, `30 seconds`, `5 attempts` | — |
| Admin submits an invalid field | Empty name, gap 4, attempts 11 | No request for a client-detectable mistake; server-side mistakes show the route's `{ error }` | Named message under the form, values kept, submit re-enabled |
| Admin starts a `DRAFT` | `{ action: "start" }` | `ACTIVE`; `Start campaign` gone, `Complete` and `Cancel` offered | — |
| Admin completes an `ACTIVE` | `{ action: "complete" }` | `COMPLETED`; no lifecycle control | — |
| Admin cancels an `ACTIVE` | `{ action: "cancel" }`, confirmed | `CANCELLED`; no lifecycle control | — |
| A transition loses a race | Row moved before the POST | No write; the server's message is shown; the rendered status is unchanged | `409 campaign_status_conflict`, message verbatim |
| Detail id is absent, malformed or foreign | Any non-matching id | Next's not-found page | `404 campaign_not_found` → `notFound()` |
| Volunteer opens `/campaigns/new` or a detail | No caller profile | Refused before the read, so existence is not disclosed | `403` → `/auth/error?code=staff-authorization-failed` |
| No session on any route | No cookie | Redirected to sign in, naming the requested path | `401` → `/login?redirect=…` |

## Human Decisions

1. **Three columns, not seven.** Frame 32 shows Assigned, Reached, Confirmed and Never attempted beside the three columns this story owns. Those four are `campaign_progress` counts from Story 1.9, and this surface cannot compute them; rendering `0` would state that a campaign reached nobody. The omission is pinned by an e2e assertion so 1.9 has to add them deliberately.

2. **The empty-state assertion moved, it was not deleted.** Story 1.3 asserted the "Create campaign" empty state on `/campaigns` because the page was unconditional. With data, that state is a precondition, not a default, so the assertion now lives in `campaign-campaigns.spec.ts`, which deletes the program's campaigns first. The 1.3 admin test keeps what is data-independent: the "Overview" heading, the "New campaign" action, the admin sub-nav and the Assignments absence.

3. **The subtitle drops the survey clause.** Frame 212 reads "Name it, choose when it ends, and define the call-out survey". The survey builder is Story 1.5 and this page has no survey control, so the shipped line is "Name it, choose when it ends, and set the calling pace." A subtitle promising a control that is not there is a false affordance, and the deviation is recorded here rather than hidden.

4. **Every action confirms; Cancel's dialog says it is terminal.** The story asks for a confirm-then-POST for each action, and each of the three changes a state the page cannot undo. The confirmation is the design system's `AlertDialog`, not `window.confirm`, so the consequence is stated in the campaign's own words and the dialog is assertable by role.

5. **Creation lands on the detail page, not the list.** The outcome the story cares about is a campaign that is `DRAFT` with one legal action. Landing on the list would make the admin hunt for the row to check the status; the detail page shows it, and the list test still proves the row appears where the table expects it.

6. **The 1.3 route refuses only a 403.** The pages now read campaigns, so an `AuthzError` can be a `500` as well as the gate's `403`. Redirecting every `AuthzError` to `staff-authorization-failed` would blame the reader's role for a database fault; only `401` and `403` have redirect arms, and anything else is rethrown to the error page.

7. **`DRAFT → CANCELLED` is legal in AD-12 and is not offered in the UI.** The packet's matrix, UX-DR17 and the detail acceptance tie `DRAFT` to exactly one `Start campaign`; the service still accepts the transition. The UI follows the packet. Whether a draft should be cancellable from the surface is a product question, recorded as an open item rather than guessed at.

</frozen-after-approval>

## Code Map

- `apps/folk/app/campaigns/page.tsx` — `/campaigns`: the admin gate, the list read, the empty-state/table branch.
- `apps/folk/app/campaigns/new/page.tsx` — `/campaigns/new`: the gate, the back link, the title row and the form.
- `apps/folk/app/campaigns/[campaignId]/page.tsx` — `/campaigns/[campaignId]`: the gate, the detail fields, the status pill and the lifecycle control; `404` → `notFound()`.
- `components/campaign/campaign-list.tsx` — the three-column table and the count footer.
- `components/campaign/campaign-status-pill.tsx` — the four status fills, server-rendered.
- `components/campaign/campaign-format.ts` — `formatCampaignDate` (UTC) and `formatGapDuration`.
- `components/campaign/new-campaign-form.tsx` — the client form: state, presets, validation, POST and navigation.
- `components/campaign/campaign-lifecycle-actions.tsx` — the client lifecycle matrix, the confirmation dialogs, the `409` message.
- `e2e/specs/campaign-campaigns.spec.ts` — nine tests: empty state, create, list, start, complete, cancel, `409`, not-found, refusal.
- `e2e/specs/campaign-surfaces.spec.ts` — the 1.3 admin test loses the data-dependent empty-state assertion (comment and test name updated).
- `lib/dialer/campaigns.ts` — `listCampaigns`, `getCampaign`, `createCampaign`, `transitionCampaign` and the status/action types (read-only here).
- `lib/dialer/scope.ts` — `requireCampaignAdmin` (read-only here).
- `components/ui/{button,table,input,textarea,label,alert-dialog}.tsx` — the primitives the surfaces reuse (read-only here).

## Tasks & Acceptance

**Execution:**
- [x] `apps/folk/app/campaigns/page.tsx` — read `listCampaigns`; branch to the table or the existing empty state; 403-only refusal.
- [x] `apps/folk/app/campaigns/new/page.tsx` — the gated create page with the back control and title row.
- [x] `apps/folk/app/campaigns/[campaignId]/page.tsx` — the gated detail page with the lifecycle strip and the not-found path.
- [x] `components/campaign/campaign-list.tsx` — the three columns, row links and honest count footer.
- [x] `components/campaign/campaign-status-pill.tsx` — four distinct status fills on program tokens.
- [x] `components/campaign/campaign-format.ts` — UTC date and duration formatting.
- [x] `components/campaign/new-campaign-form.tsx` — name, description, end date, time, gap presets + numeric field, max attempts; POST; keep values on refusal.
- [x] `components/campaign/campaign-lifecycle-actions.tsx` — Start/Complete/Cancel per status, confirmation, `409` message, refresh on success.
- [x] `e2e/specs/campaign-campaigns.spec.ts` — nine tests with a controlled empty-state precondition and a `finally` delete per created campaign.
- [x] `e2e/specs/campaign-surfaces.spec.ts` — relocate the empty-state assertion, keep the data-independent admin checks.
- [x] `_bmad-output/initiative-folk-hkmc/tickets/epic-campaign-setup/tickets/story-create-a-campaign-and-move-it-plan.md` — this record.

**Acceptance Criteria:**
- Given the form, when an Admin submits a valid campaign, then it is created in `DRAFT` and the detail page offers exactly one `Start campaign`.
- Given the list, when campaigns exist, then each appears with `Campaign`, `End Date` and `Status` only, its row links to the detail, and the four reporting counts are absent.
- Given a `DRAFT`, when the Admin starts it, then it is `ACTIVE` and offers `Complete` and `Cancel`.
- Given an `ACTIVE` campaign, when the Admin completes or cancels it, then it is terminal and no lifecycle action is offered.
- Given a stale transition, when the server refuses it with `409`, then the server's message is shown and the rendered status does not change.
- Given a Volunteer, when they open the create form or a detail, then they are refused server-side and see no campaign surface.
- Given `pnpm test:e2e campaign-`, then 19 tests run (4 role setups + 15 spec tests) and all pass.

## Implementation Notes

### Route map

| Route | Renders | Admits | Refusal |
|---|---|---|---|
| `/campaigns` | Campaign shell → sub-nav → "Overview" title row ("Campaigns · folk programme", "New campaign") → the three-column table, or the "No campaigns yet" empty state with "Create campaign" | Admin, Preacher, Assistant | Volunteer → `403` → `/auth/error?code=staff-authorization-failed`; no session → `401` → `/login?redirect=/campaigns` |
| `/campaigns/new` | Campaign shell → sub-nav → "Back to campaigns", "New campaign" title and subtitle → the six-field form | Admin, Preacher, Assistant | as above, with `/login?redirect=/campaigns/new` |
| `/campaigns/[campaignId]` | Campaign shell → sub-nav → "Back to campaigns", the campaign name, the status pill and the lifecycle strip, then description, end date, time, gap duration and max attempts | Admin, Preacher, Assistant | Volunteer → `403` → auth error; absent/foreign/malformed id → `404` → `notFound()`; no session → `401` → `/login?redirect=/campaigns/<id>` |

### The transition matrix the surface offers

| Rendered status | Buttons | Confirm action | Result |
|---|---|---|---|
| `DRAFT` | `Start campaign` | "Start campaign" | `ACTIVE` |
| `ACTIVE` | `Complete`, `Cancel` | "Complete campaign" / "Cancel campaign" | `COMPLETED` / `CANCELLED` |
| `COMPLETED` | none | — | — |
| `CANCELLED` | none | — | — |

`DRAFT → CANCELLED` remains legal in AD-12 and in the service; the surface does not offer it (Human Decision 7).

### Why the four count columns are absent

Frame 32's Assigned / Reached / Confirmed / Never attempted are `campaign_progress` values. That view and its read belong to Story 1.9, so this layer has no honest value for them: `0` would assert that no contact was assigned or reached, which is a measurement this surface cannot take. The columns are omitted, and `campaign-campaigns.spec.ts` asserts their headers are absent, so adding them becomes a deliberate 1.9 change rather than a silent regression.

### The 1.3 assertion relocation

`campaign-surfaces.spec.ts` used to assert the "Create campaign" empty state for all three admin roles. `/campaigns` is data-driven now, so that assertion became order-dependent on whatever a previous run left behind. It moved to `campaign-campaigns.spec.ts`, whose empty-state test deletes the program's campaigns first. The 1.3 admin test still asserts the "Overview" heading, the "New campaign" action, the admin sub-nav and the Assignments absence — everything that does not depend on the table's contents. The Volunteer and caller refusal rows are unchanged.

### `status` is a `string` at the type boundary

`dialer_campaigns.status` is generated as `string` in `lib/supabase/types.ts` even though the database CHECK restricts it to four values. The pill falls back to the neutral `DRAFT` fill for an unrecognised value and still renders the stored word; the lifecycle component offers no action for an unrecognised value rather than guessing a transition the server would refuse. Both lookups are own-key, so a status of `"constructor"` cannot reach `Object.prototype`.

### Client and server boundaries

Only the form and the lifecycle controls are `"use client"`. The table, the pill and the formatting helper stay in the server graph, and none of the client components imports the server-only service module — the action union is declared locally, and `status` crosses the boundary as a plain string. This follows the 1.3 rule that the client graph must not reach `lib/dialer/*`.

### The visual tokens

| Status | Design fill / ink | Shipped |
|---|---|---|
| `DRAFT` | `#f2f2f2` / `#3b3f4b` | `--muted` / `--grid-linked-fg` |
| `ACTIVE` | `#e8f5ec` / `#15803d` | `--success` mixed 12% into `--card`, ink `--success` |
| `COMPLETED` | `#e8eefc` / `#1e40af` | `--info` mixed 10% into `--card`, ink `--info` |
| `CANCELLED` | `#fdeee7` / `#c2410c` | `--destructive` mixed 10% into `--card`, ink `--destructive` |

Mixing against `--card` is the repo's existing tag-pill technique (`components/grid/grid-cell-renderers.tsx`), so the tints hold in dark mode from one switch. No new token was added — `apps/folk/app/globals.css` is outside this layer's scope.

### The e2e fixture and cleanup

The seed creates no `dialer_campaigns` rows, and AD-12 grants no `DELETE` to any role, so the spec cleans up through the local stack's `/pg/query` endpoint, exactly as the 1.3 caller fixture does: the credential comes from the app's env file at runtime, the target is asserted loopback with `isLocalSupabaseUrl`, and a missing credential throws rather than skipping. Cleanup is unconditional (`DELETE … WHERE program_id = 'folk'` in the empty-state test, `DELETE … WHERE id = …` in each lifecycle test's `finally`, plus an `afterAll` sweep), so a failed test cannot leave a campaign that breaks the 1.3 surface or Story 1.9's counts. The `deleteCampaignsForProgram` statement is deliberately not guarded by an assignment check: if a later story's rows reference a campaign, the foreign key fails the statement and this spec goes red rather than reporting an empty list it did not establish.

The create test drives the real form. The list and lifecycle tests create their fixture through `POST /api/dialer/admin/campaigns` with the same admin session, so each test is independent of the others' order — a failure in one cannot cascade into a skipped transition in the next.

## Spec Change Log

- The 1.3 spec's data-dependent `Create campaign` empty-state assertion moved to `campaign-campaigns.spec.ts` (see "The 1.3 assertion relocation"). No frozen intent changed: the empty state is still `/campaigns`' body when the program has no campaigns.

## Review Triage Log

## Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e campaign-` (the packet's VERIFICATION command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — `Monorepo guardrails passed.`, with the same four pre-existing type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen warnings are pre-existing and in files this layer did not touch.
- `pnpm test:e2e:list campaign-` — **PASS**, exit 0. `Total: 19 tests in 6 files`.
- `pnpm test:e2e campaign-` — **PASS**, exit 0. `19 passed (1.7m)` — the four role setup projects plus fifteen spec tests.
- Manual visual check (not part of the gate): the local dev server was booted, a throwaway campaign was created through the route, and `/campaigns`, `/campaigns/new` and `/campaigns/<id>` were captured at 1440px light, 1440px dark and 390px light. The phone table fits all three columns without clipping after the cell padding was tightened; the `CANCELLED` pill reads distinctly from `ACTIVE`/`COMPLETED` in both themes. The throwaway row was deleted afterwards.

**Spec tests added (`campaign-campaigns.spec.ts`):**
- `the campaign list — an Admin with no campaigns › shows the Create campaign empty state`
- `the new-campaign form — an Admin › creates a campaign in DRAFT and lands on its detail page`
- `the campaign list — an Admin with a campaign › lists the campaign with its status and links to the detail`
- `the campaign lifecycle — an Admin › starts a DRAFT campaign and offers Complete and Cancel`
- `the campaign lifecycle — an Admin › completes an ACTIVE campaign and offers no further action`
- `the campaign lifecycle — an Admin › cancels an ACTIVE campaign and offers no further action`
- `the campaign lifecycle — an Admin › shows the server's 409 message and keeps the rendered status`
- `the campaign detail — an Admin with an absent id › lands on the not-found page, not a blank detail`
- `the campaign surfaces — a Volunteer with no caller profile › is refused at the create form and at a campaign detail`

**Spec tests kept (`campaign-surfaces.spec.ts`):**
- `the Campaign overview — admin › shows the Overview title, the New campaign action and the admin sub-nav`
- `the Campaign overview — preacher › shows the Overview title, the New campaign action and the admin sub-nav`
- `the Campaign overview — assistant › shows the Overview title, the New campaign action and the admin sub-nav`
- `the Campaign overview — a Volunteer with no caller profile › is refused and never shows the admin surface`
- `the Campaign assignments — a staff member with no caller profile › is refused`
- `the Campaign assignments — a Volunteer with an active caller profile › shows the Assignments tab and an actionable empty queue`

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `campaign-`, and the full suite belongs to the join layer.
- `pnpm test:e2e:determinism` was not run. The repository defers it to Epic 4, Story 4.2, and this spec is self-contained: every row it creates is deleted, and the program's campaign table is empty after the run.
- `pnpm test:airtable-removal` was not run. It is a known pre-existing failure on this branch and is unrelated to these files.

**Post-run state:** `dialer_campaigns`, `dialer_callers` and `dialer_assignments` hold zero rows.

## What this layer does not prove

- **The form's server-side refusal path is implemented but not exercised in the browser.** `invalid_name`, `invalid_gap_duration` and `invalid_max_attempts` are asserted at the route by the API layer's sweep; the UI's "keep the values, show the message" branch has no e2e row, and a client-detectable mistake (empty name, gap 4) never reaches the server.
- **The in-flight disabled state is implemented but not asserted.** The submit button disables on `isSubmitting`; no test holds the request open long enough to check it.
- **A foreign program's campaign id is not exercised at the UI.** The absent-id path is; `getCampaign`'s program predicate is proven at the service layer, not here.
- **The unauthenticated `401` redirect is not asserted for the two new routes.** `/login?redirect=/campaigns/new` and `/login?redirect=/campaigns/<id>` exist in code; the 1.3 spec does not cover an unauthenticated visit either, and no spec in this filter does.
- **List ordering and paging are not asserted.** The service orders by `campaign_date` descending; a run with more than one row does not prove the order, and the 1,000-row pager is the service layer's contract.
- **Dark mode and the 390px layout were checked by screenshot, not by an assertion.** No theme or mobile spec covers the campaign surfaces yet.
- **`DRAFT → CANCELLED` is unreachable from the UI** by design (Human Decision 7). If a draft should be cancellable, the matrix and this spec's cancel test change together.

## Original story (v6)

As an Admin, Preacher or Assistant,
I want to create a campaign with its date, gap and attempt cap, and start, complete or cancel it explicitly,
So that nothing reaches a caller's queue until I have prepared it, and a never-started campaign never looks live.

**Requirements:** FR5, FR6, FR7, FR9 · AD-12 · UX-DR17, UX-DR18

**Design:** [`figcraft://node/212`](figcraft://node/212) (form layout, name,
description, end date, survey step), [`figcraft://node/32`](figcraft://node/32)
(campaign table and `CANCELLED` state), [`figcraft://node/1752`](figcraft://node/1752)
(phone campaign card).
**Design omissions to implement:** gap duration (5–300 s; presets 5/10/20/30/60;
default 20), `max_attempts` (1–10, default 3), and the Start/Complete/Cancel
controls (UX-DR17, UX-DR18).

**Acceptance Criteria:**

**Given** the new-campaign form
**Then** it captures name, description, campaign date/time, gap duration and max attempts
**And** the gap is settable by the admin, unlike the source app where no screen could set it.

**Given** a saved campaign
**Then** it is `DRAFT`, appears in the campaign table with that status, and appears in no caller's queue.

**Given** a `DRAFT` campaign
**Then** exactly one `Start campaign` action is offered
**And** starting sets `ACTIVE` and makes its `PENDING` assignments callable.

**Given** an `ACTIVE` campaign
**Then** `Complete` and `Cancel` are offered, and both are terminal in v1.

**Given** a `COMPLETED` or `CANCELLED` campaign
**Then** no lifecycle action is offered and the status is visible in the table.

**Given** a transition against a stale status
**Then** the conditional update returns `409` and no state is double-applied.

**Given** a non-admin role
**Then** create and lifecycle actions are refused server-side, not merely hidden.

**Given** a cancelled campaign
**Then** new queues exclude it and any in-flight disposition write returns a terminal `409`.

**Test scope:** `pnpm test:static`; `pnpm test:e2e campaign-campaigns`. Do **not**
run the full suite — this story touches only campaign files.

**Implementation note (2026-10-27).** The story's edit surface landed after the
layer-by-layer build: `/campaigns/[campaignId]/edit` saves name, description and
end date through `PATCH /api/dialer/admin/campaigns/[campaignId]`, never the
status, and frame 212's `Next` now hands the new campaign to its
`assign-contacts` screen. Recorded with the rest of the late Epic 1 changes in
[`story-epic-1-amendments-campaign-edit-the-plan.md`](story-epic-1-amendments-campaign-edit-the-plan.md).

---

The campaign create/edit form with gap duration and max_attempts, the DRAFT default, the explicit DRAFT→ACTIVE / ACTIVE→COMPLETED / ACTIVE→CANCELLED / DRAFT→CANCELLED transitions, terminal 409s, and the campaign table/status.

**Dispatch notes (v6):**

DESIGN LINKS (3 frames in campaign.figcraft): figcraft://node/32, figcraft://node/212, figcraft://node/1752
Read SPEC.md CAP-2 and lifecycle constraints, ARCHITECTURE-SPINE.md AD-12, data-model.md dialer_campaigns, UX flows, and epics.md Story 1.4.
DESIGN: frame 212 is the form (name, description, end date, survey step), frame 32 is the campaign table (including CANCELLED, no row actions), frame 1752 is the phone card. THE FRAME OMITS THREE REQUIRED THINGS: the gap duration control, max_attempts, and Start/Complete/Cancel. Implement all three; they are UX-DR17/18, not optional. Presets 5/10/20/30/60, default 20, range 5–300; a value outside the presets must still render as the current value.
LIFECYCLE IS EXPLICIT. A new campaign is DRAFT. Only the four transitions exist; COMPLETED and CANCELLED are terminal in v1. Every transition is a conditional update on the current status, so a lost race is 409, never a double-apply. A DRAFT campaign must not look like a live campaign with an empty queue. Assignments and survey edits are allowed in DRAFT.
Server-side refusal is required even though the UI hides controls. The form uses useState + hand-written handlers + fetch; no react-hook-form, no zod.
Verify: pnpm test:static; pnpm test:e2e campaign-campaigns. Do NOT run the full suite — only campaign files changed.

## Prior builds

### 1-4-campaign-lifecycle-api.md

```yaml
title: 'Campaign lifecycle API routes'
type: 'feature'
created: '2026-10-26'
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

**Problem:** `lib/dialer/campaigns.ts` can list, read, create and transition a campaign, but nothing in the app reaches it. Without HTTP routes the UI layer would have to import the server-only module into a client graph, and each surface would re-invent the admin gate, the `DRAFT` default and the body contract. The denial sweep also modelled only the caller boundary, so an admin route had no row shape to register under.

**Approach:** Three route files under `/api/dialer/admin/campaigns` as thin delegates over the service: `GET`/`POST` on the collection, `GET` on one campaign, `POST` on its transition. Every handler is `force-dynamic`, resolves `getStaffContext()` before touching the body, and funnels every throw through `dialerErrorResponse`. The one route-owned rule is the body: malformed or non-object JSON is `400 invalid_body`, never a 500. The denial sweep gains a discriminated `kind` — the caller shape asserts a body-less 404, the admin shape asserts a JSON 403 and an owner status the row pins — and a separate `url` so a dynamic route's guardrail string and its real request path can differ.

##### Boundaries & Constraints

**Always:**
- Every handler declares `export const dynamic = "force-dynamic"`, calls `await getStaffContext()` first, and returns `dialerErrorResponse(error)` from its catch. `getStaffContext()` before the body read is what makes an unauthenticated malformed request a 401, not a 400.
- The gate is the service's own `requireCampaignAdmin` (AD-2) reached through `listCampaigns` / `getCampaign` / `createCampaign` / `transitionCampaign`. The route adds no role logic of its own.
- `GET` the collection answers `200 { campaigns }`; `POST` answers `201 { campaign }`; `GET` one answers `200 { campaign }`; `POST` a transition answers `200 { campaign }`.
- A body that is not a JSON object — unparseable text, `null`, an array — is `400 invalid_body` with the repo's `{ error, code }` shape.
- Next 16's dynamic `params` is a Promise: `const { campaignId } = await context.params`.
- The sweep keeps the name `sweepRoute` (the guardrail parses that identifier), defaults `kind` to `"caller"` and `ownerStatuses` to `[200, 201, 202, 204]`, and takes `url` as a request path that defaults to `route`.
- Every route file has a sweep row whose `route:` is exactly the guardrail's directory-derived path, `[campaignId]` brackets included.

**Never:**
- No `/api/dialer/caller/**` route in this story. The caller boundary has no endpoint until the queue story.
- No create-field validation in the route. The service owns every named validation error; the route forwards the fields and lets them surface.
- No second action validation in the transition route. `invalid_campaign_action` is the service's error and is mapped, not re-implemented.
- The sweep never creates a campaign. The POST owner case sends `{}` and accepts `400` — a created row would change every later run's campaign counts.
- Do not fork `sweepRoute` for admin routes. One helper, two shapes.
- Do not edit `lib/**`, `components/**`, `apps/folk/app/campaigns/**`, `public/sw.js` or the proxies.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| List as an admin | Admin session, any number of rows | `200 { campaigns: [...] }`, every status | — |
| List as a Volunteer | Volunteer session | No read issued | `403 forbidden`, JSON body |
| List with no session | No cookie | No staff context resolved | `401` |
| Create, valid body | `{ name, campaignDate }`, optional description/time/gap/attempts | `201 { campaign }`, `status: "DRAFT"`, service defaults applied | — |
| Create, `{}` | Empty object | No insert | `400 invalid_name` |
| Create, malformed JSON | `{not json` | No parse result reaches the service | `400 invalid_body` |
| Create, JSON array or `null` | `[]`, `null` | No insert | `400 invalid_body` |
| Create as a Volunteer | Valid body | Refused before validation | `403 forbidden` |
| Read one | `campaignId` in the caller's program | `200 { campaign }` | — |
| Read one, absent id | Valid UUID with no row | Nothing returned | `404 campaign_not_found` |
| Read one, malformed id | `"abc"` | No query issued | `404 campaign_not_found` |
| Transition, `start` on a `DRAFT` | `{ action: "start" }` | `200 { campaign }`, `status: "ACTIVE"` | — |
| Transition, stale status | `{ action: "complete" }` on `DRAFT` | No write | `409 campaign_status_conflict` |
| Transition, absent campaign | Valid UUID with no row | Nothing returned | `404 campaign_not_found` |
| Transition, unknown action | `{ action: "pause" }` | No write | `400 invalid_campaign_action` |
| Transition, non-object body | `"start"`, `[]` | No write | `400 invalid_body` |
| Any route as a Volunteer | Volunteer session | Refused before the body or the id is read | `403 forbidden`, JSON body |

##### Human Decisions

1. **The sweep grows a shape, it does not fork.** AD-8 names one sweep, and the guardrail parses `sweepRoute(` as text. A second helper (`sweepAdminRoute`) would pass the parse only if every route also carried a caller row it does not have. `kind` selects the non-owner default (`volunteer`), the refusal assertion (403 with JSON, not a body-less 404) and which statuses count as the owner succeeding.
2. **`route` and `url` are separate options.** The guardrail derives `/api/dialer/admin/campaigns/[campaignId]` from the directory name and will never understand a concrete id; Next treats the literal bracket string as a real `[campaignId]` value and answers the service's own 404, which proves nothing about the gate. `route` stays the bracketed path for the parse, `url` carries the absent-but-valid UUID the request actually needs.
3. **The POST create owner case is a `400`, not a `201`.** The owner case exists to prove the gate admits an Admin, not that a campaign can be written. `{}` fails the service's name check before any insert, so the assertion is real and the database is untouched; a `201` row would pollute every later run's campaign counts, and the sweep has no delete path (AD-12 grants no `DELETE`).
4. **A missing campaign is a `404` for the admin too.** AD-7 keeps the 403/404 distinction on the admin surface, so the two dynamic rows pin `ownerStatuses: [404]`. A 403 on that row would mean `requireCampaignAdmin` refused an Admin — the failure the row is there to catch.
5. **The body helper sits under the route tree.** `lib/**` belongs to the server layer, and this layer's scope is `apps/folk/app/api/dialer/**`. `_lib/request-body.ts` is a private App Router folder (never a route file, so the coverage guardrail ignores it) and is the one place the 400-not-500 rule lives.
6. **The body-contract assertions live in the sweep spec.** This layer owns no other route-level test surface, and `pnpm test:e2e dialer-route` is its verify filter. The envelope and action-mapping tests are declared beside the sweep rows, not inside `sweepRoute`, because they assert one route's payload rather than the three-case denial shape.

</frozen-after-approval>

##### Code Map

- `apps/folk/app/api/dialer/admin/campaigns/route.ts` — `GET` list, `POST` create.
- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/route.ts` — `GET` one campaign.
- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/transition/route.ts` — `POST` one lifecycle action.
- `apps/folk/app/api/dialer/_lib/request-body.ts` — the JSON-object body reader; `400 invalid_body` on anything else.
- `e2e/specs/dialer-route-sweep.spec.ts` — the two-shape denial sweep, four admin rows, the payload contracts, and the guardrail's own probe.
- `scripts/verify-dialer-route-coverage.mjs` — the static check that every route file has a row (read-only here; it needed no change).
- `lib/dialer/campaigns.ts` — `listCampaigns`, `getCampaign`, `createCampaign`, `transitionCampaign` (read-only here).
- `lib/dialer/scope.ts` — `dialerErrorResponse`, which preserves every `AuthzError` status and code and strips the body from a caller not-found (read-only here).
- `lib/authz.ts` — `getStaffContext`, `AuthzError`, `authzErrorResponse` (read-only here).
- `e2e/fixtures/roles.ts` — `storageStatePath` and `E2ERole`, the sweep's per-role sessions (read-only here).

##### Tasks & Acceptance

**Execution:**
- [x] `apps/folk/app/api/dialer/_lib/request-body.ts` — the body reader and its `invalid_body` error.
- [x] `apps/folk/app/api/dialer/admin/campaigns/route.ts` — list and create.
- [x] `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/route.ts` — read one.
- [x] `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/transition/route.ts` — start, complete, cancel.
- [x] `e2e/specs/dialer-route-sweep.spec.ts` — `kind`/`ownerStatuses`/`url`, four admin rows, payload contracts, updated header.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-4-campaign-lifecycle-api.md` — this record.

**Acceptance Criteria:**
- Given an Admin, when they `GET /api/dialer/admin/campaigns`, then the answer is `200 { campaigns }` for their program.
- Given a Volunteer, when they call any of the three routes, then the answer is `403` with a JSON `code` before any read or write.
- Given no session, when any route is called, then the answer is `401` regardless of the body or the id.
- Given a malformed or non-object body to `POST /api/dialer/admin/campaigns`, then the answer is `400 invalid_body`, not a 500.
- Given `POST /api/dialer/admin/campaigns` with a valid body, then the answer is `201 { campaign }` in `DRAFT`.
- Given `POST .../[campaignId]/transition` with `{ action: "pause" }`, then the answer is `400 invalid_campaign_action`.
- Given an absent campaign, when an Admin reads or transitions it, then the answer is `404 campaign_not_found` — the sweep row would fail on a 403.
- Given `pnpm test:e2e dialer-route`, then 21 tests run (4 role setups + 17 spec tests) and all pass.

##### Implementation Notes

###### Route table

| Method | Path | Gate | Success | Refusals |
|---|---|---|---|---|
| `GET` | `/api/dialer/admin/campaigns` | `getStaffContext()` → `requireCampaignAdmin` inside `listCampaigns` | `200 { campaigns }` | `401` no session; `403 forbidden` Volunteer; `500 campaign_read_failed` / `campaign_list_truncated` |
| `POST` | `/api/dialer/admin/campaigns` | same, inside `createCampaign` | `201 { campaign }`, `status: "DRAFT"` | `401`; `403 forbidden`; `400 invalid_body`; `400 invalid_name` / `invalid_description` / `invalid_campaign_date` / `invalid_campaign_time` / `invalid_gap_duration` / `invalid_max_attempts`; `500 campaign_write_failed` |
| `GET` | `/api/dialer/admin/campaigns/[campaignId]` | same, inside `getCampaign` | `200 { campaign }` | `401`; `403 forbidden`; `404 campaign_not_found` (absent, foreign or malformed id); `500 campaign_read_failed` |
| `POST` | `/api/dialer/admin/campaigns/[campaignId]/transition` | same, inside `transitionCampaign` | `200 { campaign }` | `401`; `403 forbidden`; `400 invalid_body`; `400 invalid_campaign_action`; `404 campaign_not_found`; `409 campaign_status_conflict`; `500 campaign_write_failed` |

There is no `/api/dialer/caller/**` route in this story, and no `DELETE` anywhere.

###### The two sweep shapes

| | `kind: "caller"` (default) | `kind: "admin"` |
|---|---|---|
| Non-owner default role | `preacher` | `volunteer` |
| Non-owner assertion | `404`, response body must be `""` | `403`, `application/json`, body carries a string `code` |
| Owner assertion | status in `ownerStatuses` (default `200/201/202/204`) | status in `ownerStatuses` (rows pin it) |
| Why | AD-7: a caller learns nothing about another caller's row | AD-7/AD-2: the admin surface keeps the 403/404 distinction |

Rows registered:

| Method | `route:` (guardrail) | `url:` (request) | Kind | Owner statuses |
|---|---|---|---|---|
| `GET` | `/api/dialer/admin/campaigns` | same as `route` | admin | `[200]` |
| `POST` | `/api/dialer/admin/campaigns` | same as `route`, body `{}` | admin | `[400]` |
| `GET` | `/api/dialer/admin/campaigns/[campaignId]` | `…/campaigns/00000000-0000-4000-8000-000000000000` | admin | `[404]` |
| `POST` | `/api/dialer/admin/campaigns/[campaignId]/transition` | `…/00000000-0000-4000-8000-000000000000/transition`, body `{ action: "start" }` | admin | `[404]` |

The absent UUID is valid in shape and impossible to seed — every campaign row is generated with `gen_random_uuid()` — so `[404]` is stable across runs and across whatever the UI layer creates later.

###### Why the POST owner case is a `400`

The three-case shape asks "does the owner succeed". For create, "succeed" would mean a real row, and this suite has no way to remove it: AD-12 grants no `DELETE` to any role, and the seeded database is shared by every spec. A stray campaign would then change counts in the campaign table, the reporting story's funnel and the UI layer's list assertions. `{}` therefore exercises the gate and the service's own validation arm — an Admin reaches `requireCampaignName`, gets `400 invalid_name`, and writes nothing. The row proves the gate admits Admin, which is its job. The `201` path was verified once by hand and deleted; it becomes repeatable when a layer owns a disposable campaign fixture.

###### Next 16's async `params`

Both dynamic routes take `context: { params: Promise<{ campaignId: string }> }` and await it. This is checked for real, not just by shape: `pnpm typecheck:workspace` after the e2e run includes Next's generated `apps/folk/.next/dev/types/validator.ts`, which names all three new route handlers and asserts each against `RouteHandlerConfig<"...">`.

###### What this layer does not prove

- **Unknown actions that are also `Object.prototype` keys are a 500, not a 400 — observed.** `lib/dialer/campaigns.ts` looks the action up with `CAMPAIGN_TRANSITIONS[action]`, so `{ action: "constructor" }` finds a truthy inherited value, skips the `invalid_campaign_action` guard, and throws a `TypeError` on `transition.from.length`. Against the local dev server the route answered `500 {"error":"Cannot read properties of undefined (reading 'length')"}` for `constructor`, `toString` and `hasOwnProperty` — so the internal TypeError message leaks too. `{ action: "pause" }` is proven to be `400 invalid_campaign_action`; the prototype-key class is not asserted in the sweep, because asserting it would keep this layer red. The fix belongs in the service layer (an own-key check or a `Map`), which this layer's scope excludes — recorded as debt #11, not worked around in the route.
- **The create success path is not exercised by any automated check.** The sweep's owner case is deliberately `400` (see "Why the POST owner case is a 400"), so `201 { campaign }` has no repeatable test. It was proven once by hand — one campaign created through the local dev server with the seeded Admin session, then deleted through the local SQL endpoint — and the row count returned to zero. A repeatable check needs a layer that owns a disposable campaign fixture (debt #10).
- **A populated list and a real read were proven by hand, not by a test.** The same one-off sequence returned `200 { campaigns }` containing the created row and `200 { campaign }` for it, then `ACTIVE` and `COMPLETED` through the transition route, and `409 campaign_status_conflict` for a `cancel` and a `start` against the terminal row. The automated envelope assertion still runs against a program with zero campaigns.
- **Completed/cancelled display, the gap presets, and the form payload shape** belong to the UI layer.
- `pnpm test:e2e:determinism` was not run. It is a two-full-suite gate that the repository defers to the release story (Epic 4, Story 4.2), and the added spec is self-contained: it creates no row, deletes no row, and leaves `dialer_campaigns`, `dialer_callers` and `dialer_assignments` at zero rows (verified after the run).

##### Spec Change Log

##### Review Triage Log

##### Verification

**Commands run:**
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — `[verify-dialer-route-coverage] All 3 route(s) covered by denial sweep.` and `Monorepo guardrails passed.`, with the same four pre-existing type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen warnings are pre-existing and in files this layer did not touch.
- `pnpm test:e2e:list dialer-route` — **PASS**, exit 0. `Total: 21 tests in 5 files`.
- `pnpm test:e2e dialer-route` — **PASS**, exit 0. `21 passed (51.1s)` — the four role setup projects plus seventeen spec tests.
- `pnpm typecheck:workspace` (re-run after Playwright booted `next dev`, which regenerated `apps/folk/.next/dev/types/validator.ts` with the three new routes) — **PASS**, exit 0.

**One-off manual probe (not part of the gate):** the local dev server was booted on `127.0.0.1:3000`, the seeded Admin `storageState` cookie was replayed against the four routes, and the server was stopped afterwards. Observed: `POST /api/dialer/admin/campaigns` → `201` with `status: "DRAFT"`, `gap_duration: 20`, `max_attempts: 3`; `GET` the list → `200` containing the row; `GET` one → `200`; `start` → `200 ACTIVE`; `complete` → `200 COMPLETED`; `cancel` and `start` on the terminal row → `409 campaign_status_conflict`; `{name: ""}` → `400 invalid_name`; `2026-02-30` → `400 invalid_campaign_date`; gap `4` → `400 invalid_gap_duration`; `{action: "constructor"}` / `"toString"` / `"hasOwnProperty"` → `500` (the service-level defect above). The created row was then deleted through the local SQL endpoint, and the three dialer tables were confirmed back at zero rows.

**Spec tests:**
- `Denial sweep: GET /api/dialer/admin/campaigns — unauthenticated › is refused`
- `Denial sweep: GET /api/dialer/admin/campaigns — non-owner (volunteer) › is refused as a 403 with a JSON error`
- `Denial sweep: GET /api/dialer/admin/campaigns — owner (admin) › is not denied`
- `Denial sweep: POST /api/dialer/admin/campaigns — unauthenticated › is refused`
- `Denial sweep: POST /api/dialer/admin/campaigns — non-owner (volunteer) › is refused as a 403 with a JSON error`
- `Denial sweep: POST /api/dialer/admin/campaigns — owner (admin) › is not denied` (the `{}` → `400` case)
- `Denial sweep: GET /api/dialer/admin/campaigns/[campaignId] — unauthenticated › is refused`
- `Denial sweep: GET /api/dialer/admin/campaigns/[campaignId] — non-owner (volunteer) › is refused as a 403 with a JSON error`
- `Denial sweep: GET /api/dialer/admin/campaigns/[campaignId] — owner (admin) › is not denied` (the absent-row `404`)
- `Denial sweep: POST /api/dialer/admin/campaigns/[campaignId]/transition — unauthenticated › is refused`
- `Denial sweep: POST /api/dialer/admin/campaigns/[campaignId]/transition — non-owner (volunteer) › is refused as a 403 with a JSON error`
- `Denial sweep: POST /api/dialer/admin/campaigns/[campaignId]/transition — owner (admin) › is not denied` (the absent-row `404`)
- `Campaign create body: a body that is not a JSON object › is a 400 invalid_body for unparseable JSON`
- `Campaign create body: a body that is not a JSON object › is a 400 invalid_body for a JSON array`
- ``Campaign list envelope › is `{ campaigns }` even when the program has none``
- `Campaign transition body: an action outside start|complete|cancel › is a 400 invalid_campaign_action, mapped from the service`
- `the route-coverage guardrail itself › a route file with no sweep row fails the guardrail`

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `dialer-route`, and the full suite belongs to the join layer.
- `pnpm test:e2e:determinism` was not run — see "What this layer does not prove".
- `pnpm test:airtable-removal` was not run. It is a known pre-existing failure on this branch and is unrelated to these files.

**Post-run state:** `dialer_campaigns`, `dialer_callers` and `dialer_assignments` hold zero rows; the sweep wrote nothing.

**Scope note:** this story record sits at
`_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-4-campaign-lifecycle-api.md`,
which the packet's ALLOWED SCOPE does not list (the schema and server layers
both list it; the api layer's entry in `.hedgehog/core.yaml` omits it).
`hedgehog verify` therefore needs the path granted before it runs:

```bash
hedgehog override add STORY-1-4-CAMPAIGN-LIFECYCLE-API \
  --scope '_bmad-output/initiative-folk-hkmc/tickets/**' \
  --reason 'api layer records its story beside the code, as every prior layer did'
```

### 1-4-campaign-lifecycle-server.md

```yaml
title: 'Campaign lifecycle service layer'
type: 'feature'
created: '2026-10-26'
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

**Problem:** `dialer_campaigns` exists and the admin gate exists, but nothing in the server layer can read, create or move a campaign. Without that service, the campaign routes would each have to re-implement the same program filter, field validation, `DRAFT` default and AD-12 transition rules — and the conditional update that makes a lost race a `409` rather than a double-applied status.

**Approach:** Add one server-only module, `lib/dialer/campaigns.ts`, with exactly four operations: list (all statuses, newest date first), read one, create in `DRAFT` with validated defaults, and transition through AD-12's four legal moves. Every operation opens with `requireCampaignAdmin`, every read and write is filtered by `staff.programId`, and every transition is a single conditional update on the source status. Invalid input is refused field by field with a name and a `400`, never silently corrected.

##### Boundaries & Constraints

**Always:**
- Every operation calls `requireCampaignAdmin(staff)` first, so a Volunteer is refused before any read or write, including for a malformed id.
- Campaign rows are program-level (AD-3): the list is filtered by `program_id` only, with no preacher narrowing and no per-campaign counts. A count this layer cannot compute is absent, never `0`.
- Ordering is `campaign_date` descending, then `created_at` descending, with `id` ascending as a stable tiebreak so paged reads cannot duplicate or skip a row at a page boundary.
- `createCampaign` inserts `status: "DRAFT"`, `program_id` and `created_by: staff.userId`. Nothing auto-activates. `gapDuration` defaults to 20 and `maxAttempts` to 3 only when the key is absent.
- Validation returns one named `AuthzError` per bad field — `invalid_name`, `invalid_description`, `invalid_campaign_date`, `invalid_campaign_time`, `invalid_gap_duration`, `invalid_max_attempts` — each `400`, each message naming the field.
- The four legal transitions are exactly AD-12: `DRAFT → ACTIVE`, `ACTIVE → COMPLETED`, `DRAFT → CANCELLED`, `ACTIVE → CANCELLED`. Every one is a conditional update on the source status; a lost race is `409 campaign_status_conflict` and is never retried.
- A missing or foreign campaign is `404 campaign_not_found` on the admin surface. There is no caller-surface no-oracle rule here; the error keeps the repo's `{ error, code }` JSON shape through `authzErrorResponse`.
- The module is `import "server-only"`, uses double quotes, `@/*` alias imports, the service-role client, and the `Database` row alias for its row type.

**Never:**
- Do not delete a campaign. There is no `DELETE` path, no `deleteCampaign`, and `COMPLETED`/`CANCELLED` are terminal.
- Do not read or write `dialer_assignments`, `dialer_survey_*`, weights, or survey state. Starting a campaign makes its existing `PENDING` assignments callable through the queue's own filter; this layer does not touch them.
- Do not apply `campaignScope(staff)` to the campaign list. Campaign rows carry no contact, so AD-3 scopes counts and contact-linked lists, not the campaign row itself.
- Do not invent a per-campaign count, a status histogram, or a default for a value that was supplied but invalid.
- Do not edit `apps/**`, `e2e/**`, `components/**`, `package.json` or `playwright.config.ts`.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| List, no campaigns | Admin in a program with zero rows | `[]` | — |
| List, mixed statuses | Draft, active, completed and cancelled rows | All rows, `campaign_date` desc then `created_at` desc | — |
| List as a Volunteer | Active staff session, role `Volunteer` | No read attempted | `403 forbidden` |
| List with more than one page | More than 1,000 campaigns | Pages concatenated; a full final page at the page budget throws | `500 campaign_list_truncated`, `500 campaign_read_failed` |
| Read own campaign | Admin, campaign in `staff.programId` | The full row | — |
| Read another program's campaign | Campaign id exists under a different `program_id` | Nothing returned | `404 campaign_not_found` |
| Read a malformed id | `"abc"` | No query issued | `404 campaign_not_found` |
| Create, minimal input | `{ name, campaignDate }` | Row in `DRAFT`, `gap_duration = 20`, `max_attempts = 3`, `description = null`, `campaign_time = null`, `created_by = staff.userId` | — |
| Create, padded input | `"  Sunday class  "`, `"  "` description, `"  "` time | Name trimmed, description and time `null` | — |
| Create, empty or over-long name | `""`, 121 characters, non-string | Refused, no insert | `400 invalid_name` |
| Create, non-string description | `42` | Refused, no insert | `400 invalid_description` |
| Create, impossible date | `"2026-02-30"`, `"2026-13-01"`, `"2026-2-1"` | Refused, no insert | `400 invalid_campaign_date` |
| Create, out-of-range time | `"24:00"`, `"9:30"`, `"12:60"` | Refused, no insert | `400 invalid_campaign_time` |
| Create, gap outside 5–300 | `4`, `301`, `20.5`, `"20"`, `null` | Refused, no insert; `undefined` takes the default | `400 invalid_gap_duration` |
| Create, attempts outside 1–10 | `0`, `11`, `3.5`, `"3"`, `null` | Refused, no insert; `undefined` takes the default | `400 invalid_max_attempts` |
| Create, insert rejected by PostgREST | Any write error | No row returned | `500 campaign_write_failed` |
| Start a `DRAFT` | `action = "start"`, current status `DRAFT` | Row returned with `status = "ACTIVE"` | — |
| Complete an `ACTIVE` | `action = "complete"`, current status `ACTIVE` | Row returned with `status = "COMPLETED"` | — |
| Cancel a `DRAFT` or `ACTIVE` | `action = "cancel"`, current status `DRAFT` or `ACTIVE` | Row returned with `status = "CANCELLED"` | — |
| Start a non-`DRAFT` | `action = "start"`, current `ACTIVE`/`COMPLETED`/`CANCELLED` | No status written | `409 campaign_status_conflict`, message names the current status and the action |
| Complete a non-`ACTIVE` | `action = "complete"`, current `DRAFT`/`COMPLETED`/`CANCELLED` | No status written | `409 campaign_status_conflict` |
| Cancel a terminal campaign | `action = "cancel"`, current `COMPLETED`/`CANCELLED` | No status written | `409 campaign_status_conflict` |
| Two requests race one transition | Both read `DRAFT`, both send `start` | Exactly one update matches; the loser re-reads and conflicts | `409 campaign_status_conflict` for the loser |
| Transition a missing or foreign campaign | Unknown id, or another program's id | The conditional update matches nothing and the re-read is empty | `404 campaign_not_found` |
| Non-admin transitions | Volunteer, any action | Refused before the shape check | `403 forbidden` |
| Unknown action at runtime | A value outside `start`/`complete`/`cancel` | Refused, no write | `400 invalid_campaign_action` |

##### Human Decisions

1. **A new shared pager rather than a third inline loop.** AD-16 names one shared pager, but it does not exist yet: `manage.ts`'s is private and throws the raw PostgREST error, while `scope.ts`'s is private and roster-specific. `lib/supabase/paging.ts` is the dependency-free home with an injected failure factory, so each caller keeps its own code and message. The two legacy copies are not migrated in this layer — `manage.ts` is a heavily-tested read whose error surface this story should not change — and remain recorded as debt.
2. **Cancel is one conditional update over two source statuses.** `.in("status", ["DRAFT", "ACTIVE"])` instead of two sequential updates or a read-then-write. It is still a single predicate, so a row another request already moved matches nothing and the loser gets the same `409` as any other lost race.
3. **Only `undefined` takes a default.** `null` for `gapDuration` or `maxAttempts` is refused as invalid, not silently replaced with 20 or 3. A form that clears the field is told which field is wrong; a client that wants the default omits the key. The `20`/`3` defaults stay in the service so the API layer cannot invent a different pair.
4. **A blank campaign time is `null`.** An optional form input submits `""`, and refusing that would make an optional field unusable. Blank normalises to null the same way an absent description does; a non-blank value must be exactly `HH:MM` in 24-hour time.
5. **A malformed id is a `404`, and an unknown action is a `400`.** Without the shape check, PostgREST raises a uuid cast error that the service would flatten into a misleading `500`; `assertCampaignIdShape` mirrors `scope.ts`'s assignment check. The action guard is unreachable from the API's own fixed routes, but it keeps a bad runtime value from being reported as a status race.

</frozen-after-approval>

##### Code Map

- `lib/dialer/campaigns.ts` — the four service operations, the status/action unions, the input type and the row alias.
- `lib/supabase/paging.ts` — `collectPagedRows` with an injected failure factory; the shared pager AD-16 asks for.
- `lib/dialer/scope.ts` — `requireCampaignAdmin`, the gate every operation applies (read-only here).
- `lib/authz.ts` — `AuthzError` and `StaffContext` (read-only here).
- `lib/supabase/admin.ts` — `createSupabaseAdminClient`, the service-role client (read-only here).
- `lib/supabase/types.ts` — the generated `dialer_campaigns` row (read-only here).
- `supabase/migrations/20261025000000_create_dialer_tables.sql` — the column set and the `status`/`max_attempts`/`gap_duration` CHECKs this layer validates against (read-only here).

##### Tasks & Acceptance

**Execution:**
- [x] `lib/supabase/paging.ts` — the shared pager, with read-error and truncation factories.
- [x] `lib/dialer/campaigns.ts` — `listCampaigns`, `getCampaign`, `createCampaign`, `transitionCampaign`.
- [x] `lib/dialer/campaigns.ts` — field validation, trimming and the two documented defaults.
- [x] `lib/dialer/campaigns.ts` — AD-12's transition table and the conditional-update race guard.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-4-campaign-lifecycle-server.md` — this record.

**Acceptance Criteria:**
- Given an admin, when they list campaigns, then every status is returned for their program, newest `campaign_date` first, with no preacher narrowing and no invented counts.
- Given a missing, foreign or malformed campaign id, when the admin reads or transitions it, then the answer is `404 campaign_not_found`.
- Given a create request, when a field is invalid, then the insert is not attempted and the error code names that field with `400`.
- Given a valid create request, when it is saved, then the row is `DRAFT` with `created_by` set and `gap_duration`/`max_attempts` from the input or the documented default.
- Given `DRAFT → ACTIVE`, `ACTIVE → COMPLETED`, `DRAFT → CANCELLED` or `ACTIVE → CANCELLED`, when no other request moved the row, then the update returns the new row.
- Given a stale status or a terminal campaign, when a transition is sent, then it is `409 campaign_status_conflict` and the status is not written.
- Given a Volunteer, when any operation is called, then it is `403 forbidden` before a read or write.

##### Implementation Notes

###### Exported surface

| Export | Signature |
|---|---|
| `CampaignRow` | `Database["public"]["Tables"]["dialer_campaigns"]["Row"]` |
| `CampaignStatus` | `"DRAFT" \| "ACTIVE" \| "COMPLETED" \| "CANCELLED"` |
| `CampaignTransitionAction` | `"start" \| "complete" \| "cancel"` |
| `CreateCampaignInput` | `{ name; description?; campaignDate; campaignTime?; gapDuration?; maxAttempts? }` |
| `listCampaigns` | `(staff: StaffContext) => Promise<CampaignRow[]>` |
| `getCampaign` | `(staff: StaffContext, campaignId: string) => Promise<CampaignRow>` |
| `createCampaign` | `(staff: StaffContext, input: CreateCampaignInput) => Promise<CampaignRow>` |
| `transitionCampaign` | `(staff: StaffContext, campaignId: string, action: CampaignTransitionAction) => Promise<CampaignRow>` |

###### Error codes

| Code | HTTP | Raised by | Trigger |
|---|---|---|---|
| `forbidden` | 403 | all four | `requireRole` refuses a Volunteer |
| `campaign_not_found` | 404 | read, transition | malformed id, or no row in this program |
| `invalid_name` | 400 | create | name empty after trim, over 120 characters, or not a string |
| `invalid_description` | 400 | create | description present but not a string or null |
| `invalid_campaign_date` | 400 | create | not `YYYY-MM-DD`, or not a real calendar date |
| `invalid_campaign_time` | 400 | create | not `HH:MM` 24-hour time (blank is accepted as null) |
| `invalid_gap_duration` | 400 | create | not an integer, or outside 5–300; `null` is invalid |
| `invalid_max_attempts` | 400 | create | not an integer, or outside 1–10; `null` is invalid |
| `invalid_campaign_action` | 400 | transition | runtime action outside the union |
| `campaign_status_conflict` | 409 | transition | the conditional update matched no row that still exists |
| `campaign_read_failed` | 500 | list, read, transition re-read | PostgREST read error |
| `campaign_write_failed` | 500 | create, transition | PostgREST insert/update error |
| `campaign_list_truncated` | 500 | list | the page budget ran out on a full final page |

###### Transition matrix

| Action | Legal source | Result | Any other source, including terminal |
|---|---|---|---|
| `start` | `DRAFT` | `ACTIVE` | `409 campaign_status_conflict` |
| `complete` | `ACTIVE` | `COMPLETED` | `409 campaign_status_conflict` |
| `cancel` | `DRAFT`, `ACTIVE` | `CANCELLED` | `409 campaign_status_conflict` |

###### The race guard

The update carries the source status as a predicate: `.eq("status", …)` for the single-source moves and `.in("status", …)` for `cancel`. PostgREST applies the predicate in the same statement as the write, so a row that moved after the caller read it matches zero rows. `null` from `maybeSingle()` is therefore never treated as success: the service re-reads the row to distinguish a vanished campaign (`404`) from a moved one (`409`), and never retries the update.

###### What this layer does not prove

There is no unit runner in this repo and no `/api/dialer/**` route calls these functions yet, so `pnpm test:static` proves the types, the import boundaries and the lint contract only. No row was written and no transition was executed by an automated check; the runtime behaviour described above is unproven until the API layer's route sweep and the UI layer's campaign spec exercise it.

The campaign list pages through `lib/supabase/paging.ts`, but the pager itself is only type-checked. The first runtime proof will be the API layer's list route, which is also the first caller to exercise it.

The API and UI layers still owe: the route-level mapping from a fixed path to `CampaignTransitionAction`, the `authzErrorResponse` handler wrapper, the client form's `fetch` payload shape, the `DRAFT`/`ACTIVE`/`COMPLETED`/`CANCELLED` display, and the gap presets (5/10/20/30/60) whose values this layer accepts but does not enumerate.

`description` is trimmed but has no length cap: neither the story nor the column sets one, and inventing a limit here would refuse input the schema accepts. If the admin surface needs a cap, it is a deliberate validation rule for that surface, not a default this layer should guess.

##### Spec Change Log

##### Review Triage Log

##### Verification

**Commands run:**
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — "Monorepo guardrails passed." with the four pre-existing type-import warnings in `lib/auth-context.tsx`, `components/auth-hash-callback.tsx`, `components/invite-user-form.tsx` and `components/staff-auth-shell.tsx`, plus the vacuous `[verify-dialer-route-coverage]` check for the still-absent `apps/folk/app/api/dialer/**`.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — "✖ 16 problems (0 errors, 16 warnings)"; all sixteen warnings are pre-existing and in files this layer did not touch.

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- No e2e command was run. This layer has no route or page, another runner may hold the shared seeded database, and the story's `pnpm test:e2e campaign-campaigns` scope belongs to the API and UI layers.
- No runtime smoke test was possible: the module is `server-only`, has no route, and the repo has no unit runner. See "What this layer does not prove".

**Post-run state:** no database was contacted, so no row was created or changed.
