---
ticket: 8
status: done
type: feature
v6_key: "1-8-conflict-aware-weighted-assignment-write"
v6_status: "done"
title: 'Conflict-aware assignment write on the assign-contacts screen'
created: '2026-10-27'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/tickets/epic-campaign-setup/tickets/story-assign-contacts-selection-surface-plan.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-8-assign-write-api.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-8-assign-write-server.md'
  - '{project-root}/docs/architecture/testing.md'
---

**Traces:** R14, R18, R19, R20, R21, R22

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.7 shipped the assign-contacts surface with its primary action
disabled at every count, carrying an inline sentence that the conflict check and
the write arrive with the assignment step. The service (`precheckAssignments`,
`writeAssignments`) and both routes now exist, so that stub is the only thing
between the admin and a real batch write — and it is also the only screen where
AD-11's contract can be kept or broken: the button's count must be the count that
will actually be written, conflicts must be a readable decision rather than a
uniqueness error, and an explicit skip/move choice must be the only thing that
starts a write.

**Approach:** `components/campaign/assign-contacts-select.tsx` gains the write
flow on top of its existing selection, picker and preview. `Assign N contacts`
is enabled whenever `N > 0`, runs `POST …/assignments/precheck` on every click,
and then either writes `mode: "move"` directly (no conflicts) or opens one
dialog that lists every conflict by contact name, current caller and status with
exactly two choices — `Skip them · assign K contacts` and `Move them · assign N
contacts` — plus a close that writes nothing. Callers are sent as `userId` in
picker order; weights remain write-time only. A `201` prints
`Assigned N contacts · 1 skipped`, clears the selection and the caller rows and
re-reads the current contact page. Any refusal renders the server's `code —
error` and leaves the selection and callers intact.

## Boundaries & Constraints

**Always:**
- `Assign N contacts` is enabled at `N > 0` and disabled at zero, which keeps
  the 1.7 zero-selection row unchanged. It is also disabled while a pre-check
  or a write is in flight, and it never fires twice.
- The primary button's count is the selection size until a conflict decision
  exists, and the chosen decision's confirmed-set size afterwards (skip → the
  unassigned count, move → `N`). Each dialog choice carries its own resulting
  count, so no count is displayed against an undecided mode.
- Every click pre-checks first. `conflicts.length === 0` writes immediately with
  `mode: "move"` and no dialog; `conflicts.length > 0` opens the dialog and
  writes nothing until a choice is made.
- The dialog lists **every** conflict — contact name, current caller name, and
  the stored status — and offers exactly two writes plus a cancel/close. Escape,
  the X and `Cancel` write nothing.
- The write body is `{ contactIds, callers: [{ userId, weight }], mode }`, with
  callers in the picker's order and weights parsed from the picker's text.
- A `201` prints the server's `written` and `skipped`, clears the selection, the
  picker and the preview, and bumps the contact read so already-assigned rows
  are re-rendered from the service.
- A refusal (`403 caller_not_assignable`, `409 conflicts_require_decision`,
  `409 nothing_to_assign`, `409 caller_inactive`, `409 campaign_not_assignable`,
  `400 …`) renders `code — error` in a `role="alert"` and leaves the selection,
  the callers and the decision intact so the admin can retry.
- Weights are still UI state only; nothing about them is stored or reused.

**Never:**
- No second split computation, no local conflict inference, no optimistic row.
- No default mode. Neither choice is preselected, prefilled or reachable by
  pressing Enter on open, and closing the dialog never writes.
- No `callerId` in the write body — the picker's identity is the staff
  `userId`, and promotion to `dialer_callers` is the service's.
- No client-side campaign-status gate: a terminal campaign is refused by the
  service and the refusal is rendered. The page keeps its 1.7 behaviour of
  hiding the entry link without refusing direct navigation.
- No contact-table column showing assignment state; re-reading the page is the
  whole of the "already assigned" feedback.
- Do not touch `lib/**`, `apps/folk/app/api/**`, `components/header.tsx`, the
  proxies, `public/sw.js`, `e2e/fixtures/**`, `e2e/auth/**`,
  `playwright.config.ts` or `package.json`.
- Do not weaken `campaign-assign-select.spec.ts`: the zero-selection disabled
  button, the desktop gate and the preview row all stay as they are.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Clean selection | 2 selected, 1 caller, no conflicts | Button `Assign 2 contacts`; pre-check answers empty; write `201`; `Assigned 2 contacts`; selection and callers cleared | — |
| Conflicted selection | 3 selected, 1 already assigned, 2 callers | Button `Assign 3 contacts`; amber line names `1 contact… already assigned`; dialog lists that one row | — |
| Skip | Dialog, `Skip them · assign K contacts` | Writes `mode: "skip"`; button reads `Assign K contacts` for the decision; receipt `Assigned K contacts · M skipped` | — |
| Move | Dialog, `Move them · assign N contacts` | Writes `mode: "move"`; every selected contact lands on the new split; receipt `Assigned N contacts` | — |
| Decision retry | Write refused after a skip choice, selection unchanged | Button still reads `Assign K contacts`; a retry re-pre-checks and re-uses the decision only if the conflict list is identical | Named refusal; state kept |
| Conflict list changed under the decision | A new contact became assigned | The decision no longer matches; the dialog opens again for a fresh choice | — |
| Close the dialog | Escape / X / `Cancel` | No request, no row; amber line stays | — |
| Pre-check in flight | Button clicked | `Checking conflicts…`, button disabled, second click is ignored | — |
| Write in flight | Choice clicked | `Assigning N contacts…`, both choices disabled | — |
| Zero selection | No ticks | `Assign 0 contacts` disabled, no dialer write | — |
| No caller chosen | N selected, picker empty | Button enabled; nothing is sent; inline `Add at least one caller before assigning.` | Local guard |
| Invalid weight | `0`, `1.5`, empty | Nothing is sent; the existing weight alert and `Weights must be whole numbers of 1 or more.` | Local guard |
| Out-of-set caller | `userId` outside AD-3 | — | `403 caller_not_assignable`, named |
| Inactive caller | Deactivated profile | — | `409 caller_inactive`, profile left inactive |
| Terminal campaign | `COMPLETED` / `CANCELLED` direct URL | Surface renders; the write is refused | `409 campaign_not_assignable`, names the status |
| Everything is a conflict | Skip with a fully assigned selection | — | `409 nothing_to_assign` |
| Missing mode | API call with conflicts and no `mode` | — | `409 conflicts_require_decision`, names each conflict |
| Server unreachable | Network failure | Inline `Unable to reach the server…`; selection and callers kept | Named message, never a fake success |

## Human Decisions

1. **The design's amber line cannot say "will be skipped".** Frame 324 reads
   "5 selected contacts are already assigned and will be skipped", which is the
   skip outcome presented as a fact. The story requires an explicit choice, so
   the line names the conflict count and says the choice is pending; the skip
   outcome only appears once skip has been chosen (or in the dialog's own
   button label). The colour is the same: `--grid-warning-ink` is the app's only
   amber ink token (`#F97F29`, the design's value).

2. **The button count is the decision's count, not the design's 120.** The
   design shows `Assign 120 contacts` above a `125 of 272 selected` line
   because its own warning already presumes skip. Here the button reads `N`
   until a decision exists (which is exactly what a no-conflict write writes),
   reads the unassigned count after a skip decision, and reads `N` after a move
   decision. Before the choice, any single number would be a guess; the dialog
   is where both numbers are shown, each on the choice that produces it.

3. **Every click pre-checks, and a decision is bound to a conflict list.** The
   write re-runs the pre-check inside its transaction, so the client's pre-check
   is UX, not safety. Re-asking on every click keeps the list fresh; a recorded
   skip/move decision is re-used only when the fresh conflict set is byte-equal
   to the one it was made against. A concurrent assignment therefore reopens the
   dialog instead of silently applying an old choice — and a retry after a
   refusal does not nag with a second dialog for a decision the admin just made.

4. **A zero-caller or invalid-weight click is refused on the screen.** The
   server would answer `400 invalid_caller_list` / `400 invalid_weight`, but
   those are the surface's own preconditions and the preview already withholds
   its request for the same reasons. Nothing is sent, nothing is written, and
   the message is the same sentence the weight alert uses. Every *state* refusal
   — membership, activity, campaign status, mode — comes from the server.

5. **The dialog is the `Dialog` primitive, not `AlertDialog`.** `AlertDialog`
   is the lifecycle confirmations' one-action shape (`campaign-lifecycle-actions`
   uses it); this needs two equally-weighted writes, a cancel, and a close that
   all leave the dialog open until one is chosen. Neither write is styled as the
   safe default, and the description says in words that closing writes nothing.

6. **No client-side campaign-status gate.** Story 1.7 decided the detail page's
   link is absent for a terminal campaign and that direct navigation still
   renders the surface. Adding a status prop now would change the page's
   contract; the service's `409 campaign_not_assignable` is rendered instead,
   which is also the only way to catch a campaign completed in another tab.

7. **The success line is the server's receipt.** `written` and `skipped` come
   from the response, so a skip that only partly applied (a concurrent write
   added a conflict inside the transaction) reports the real numbers rather than
   the count that was on the button. The line omits `· N skipped` at zero.

8. **A local write failure keeps everything.** The selection, the picker, the
   weights and the recorded decision survive a refusal or a network failure, so
   `Try again` is a second click, not a rebuild. Only a `201` clears state.

</frozen-after-approval>

## Code Map

- `components/campaign/assign-contacts-select.tsx` — the pre-check, the
  conflict dialog, the write, the in-flight guard, the receipt and the refusal
  rendering; the 1.7 grid, facets, pager, picker and preview are unchanged
  except for the new state they now feed.
- `components/campaign/assign-contacts-types.ts` — four mirrored client types:
  `AssignmentConflictView`, `AssignmentPrecheckView`, `AssignmentWriteModeView`,
  `AssignmentWriteResultView`.
- `e2e/specs/campaign-assign-write.spec.ts` — eleven tests: the pre-check's
  named conflict, skip, move, the weighted split, two UI flows, and five
  refusals (out-of-set caller, terminal campaign, missing mode, nothing to
  assign, inactive caller).
- `lib/dialer/assignments.ts` — `precheckAssignments`, `writeAssignments`
  (read-only here).
- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/assignments/{precheck,}/route.ts`
  — the two writes the surface calls (read-only here).
- `e2e/fixtures/dialer-campaign.ts` — `createDisposableCampaign` /
  `deleteDisposableCampaign` (read-only here).
- `components/ui/{dialog,table,button,input,checkbox}.tsx` — the primitives
  reused (read-only here).

## Tasks & Acceptance

**Execution:**
- [x] `components/campaign/assign-contacts-types.ts` — the four new client types.
- [x] `components/campaign/assign-contacts-select.tsx` — the write flow, the
  conflict dialog, the button count per decision, the in-flight guard, the
  receipt and the named refusals.
- [x] `e2e/specs/campaign-assign-write.spec.ts` — eleven tests with a disposable
  campaign, promoted-caller cleanup and assignment-first delete order.
- [x] `_bmad-output/initiative-folk-hkmc/tickets/epic-campaign-setup/tickets/story-conflict-aware-weighted-assignment-plan.md` — this
  record.

**Acceptance Criteria:**
- Given a pre-check over an assigned and an unassigned contact, then exactly one
  conflict is returned, naming that contact, its current caller and `PENDING`.
- Given a conflict, then nothing is written until skip or move is chosen; closing
  the dialog leaves the campaign's row count unchanged.
- Given `mode: "skip"`, then `written` is the unassigned count, `skipped` the
  conflict count, and the previously assigned contact keeps its caller.
- Given `mode: "move"`, then the `(contact, campaign)` row is updated, exactly
  one row exists for it, and the pre-check names the new caller afterwards.
- Given six contacts and weights `2` and `1`, then the split is `[4, 2]`, sums
  to six, and the table holds four and two rows per caller.
- Given two contacts and one caller on the screen, then `Assign 2 contacts`
  writes, `Assigned 2 contacts` appears, the selection reads `0 of N selected`,
  the picker empties, and a follow-up pre-check names both contacts.
- Given a conflicting selection on the screen, then the dialog names the contact
  and its caller, Escape writes nothing, and `Move them · assign 2 contacts`
  lands both rows on the replacement caller.
- Given a caller outside the assignable set, then `403 caller_not_assignable`
  names it and no row is written.
- Given a `COMPLETED` campaign, then `409 campaign_not_assignable` names the
  status and no row is written.
- Given conflicts and no `mode`, then `409 conflicts_require_decision` names the
  contact and its current caller, and only the original row exists.
- Given a skip over a fully assigned selection, then `409 nothing_to_assign`.
- Given a deactivated caller, then `409 caller_inactive` names it and the
  profile is still `is_active = false` afterwards.
- Given `pnpm test:e2e campaign-`, then 53 tests run (4 role setups + 49 spec
  tests) and all pass.

## Implementation Notes

### The two choices

The dialog is opened by a pre-check whose `conflicts` array is non-empty. Its
body is a three-column table — `Contact`, `Currently assigned to`, `Status` —
built from the pre-check payload, so every conflict the service named is on
screen. The footer holds `Cancel`, `Skip them · assign K contacts` and
`Move them · assign N contacts`, where `K = assignableCount` and `N` is the
selection size. Choosing either records a `WriteDecision` keyed by
`selection|sorted conflict ids` and posts
`{ contactIds, callers: [{ userId, weight }], mode }`; cancel, Escape and the X
only clear the prompt. The description states the consequence: "closing this
dialog writes nothing."

### The button count per mode

| State | Button |
|---|---|
| No pre-check yet, no decision | `Assign N contacts` (N = selection) |
| Pre-check clean | `Assign N contacts` → writes `move` immediately |
| Pre-check conflicted, no decision | `Assign N contacts` (the dialog carries both counts) |
| Decision `skip` | `Assign K contacts` (K = unassigned) |
| Decision `move` | `Assign N contacts` |
| Pre-checking | `Checking conflicts…` (disabled) |
| Writing | `Assigning N contacts…` (disabled) |
| Zero selection | `Assign 0 contacts` (disabled) |

The count is `writeCount`, so the label and the payload are computed from the
same decision. A decision is dropped as soon as the selection changes, because
the pre-check snapshot it was bound to is keyed to the selection fingerprint.

### The in-flight guard

`isPrechecking` and `inFlightMode` are separate pieces of state, and the button
is disabled when either is set. `beginAssignment` returns early on `isBusy`, so
a double click cannot post twice; the dialog's two choices are disabled while
`inFlightMode` is set. A refusal clears `inFlightMode` before rendering its
message, which is what re-enables the retry.

### Error and receipt surfaces

The refusal renders `code — error` in a bordered `role="alert"` above the
button, reusing the 1.7 surface's `errorMessage` helper so a dialer refusal looks
the same here as on the contact read. The receipt renders in a `role="status"`
block reading `Assigned 3 contacts` or `Assigned 3 contacts · 1 skipped`. Both
sit in the `Assign to` panel, between the preview and the button.

### The e2e fixture and cleanup order

Assignments reference the campaign with `ON DELETE RESTRICT`, and caller
profiles reference the promoted staff users the same way, so the order is fixed:
`dialer_assignments` for the campaign → the caller profiles whose `user_id` was
absent before the test → the campaign. All three go through the loopback-guarded
SQL endpoint (`POST /pg/query`, table owner), because `service_role` holds no
`DELETE` on any dialer table. Promoted profiles are found by diffing
`dialer_callers.user_id` before and after the test, so a caller the seed (or
another spec) already owned is never touched. Every test does this in a
`finally`; the run left `dialer_assignments`, `dialer_callers`,
`dialer_campaigns` and `dialer_contact_profiles` at zero rows.

The conflict fixtures are created through the assignment route itself
(`mode: "move"` on one contact), so the pre-check reads rows the real write
produced rather than hand-inserted ones. Expected conflict names, caller names
and split counts are read from the responses, never hard-coded.

### Layout and the visual pass

The panel keeps frame 324's order: preview, hint, primary action. The hint line
turns amber only while a pre-check's conflicts are on screen. The dialog is
`sm:max-w-2xl`; at the narrower `sm:max-w-xl` the footer's three buttons forced
the grid's content track wider than the dialog's padding box, which pushed the
conflict table past the card's right edge. The wider card plus `sm:flex-wrap` on
the footer fixed it.

A 1440×1000 pass over a throwaway campaign with three selected contacts, one
already assigned and callers weighted `2:1` measured
`document.documentElement.scrollWidth === clientWidth` with the dialog open, and
the dialog showed the conflict row plus `Skip them · assign 2 contacts` and
`Move them · assign 3 contacts`. The receipt pass read `Assigned 3 contacts`,
`0 of 253 selected`, `No callers chosen yet.` and `Assign 0 contacts` disabled.

## Spec Change Log

- No frozen intent changed. This layer is the UI half of Story 1.8; the service
  and route halves are `1-8-assign-write-server.md` and `1-8-assign-write-api.md`.
- Story 1.7's Human Decision 7 ("the primary action is disabled at every count
  in this layer") is superseded by this layer, as that decision said it would be:
  the button is now live at `N > 0`, and the inline "arrives with the assignment
  step" sentence is gone.

## Review Triage Log

## Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e campaign-` (the packet's VERIFICATION
  command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0, on the final tree.
  - `pnpm guardrails` — `Monorepo guardrails passed.` and
    `[verify-dialer-route-coverage] All 14 route(s) covered by denial sweep.`,
    with the four pre-existing `@/lib/authz` type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen
    pre-existing and in files this layer did not touch.
- `pnpm test:e2e:list campaign-assign-write` — `Total: 15 tests in 5 files`
  (4 role setups + 11 spec tests), so the story's filter selects real tests.
- `pnpm test:e2e campaign-` — **PASS**, exit 0, `53 passed (2.0m)`: the four role
  setups, the nine 1.7 assign-select tests unchanged, the eleven new tests, and
  the twenty-nine other campaign tests. No `✘` mark anywhere. Run three times in
  this session (plus two narrower runs of the new spec) with no database reset
  between runs; the last was on the tree this record describes.
- `git rev-parse --short HEAD` at verification time: `0a6ab2a`;
  `@playwright/test` `^1.62.0`; `baseURL` `http://127.0.0.1:3000`; workers `1`.

**Spec tests added (`campaign-assign-write.spec.ts`):**
- `the assignment pre-check — an Admin › names every already-assigned contact and its current caller`
- `the assignment write — an Admin › writes only the unassigned contacts when the decision is skip`
- `the assignment write — an Admin › moves a conflicting row instead of inserting a second one`
- `the assignment write — an Admin › splits a weighted batch by floor division and writes the whole set`
- `the assign-contacts screen — an Admin › assigns an unconflicted selection and reports the receipt`
- `the assign-contacts screen — an Admin › writes nothing until the conflict dialog's skip or move is chosen`
- `the assignment refusals — an Admin › refuses a caller outside the assignable set by name and writes nothing`
- `the assignment refusals — an Admin › refuses a completed campaign`
- `the assignment refusals — an Admin › requires skip or move when the selection has conflicts`
- `the assignment refusals — an Admin › refuses a skip that would write nothing`
- `the assignment refusals — an Admin › refuses an inactive caller and never reactivates it`

**Spec tests kept, unchanged:** `campaign-assign-select.spec.ts` keeps all nine
tests, including `Assign 0 contacts` disabled, the desktop gate and the
`4`/`2` preview. `campaign-callers`, `campaign-campaigns`, `campaign-surfaces`
and `campaign-survey` all pass inside the same run. No existing selector was
renamed, scoped differently or loosened.

**Post-run state:** `public.dialer_assignments`, `public.dialer_callers`,
`public.dialer_campaigns`, `public.dialer_contact_profiles` and
`public.dialer_survey_questions` hold zero rows after the gated run.

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0
  without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `campaign-`, and
  the full suite belongs to the join layer.
- `pnpm test:e2e:determinism` was not run. The packet restricts e2e to
  `campaign-`, and the repository defers determinism to Epic 4, Story 4.2. The
  new spec did run three times back to back with no reset and no leftover rows.
- `pnpm test:airtable-removal` was not run. It is a known pre-existing failure
  on this branch and is unrelated to these files.

## What this layer does not prove

- **The dialog's own `Skip them` path is unasserted in the browser.** The UI test
  drives `Move them`; skip is proved at the API level and its button label is
  asserted, but no browser row clicks it. The code path is the same
  `runWrite(mode)` call with a different literal.
- **The local guards are unasserted.** `Add at least one caller before
  assigning.` and `Weights must be whole numbers of 1 or more.` need a click with
  an empty/invalid picker; no spec does that, and the weight alert is 1.7's.
- **A refusal rendered in the surface is unasserted.** The e2e proves each
  refusal over HTTP, and the surface prints `code — error`; no browser row makes
  the screen show `409 campaign_not_assignable` (it would need a campaign
  completed between page load and click).
- **The decision-retry path is unasserted.** Re-clicking after a refused write
  with the same selection re-uses the recorded decision without a dialog. Only
  the code and the `lastDecision` key comparison carry that; no spec forces a
  refusal and then retries.
- **A concurrent conflict appearing between pre-check and write is unasserted.**
  The dialog reopening for a changed conflict list is a key comparison; proving
  it needs a second writer inside one test.
- **The `409 caller_inactive` path through the picker is unasserted.** The
  picker never offers a deactivated caller, so the browser cannot trigger it;
  the API row proves the refusal and the no-reactivation rule.
- **Auto-promotion's display name is only implicitly proved.** The tests assert
  the promoted profile's `user_id` and that the conflict names the picker's
  label; they do not assert `display_name`.
- **`nothing_to_assign` and `conflicts_require_decision` are API-only.** Both are
  unreachable from the surface without a stale selection (the screen catches
  them only after a concurrent write).
- **The 401 redirect on this page is unasserted.** It follows the other campaign
  pages' pattern; no spec in this filter covers a signed-out visit.
- **Dark mode was not checked.** The visual pass was light mode only; the new
  elements reuse `--border`, `--muted`, `--card`, `--destructive`,
  `--program-text` and `--grid-warning-ink`, all of which have dark values.
- **`assign-contacts-types.ts` still mirrors the service contract by hand.** The
  four new types have the same failure mode 1.7 recorded: a field renamed in
  `lib/dialer/assignments.ts` will not reach the client until this file is
  updated.

## Original story (v6)

As an Admin, Preacher or Assistant,
I want every already-assigned contact named before anything is written, and one transaction that writes only the confirmed set,
So that I can move or skip conflicts deliberately and never get a partial batch.

**Requirements:** FR15, FR19, FR20, FR21, FR22, FR23 · AD-3, AD-11 · UX-DR9 · NFR8

**Design:** [`figcraft://node/324`](figcraft://node/324) (conflict warning,
weighted split, `Assign 120 contacts`).
**Design contract:** the primary button's count is the count that will actually
be written; conflicts are a readable list, not a uniqueness error (UX-DR9).

**Acceptance Criteria:**

**Given** a selection containing contacts already assigned in that campaign
**Then** the pre-check returns every conflict by contact name and current caller
**And** nothing is written until the assigner chooses skip or move.

**Given** **skip**
**Then** only the unassigned contacts are distributed and the button count equals the rows written.

**Given** **move**
**Then** the existing `(contact_id, campaign_id)` row is updated to the new caller; no second row is created.

**Given** a confirmed set of N and weighted callers
**Then** each caller receives `floor(N × weight ÷ total weight)`, leftovers go one at a time to the largest remainders (tie: higher weight, then list order), and the counts sum exactly to N.

**Given** a destination caller outside the assignable set
**Then** the request is refused with `403` naming that caller and no rows are written.

**Given** an inactive caller
**Then** the request is refused with the named inactive state; nothing is reactivated.

**Given** a failure part-way through the batch
**Then** the transaction rolls back, the offending rows are named, and no partial success is reported.

**Given** a `DRAFT` campaign
**Then** assignment is allowed; given `COMPLETED` or `CANCELLED`, it is refused.

**Test scope:** `pnpm test:static`; `pnpm test:e2e campaign-assign-write`. The
spec may reuse `e2e/fixtures/bulk-contacts.ts` but must restore any renamed
fixture in a `finally`, per `matrix-coverage-map.md`.

**Implementation note (2026-10-27).** A confirmed write now starts the campaign
in the same action: after the batch lands the client requests `start`, and an
already-`ACTIVE` campaign is not transitioned again. If the assignment succeeds
and the start fails, only the start is reported as failed. The assign-contacts
surface is composed from `components/grid` (frame 324) without changing
`components/grid/**`. Recorded in
[`story-epic-1-amendments-campaign-edit-the-plan.md`](story-epic-1-amendments-campaign-edit-the-plan.md).

**Split point if this exceeds one context:** (a) the pre-check endpoint and
conflict UI, then (b) the transactional weighted write and its named refusals.
The pre-check is read-only and safe to land first.

---

The server pre-check that names every conflict, the skip/move choice, one transaction that writes only the confirmed set, floor + largest-remainder weights, auto-promotion, and named refusals for out-of-set or inactive callers.

**Dispatch notes (v6):**

DESIGN LINKS (1 frame in campaign.figcraft): figcraft://node/324
Read SPEC.md CAP-5, ARCHITECTURE-SPINE.md AD-3, AD-11, AD-16, data-model.md dialer_assignments, architecture.md §1a, ux-flows.md §6, and epics.md Story 1.8.
CONFLICTS ARE NAMED BEFORE ANY WRITE. The pre-check returns contact name + current caller for every selected contact already assigned in the campaign. Nothing is written until the assigner chooses skip or move. The primary button's count is the count that will actually be written (frame 324's "Assign 120 contacts" is this rule).
THE UNIQUE KEY IS (contact_id, campaign_id). Assignment is a move: update the existing row, never insert a second one. The constraint is the backstop; the readable conflict list is the feature.
WEIGHTS ARE WRITE-TIME ONLY. N = confirmed set size. Each caller gets floor(N × weight ÷ total weight); leftovers go one at a time to the largest remainders, ties by higher weight then list order. Counts must sum exactly to N. No weights column, no weights table.
ONE TRANSACTION. Re-run the pre-check inside it, insert exactly the confirmed set, and roll the whole batch back on any failure. No partial success. Report offending rows by name. Out-of-set caller = 403 naming them; inactive existing caller = refused, never reactivated. DRAFT is allowed; COMPLETED/CANCELLED is refused.
FIXTURES: you may reuse e2e/fixtures/bulk-contacts.ts, but restore any renamed fixture in a finally. The generator is idempotent on exact deterministic names; a left-renamed row breaks the next run before any test.
Verify: pnpm test:static; pnpm test:e2e campaign-assign-write.

## Prior builds

### 1-8-assign-write-api.md

```yaml
title: 'Assignment pre-check and weighted write API routes'
type: 'feature'
created: '2026-10-27'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-8-assign-write-server.md'
  - '{project-root}/docs/architecture/testing.md'
```

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

##### Intent

**Problem:** `lib/dialer/assignments.ts` now holds both halves of Story 1.8 — `precheckAssignments` names every selected contact already assigned in the campaign, and `writeAssignments` applies the skip/move decision, auto-promotes callers, computes the weighted split and writes the batch in one RPC — but no route reaches either. Without an HTTP surface the assign-contacts screen would have to import a `server-only` module into the client graph, or re-derive the conflict list, the split and the refusals in a second implementation, which is the drift AD-11 exists to prevent. The AD-8 sweep also has no row for the two writes, so the routes the assign screen will call could ship with no boundary test.

**Approach:** Two route files under the campaign's `assignments/` segment. `POST …/assignments/precheck` is a thin delegate over `precheckAssignments`, returning the service's `{ conflicts, assignableCount, conflictCount }` unchanged. `POST …/assignments` is a thin delegate over `writeAssignments`, returning `201 { written, skipped, split }`. Both resolve `getStaffContext()` first, take `params` as a Promise, read the body through the shared `readJsonBody` (so a parse failure is `400 invalid_body`, not a 500), and funnel every throw through `dialerErrorResponse`. Neither route validates, defaults or reshapes anything the service owns — `mode` in particular is forwarded exactly as it arrived, `undefined` included, so the service's `409 conflicts_require_decision` survives. The sweep gains two `kind: "admin"` rows against a third disposable campaign, both sending `{}` to prove the gate without writing, plus six payload-contract tests for the two routes' named refusals.

##### Boundaries & Constraints

**Always:**
- The handler declares `export const dynamic = "force-dynamic"`, calls `await getStaffContext()` first, and returns `dialerErrorResponse(error)` from its catch.
- Both routes open with `getStaffContext()`, then `await context.params`, then the shared body reader, then the service. The gate runs before the body is parsed, so an unauthenticated malformed body is `401 unauthenticated`, not `400 invalid_body`.
- The body is opaque to the route. `contactIds`, `callers` and `mode` are handed to the service as they arrived; the service owns id validation, the campaign 404, the AD-3 scope refusal, weight validation, the mode check and every write-time refusal.
- `mode` is not defaulted in the route. A route that defaulted it would turn an undecided conflict list into a write, which is the one thing AD-11 forbids.
- Every route file has a sweep row whose `route:` is exactly the guardrail's directory-derived path, brackets included. Every existing row stays.
- Both owner sweep rows run against a campaign the fixture creates in `beforeAll` and removes in `afterAll` through `deleteDisposableCampaign`'s local `/pg/query` SQL. Both services resolve the campaign before reading a contact, so an absent id would be a 404 and would prove only that the gate admits the Admin.
- `pnpm test:static` and `pnpm test:e2e dialer-route` both pass.

**Never:**
- No route under `/api/dialer/caller/**` in this story, and no change to `lib/**`.
- No second validation, scope filter, split computation or conflict list in either route.
- The sweep never writes an assignment: `dialer_assignments.campaign_id` is `ON DELETE RESTRICT`, so a written row would block the fixture campaign's cleanup. Both owner rows send `{}` and are refused before any read or write.
- Do not edit `components/**`, `apps/folk/app/campaigns/**`, `public/sw.js`, the proxies, the migrations, `playwright.config.ts` or `package.json`.
- Do not weaken a gate to make a run pass.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Pre-check as an Admin | Admin session, real campaign, `{ contactIds: [uuid] }` | `200 { conflicts, assignableCount, conflictCount }`, nothing written | — |
| Pre-check with a conflict | Contact already assigned in the campaign | Conflict names the contact and the current caller's `display_name`, with the stored status | — |
| Pre-check as a Preacher / Assistant | Either session, real campaign | `200`, scoped by `campaignScope` | — |
| Pre-check as a Volunteer | Volunteer session | No read issued | `403 forbidden`, JSON body |
| Both, no session | No cookie | No staff context resolved | `401 unauthenticated` |
| Both, malformed campaign id | `"abc"` | No contact read | `404 campaign_not_found` |
| Both, missing or other-program campaign | Valid UUID with no row in `staff.programId` | No contact read | `404 campaign_not_found` |
| Both, body is not JSON | `"{not json"` | No service call | `400 invalid_body` (shared reader) |
| Both, body is a JSON array | `[]` | No service call | `400 invalid_body` (shared reader) |
| Both, empty or malformed selection | `{}`, `{ contactIds: [] }`, `{ contactIds: ["abc"] }` | No contact read | `400 invalid_contact_ids` |
| Both, out-of-set contact | Valid UUID with no row in the program, or another preacher's contact | No assignment read | `403 contact_not_assignable` naming the id |
| Write, no callers | `{ contactIds: [uuid] }` | No promotion, no RPC | `400 invalid_caller_list` |
| Write, bad weight | `weight: 0`, `-1`, `2.5` | No promotion, no RPC | `400 invalid_weight` |
| Write, unknown mode | `mode: "pause"` | No promotion, no RPC | `400 invalid_mode` |
| Write, conflicts, no mode | Any selection with an existing row and `mode` absent | No promotion, no RPC | `409 conflicts_require_decision` naming contact and current caller |
| Write, conflicts, `skip` / `move` | Any selection with an existing row | `201`, `written + skipped` equals the validated selection size | — |
| Write, confirmed set empty, `skip` | Every contact already assigned | No RPC | `409 nothing_to_assign` |
| Write, caller outside the set | Valid staff user outside `assignableCallers` | No assignment row | `403 caller_not_assignable` naming the caller |
| Write, inactive caller | Existing profile with `is_active = false` | No reactivation, no assignment row | `409 caller_inactive` naming the caller |
| Write, campaign left `DRAFT`/`ACTIVE` | `COMPLETED` or `CANCELLED` before the RPC | Whole batch rolled back | `409 campaign_not_assignable` naming the status |
| Write, RPC failure | Any other SQLSTATE | Whole batch rolled back | `500 assignment_write_failed`, "nothing was written" |
| Write, unreadable RPC result | Result not `{ written, skipped }` | Batch may have committed | `500 assignment_write_unverified` |

##### Human Decisions

1. **Two route files, no shared handler.** The pre-check and the write answer different shapes (`200` DTO vs `201` result) and the pre-check is useful alone — it is what makes the conflict list readable before the decision. A shared helper would only share the four-line prologue.
2. **Both routes return the service object verbatim.** `Response.json(precheck)` and `Response.json(result, { status: 201 })` mean the envelope is `AssignmentPrecheck`'s and `WriteAssignmentsResult`'s own contract. A route that nested or renamed them would create a second shape for the UI to reconcile.
3. **The route does not validate `contactIds`, `callers` or `mode`.** The service already refuses each with a named 400/403/409, and a route-side guard would either duplicate the rule or disagree with it. The payload tests assert the *service's* codes through the route, so "forwarded" is proven rather than assumed.
4. **`mode` is forwarded untouched, including `undefined`.** The service's `409 conflicts_require_decision` is the contract that nothing is written before the assigner chooses. Defaulting to `"move"` in the route — even though the service uses `move` as its own no-conflict default — would move the decision to the wrong layer.
5. **The owner rows are `400` gate proofs against a real campaign.** `{}` carries no `contactIds`, so both services refuse it before any read or write. A `200`/`201` owner row would need a contact and, for the write, an assignment row whose `campaign_id` is `ON DELETE RESTRICT` — the fixture's cleanup would then fail. The successful write belongs to the UI layer's `campaign-assign-write` spec, which can own its own fixture and clean up in dependency order.
6. **A third disposable campaign, not a widened second one.** Each fixture campaign is created and removed by the group that uses it, so a failure in one group cannot leave another without a campaign, and the pair is readable as a unit.
7. **`mode: "pause"` is the mode-pass-through test.** It is the only mode assertion that needs no assignment row: an unknown value reaches `normalizeAssignmentMode` and answers `400 invalid_mode`, which proves the route neither defaulted nor rewrote the field.

</frozen-after-approval>

##### Code Map

- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/assignments/precheck/route.ts` — `POST` through `precheckAssignments`.
- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/assignments/route.ts` — `POST` through `writeAssignments`.
- `apps/folk/app/api/dialer/_lib/request-body.ts` — `readJsonBody`, the shared `400 invalid_body` reader (read-only here).
- `lib/dialer/assignments.ts` — `precheckAssignments`, `writeAssignments`, `WriteAssignmentsInput`, `AssignmentPrecheck`, `WriteAssignmentsResult` and every named error (read-only here).
- `lib/dialer/scope.ts` — `dialerErrorResponse`, `requireCampaignAdmin`, `campaignScope` (read-only here).
- `lib/dialer/campaigns.ts` — `getCampaign`, the campaign 404 gate (read-only here).
- `lib/authz.ts` — `getStaffContext`, `AuthzError`, `authzErrorResponse` (read-only here).
- `e2e/specs/dialer-route-sweep.spec.ts` — two admin rows, a third fixture campaign pair, six payload-contract tests.
- `e2e/fixtures/dialer-campaign.ts` — reused unchanged (`createDisposableCampaign` / `deleteDisposableCampaign`).
- `scripts/verify-dialer-route-coverage.mjs` — read-only here; it needed no change (`All 14 route(s) covered`).
- `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-8-assign-write-api.md` — this record.

##### Tasks & Acceptance

**Execution:**
- [x] `.../assignments/precheck/route.ts` — `POST` pre-check, body forwarded, `AssignmentPrecheck` returned verbatim.
- [x] `.../assignments/route.ts` — `POST` write, `contactIds`/`callers`/`mode` forwarded, `201 WriteAssignmentsResult`.
- [x] `e2e/specs/dialer-route-sweep.spec.ts` — two `kind: "admin"` rows against a third disposable campaign, the third fixture pair, six payload contracts.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-8-assign-write-api.md` — this record.

**Acceptance Criteria:**
- Given an Admin and a real campaign, when they `POST` the pre-check with a selection, then the answer is `200 { conflicts, assignableCount, conflictCount }` with every conflict named by contact and current caller.
- Given an Admin and a real campaign, when they `POST` the write with a confirmed selection, then the answer is `201 { written, skipped, split }`, and `written + skipped` equals the validated selection size.
- Given `{}`, then both routes answer `400 invalid_contact_ids` and nothing is read or written.
- Given a body that is not a JSON object, then both routes answer `400 invalid_body`.
- Given an out-of-set contact, then both routes answer `403 contact_not_assignable` naming the id.
- Given `mode: "pause"`, then the write answers the service's `400 invalid_mode` — the route neither defaults nor rewrites the mode.
- Given a Volunteer, then both routes answer `403 forbidden` before any read.
- Given no session, then both routes answer `401 unauthenticated`.
- Given `pnpm guardrails`, then it sees a sweep row for each route file and prints `All 14 route(s) covered by denial sweep.`
- Given `pnpm test:e2e dialer-route`, then 81 tests run (4 role setups + 77 spec tests) and all pass.

##### Implementation Notes

###### Route table

| Method | Path | Gate | Success | Refusals |
|---|---|---|---|---|
| `POST` | `/api/dialer/admin/campaigns/[campaignId]/assignments/precheck` | `getStaffContext()` → `precheckAssignments`' `requireCampaignAdmin` (AD-2), then `getCampaign` (404), then `campaignScope` (AD-3), then `normalizeContactIds` | `200 { conflicts, assignableCount, conflictCount }` | `401 unauthenticated`; `403 forbidden`; `403 campaign_scope_missing`; `400 invalid_body`; `404 campaign_not_found`; `400 invalid_contact_ids`; `403 contact_not_assignable`; `500 campaign_read_failed` / `dialer_roster_read_failed` / `dialer_roster_truncated` / `contact_list_read_failed` / `contact_list_truncated` / `assignment_read_failed` / `assignment_read_truncated` |
| `POST` | `/api/dialer/admin/campaigns/[campaignId]/assignments` | the pre-check's gate, then `requireCallerWeights`, `normalizeAssignmentMode`, a re-run of `precheckAssignments`, `previewAssignmentSplit` weight validation, `promoteCallers`, the assignable-set assertion and the `assign_dialer_contacts` RPC | `201 { written, skipped, split }` | every pre-check refusal, plus `400 invalid_caller_list` / `invalid_weight` / `invalid_mode` / `invalid_rows`; `409 conflicts_require_decision` / `nothing_to_assign` / `caller_inactive` / `campaign_not_assignable`; `403 caller_not_assignable`; `500 caller_profile_missing` / `caller_write_failed` / `assignment_write_failed` / `assignment_write_unverified` |

Neither route exports any other method; Next answers `405` for `GET` on both.

**Order inside the handlers:** staff context → campaign id → body read → service. The service's own order is untouched, so nothing the route does can reorder a refusal. `getStaffContext()` is the first statement, so an unauthenticated request with an unparseable body is `401`, not `400`.

###### Reading the two bodies

Both routes use `_lib/request-body.ts`'s `readJsonBody`, the one shared reader. It catches `request.json()`'s throw and turns it into `AuthzError(400, "invalid_body")`, and it refuses a non-object payload (an array, `null`, a scalar) with the same code. The cast that follows is a typing convenience only — every field is validated by the service, which is why `{}` and `{ contactIds: ["abc"] }` reach the same named 400.

| Route | Fields the service reads | Fields the route touches |
|---|---|---|
| pre-check | `contactIds` | none |
| write | `contactIds`, `callers[]`, `mode` | none; `mode` is passed as `body.mode`, so an absent key stays `undefined` |

###### Sweep rows

| Method | `route:` (guardrail) | `url:` (request) | Owner statuses | Why that status |
|---|---|---|---|---|
| `POST` | `/api/dialer/admin/campaigns/[campaignId]/assignments/precheck` | `/api/dialer/admin/campaigns/<fixture id>/assignments/precheck` | `[400]` | `{}` has no `contactIds`, so the service refuses it with `400 invalid_contact_ids` before any read — the campaign exists, so the row proves the gate admits the Admin and nothing is written |
| `POST` | `/api/dialer/admin/campaigns/[campaignId]/assignments` | `/api/dialer/admin/campaigns/<fixture id>/assignments` | `[400]` | the same `{}` refusal reaches the write's own `normalizeContactIds`, before weight validation, promotion or the RPC |

The campaign is created in a third `beforeAll`/`afterAll` pair via `createDisposableCampaign(adminRequest, "assign write")` and removed with `deleteDisposableCampaign`. Both reuse the fixture's local-SQL cleanup; neither row writes a contact, caller or assignment, so the delete cannot be blocked by a foreign key. `dialer_assignments.campaign_id` is `ON DELETE RESTRICT`, which is the reason the successful write is not attempted here.

###### Payload contracts beside the rows

| Test | Asserts |
|---|---|
| `Assignment pre-check: the selection gate is the service's › is a 400 invalid_body for unparseable JSON` | the shared reader turns a parse failure into the caller's named 400, not a 500 |
| `… › is a 403 contact_not_assignable naming an out-of-set contact, and writes nothing` | an absent contact is refused by id, never silently dropped from a shorter list |
| `Assignment write: the pre-check runs inside the write › is a 400 invalid_body for a JSON array` | an array is valid JSON but not a request body |
| `… › is a 400 invalid_caller_list before any contact is read` | a selection with no callers is refused before the pre-check |
| `… › is a 403 contact_not_assignable naming an out-of-set contact, and writes nothing` | the write re-runs the pre-check instead of trusting the client |
| `… › forwards mode untouched: an unknown mode is the service's 400 invalid_mode` | the route neither defaults nor rewrites `mode`; the refusal is the service's |

###### What this layer does not prove

- **The `201` success path has no assertion in this gate.** A real write creates a `dialer_assignments` row whose `campaign_id` is `ON DELETE RESTRICT`, so the fixture's campaign delete would fail; the sweep cannot own that fixture without duplicating the cleanup contract. The `{ written, skipped, split }` envelope, `move` updating rather than duplicating, `skip`'s counts and the split's sum are the UI layer's `campaign-assign-write` spec.
- **The conflict decision is unasserted.** `409 conflicts_require_decision`, `409 nothing_to_assign`, `409 caller_inactive`, `403 caller_not_assignable`, `409 campaign_not_assignable` and auto-promotion all need either a pre-existing assignment row or a caller profile. The route forwards the inputs and returns the service's error unchanged — that plumbing is what these tests prove; the states are proven nowhere in this layer.
- **`mode` absent is only indirectly proven.** The `mode: "pause"` test proves the route does not rewrite the field, but a route that defaulted an *absent* mode would still pass every row here. The `409 conflicts_require_decision` assertion is the one that catches it, and it lives with the conflict fixture in the UI spec.
- **No Preacher or Assistant owner row.** Both rows run as Admin; AD-3's preacher predicate for these two routes is the service's and is unexercised by this sweep.
- **`pnpm test:e2e campaign-assign-write` matches no tests**, because that spec is the UI layer's. The packet's filter is `dialer-route`, which is what this layer ran.
- **`pnpm test:e2e:determinism` was not run.** The packet's verification is the single `dialer-route` filter and only one runner may be active; this file creates and removes three campaigns per run and writes nothing else.

##### Spec Change Log

None.

##### Review Triage Log

None.

##### Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e dialer-route` (the packet's VERIFICATION command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — `[verify-dialer-route-coverage] All 14 route(s) covered by denial sweep.` and `Monorepo guardrails passed.`, with the same four pre-existing type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen warnings are pre-existing and in files this layer did not touch.
- `pnpm test:e2e dialer-route` — **PASS**, exit 0. `81 passed (35.4s)` — the four role setup projects plus seventy-seven spec tests.
- `pnpm test:e2e:list dialer-route` — `Total: 81 tests in 5 files`, confirming the filter's scope before the run.

**Spec tests added (6):**
- `Assignment pre-check: the selection gate is the service's › is a 400 invalid_body for unparseable JSON`
- `… › is a 403 contact_not_assignable naming an out-of-set contact, and writes nothing`
- `Assignment write: the pre-check runs inside the write › is a 400 invalid_body for a JSON array`
- `… › is a 400 invalid_caller_list before any contact is read`
- `… › is a 403 contact_not_assignable naming an out-of-set contact, and writes nothing`
- `… › forwards mode untouched: an unknown mode is the service's 400 invalid_mode`

**Sweep rows added (2 rows, 6 cases):**
- `Denial sweep: POST /api/dialer/admin/campaigns/[campaignId]/assignments/precheck — {unauthenticated, non-owner (volunteer), owner (admin)}`
- `Denial sweep: POST /api/dialer/admin/campaigns/[campaignId]/assignments — {unauthenticated, non-owner (volunteer), owner (admin)}`

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `dialer-route`, and the full suite belongs to the join layer.
- `pnpm test:e2e campaign-assign-write` was not run: it selects no tests (see above).

**Post-run state:** `public.dialer_campaigns` holds zero rows after the run — all three fixture campaigns, this layer's and the two earlier groups', were removed in `afterAll`. No assignment, caller or contact row was created or changed.

**Scope note:** this story record sits at
`_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-8-assign-write-api.md`, which the api layer's
entry in `.hedgehog/core.yaml` does not list (the server layer's does). `hedgehog verify`
needs the path granted before it runs:

```bash
hedgehog override add STORY-1-8-ASSIGN-WRITE-API \
  --scope '_bmad-output/initiative-folk-hkmc/tickets/**' \
  --reason 'api layer records its story beside the code, as every prior layer did'
```

The packet's FIRST ARRIVAL block lists `apps/folk/app/api/dialer`, `e2e/auth` and `e2e/fixtures`
as absent; all three were already present, so no package shell was created and nothing outside
the packet's ALLOWED SCOPE was written.

### 1-8-assign-write-server.md

```yaml
title: 'Conflict-aware assignment write service layer'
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

**Problem:** The assignment screen can list what it may assign (Story 1.7) but nothing can tell it which selected contacts are already assigned in the campaign, and nothing can write the confirmed set. After Story 1.7 the pieces exist separately: `campaignScope` holds the AD-3 contact predicate and the assignable caller set, `promoteCallers` holds auto-promotion and the never-reactivate rule, `previewAssignmentSplit` holds the weighted distribution, and `assign_dialer_contacts` holds the transaction. Without one service that composes them, the API layer would build its own conflict list (and could trust a client-supplied one), re-derive the split, and have no single place that decides what "skip" and "move" mean. AD-11's guarantee — the primary button's count is the count that will actually be written — then has no owner.

**Approach:** Extend `lib/dialer/assignments.ts` with the write half. `precheckAssignments` gates on the admin surface, resolves the campaign through `getCampaign`, takes the contact predicate from `campaignScope`, validates the selection (non-empty, UUID-shaped, de-duplicated, every contact in the caller's AD-3 scope), and reads the campaign's existing assignment rows for exactly those contacts in one read per 200-id chunk, joined to the contact name and the current caller's `display_name`. It returns the conflict list and the two counts the button needs. `writeAssignments` re-runs that same pre-check on the same selection, refuses an undecided conflict list with `409 conflicts_require_decision`, derives the confirmed set from `skip` or `move`, validates the weights through `previewAssignmentSplit`, auto-promotes through `promoteCallers`, maps each user to their `dialer_callers.id`, computes the split with the same function, builds rows in a stable order and calls the RPC once. Nothing is written by PostgREST directly: a sequential write is not transactional, and AD-11 forbids a partial batch.

##### Boundaries & Constraints

**Always:**
- Both operations open with `requireCampaignAdmin(staff)`. A Volunteer is refused with `403 forbidden` before any read.
- Both operations resolve the campaign with `getCampaign(staff, campaignId)` before reading contacts. A malformed id, a missing row and another program's campaign are all `404 campaign_not_found`.
- The contact predicate is `campaignScope`'s: `kind: "program"` accepts every contact in the program; `kind: "preacher"` accepts only `contacts.assigned_preacher_id = scope.userId`. A Preacher or Assistant with no scope id keeps `403 campaign_scope_missing` and is never widened.
- `contactIds` must be a non-empty array of UUID-shaped strings. Entries are lowercased and de-duplicated in request order; a duplicate counts once.
- Every selected contact must exist in `staff.programId` and satisfy the AD-3 predicate. A foreign or absent one is `403 contact_not_assignable` naming the id. A contact is never silently dropped: the conflict list, `assignableCount` and the confirmed set all describe the full selection or the request fails.
- Contacts are read by id in chunks of 200 through the shared pager (AD-16), filtering `program_id`, never through a `.range()` loop of their own.
- Existing `dialer_assignments` rows for the selection are read by `contact_id` in chunks of 200, filtered by `program_id` and `campaign_id`, paginated (AD-16), and joined to `contacts(name)` and `dialer_callers(display_name)` in the select string. One read per chunk, no read per contact.
- Each conflict is `{ contactId, contactName, callerId, callerName, status }` in the selection order. `assignableCount` is the number of selected contacts with no row in this campaign; `conflictCount` is the length of the conflict list.
- `writeAssignments` re-runs `precheckAssignments` on the same selection. A conflict list supplied by a client is not an input, and the decision is made against rows as they are now.
- `mode` absent while the conflict list is non-empty is `409 conflicts_require_decision`, with every conflict named in the message by contact and current caller.
- Confirmed set: `move` = every validated contact; `skip` = only the contacts with no existing row. An empty confirmed set is `409 nothing_to_assign`.
- Every caller `userId` must be in `campaignScope(staff).assignableCallers`; one outside it is `403 caller_not_assignable` naming the caller, and no assignment row is written.
- Weights are validated by `previewAssignmentSplit` — at least one caller, each caller once with a non-empty id, each weight a positive safe integer. No second formula, no stored weight.
- Eligible callers are auto-promoted with `promoteCallers(staff, userIds)` before the split is computed. An existing inactive profile is `409 caller_inactive` naming the caller and is never reactivated; the whole batch is refused.
- Each caller user maps to their `dialer_callers.id`; the split is `previewAssignmentSplit(confirmedCount, [{ callerId: profileId, weight }])`.
- Rows are built in a stable order: callers in request order, contacts in the confirmed `contactIds` order, `sortOrder` restarting at 0 for each caller.
- The write is one `createSupabaseAdminClient().rpc("assign_dialer_contacts", { p_program_id, p_campaign_id, p_assigned_by, p_rows, p_mode })` call. This module issues no insert, update or delete on `dialer_assignments`; the only other write on this path is `promoteCallers`' `dialer_callers` insert.
- RPC failures map to named `AuthzError`s: `campaign_not_found`/`P0002` → `404 campaign_not_found`; `campaign_not_assignable` → `409 campaign_not_assignable`; `caller_not_assignable:<id>` → `403 caller_not_assignable` naming the caller; `caller_inactive:<id>` → `409 caller_inactive` naming the caller; `invalid_rows`/`invalid_mode` → `400`; anything else → `500 assignment_write_failed` whose message says the whole batch was rolled back and nothing was written.
- The result is `{ written, skipped, split }`. `written` is the RPC's written count, `skipped` is the contacts the `skip` decision left alone plus any the RPC skipped, so `written + skipped` equals the validated selection size. `split`'s counts sum to the confirmed set size.
- The module stays `import "server-only"`, double quotes, `@/*` imports, the service-role client and camelCase DTOs.

**Never:**
- Do not issue a PostgREST insert, update or delete for `dialer_assignments`. A sequence of PostgREST calls is not a transaction, and AD-11 forbids a partial batch.
- Do not insert a second row for a contact already assigned in the campaign. `unique (contact_id, campaign_id)` is the rule; a `move` updates the existing row.
- Do not trust, accept or merge a client-supplied conflict list, count or split.
- Do not store a weight, a split or an audience filter.
- Do not reactivate an inactive caller profile, and do not create, invite or promote a staff user who is not already an active member of the assignable set.
- Do not reassign a contact that is outside the caller's AD-3 scope to make a batch succeed.
- Do not add an `/api` route, page, component, migration, e2e spec, package manifest or Playwright config.
- Do not re-derive the split in the UI layer's shape: `previewAssignmentSplit` is the only distribution formula.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Pre-check, no assignment | 5 selected contacts, none assigned | `conflicts: []`, `assignableCount = 5`, `conflictCount = 0` | — |
| Pre-check, one conflict | Contact assigned to caller A, status `PENDING` | One conflict with contact name, A's `display_name`, `status = "PENDING"` | — |
| Pre-check, every contact assigned | 3 selected, 3 assigned | 3 conflicts, `assignableCount = 0` | — |
| Pre-check, conflicting caller deactivated | Assignment's caller has `is_active = false` | Conflict still named by the stored display name; the pre-check refuses nothing | — |
| Pre-check, duplicate ids | Same contact id twice | Counted once; de-duplicated in request order | — |
| Pre-check, empty selection | `[]` | No contact read | `400 invalid_contact_ids` |
| Pre-check, malformed id | `"abc"` | No contact read | `400 invalid_contact_ids` |
| Pre-check, absent or other-program contact | Valid UUID, no row in `staff.programId` | No assignment read | `403 contact_not_assignable` naming the id |
| Pre-check, other preacher's contact | Preacher scope, contact owned by another preacher | No assignment read | `403 contact_not_assignable` naming the id |
| Pre-check, Volunteer | Any request | No read | `403 forbidden` |
| Pre-check, malformed campaign id | `"abc"` | No contact read | `404 campaign_not_found` |
| Pre-check, missing or other-program campaign | Valid UUID, no row in `staff.programId` | No contact read | `404 campaign_not_found` |
| Pre-check, campaign read fails | `getCampaign` read fails | No contact read | `500 campaign_read_failed` |
| Pre-check, contact read fails | PostgREST error | No conflict list | `500 contact_list_read_failed` |
| Pre-check, contact read truncates | Full final page at the page budget | No short list | `500 contact_list_truncated` |
| Pre-check, assignment read fails | PostgREST error | No conflict list | `500 assignment_read_failed` |
| Pre-check, assignment read truncates | Full final page at the page budget | No short list | `500 assignment_read_truncated` |
| Write, no conflicts, no mode | 10 contacts, 2 callers | All 10 written; `mode` defaults to `move` | — |
| Write, conflicts, no mode | 3 of 10 already assigned | No promotion, no RPC call | `409 conflicts_require_decision` naming contact and current caller |
| Write, conflicts, `skip` | 3 of 10 already assigned | 7 rows submitted; `written + skipped = 10` | — |
| Write, conflicts, `move` | 3 of 10 already assigned | 10 rows submitted; the 3 existing rows are updated, no second row | — |
| Write, every contact conflicted, `skip` | 5 of 5 already assigned | No RPC call | `409 nothing_to_assign` |
| Write, invalid mode value | `"SKIP"` or any other string | No promotion, no RPC call | `400 invalid_mode` |
| Write, no callers | `[]` | No promotion, no RPC call | `400 invalid_caller_list` |
| Write, duplicate caller | Same `userId` twice | No promotion, no RPC call | `400 invalid_caller_list` |
| Write, weight not a positive integer | `0`, `-1`, `2.5`, `NaN` | No promotion, no RPC call | `400 invalid_weight` |
| Write, caller outside the assignable set | Valid staff user, another preacher's assignee | No assignment row | `403 caller_not_assignable` naming the caller |
| Write, inactive caller | Profile with `is_active = false` | No reactivation, no assignment row | `409 caller_inactive` naming the caller |
| Write, caller without a profile | Eligible staff user | Auto-promoted once, split uses the new `dialer_callers.id` | — |
| Write, split | N = 120, weights 3 / 2 / 2 | `52 / 34 / 34`, summing to 120 | — |
| Write, split remainder tie | Equal remainders, different weights | Higher weight takes the leftover first | — |
| Write, split remainder and weight tie | Equal remainders and weights | Earlier request position takes the leftover first | — |
| Write, row order | Two callers, six contacts | Caller 1's rows first with `sortOrder` 0..n-1, then caller 2's, contacts in selection order | — |
| Write, `DRAFT` campaign | Any valid selection | Assignment allowed | — |
| Write, `ACTIVE` campaign | Any valid selection | Assignment allowed | — |
| Write, `COMPLETED` or `CANCELLED` campaign | Any valid selection | No assignment row | `409 campaign_not_assignable` naming the status |
| Write, campaign vanished between reads | RPC raises `P0002` | No partial batch | `404 campaign_not_found` |
| Write, caller deactivated between promotion and RPC | RPC raises `caller_inactive:<id>` | Whole batch rolled back | `409 caller_inactive` naming the caller |
| Write, caller's profile removed between promotion and RPC | RPC raises `caller_not_assignable:<id>` | Whole batch rolled back | `403 caller_not_assignable` naming the caller |
| Write, RPC rejects the rows | RPC raises `invalid_rows` | Whole batch rolled back | `400 invalid_rows` |
| Write, RPC rejects the mode | RPC raises `invalid_mode` | Whole batch rolled back | `400 invalid_mode` |
| Write, any other RPC failure | Unrecognised SQLSTATE or message | Whole batch rolled back | `500 assignment_write_failed`, message says nothing was written |
| Write, unreadable RPC result | Result not `{ written, skipped }`, or counts that do not match the rows | Batch may have committed | `500 assignment_write_unverified`, message says the batch may have been written |

##### Human Decisions

1. **The write half lives in `lib/dialer/assignments.ts`.** That module already owns the split and the selection DTOs; a second module would make `previewAssignmentSplit` the only shared symbol and leave the skip/move decision homeless. The pre-check endpoint and the write share one file, one campaign gate and one contact-scope predicate.
2. **A malformed contact id is `400 invalid_contact_ids`; a well-formed id that is absent or foreign is `403 contact_not_assignable`.** The brief names the 403 for a contact outside the scope; a string that is not a UUID cannot name a contact at all, so it is a malformed request, not a permission fact.
3. **Contact ids are lowercased before de-duplication.** The database returns lowercase UUIDs, so `"AB…"` and `"ab…"` would otherwise survive as two entries, reach the RPC twice, and turn a duplicate selection into a `23505` instead of one row.
4. **The `409 conflicts_require_decision` carries the conflicts in its message, not in a structured `details` field.** `AuthzError` is `{ status, code, message }` and is shared by every route; adding a `details` field to the auth surface is a change to serialization this layer should not make alone. The structured list is `precheckAssignments`' return, which the UI has before it can offer skip or move.
5. **No-conflict writes default to `mode: "move"`.** With nothing to skip, `skip` and `move` write the same rows; `move` is chosen because a contact assigned concurrently between the pre-check and the RPC is then updated rather than silently skipped, which keeps `written` equal to the count the button promised.
6. **`previewAssignmentSplit` is called twice on purpose.** The first call, keyed by user id, validates the weights before `promoteCallers` can write a profile; the second, keyed by profile id, produces the counts. Both calls run the same function over the same weights in the same order, so there is one formula and one tie-break.
7. **Promotion runs before the membership assertion.** `campaignScope`'s assignable set deliberately excludes a deactivated profile, so checking membership first would turn `409 caller_inactive` into a `403` and lose the named state AD-11 asks for. `promoteCallers` classifies the whole batch before it writes, so no profile is created for a request it then refuses.
8. **Contacts are read by id, not by reading the whole scope.** The predicate is the same in-memory comparison `listAssignableContacts` applies, but the query is bounded by the selection: 2,000 selected contacts are ten chunked reads, while the whole-scope read would fetch every contact in the program to discard most of them.
9. **The RPC error mapping keys on SQLSTATE and message, not on HTTP status.** PostgREST answers `P0002` with HTTP 500 (verified against the local stack), so a status-driven mapping would report a campaign that vanished as a server fault.
10. **`lib/supabase/types.ts` gains the `assign_dialer_contacts` Functions entry.** The migration is committed and the local database has the function, but the declared schema did not. The admin client is untyped today, so nothing changes at a call site; the entry keeps the declared schema truthful for the next typed read.
11. **An unreadable RPC result is its own failure.** If the RPC returns something other than `{ written, skipped }`, or counts that do not account for every row, the function may already have committed. `500 assignment_write_unverified` says the batch may have been written rather than reusing `assignment_write_failed`'s "nothing was written".
12. **`mode: null` is treated as absent.** A JSON client sends `null` for "no choice yet"; refusing it as a malformed mode would be pedantry about a value that means the same thing as omission.

</frozen-after-approval>

##### Code Map

- `lib/dialer/assignments.ts` — `precheckAssignments`, `writeAssignments`, the conflict and write DTOs, the selection normaliser, the caller/weight normaliser, the by-id contact and assignment reads, the split composition, the stable row builder and the RPC error mapper.
- `lib/dialer/callers.ts` — `promoteCallers` and `CallerProfile`, reused for auto-promotion and the user-to-profile mapping (read-only here).
- `lib/dialer/scope.ts` — `campaignScope`, `requireCampaignAdmin`, `AssignableCaller`, the contact predicate and the assignable caller set (read-only here).
- `lib/dialer/campaigns.ts` — `getCampaign` and `CampaignRow`, the campaign 404 shape and the status named in the `campaign_not_assignable` refusal (read-only here).
- `lib/supabase/paging.ts` — `collectPagedRows`, AD-16's shared pager, used by both the contact and the assignment read (read-only here).
- `lib/supabase/admin.ts` — `createSupabaseAdminClient`, the service-role client that calls the RPC (read-only here).
- `lib/supabase/types.ts` — the `assign_dialer_contacts` Functions entry, written here to match `20261027000000_assign_dialer_contacts.sql`.
- `lib/authz.ts` — `AuthzError` and `StaffContext` (read-only here).
- `supabase/migrations/20261027000000_assign_dialer_contacts.sql` — the transactional write this module calls, and the SQLSTATE contract it maps (read-only here).
- `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-8-assign-write-server.md` — this record.

##### Tasks & Acceptance

**Execution:**
- [x] `lib/dialer/assignments.ts` — `precheckAssignments` with the admin gate, the campaign 404, the scope, the selection normaliser, the by-id contact read with the AD-3 predicate, and the chunked assignment read joined to contact and caller names.
- [x] `lib/dialer/assignments.ts` — `writeAssignments` re-running the pre-check, refusing an undecided conflict list, deriving the skip/move confirmed set, validating weights, promoting callers, computing the split, building stable rows and calling the RPC once.
- [x] `lib/dialer/assignments.ts` — the RPC error mapper for `P0002`, `campaign_not_assignable`, `caller_not_assignable:<id>`, `caller_inactive:<id>`, `invalid_rows`, `invalid_mode` and the rolled-back fallback.
- [x] `lib/dialer/assignments.ts` — the exported `AssignmentConflict`, `AssignmentPrecheck`, `AssignmentWriteMode`, `AssignmentCallerInput`, `WriteAssignmentsInput`, `AssignmentWriteRow` and `WriteAssignmentsResult` DTOs.
- [x] `lib/supabase/types.ts` — the `assign_dialer_contacts` Functions entry.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-8-assign-write-server.md` — this record.

**Acceptance Criteria:**
- Given a selection containing contacts already assigned in the campaign, when the pre-check runs, then every conflict is returned by contact name, current caller name and status, and no row is written.
- Given contacts that are absent, from another program, or outside the caller's AD-3 scope, when the pre-check runs, then the request is `403 contact_not_assignable` naming the ids and no assignment read happens.
- Given a selection with conflicts and no mode, when the write runs, then it is `409 conflicts_require_decision` and no caller is promoted and no row is written.
- Given `skip`, then only the unassigned contacts are distributed and `written + skipped` equals the validated selection size.
- Given `move`, then every selected contact is submitted and the existing `(contact_id, campaign_id)` row is updated rather than duplicated.
- Given a confirmed set of N and weighted callers, then the split is the floor plus largest remainder distribution from `previewAssignmentSplit`, sums exactly to N, and no weight is stored.
- Given a caller outside the assignable set, then the request is `403 caller_not_assignable` naming them and no row is written.
- Given an inactive caller, then the request is `409 caller_inactive` naming them, the whole batch is refused, and nothing is reactivated.
- Given an RPC failure, then the mapped `AuthzError` names the offending caller or campaign where the SQLSTATE carries one, and the fallback says the batch was rolled back with nothing written.
- Given the same selection twice, then the rows are built in the same order: callers in request order, contacts in selection order, `sortOrder` 0..n-1 per caller.

##### Implementation Notes

###### Exported surface

| Export | Signature |
|---|---|
| `AssignmentConflict` | `{ contactId: string; contactName: string; callerId: string; callerName: string; status: string }` |
| `AssignmentPrecheck` | `{ conflicts: AssignmentConflict[]; assignableCount: number; conflictCount: number }` |
| `AssignmentWriteMode` | `"skip" \| "move"` |
| `AssignmentCallerInput` | `{ userId: string; weight: number }` |
| `WriteAssignmentsInput` | `{ contactIds: string[]; callers: AssignmentCallerInput[]; mode?: AssignmentWriteMode }` |
| `AssignmentWriteRow` | `{ contactId: string; callerId: string; sortOrder: number }` |
| `WriteAssignmentsResult` | `{ written: number; skipped: number; split: AssignmentSplitEntry[] }` |
| `precheckAssignments` | `(staff: StaffContext, campaignId: string, contactIds: string[]) => Promise<AssignmentPrecheck>` |
| `writeAssignments` | `(staff: StaffContext, campaignId: string, input: WriteAssignmentsInput) => Promise<WriteAssignmentsResult>` |

`listAssignableContacts`, `listAssignableCallers` and `previewAssignmentSplit` from Story 1.7 are unchanged.

###### The RPC contract

```sql
public.assign_dialer_contacts(
  p_program_id  text,
  p_campaign_id uuid,
  p_assigned_by uuid,
  p_rows        jsonb,   -- [{ "contactId": uuid, "callerId": uuid, "sortOrder": int }]
  p_mode        text     -- 'skip' | 'move'
) returns jsonb            -- { "written": int, "skipped": int }
```

The function re-validates what a concurrent request could have changed — campaign status, caller membership, caller activity, and whether the contact already has a row — and raises on the first violation, which rolls back every row written earlier in the same call. `callerId` is a `dialer_callers.id`, never a `public.users.id`.

| SQLSTATE | Raised message | Meaning | Mapped to |
|---|---|---|---|
| `P0002` | `campaign_not_found` | No campaign with that id in that program | `404 campaign_not_found` |
| `P0001` | `campaign_not_assignable` | Campaign is not `DRAFT` or `ACTIVE` | `409 campaign_not_assignable`, status named from the read |
| `P0001` | `caller_not_assignable:<dialer_callers.id>` | No caller profile with that id in the program | `403 caller_not_assignable`, caller named |
| `P0001` | `caller_inactive:<dialer_callers.id>` | The profile was deactivated | `409 caller_inactive`, caller named |
| `22023` | `invalid_rows` | `p_rows` is not an array, or a row lacks an id | `400 invalid_rows` |
| `22023` | `invalid_mode` | `p_mode` is not `skip` or `move` | `400 invalid_mode` |
| anything else | — | Including a failed UUID cast (`22P02`) | `500 assignment_write_failed`, "the whole batch was rolled back; nothing was written" |

The mapping reads the SQLSTATE and message, not the HTTP status: PostgREST answers `P0002` with HTTP 500.

###### Why the write re-runs the pre-check

`precheckAssignments` is called from `writeAssignments` with the same normalised selection. The pre-check the assigner saw may be minutes old, another admin may have assigned the same contacts in between, and a client-supplied conflict list is trivially forgeable. Re-running it means the skip/move decision is applied to rows as they are at write time, and it costs two reads — contacts by id and assignments by id — not a second implementation. The RPC then re-checks the same population inside the transaction, so a row that appears between the re-check and the call is still handled: `move` updates it, `skip` leaves it and reports the extra skip.

A consequence worth naming: `getCampaign` runs twice per write (once in the write, once inside the pre-check) and `campaignScope` runs three times (the write, the pre-check and `promoteCallers`), each resolving the staff roster and caller profiles. That is six small reads plus two campaign reads per batch write; it is the cost of composing the existing single-source helpers instead of duplicating their predicates, and it is paid once per batch, not once per contact.

###### Skip, move and the counts

| Mode | Rows submitted | RPC work | `written` | `skipped` |
|---|---|---|---|---|
| `move` (also the no-conflict default) | Every validated contact | update the existing row or insert a new one | N | 0 |
| `skip` | Only contacts with no row at pre-check time | insert (an existing row is skipped) | N − conflicts | conflicts + any concurrent skip |

`written + skipped` always equals the validated selection size, and `split`'s counts always sum to the confirmed set size. The two differ only when the RPC reports a skip in `skip` mode — a contact taken by a concurrent assignment after the re-check — and in that case the response reports what happened rather than the plan.

###### Row order

`previewAssignmentSplit` keeps the request order of its callers, so the split array is walked in request order. Each entry contributes its `count` contacts from the front of the confirmed list, with `sortOrder` counting 0, 1, 2… within that caller. Caller A's rows therefore precede caller B's, and each caller's contacts keep the order the admin selected them in. The queue rail reads `sort_order`, so this order is part of the contract, not a convenience.

###### Promotion before the write, and what it leaves behind

`promoteCallers` classifies every requested user before its multi-row insert: an inactive profile is `409 caller_inactive`, a user outside the set is `403 caller_not_assignable`, an active profile is returned unchanged, an absent profile is inserted with `promoted_by = staff.userId`. Because the split's weight validation runs *before* promotion, a bad weight cannot create a profile. A failure *after* promotion — an RPC refusal, for example — can leave a newly promoted active profile with no assignment for it; that profile is a legitimate caller profile and appears on the roster, but it was created by a batch that then failed. The assignment rows themselves are never partial.

###### Added named failures

| Code | HTTP | Raised by | Trigger |
|---|---|---|---|
| `forbidden` | 403 | both | Volunteer |
| `campaign_scope_missing` | 403 | both | Preacher/Assistant with no scope id (inherited from `campaignScope`) |
| `campaign_not_found` | 404 | both | malformed, missing or other-program campaign id |
| `invalid_contact_ids` | 400 | both | not a list, empty, or an entry that is not a UUID |
| `contact_not_assignable` | 403 | both | a selected contact absent from the program or outside the AD-3 scope |
| `contact_list_read_failed` | 500 | both | the `contacts` by-id read failed |
| `contact_list_truncated` | 500 | both | the `contacts` by-id read exhausted the page budget |
| `assignment_read_failed` | 500 | pre-check | the `dialer_assignments` read failed |
| `assignment_read_truncated` | 500 | pre-check | the assignment read exhausted the page budget |
| `campaign_read_failed` | 500 | both | the campaign read failed |
| `dialer_roster_read_failed` / `dialer_roster_truncated` | 500 | both | inherited from `campaignScope` |
| `conflicts_require_decision` | 409 | write | conflicts present and no mode |
| `nothing_to_assign` | 409 | write | the confirmed set is empty |
| `invalid_mode` | 400 | write | mode is not `skip` or `move` |
| `invalid_caller_list` | 400 | write | no callers, a duplicate caller or an empty caller id |
| `invalid_weight` | 400 | write | a weight that is not a positive safe integer |
| `caller_not_assignable` | 403 | write | a caller outside `assignableCallers` |
| `caller_inactive` | 409 | write | an existing inactive caller profile |
| `caller_profile_missing` | 500 | write | promotion returned no profile for a requested caller |
| `campaign_not_assignable` | 409 | write | the campaign left `DRAFT`/`ACTIVE` before the RPC |
| `invalid_rows` | 400 | write | the RPC rejected its rows |
| `assignment_write_failed` | 500 | write | any other RPC failure; the batch was rolled back |
| `assignment_write_unverified` | 500 | write | the RPC result was unreadable or did not account for every row |

##### Spec Change Log

None.

##### Review Triage Log

None.

##### Verification

**Commands run:**
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — "Monorepo guardrails passed." with the four pre-existing type-import warnings in `lib/auth-context.tsx`, `components/auth-hash-callback.tsx`, `components/invite-user-form.tsx` and `components/staff-auth-shell.tsx`, and `[verify-dialer-route-coverage] All 12 route(s) covered by denial sweep.`
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — "✖ 16 problems (0 errors, 16 warnings)"; all sixteen warnings pre-existing and in files this layer did not touch.
- `pnpm exec eslint lib/dialer/assignments.ts lib/supabase/types.ts` — no output, exit 0.
- Read-only probes against the already-running local Supabase stack (`SUPABASE_URL` from `apps/folk/.env.local`, service-role key, no writes):
  - `GET /rest/v1/dialer_assignments?select=contact_id,caller_id,status,contacts(name),dialer_callers(display_name)&limit=1` → `200 []`. The same request with a deliberately wrong embed returns `400 PGRST200`, so the 200 proves PostgREST resolves both relationships; `dialer_assignments` is empty locally, which is why the array is empty.
  - `POST /rest/v1/rpc/assign_dialer_contacts` with `p_mode = "bogus"` → `400 {"code":"22023","message":"invalid_mode"}`.
  - `POST /rest/v1/rpc/assign_dialer_contacts` with a campaign id that does not exist → `500 {"code":"P0002","message":"campaign_not_found"}`. This is the evidence for mapping on SQLSTATE rather than HTTP status.
  - Both RPC probes raise before the row loop, so neither wrote anything. The first embed probe already returned `[]` and `select count(*) from public.dialer_assignments` was 0 after the probes; no campaign, contact, caller or assignment row was created or changed.

**Not run:**
- `pnpm test` was not run: no package defines a `test` script, so it would exit 0 without executing anything.
- No e2e command was run, per this layer's verification scope. `pnpm test:e2e campaign-assign-write` belongs to the API/UI layers: it needs a route, a screen and seeded campaigns, none of which exist yet.
- No promotion, split or RPC write path was exercised at runtime: there is no route, no unit runner, and driving it would have written rows into the shared local database.

##### What this layer does not prove

There is no unit runner in this repo and no `/api/dialer/**` route reaches this module yet, so `pnpm test:static` proves types, import boundaries and lint only. Everything with a branch in it — the AD-3 comparison, the chunked reads, the skip/move set arithmetic, the promotion ordering, the row builder and every entry of the SQLSTATE table except `invalid_mode` and `campaign_not_found` — is verified by reading the code and by the live PostgREST probes above, not by an executed test path.

Three things this layer deliberately cannot account for:

- **The API surface and the screen.** Refusal status codes reaching the browser, the skip/move prompt, the button count and the conflict list rendering are the API and UI layers' work.
- **The transaction itself.** `assign_dialer_contacts` is a committed migration outside this layer's scope; this layer proves only that it calls it with the documented payload and maps its documented SQLSTATEs.
- **A move's preserved state.** The RPC updates `caller_id` and `sort_order` only, so a contact moved to another caller keeps its existing `status`, `assigned_at` and `assigned_by`. If a `COMPLETED` or `SKIPPED` row is moved, it stays terminal for the new caller and never re-enters their queue. Story 1.8's acceptance criteria do not say whether a move should re-open the row (re-assign it as `PENDING`, with a new `assigned_by`/`assigned_at`); this layer does not decide it, and changing it needs a migration edit outside this scope.
