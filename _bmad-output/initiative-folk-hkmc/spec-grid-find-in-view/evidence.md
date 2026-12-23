# Airtable Find in view — observed behaviour

Observation of the live Airtable desktop grid's **Find in view** surface, used
as the reference for the grid find bar in this repository. Everything below is
either observed at runtime or marked as inference.

| | |
|---|---|
| Date | 2026-12-17 |
| Base / table | `appqea9DRLOXqErXb` / `tbltzdtCmCHf6gJKD` (Contacts) |
| Browser | Chrome 154.0.8037.92, CDP on `127.0.0.1:9222` |
| View | `Grid 11` (`viwutCRv6OWfwMvzy`) |

## How the evidence was collected

REA listed the loopback browser target (`ev_b2b944765fedea86a102423a0862ffb014ede1c23ed9a02fe6ca74354d38b016`),
captured the open find bar (`ev_cab0579803f56d395547646e51b7c4138205372cb6abfb4e1fd762f9b5260fa6`),
and produced a page/accessibility observation while the bar was open
(`ev_07121fb16a8b5498fbd0a8166f2bd7fc7032252fadc752d976de77e08083924f`). As in
the saved-views investigation, the Playwright-based scenario provider could not
attach to the existing browser session, so clicks, typing and view switches were
driven through the raw CDP endpoint (session tooling only; not committed).
Switching away from and back to a view was captured before and after through
REA (`ev_d31f6dc4641ada9525e8c75d9bae1aabf7b86a5067615c127c95a62054772088`
and `ev_535f3bc584357d2f5caffff13186d08ba17a5361a7080c0b95a5eb6d4849641c`).

## Entry point and bar geometry

The toolbar's trailing control is a 28×28 glyph button with a 16px magnifier.
Its accessible name is `toggle view search input`; its description reads
`Tooltip: Find in view ctrl f` (concatenated in the DOM as
`Tooltip: Find in viewctrlf`).

Clicking it or pressing `Ctrl+F` opens a floating bar anchored to the top of the
grid viewport, flush under the toolbar, aligned to the trailing edge:

| Property | Observed value |
|---|---|
| Container | `role="search"`, `aria-label="Find in view"`, `data-testid="find-bar"` |
| Size | 370px wide × 40px tall |
| Placement | absolute `top: 0`, `right: 8px`, `z-index: 6` |
| Background | `rgb(29, 31, 37)` dark / `rgb(255, 255, 255)` light |
| Border | `0 2px 2px` solid `rgba(255, 255, 255, 0.1)` dark / `rgba(0, 0, 0, 0.1)` light |
| Radius | `0 0 6px 6px` |
| Shadow | none |
| Font | system UI stack, 13px |

The bar's row contains, in order:

1. A `type="search"` input, `placeholder="Find in view..."`, `autocomplete="off"`, 38px
   tall, 8px padding, 2px transparent border, 13px text. The browser's native
   search cancel/decoration controls are hidden. Focus is on the input when the
   bar opens.
2. A match counter, only while the trimmed query is non-empty: 11px tabular
   digits, `opacity: 0.5`, `aria-live="polite"`, `aria-atomic="true"`, 8px right
   padding. It reads `k of N` while there is at least one match and
   `No results` when there are none.
3. Two chevron controls, only while there are matches: 20×22px previous and
   24×22px next, 12px chevrons, 6px radius, 2px gap, 8px vertical padding;
   `aria-label="Previous match"` / `"Next match"` and
   `data-testid="view-search-chevron-up"` / `"view-search-chevron-down"`.
   Hover fill is the inset-control hover colour (`#e5e9f0` light,
   `rgba(221, 230, 252, 0.26)` dark).
4. In the source product, a small `Ask Omni` button. **Excluded by request** from
   this repository's build; it is the only Omni affordance in the bar.
5. A 20×22px close control, `aria-label="Close find bar"`, 12px X, 8px margin on
   top/bottom/right and 2px on the left.

The input placeholder colour is `rgb(117, 117, 117)` in both themes. Text and
icons use the foreground colour (`#1d1f25` light / `#ffffff` dark).

## Search behaviour

- **Find does not filter.** Typing in the bar leaves every row in the current
  view rendered and the footer count unchanged; the URL is not modified and the
  query is not saved into the view.
- **Matching is a trimmed, case-insensitive, literal substring test.** A query
  with leading/trailing spaces (`" ram "`) matches as `ram`; a whitespace-only
  query shows no counter and no highlights. Regex metacharacters are ordinary
  text.
- **Matches are occurrences, not cells.** `ram` on the observed view reported
  `1 of 4` although only three rendered DOM marks were present at the current
  scroll position; a cell containing the needle twice contributes two steps.
- **Scope is the current view.** Rows are visited in view order (after sorts and
  filters), and visible columns in display order; hidden columns and rows
  filtered out of the view are not matched. A needle in an off-screen column
  was found and the grid scrolled horizontally to it.
- **The active match is revealed and focused.** On the first result and on
  every previous/next step, the grid scrolls the matching cell into view (both
  axes) and moves the grid cursor/cell selection onto it. In the observed DOM
  the active match cell carried `foundCursor` plus the grid's `selected cursor`
  classes; the previous match cells carried `found`. Focus stayed in the find
  input while navigating.
- **Navigation:** `Enter` advances, `Shift+Enter` goes back, the chevron controls
  do the same, and both wrap around at the ends. Changing the query resets the
  active match to the first occurrence.
- **`Ctrl+F`** works from the grid and from other focuses in the view (including
  the sidebar view search). When the bar is already open it focuses and selects
  the existing query. `Ctrl+F` is prevented from opening the browser's own find
  bar.
- **Closing:** `Escape` closes the bar and returns keyboard focus to the active
  match cell; the close X removes the bar (focus falls to the document in the
  observed build). The query persists while the same view stays mounted and is
  selected again when the bar reopens.
- **Across views:** switching to another view closes the bar and clears the
  query. Reopening the bar on the new view shows an empty input, and returning
  to the first view still shows an empty input (observed before/after evidence
  above).

## Highlight tokens

The highlight surfaces are driven by CSS custom properties in the reference
client. Values read from the theme in the live page:

| Token | Light | Dark |
|---|---|---|
| `--cell-background-found` (matched cell) | `#fff3d3` | `#180d00` |
| `--cell-background-foundCursor` (active match cell) | `#ffd66b` | `#633701` |
| `--cell-background-searchMatch` (`mark` inside text) | `#ffd66b` | `#af6002` |

Each occurrence inside a cell is wrapped in
`<mark class="searchMatch">` with `background-color: var(--cell-background-searchMatch)`,
`color: inherit`, zero padding and 2px radius. The cell background takes the
`found`/`foundCursor` surface instead of the row's normal surface; the bold
substring mark sits above it.

## What this repository built from it

See `implementation.md`. Deliberate deviations: the `Ask Omni` action is omitted;
the grid retains its existing URL `q` global filter for inbound links and saved
views while Find in view itself is ephemeral; and the mobile contact list is
untouched (the grid is a desktop surface).
