---
ticket: 2
status: in-review
type: refactor
v6_key: "2-refactor-manage-contacts-table-onto-the-grid-with-inline-editing-and-bulk-actions"
v6_status: "in-review"
baseline_revision: b3e1a3d
title: 'Refactor manage-contacts-table onto the grid with inline editing and bulk actions'
created: '2026-10-08'
review_loop_iteration: 1
followup_review_recommended: false
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/tickets/epic-manage-dashboard-grid/data-loading-decision.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/tickets/epic-manage-dashboard-grid/design-constraints.md'
warnings: ['oversized']
deferred: []
---

**Traces:** R4, R5

<intent-contract>

## Intent

**Problem:** `components/manage/manage-contacts-table.tsx` hand-rolls sorting and location filtering over the whole scoped row set with `useMemo`, renders no row virtualization, and holds all state in component state so nothing survives a reload. It also has no multi-row selection and no bulk action, and it cannot do inline cell editing at all. This is **the** pattern story: `capability-tiers.md:43` makes it the worked example that stories 3 and 5 copy without a human gate, so its agreements land as a written contract (`docs/manage-grid-pattern.md`) rather than as tacit understanding.

**Approach:** Port the component onto the story 1 `<Grid>` as a **refactor of the existing table**, not a table beside it. Delete `SortKey`, `COLUMNS`, the `useMemo` sort/filter block, the `ALL_LOCATIONS` sentinel `Select`, and the `Status` union. Wire CAP-5 to the existing `PATCH /api/manage/contacts` through `onCellCommit`, add CAP-4 selection plus one real bulk action that reaches a new batch handler in `lib/manage/api-handlers.ts` and reports per-row outcomes, and land `docs/manage-grid-pattern.md`.

## Boundaries & Constraints

**Always:**

- **Refactor in place.** `manage-contacts-table.tsx` keeps its name, its `"use client"` directive, and its single `payload: ManagePortalPayload` prop (`manage-portal.tsx:128` is the only caller and must not change). No second table component. `SPEC.md:74` forbids a parallel implementation: two grids means two sets of bugs and a permanent migration tax.
- **Preserve `readError` (`manage-contacts-table.tsx:43-51`) verbatim** in the contacts module. It defensively narrows an unknown payload before surfacing a message; dropping it turns a malformed response into a render crash. Every new fetch path in this story goes through it.
- **Grid state stays in the URL** (`data-loading-decision.md:57`), including `?mode=` preservation. `useGridViewState` is used as shipped; the codec's key list is not extended.
- **Row selection is deliberately NOT URL state.** `use-grid-view-state.ts:51` `pickGridState` strips `rowSelection`, and the codec has no key for it. Selection lives in `useState` in the contacts table, is passed as `state.rowSelection`, and is intercepted in `Grid` before the URL write path — otherwise every checkbox would attempt a URL write.
- **Inline editing reuses the shipped state machine.** `use-grid-keyboard.ts:277` already owns draft, optimistic display, and visible revert; this story only supplies `onCellCommit`/`onEditError`. Do not add a second edit path, and do not reintroduce cell wrapping — `design-constraints.md` fixes single-line truncation (`story 1` Design Notes).
- **Writes go through `/api/manage` only** (`lib/manage/api-handlers.ts`). No direct Supabase from a component. No new authorization logic: the batch handler calls the same `getStaffContext()` + `requireRole(staff, ["Admin","Preacher"])` the single handler uses. RLS remains the sole enforcement point; the client never re-checks scope.
- **No schema change, no RLS change, no new package.** The batch handler is one new export in an existing module plus one new byte-identical route file per app.
- Grid primitive changes stay **table-agnostic**: no `Manage*` import, no `/api/manage` reference, no contacts vocabulary anywhere under `components/grid/`.
- `design-constraints.md` remains binding: 13px base, 32/28px rows, `tabular-nums`, sticky header, **frozen identity column**, 1px borders, no drop shadows, one accent reserved for selection/focus, hairline row separators, no stripes.
- `manage-types.ts:5-6` claims `@/lib/supabase/manage` is in the guardrail's server-only prefix list. **It is not** (`brownfield.md:55`). Respect the boundary by convention; do not edit `scripts/verify-monorepo-guardrails.mjs:10-17` — `scripts/verify-airtable-removal.mjs:628-636` asserts its contents.

**Never:**

- Never add a batch API that bypasses `lib/manage/api-handlers.ts`, and never accept a caller-supplied patch key outside `MANAGE_CONTACT_PATCH_KEYS` (`manage-types.ts:148`). `parseContactPatch` (`api-handlers.ts:129`) already rejects unknown keys with a 400; the batch handler reuses it per item.
- Never swallow a per-row failure into a single success toast. Partial success must be individually visible.
- Never make the bulk action all-or-nothing by aborting the batch on the first failure, and never report success for a row whose write failed.
- Never put `rowSelection` in the URL codec. Selection is per-visit working state, not shareable view state.
- Never add a `?mode=`-stripping URL write, and never add a client-side authorization check or a disabled-by-policy affordance derived from a client-side re-read of scope.
- Never widen `serverOnlySpecifierPrefixes`, and never run `pnpm test:airtable-removal` edits against that list.
- No undo/redo, no CSV export, no offline queue wiring (`SPEC.md:85-87`).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Happy-path cell edit | `e` on `name`, type `Radha K`, `Enter` | new value shows immediately; `PATCH /api/manage/contacts` fires once; row re-sorts to its new position | No error expected |
| Edit persists | reload after a successful edit | the server value is present; no local override needed | No error expected |
| Rejected cell edit | `PATCH` returns 400 `{"error":"Name is required."}` | cell visibly reverts to the prior value, cell turns destructive, status line shows the server message | rejection contained; `onEditError` fires |
| Empty required field | `e` on `phone`, clear it, `Enter` | optimistic empty display, then server 400, then visible revert with `Phone is required.` | revert is visible, never silent |
| Network failure on edit | `fetch` rejects | revert with `Unable to reach the server.` | caught, reverted, surfaced |
| Multi-row selection | header checkbox on a filtered set | every filtered row selected; all rows show `data-state="selected"` | No error expected |
| Indeterminate header | 3 of 40 rows selected | header checkbox renders the mixed state and names the count | No error expected |
| Select-all then filter | select all, then narrow the global filter | selection is retained across filtering; count reflects selected rows, not visible rows | No error expected |
| Bulk action all succeed | 5 selected, `isFavorite: true` | 5 per-row successes listed; rows update | No error expected |
| Bulk partial success | 3 succeed, 2 return 4xx/5xx | a result row per selected row; the 2 failures name their contact and their server message; the 3 successes are not collapsed into a green summary | no error swallowed |
| Bulk with one unreachable row | `fetch` rejects for one item only | that row reports a network failure; the others still commit | per-item isolation |
| Bulk over an empty selection | action invoked with 0 selected | action is not offered / is inert | no request issued |
| Batch body over the cap | 250 items, cap 200 | `400` naming the cap; client surfaces it; no partial write | rejected before any write |
| Batch item with a bad contactId | one item's `contactId` is not a UUID | that item fails alone; the rest commit | per-item isolation |
| Bulk items partially invalid | one item omits `contactId` | that item fails with `contactId must be a UUID.`; the rest commit | per-item isolation |
| Bulk response malformed | 200 with a body missing `results` | client reports a bulk failure naming the response, does not claim success | never render success on an unverified payload |
| Location filter | per-column filter on `location` | narrows to rows whose joined location names contain the text; combines with the global filter; round-trips via `f.location` | never throws on a stale column id |
| Sort after edit | edit `name`, then sort by `name` | ordering uses the committed value, not the pre-edit value | No error expected |
| Selection with zero rows in scope | empty scope | `No records` panel; no header checkbox interaction | No error expected |

</intent-contract>

## Code Map

- **`components/manage/manage-contacts-table.tsx`** — the refactor target, 342 lines. Delete `:22` `ALL_LOCATIONS`, `:24-41` `SortKey`/`SortState`/`Status`/`IDLE_STATUS`, `:54-63` `COLUMNS`, `:65-76` `compareText`/`timestamp`, and `:86-170` the four `useMemo` blocks plus `toggleSort`. **Keep `:43-52` `readError`.** Keep `:180-210` `toggleFavorite`'s PATCH shape but route it through the shared commit path.
- **`components/grid/grid.tsx:202-227`** — `GridProps`. `state` is `Partial<TableState>` so `rowSelection` can be passed today, but `:333-358` `handleTableStateChange` forwards every resolved key to `onStateChange`, which is the URL writer. Row-selection updates must be intercepted here, before that call.
- **`components/grid/grid.tsx:411-430`** — `useReactTable`. `enableRowSelection` is absent; TanStack defaults it to `true`, so `row.getIsSelected()` already drives `data-state="selected"` at `grid-row.tsx:112`. Add it explicitly so the intent is not dependent on a default.
- **`components/grid/grid.tsx:440-442`** — `visibleColumnIds` / `frozenColumnId = visibleColumnIds[0] ?? null`. A leading select column would be frozen, violating `design-constraints.md` ("scrolling right must never lose the row's identity"). Freezing must become a marked leading run with cumulative `left` offsets.
- **`components/grid/grid-row.tsx:128-157`** — cells render `cell.text` only. There is **no cell-renderer support anywhere in the grid**, so neither a checkbox nor the favorite star can render today. `GridCellView` (`grid-types.ts:122-135`) needs an optional pre-rendered node.
- **`components/grid/grid-header-cell.tsx:144-146`** — `isFrozen && "left-0 z-30"`; the same single-offset assumption.
- **`components/grid/grid-toolbar.tsx:33-45`** — `GridToolbarProps`. A `toolbarExtra` slot is needed so the bulk action bar renders in the toolbar rather than as a second surface above the grid.
- **`components/grid/use-grid-keyboard.ts:245-329`** — `revertCommit` / `commitEditing`. The CAP-5 contract already satisfied: optimistic display at `:304`, visible revert with message at `:258-262`, status line at `:262`. **Reuse; do not reimplement.**
- **`components/grid/use-grid-keyboard.ts:442-464`** — `getCellView`, the natural place to compute a rendered cell node, since it already has the `Cell`.
- **`components/grid/grid-view-state.ts:36-39`** — `GRID_PARAM_KEYS` / `GRID_PARAM_PREFIXES`. Read-only for this story.
- **`lib/manage/api-handlers.ts:129-218`** — `parseContactPatch`; throws `AuthzBadRequest` (400) and rejects any key outside `MANAGE_CONTACT_PATCH_KEYS` at `:142-144`. Reused per batch item.
- **`lib/manage/api-handlers.ts:220-244`** — `handleManageContactUpdate`: `getStaffContext` → `requireRole` → `parseContactPatch` → `updateManageContact`, with `badRequestResponse(error) ?? authzErrorResponse(error)`. The batch handler mirrors this exactly, per item, and returns 200 with per-item outcomes.
- **`lib/supabase/manage.ts:864-971`** — `updateManageContact` calls `assertManageContactInScope` (`:870`) and writes one audit event per call (`:947-956`). It is single-row; the batch handler calls it per item so each row keeps its own audit event and scope assertion. Do not add a set-based update.
- **`apps/folk/app/api/manage/contacts/route.ts`** and **`apps/gita-life/.../contacts/route.ts`** — 7 lines each, byte-identical (md5 `365610fd8…`), `PATCH` → `handleManageContactUpdate`. The new bulk route file must match that shape and be byte-identical across apps.
- **`components/manage/manage-portal.tsx:128`** — `<ManageContactsTable payload={payload} />`. Unchanged by this story.
- **`components/manage/manage-favorites-view.tsx:63-71`** — a second copy of `readError`. Untouched; do not consolidate (out of scope).
- **`components/manage/manage-types.ts:42-65`** — `ManageContact`; `:148-160` `MANAGE_CONTACT_PATCH_KEYS`; `:171-184` `ManageContactWriteResult`. The imports-nothing seam stays intact.
- **`scripts/verify-monorepo-guardrails.mjs:10-17`** — read-only. `:542-596` walks the transitive client import graph from `"use client"` roots under `components`.
- **`scripts/verify-airtable-removal.mjs:496-505`** — negative assertion: **zero** Airtable mentions under `apps/*/app/manage/`, `components/manage/`, `lib/manage/`. Any new comment there naming Airtable fails the gate.
- **`next.config.mjs:4-6`** — `ignoreBuildErrors: true`; `pnpm typecheck` is the real type gate.
- No test runner exists (`CONTRIBUTING.md:36`); verification is the `verify-*.mjs` scripts plus manual inspection.

## Tasks & Acceptance

**Execution:**

- `components/grid/grid-types.ts` -- add `frozen?: boolean`, `selectable?: boolean` and `hideable?: boolean` to `GridColumnMeta`; add optional `render?: ReactNode` to `GridCellView`; add optional `render?: ReactNode` to a new header-cell prop surface. Rationale: selection, the frozen identity run, and any cell widget need these expressed as table-agnostic column metadata rather than as contacts logic.
- `components/grid/grid.tsx` -- thread `render` into `GridCellView` via `flexRender(cell.column.columnDef.cell, cell.getContext())` inside the keyboard hook's `getCellView`, and `flexRender(header.column.columnDef.header, header.getContext())` into the header cell. Rationale: use TanStack's own renderer contract rather than inventing a second one; `flexRender` is exported from `@tanstack/react-table`.
- `components/grid/grid.tsx` -- set `enableRowSelection: true` explicitly; resolve `rowSelection` out of the updater result in `handleTableStateChange` and hand it to a new `onRowSelectionChange` prop instead of the URL writer; strip it before forwarding. Rationale: `pickGridState` already drops it, so the URL is safe, but the selection state itself would otherwise never update.
- `components/grid/grid.tsx` -- replace `frozenColumnId: string | null` with a leading frozen run: visible columns marked `meta.grid.frozen` (or the first visible column when none are marked), each given a cumulative `left` offset; pass `stickyLeft: number | null` to `GridRow` and `GridHeaderCell`. Rationale: the select column must not become the frozen column, and the name column must survive a horizontal scroll.
- `components/grid/grid-row.tsx` -- accept `stickyLeft`, render the cell node when `cell.render` is present, and put the `border-r` on the last frozen column only. Rationale: one divider between the frozen region and the scrolling region, not one per cell.
- `components/grid/grid-header-cell.tsx` -- accept an optional `render` for the header body and `stickyLeft: number | null`; keep sort/filter/menu/resize suppressed when `render` is supplied. Rationale: the header select-all checkbox must not also render a sort button.
- `components/grid/grid-toolbar.tsx` -- add an optional `toolbarExtra?: ReactNode` rendered after the density control and before the row count. Rationale: the bulk action bar belongs to the grid's own chrome, not to a second band above it.
- `components/grid/grid.tsx` -- add `toolbarExtra` and `onRowSelectionChange` to `GridProps` and pass `toolbarExtra` through. Rationale: CAP-4's action surface needs a slot in the primitive.
- `components/grid/index.ts` -- export any new public type the barrel is missing.
- `components/manage/manage-contacts-table.tsx` -- rewrite as a `<Grid>` host: `useGridViewState({ columnIds })`, `useState` for `rowSelection`, `density`, `contacts` (optimistic mirror of `payload.contacts`) and bulk results. Delete the superseded blocks listed in the Code Map. **Keep `readError` and the `payload` prop.**
- `components/manage/manage-contacts-table.tsx` -- define the column model: `select` (selectable, not filterable/sortable/hideable/movable), `name` (frozen, editable, text filter), `phone` (editable, text filter), `location` (accessorFn joining `payload.locations` names, text filter), `totalAttendanceCount` + `past60DayAttendanceCount` (number filter, `tabular`), `lastContactedOn`, `notes` (editable, truncating), `collectedBy` (accessorFn over `payload.staffNames`), `favorite` (star button, last). Rationale: `select` first, identity frozen second, row actions last — the layout three later tables copy.
- `components/manage/manage-contacts-table.tsx` -- implement `onCellCommit`: map `columnId` → `MANAGE_CONTACT_PATCH_KEYS` member, `PATCH` with `readError` on the body, resolve to update `contacts`, reject with `new Error(message)` so `use-grid-keyboard` reverts visibly. Non-editable or unknown column ids must reject rather than throw. Rationale: CAP-5 without a second edit path.
- `components/manage/manage-contacts-table.tsx` -- render the select column's header select-all (with the mixed state) and per-row checkboxes via `components/ui/checkbox`, and surface the selected count in the toolbar. Rationale: `design-constraints.md` reserves the single accent for selection and focus.
- `lib/manage/api-handlers.ts` -- add `MANAGE_BULK_MAX_ITEMS = 200` and `handleManageContactBulkUpdate`: same `getStaffContext` + `requireRole`, validate the envelope (`items` a non-empty array within the cap), then iterate items **sequentially**, calling `parseContactPatch` and `updateManageContact` per item and collecting `{ contactId, ok: true, contact }` / `{ contactId, ok: false, error }`. Return 200 with `{ results }`; return 400 only for envelope-level faults. Rationale: the batch semantics three tables copy. Sequential is deliberate — it keeps audit events ordered, keeps per-row scope assertions independent, and avoids a thundering herd against PostgREST. A per-row `AuthzError` is a per-row outcome, never an envelope failure.
- `apps/folk/app/api/manage/contacts/bulk/route.ts` and `apps/gita-life/app/api/manage/contacts/bulk/route.ts` -- 7-line byte-identical `PATCH` delegate with `export const dynamic = "force-dynamic"`. Rationale: matches the existing route shape and keeps the two apps identical.
- `components/manage/manage-contacts-table.tsx` -- implement the bulk action ("Add selected to favorites" / "Remove selected from favorites") against the bulk route, then render **one visible result row per selected row** with its outcome and, for failures, the server message. Rationale: CAP-4's success condition is per-row reporting; a collapsed toast fails it even when every row succeeded.
- `components/manage/manage-contacts-table.tsx` -- clear selection after a bulk run completes, and do not clear it mid-run. Rationale: the operator must be able to re-select after seeing outcomes.
- `docs/manage-grid-pattern.md` -- record the column-definition conventions, the commit/rollback contract, the selection and bulk-action semantics (including the cap, the sequential loop, and the per-row outcome shape), the URL state contract, and a "report divergence" instruction for later ports. Rationale: `capability-tiers.md:48` makes this document the substitute for the human gate; without it the agreement does not survive into stories 3 and 5.

**Acceptance Criteria:**

- Given `/manage` contacts with 200+ rows, when the operator scrolls to the end and back, then the rendered `<tr>` count stays bounded and does not grow with the row count.
- Given `/manage` contacts, when any column is sorted, filtered, moved, hidden or resized, then the URL param is written, the change survives a reload and a shared link, and `?mode=` is still present byte-identical.
- Given `/manage?mode=preacher`, when a per-column filter or the global filter is typed, then `mode=preacher` survives in the URL.
- Given the contacts table, when the source is byte-scanned, then `SortKey`, `COLUMNS`, `compareText`, `timestamp`, `ALL_LOCATIONS`, `Status`, `IDLE_STATUS` and every `useMemo` sort/filter block are gone, and `readError` is still present and still used on every fetch path.
- Given the contacts table, when the module is grepped, then there is no second table component, no `components/ui/table` import, and no `useMemo` sorting or filtering of the contact set.
- Given the contacts table, when an inline cell edit commits, then the new value appears immediately without a reload, the write goes to `PATCH /api/manage/contacts`, and a full reload shows the committed value.
- Given an inline cell edit whose write fails with a 400, then the cell reverts to its prior value visibly, the cell is marked destructive, and the server's message is shown — not a silent revert.
- Given an inline cell edit whose `fetch` rejects, then the cell reverts visibly with `Unable to reach the server.`
- Given the contacts table, when rows are selected, then each selected row is visibly indicated (checked control plus `data-state="selected"`) and the selected count is stated; when some but not all filtered rows are selected, then the header control shows the mixed state.
- Given a multi-row selection, when a bulk action runs, then a result is listed for **every** selected row individually; when at least one row fails, then each failure names its row and its reason and no row's failure is hidden behind a success summary.
- Given a bulk run that fails on the server, then the failed rows are not marked as saved and their prior values remain visible.
- Given a bulk run, then each row's audit event is written individually through the existing `updateManageContact` path — no set-based update and no bypass of `lib/manage/api-handlers.ts`.
- Given a bulk request over the item cap, then the server returns 400 naming the cap and writes nothing.
- Given the repository, when `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm guardrails` and `pnpm test:airtable-removal` run, then none regress versus `5678c08`, and `serverOnlySpecifierPrefixes` is byte-unchanged.

## Spec Change Log

## Review Triage Log

Review of the `renderCellNode` fix against `baseline_commit` `464b4ed`. Three layers
(blind-hunter, edge-case-hunter, verification-gap) ran on the staged diff.

**Patched — the teardown guard expired before the assertion it protects.**
`e2e/specs/manage-contacts-edit.spec.ts` registered `page.waitForResponse(...,
{ timeout: 15_000 })` at interception time, but rows 1 and 4 call the helper *before*
the optimistic assertion, which polls for up to 20s (`playwright.config.ts:73`). On
the failing path — the one the tripwire exists to catch — the waiter had already
rejected, its `.then(…, …)` swallowed it, `release()` returned at once, and
`page.unroute` raced the still-parked request. That reinstates the
`Route is already handled!` throw inside `finally`, which supersedes the real
assertion error. The fix is to track each parked handler's own completion, so the
bound starts at `release`, needs no URL of its own to drift from
`SINGLE_CONTACT_ROUTE`, and returns immediately when no PATCH was issued. Both
reviewers reached this independently.

**Patched — rows 1 and 4 never asserted the write was held.** Both destructured only
`{ release }`, discarding `requests`. "Shows before the response lands" is equally
satisfied by a slow server that had not answered, so both rows were Covered on weaker
evidence than the map claimed. Each now polls for the held request before asserting
the cell.

**Patched — a first user-visible behavior change was undocumented.** With the default
renderer no longer winning, `GridRow`'s `title` (`grid-row.tsx:141`) stops being
suppressed, so every non-empty value cell gains a tooltip for the first time. Recorded
in `docs/manage-grid-pattern.md` as an intended consequence rather than a restoration.

**Patched — attribution named a revision that does not contain the fix.** Four files
cited `464b4ed` as where the run was measured, but the fix is in no commit; that sha
is `HEAD` and is also `baseline_commit`. Reworded to a working tree on top of it.

**Patched — documentation inconsistencies.** `docs/claiming-a-matrix-row.md` still
said "five rules" after the map gained a sixth; the run-evidence table's pointer named
`## Verification` instead of its actual home; the map's Verification bullet read
"stayed Manual … ✅ Done again — they flipped"; rule 2's "or failing with a named
defect" was vacuous with nothing failing; the recorded-run excerpt lost the sentence
explaining its `...`; the `test.fail(/* … */)` snippet in two files omits the required
boolean (`fail(condition, description)`) so it does not typecheck as the pattern to
copy; two files lacked a trailing newline; tense drift where resolved races were
described in the present tense.

**Rejected — `false`, on `renderCellNode` falling through to `cell.text` when a
consumer `cell` renders `null`.** `?? undefined` behaved identically before the change,
so nothing regressed; and the two widget columns in the manage table (select, favorite)
are `display` columns with no accessor, so `cell.text` is `GRID_EMPTY_TEXT` and prints
`—` rather than a stray raw value.

**Rejected — `false`, on a `header` renderer returning `null` re-enabling header
chrome.** `renderHeaderNode` already normalized a `null` result to `undefined` before
this change, so the behavior is unchanged. It is a real sharp edge for a consumer header
that renders nothing, but no such column exists and it predates this diff.

**Deferred — an `editable` column that also supplies a `cell` widget.** The widget
would win over `cell.text`, so the optimistic value would never show. Not reachable
today: all three `editable` columns (`name`, `phone`, `notes`) are plain accessors and
the two widget columns are `display`. It is a trap for stories 3 and 5, so the
constraint is recorded in `docs/manage-grid-pattern.md` rather than guarded in the
primitive.

**Deferred — `useGridKeyboard` called without `consumerRenderedCells` throws.** The
option is required in the type and `Grid` is the only caller in-repo, so this is only
reachable from untyped JavaScript. A default empty set would hide a real misuse behind
silently-degraded rendering.

**Deferred — CI runs neither this suite nor its assertions.** `.github/workflows/
quality-gates.yml` runs guardrails, typecheck, build and lint only, so the assertions
that pin both branches of this fix execute on no pull request. Pre-existing and
documented as deliberate; noted because this change depends on that suite more than any
before it.

## Design Notes

**Why the grid needed selection support rather than receiving it.** Story 1 deliberately left `enableRowSelection` unopinionated and rendered no select column, on the stated reasoning that story 2 owns selection. But `grid-row.tsx:112` already keys `data-state="selected"` off `row.getIsSelected()`, so the styling hook existed while the control did not. This story adds the control and the checkbox; it does not invent a selection model.

**Why selection is not URL state.** `pickGridState` (`use-grid-view-state.ts:51`) enumerates exactly the six grid keys, so `rowSelection` never reaches `serializeGridViewState`. That is correct, not an oversight: a selection is per-visit working state, and encoding it in the URL would make a shared link carry someone else's row set and would add a seventh key the spec never asked for. The consequence for implementers is the real trap — `handleTableStateChange` forwards the *resolved whole state* to the URL writer, so an un-intercepted `rowSelection` change attempts a URL write on every checkbox click. Intercept it in `Grid`.

**The two-column frozen region.** `design-constraints.md` requires that scrolling right never lose row identity, so `name` must be pinned. A leading select column would have become the frozen column under the shipped `frozenColumnId = visibleColumnIds[0]` rule. Hence the frozen *run* with cumulative offsets, and hence the layout `select, name, …, favorite`: selection first, identity pinned, row action last.

**Cell rendering goes through `flexRender`, not a new prop.** TanStack's `columnDef.cell` / `columnDef.header` already exist and already receive a context object carrying `row` and `table`. A bespoke `renderCell` prop would be a second contract for one job, and would have to be threaded through `GridCellView` as a closure anyway.

**Batch semantics, stated once because three tables will copy them.** Requests are `{ items: [{ contactId, patch }] }`; a per-row patch shape is used rather than `{ contactIds, patch }` so a future bulk action whose rows need different values is not forced into a second endpoint. The response is `200 { results: [{ contactId, ok, contact? | error? }] }`. A `400` means the *envelope* was wrong — not an array, empty, or over `MANAGE_BULK_MAX_ITEMS = 200` — and nothing was written. Any per-row failure, including an `AuthzError`, is a `200` with `ok: false` on that item. Items are processed **sequentially**: ordered audit events, independent scope assertions, and no burst of concurrent writes against PostgREST. A cap of 200 is a timeout guard, not a product limit, and the operator sees the cap in the message.

**The client must not trust the batch envelope.** `readError` exists because a malformed payload once meant a render crash; the same applies to `results`. The client validates that `results` is an array and reports a bulk failure naming the response rather than rendering a success summary it cannot verify.

**`notes` loses its wrap.** `manage-contacts-table.tsx:328` currently uses `whitespace-normal`; story 1's Design Notes flag that fixed 32/28px row heights mean single-line truncation. This story truncates and surfaces the full text via `title`. Reintroducing wrapping to "fix" it would violate the density contract.

## Verification

**Commands:**

- `pnpm typecheck` -- expected: SUCCESS, no output. This is the real type gate (`next.config.mjs:4-6` sets `ignoreBuildErrors: true`).
- `pnpm test:e2e` -- expected: exit 0, `86 passed`, **no `✘` in the output**. This is the matrix's own gate. It runs `pnpm local:readiness` first, generates the bulk row volume `globalSetup` needs, signs in through the real OTP path once per role, and then runs the committed specs below. Rows 1 and 4 used to be `test.fail` tripwires against a known one-line defect in `renderCellNode`; that defect is fixed, the markers are removed, and all 19 matrix rows are Covered. Run it with `pnpm test:e2e`, **not** `pnpm exec playwright test`, which skips the readiness gate.
- `pnpm lint` -- expected: SUCCESS with no new errors in `components/grid/`, `components/manage/`, `lib/manage/`, the two new route files, or `e2e/`. Pre-existing errors in `.agent/`, `.codebuddy/`, `.neovate/` are not this story's.
- `pnpm build` -- expected: SUCCESS for both apps.
- `pnpm guardrails` -- expected: `Monorepo guardrails passed.` Proves no client file reaches a server-only specifier, including transitively through the new bulk route.
- `pnpm test:airtable-removal` -- expected: no regression. The two pre-existing failures in `scripts/migrate-airtable-data.mjs` and `scripts/delta-sync-old-project.mjs` were reproduced at `5678c08` before any grid file existed and are out of scope; the count must not increase, and the `/manage has no Airtable URL…` check must stay at zero hits — the new files live under `components/manage/` and `lib/manage/`.
- `git diff --stat 5678c08 -- scripts/verify-monorepo-guardrails.mjs` -- expected: empty. Proves the prefix list was not touched.

**Automated checks — the I/O & Edge-Case Matrix (19 rows):**

Every row below is exercised by a committed spec in `e2e/specs/`, mapped per row in
`_bmad-output/initiative-folk-hkmc/tickets/epic-playwright-test-foundation/matrix-coverage-map.md`. That
map is the record of which rows passed a recorded run; **all 19 are Covered**, and
the last two reached that verdict only after this story fixed the defect they were
failing on.

| Rows | Layer | Spec |
|---|---|---|
| 1, 2, 3, 4, 5 — inline editing, persistence, 400 revert, empty required field, network failure | UI + route interception | `e2e/specs/manage-contacts-edit.spec.ts` |
| 6, 7, 8, 12 — selection, indeterminate header, select-all then filter, empty selection | UI | `e2e/specs/manage-contacts-selection.spec.ts` |
| 9, 10, 11, 16 — bulk all-succeed, partial success, one unreachable row, malformed `results` | UI + API + interception | `e2e/specs/manage-contacts-bulk.spec.ts` |
| 13, 14, 15 — the 200-item cap, a non-UUID `contactId`, a missing `contactId` | API | `e2e/specs/manage-contacts-api.spec.ts` |
| 17, 18, 19 — location filter, sort after edit, zero rows in scope | UI | `e2e/specs/manage-contacts-filter.spec.ts` |

Rows 1 and 4 required an **optimistic display** — the new value on screen before
the write resolves. Their specs hold the PATCH response open and assert the cell
while the request is in flight, and both failed: the cell kept showing the prior
value. The cause was one line in `renderCellNode`
(`components/grid/use-grid-keyboard.ts`). `@tanstack/table-core` gives every column
a default `cell` renderer, so `columnDef.cell` is never absent, `?? undefined` never
fires, and `GridRow` always renders `cell.render` — bypassing the override that
`cell.text` carries.

**Fixed.** `Grid` now resolves, from the column definitions the consumer handed it
rather than from the merged defs, which ids actually carry a `cell` renderer, and
passes that set to the keyboard hook. The library's default is indistinguishable
from a consumer's one after the merge, which is precisely why asking the column
def could never work. The same question is now asked of `header`, so a column that
supplies none keeps its own chrome. The matrix rows are **unchanged**, the specs
are unchanged in what they assert, and the tripwires are removed in the commit that
fixed the behaviour — leaving them would have kept the suite red on "unexpectedly
passed".

**Manual checks — what the automated suite does not assert:**

- `pnpm dev:folk`, open `/manage` → Contacts. Scroll a 1,000+ row table end to end; confirm smooth scroll and a bounded `<tr>` count. Confirm the header stays pinned and both the select and name columns stay pinned when scrolled right, separated by one 1px divider and no shadow.
- Confirm the dense/default toggle, `tabular-nums` alignment of the two count columns, hairline separators, no stripes, and no drop shadow on the grid surface.
- Sort, move, hide and resize; confirm the URL updates, Back restores, and `mode=preacher` survives every write.
- Confirm the per-column filter on `location` narrows and combines with the global filter, and that the global filter narrows across every column.
- Press `j`/`k` to move row focus, `e` then type then `Enter` to commit an edit, `e` then type then `Escape` to cancel; confirm the first keystroke replaces rather than appends.
- Confirm both apps render identically, and that no file under `components/grid/` imports `@/components/manage/*` or references `/api/manage`.

Everything the matrix names is now automated; what remains above is the visual
and multi-app surface the specs deliberately do not assert.

**Scoped row count recorded at this gate** (story 6 measures all four; contacts is the one that validates the client-side pagination decision now):

Re-measured against the hosted project on 2026-10-08, superseding the figures first recorded earlier in this run:

| Program | Scoped contacts | Query pages | Raw JSON | Gzipped | Distinct assigned preachers |
|---|---|---|---|---|---|
| FOLK Chennai (`program_id = folk`) | **1,052** | 2 | 484,488 B | 55,915 B | 5 |
| Gita Life (`program_id = gita-life`) | **42** | 1 | 18,346 B | 3,004 B | 4 |

Measured by paging `contacts` on `program_id` with `CONTACT_COLUMNS` and the same `limit=1000&offset=` loop `collectPagedRows` uses, so the row count is the one the loader would materialize. Two caveats on the figures: they are the raw REST row set, not the full RSC payload the loader assembles (the earlier 669,787 B / 68,561 B pair included joined names, rollups and staff names, so the smaller gzipped size here is a narrower measurement rather than a regression); and the count is program scope, which corresponds to admin mode — preacher mode narrows it to a subset. FOLK's 5 distinct assigned preachers confirm that subset is real rather than a no-op.

Superseded figures from the earlier run in this same story, for the audit trail: FOLK 1,037 rows / 669,787 B / 68,561 B; Gita Life 42 / 26,648 B / 3,666 B. The folk count moved by +15 rows between the two measurements; gita-life is unchanged.

Against `data-loading-decision.md` §3's triggers: 1,052 rows is ~10.5% of the > 10,000 row threshold, and 55.9 KB gzipped is ~5.6% of the > 1 MB payload threshold. **Neither trigger fires; the client-side virtualization decision holds for contacts.** The folk query still spans two pages on every load, which is what `collectPagedRows` (`manage.ts:196-199`) exists for. The two measurable-without-a-browser triggers — > 100 ms sort/filter keystroke latency and > 2 s server time for the route — were not exercised and remain unmeasured; both need a running app on target hardware.

## Auto Run Result

Status: unblocked

Blocking condition: none — the matrix audit is closed at 19 of 19

> **Correction, appended by the run that finished the story.** Everything below
> describes the state at the end of story 2's *original* run, when the repository
> genuinely had no test runner and zero of the 19 rows were covered. None of it is
> current, and none of it should be read as such. It is left as written because the
> audit trail is the point; the correction is here. The current numbers are in
> `### What this run verified` below and in `matrix-coverage-map.md`, and the
> commands they came from are in `## Verification`.

### Why the audit could not be closed on the original run

Step 3's Matrix Test Audit requires every one of the intent-contract's 19 I/O & Edge-Case Matrix rows to be covered by at least one test that verifies its expected behavior, and for each covering test to have run and passed. **Zero of the 19 rows are covered.** This is not a defect in the implementation; it is a gap between what the matrix promises and what this repository can check:

- The repo has no automated test runner. `package.json` exposes five `test:*` scripts, all of which are `verify-*.mjs` static/live-analysis scripts, and `CONTRIBUTING.md:36` states outright that there is no full automated test suite.
- A repo-wide search finds **zero** `*.test.*` / `*.spec.*` files.
- None of the five `verify-*.mjs` scripts reference `manage-contacts-table`, `components/grid`, `rowSelection`, `contacts/bulk`, or `handleManageContactBulkUpdate`, so none of them covers a matrix row either.
- Every matrix row is a browser-observable behavior: the optimistic cell display, the visible revert plus destructive cell on a 400, `Unable to reach the server.` on a rejected fetch, the indeterminate header state, selection retained across filtering, one result line per selected row, per-item isolation when a single `contactId` is not a UUID, the 200-item cap, the malformed-`results` bulk failure. Each needs an authenticated staff session, a seeded program and a browser. `pnpm dev:folk` is the only instrument that can reach them.

Closing this audit means either adding a test runner and writing the suite, or amending the matrix. Both are out of this story's scope and neither was requested: the spec's own `## Verification` section designates the manual browser checks as the verification method, and the intent contract's `Boundaries & Constraints` forbid a new package. That is the tension worth a human decision — **not** a silent drop.

### What verification did pass

Run from the repository root against `baseline_revision` `b3e1a3d`:

| Check | Result |
|---|---|
| `pnpm typecheck` | Clean, 0 errors across 6 workspace projects |
| `pnpm lint` (repo-wide) | 24 problems — 12 errors, 12 warnings. The 12 errors are all pre-existing and all in `.agent/`, `.codebuddy/`, `.neovate/`. |
| `pnpm lint` (story scope only) | `components/grid`, `components/manage`, `lib/manage`, both new route files: **0 errors**, 2 warnings, both pre-existing at `b3e1a3d` (the `useReactTable` `react-hooks/incompatible-library` warning and an `<img>` in the untouched `manage-favorites-view.tsx`). |
| `pnpm build` (forced, `--force`, not cached) | 2/2 successful; both apps compile and register `/api/manage/contacts/bulk` |
| `pnpm guardrails` | `Monorepo guardrails passed.` |
| `pnpm test:airtable-removal` | 28/30. The 2 failures are the pre-existing `scripts/migrate-airtable-data.mjs` and `scripts/delta-sync-old-project.mjs` ones the spec records as reproduced at `5678c08`. `/manage has no Airtable URL` PASS; zero Airtable mentions under `components/manage/`, `lib/manage/`, `apps/*/app/manage/`. |
| `git diff --stat 5678c08 -- scripts/verify-monorepo-guardrails.mjs` | Empty. `serverOnlySpecifierPrefixes` byte-unchanged. |
| Bulk route parity | `apps/folk/.../bulk/route.ts` and `apps/gita-life/.../bulk/route.ts` md5-identical (`93c03342…`); the pre-existing single-row routes remain md5-identical (`365610fd8…`) |
| Grid primitiveness | Zero occurrences of `api/manage`, `components/manage`, or `Manage[A-Z]` anywhere under `components/grid/` |
| Spec deletions | `SortKey`, `COLUMNS`, `compareText`, `timestamp`, `ALL_LOCATIONS`, `Status`, `IDLE_STATUS` and all sort/filter `useMemo` blocks gone; `readError` retained and used on all three fetch paths (single-row patch, favorite toggle, bulk) |

### What was changed this run

The prior session left the work as commit `a2fd12f`. An implementation subagent audited all 18 execution tasks and 14 acceptance criteria against the tree and fixed three defects:

- `components/grid/grid.tsx` — real defect. Only `selectable` columns were gated from Move left/right, but `name` was not. TanStack has no reorder flag — `columnOrder` is always writable — so moving `name` one slot right broke the pinned run at index 1: the identity column scrolled away *and* became hideable, violating `design-constraints.md`'s "scrolling right must never lose the row's identity". Now gated on pinned membership, matching the `canHide` gate beside it.
- `docs/manage-grid-pattern.md` — the `selectable` row wrongly claimed the select column is "excluded from the pinned run" when it joins it; corrected, and the pinned-column no-reorder/no-hide rule plus a checklist line added.
- `components/grid/grid-toolbar.tsx` — two single-quoted imports reverted to the file's double-quoted style.

Nothing was committed; the working tree holds these three files on top of `a2fd12f`.

### Divergences from the pre-refactor table, surfaced rather than absorbed

- **`college` is no longer globally searchable.** The old hand-rolled haystack included `contact.college`; the grid's global filter only sees existing columns, and this story's column model has no `college`. Fixing it means adding a column the spec does not list.
- **No default sort.** The old table opened sorted by `name` ascending; the grid opens unsorted. Story 1 defined no default, and the URL contract only writes non-defaults.
- **Server-normalized edits stay visually stale until reload.** After a commit the keyboard override holds the raw draft, so a name the server trims keeps its untrimmed display. This is pre-existing `use-grid-keyboard` behavior the spec said to reuse, not reimplement.
- **Stale `cols` links degrade.** A link written by a pre-story-2 build (9 ids, no `select`) places `select` last, collapsing the pinned run to `[name]`. Cosmetic, transient, and the codec's documented degradation behavior.

### The human gate did not happen, and this is the story where that matters most

`stories.yaml` sets both `spec_checkpoint` and `done_checkpoint` to `false` on all six stories, and its header records that a story-2 done gate "was tried and then withdrawn the same day." The prompt for this run described the batch semantics as "the thing a human agrees on at this gate before three more tables copy them." No such agreement occurred: build-auto has no checkpoint step, and stories 3 and 5 copy these semantics unattended. The written contract `docs/manage-grid-pattern.md` §5 is therefore the **only** thing standing between this decision and its three copies. It records the request shape, the `MANAGE_BULK_MAX_ITEMS = 200` cap, the sequential loop, the per-row outcome shape and the per-row reporting rule — but a document is not a review.

The batch semantics an operator is currently signing off by proxy:

- Request `PATCH /api/manage/contacts/bulk` with `{ items: [{ contactId, patch }] }` — per-item patches, not one shared patch.
- `400` means the **envelope** was wrong (not an object, `items` absent, not an array, empty, or over 200). Nothing is written.
- **Any** per-row failure, an `AuthzError` included, is a `200` with `ok: false` on that item. Partial success is normal, never all-or-nothing.
- Items run **sequentially**: ordered audit events, independent scope assertions, no burst against PostgREST.
- The client lists one result line per selected row, successes included; only server-confirmed rows are applied locally; selection clears after the run, never during.

Two of those are product decisions rather than engineering ones, and both are now load-bearing for three more tables: the **cap of 200** is a timeout guard whose real worst case is 200 sequential RLS-checked writes plus 200 audit events in one request, and **`isFavorite: true` is the only bulk action shipped**, so "remove from favorites" is described in the spec's task list and the pattern document but has no implementation to confirm it against.

### Superseded in part — the audit has since been run

Everything above records the state at the end of story 2's own run. The harness it
was missing now exists, and the 19 rows have been audited against it. The
historical text is left exactly as written; this note is the correction.

| Claimed above | Now |
|---|---|
| "Zero of the 19 rows are covered" | **19 of 19**, mapped per row in `_bmad-output/initiative-folk-hkmc/tickets/epic-playwright-test-foundation/matrix-coverage-map.md`, from a `pnpm test:e2e` run that exits 0 |
| "The repo has no automated test runner" | `pnpm test:e2e` — a committed Playwright suite, 86 specs |
| "`CONTRIBUTING.md:36` states outright that there is no full automated test suite" | it did, until `408b005` replaced that paragraph; it now documents the suite |
| The five `test:*` scripts are the only verification | `test:e2e` joins them; the `verify-*.mjs` scripts are unchanged |
| A repo-wide search finds zero `*.test.*` / `*.spec.*` | the specs are `e2e/specs/*.spec.ts`, driven by `playwright.config.ts` |

**The last two rows are now Covered, and the fix was this story's.**
Rows 1 and 4 required an optimistic display, and `renderCellNode`
(`components/grid/use-grid-keyboard.ts`) always rendered TanStack's default cell
renderer, which bypassed the override `cell.text` carries. `Grid` now resolves the
set of consumer-supplied cell renderers from the column definitions it is handed and
passes it to the hook, so every accessor column falls back to `cell.text`. Both rows
passed; the `test.fail` markers were removed in the same commit.

**That run then surfaced a second defect, in the spec rather than the app.** Both
rows park a PATCH inside a `page.route` handler and released it from the `finally`;
unrouting a still-parked request resumes it through Playwright's fallback, so the
handler's later `route.continue()` threw `Route is already handled!` — inside the
`finally`, failing both rows for a reason unrelated to the assertion while the
captured page showed the edited value rendering correctly. `release` is now a
promise, awaited before `unroute`. The tripwire was pointing at the right row and
would have kept the suite red until that was fixed too.

### How it was unblocked

Option 2 below was taken, by the foundation stories that added the suite, and then
option 1's spirit for the last two rows: the implementation was fixed rather than
the matrix amended. The `## I/O & Edge-Case Matrix` table above is untouched — not
one of its 19 rows or expectations was edited to match what was easy to test, which
was the whole point of the audit.

The three options, as originally written, for the record:

1. **Accept the manual-check burden as the story's verification** and have a human run the `## Verification` manual checklist against a seeded hosted project. This was the honest option at the time — it is what the spec's own Verification section asked for, and it required no code.
2. **Add a test runner and a suite** covering the batch handler (`handleManageContactBulkUpdate` is pure-ish and directly testable: envelope validation, cap, per-item isolation, per-item `parseContactPatch` rejection) plus the contacts component's `onCellCommit` and bulk-report paths. **Taken**, as a spec change across the foundation stories.
3. **Amend the matrix** to the subset that is actually checkable without a browser, and record the rest as manual acceptance criteria rather than testable expectations. **Not taken**, and it should not be: the matrix was the requirement, and every row on it turned out to be reachable.

### What this run verified

Against the local stack, one worker, `baseURL http://127.0.0.1:3000`, on a working tree sitting on
top of `464b4ed` (the commit this change is diffed against; the fix itself is not in any revision yet):

| Check | Result |
|---|---|
| `pnpm test:e2e` | **86 passed**, exit 0, no `✘` (5.3m) |
| `pnpm test:e2e:determinism` | **86 passed on both of two consecutive runs**, exit 0 |
| `pnpm typecheck` | Clean, 0 errors across 6 workspace projects |
| `pnpm lint` (story scope) | `components/grid`, `components/manage`, `lib/manage`, `e2e`: **0 errors**, 1 pre-existing warning (the `useReactTable` `react-hooks/incompatible-library` warning) |
| `pnpm build` | 2/2 successful; both apps compile |
| `pnpm guardrails` | `Monorepo guardrails passed.` |
| `pnpm test:airtable-removal` | 28/30. The 2 failures are the pre-existing `scripts/migrate-airtable-data.mjs` and `scripts/delta-sync-old-project.mjs` ones recorded as reproduced at `5678c08`; count unchanged, `/manage has no Airtable URL…` still PASS |
| `git diff --stat 5678c08 -- scripts/verify-monorepo-guardrails.mjs` | Empty. `serverOnlySpecifierPrefixes` byte-unchanged. |
| Route parity | Both bulk routes md5-identical (`93c03342…`); both single-row routes md5-identical (`365610fd8…`) |
| Grid primitiveness | Zero occurrences of `api/manage`, `components/manage` or `Manage[A-Z]` under `components/grid/` |
| Completed tasks | `SortKey`, `COLUMNS`, `compareText`, `ALL_LOCATIONS`, `Status`, `IDLE_STATUS` and the sort/filter `useMemo` blocks all still gone; `readError` retained and used on all three fetch paths; single table component; `payload` prop unchanged |

## Original story (v6)

Refactors the existing manage-contacts-table.tsx onto the story 1 grid, deleting its hand-rolled useMemo sort and location filter, and adds inline cell editing with optimistic save plus visible rollback, and row selection with a bulk action reporting per-row outcomes. Implements CAP-4 and CAP-5 as the worked example every later table copies. The bulk-action batch semantics chosen here are copied by stories 3 and 5 without a human gate, so get them right.

**Dispatch notes (v6):**

This is THE pattern story. The spec forbids a parallel second table implementation — this is a refactor of the existing component onto the grid, not a new table beside it. Delete manage-contacts-table.tsx's SortKey union, COLUMNS array, useMemo sorting, ALL_LOCATIONS sentinel Select, and Status union as they are superseded. Two grids means two sets of bugs and a permanent migration tax. Inline editing (CAP-5): show the new value immediately, persist across reload, and on write failure revert visibly WITH an error message. Optimistic update plus rollback is required; a silent revert is a failed CAP-5 even though the data is correct. Selection and bulk action (CAP-4): multi-row selection visibly indicated, bulk action applies to every selected row and reports per-row outcomes — partial success must be visible, not collapsed into one green toast. Selection is a grid primitive and belongs here; the BULK ACTION is the part that reaches lib/manage/api-handlers.ts, and its batch semantics are the thing a human agrees on at this gate before three more tables copy them. Do not re-implement authorization in the client. RLS is the sole enforcement point; a client may render a disabled affordance for a field the operator cannot write. Note that manage-types.ts:5-6 claims @/lib/supabase/manage is in the server-only prefix list and it is NOT (brownfield.md) — respect the boundary by convention, do not rely on that comment, and do not "fix" the list without checking verify-airtable-removal.mjs first. Writes go through the existing /api/manage surface in lib/manage/api-handlers.ts. No new authorization logic, no schema change, no RLS change. PRESERVE readError (manage-contacts-table.tsx:43-51) — it defensively narrows an unknown payload before surfacing a message. Losing it turns a malformed response into a render crash. At this gate, record actual scoped row counts for the contacts table. Story 6 measures all four, but contacts is the one that validates the client-side pagination decision now, while a human is looking. Report the number in your summary — it is an input to the trigger thresholds in data-loading-decision.md §3.
