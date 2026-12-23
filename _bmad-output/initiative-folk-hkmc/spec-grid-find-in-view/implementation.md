# Find in view — implementation

The shared desktop grid gained an Airtable-style **Find in view** bar modelled
on the behaviour observed in `evidence.md`. This document records what exists,
where it lives, and what was deliberately left out.

## What it does

- The toolbar's trailing control is a magnifier glyph button
  (`data-grid-find-control`, accessible name `Find in view`). It toggles the
  floating find bar.
- The bar (`data-grid-find-bar`, `role="search"`, `aria-label="Find in view"`)
  overlays the top-right of the grid scroll viewport below the toolbar. It has
  the reference geometry of 370×40px, 2px side/bottom border, bottom 6px radius,
  a 38px search input with `Find in view...` placeholder, a 11px translucent
  counter, 22px chevron controls and a close X. There is **no Ask Omni button**.
- **Search semantics:** trimmed, case-insensitive literal substring matching
  over the current row model (after filters and sorts) and the visible columns
  of the view. Matches are individual occurrences. Finding never filters rows,
  never writes the URL, and never edits the saved view.
- **Highlighting:** every matching cell gets `data-grid-find-match="found"`
  (or `"active"` for the active match), styled through `--grid-find-*` tokens.
  Every occurrence inside the cell's displayed text is wrapped in
  `<mark data-grid-find-mark>`; plain text, select/multiselect pills, linked
  pills, dates, currency, users, URLs and the unresolved marker all render the
  mark inside their own display text.
- **Navigation:** `Enter` or the next chevron advances, `Shift+Enter` or the
  previous chevron goes back, wrapping at both ends. The counter reads `k of N`
  or `No results`; chevrons disappear when there are no matches.
- **Focus and reveal:** each active match moves the grid's active cell (the same
  cursor model arrow keys use) without stealing DOM focus from the input, and
  scrolls the cell into view on both axes, accounting for the sticky header and
  the leading frozen columns. `Escape` closes the bar and returns DOM focus to
  the active cell; `Ctrl+F` / `Cmd+F` opens the bar from anywhere in the grid
  surface, selects an existing query when already open, and suppresses the
  browser's own find. Dialogues and open cell-editor/filter poppers are left
  alone.
- **Across views:** switching saved views (or entering the unsaved view) closes
  the bar and clears the query, matching the observed source product.
- **Desktop only:** the bar lives in the shared `Grid`, which is only mounted on
  the desktop contact surface; the phone contact list keeps its own search.

## Files

| File | Role |
|---|---|
| `components/grid/grid-find.ts` | Pure trim/case-insensitive range matcher (`gridFindRanges`, `normalizeGridFindQuery`) |
| `components/grid/grid-find-highlight.tsx` | React context and `GridHighlightedText` marking text runs |
| `components/grid/grid-find-bar.tsx` | The floating find bar UI and keyboard handling for its input |
| `components/grid/grid.tsx` | Find state, match index, navigation, reveal/focus effects, global `Ctrl+F`, view reset hook, bar mounting |
| `components/grid/grid-toolbar.tsx` | Trailing find glyph replaces the old inline search field |
| `components/grid/grid-row.tsx` | Per-cell `data-grid-find-match` background state and highlighted text |
| `components/grid/grid-editors.tsx`, `grid-cell-renderers.tsx` | Mark rendering inside display widgets; `displayText` for formatted displays |
| `components/grid/grid-editor-types.ts` | Optional `displayText` hook on editor definitions |
| `apps/folk/app/globals.css`, `apps/gita-life/app/globals.css` | `--grid-find-*` light/dark tokens and highlight rules |
| `components/manage/manage-contacts-table.tsx`, `components/campaign/assign-contacts-select.tsx` | Pass `findResetKey` from the selected view |
| `components/grid/grid-find.test.ts` | Unit tests over trimmed, case-insensitive, literal matching |
| `e2e/specs/grid-find-in-view.spec.ts`, `e2e/specs/views-contact-grid.spec.ts` | Browser tests for UI, focus/reveal, no-results, `Ctrl+F`, view reset |
| `e2e/fixtures/manage-grid.ts`, affected grid specs | Updated toolbar contract and URL-backed `q` test helper |

## Deliberate deviations and inheritance

- **No Omni.** The source bar carries an `Ask Omni` action; it is excluded as
  requested, and no Omni placeholder is rendered in its place.
- **`q` remains an inbound URL filter.** The old toolbar search was a row
  filter stored in `q` and in saved-view configs. Find in view no longer writes
  `q`, but the grid still applies `q` when a legacy link or saved view carries
  it, and the URL codec/saved-view tests still round-trip it. The phone list's
  query path is unchanged.
- **Grid cursor moves with the active match.** This mirrors the reference's
  `selected cursor` active match cell and gives the operator a visible focused
  cell; only `Escape` moves DOM focus onto that cell, so typing in the find
  input is never interrupted.
- **View reset is driven by the selected view id** (`findResetKey`) and the
  existing `viewLoading` transition, so both an ordinary view switch and a
  loading view close and clear the find.

## Verification

Run on 2026-12-17 against the local stack:

| Command | Result |
|---|---|
| `pnpm typecheck:workspace` | pass — all 6 workspace projects (after `next typegen` refreshed stale `.next/types`) |
| `pnpm guardrails` | pass |
| `pnpm test:unit` | pass — 28 files / 231 tests |
| `pnpm test:e2e "grid-find-in-view"` | pass — 8 tests (4 auth setups + 4 find specs) |
| `pnpm test:e2e "views-contact-grid\|grid-toolbar\|grid-filter-conditions" --grep "switching views closes\|band order — Filter\|picking .or. in the popover\|condition combines with the global search"` | pass — 8 tests (4 auth setups + 4 smoke) |

The find specs cover the bar's geometry and absence of Omni, no filtering or URL
writes, active-cell focus and both-axis scroll reveal, `Ctrl+F` opening and
selecting the query, no-results state, close, and the view-switch reset. An
earlier broader `grid-toolbar.spec.ts` run also hit unrelated pre-existing
failures in hover-revealed row-selection tests and a light-theme active-ink
assertion (the local browser renders the dark theme); the Find-in-view and
band-order tests above pass.
