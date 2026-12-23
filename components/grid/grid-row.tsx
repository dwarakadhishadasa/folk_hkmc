"use client"

import { useEffect, useRef, memo } from "react"
import type { KeyboardEvent } from "react"
import type { Cell, Row } from "@tanstack/react-table"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"

import {
  GridHighlightedText,
  useGridFindHighlight,
} from "@/components/grid/grid-find-highlight"
import { GridRowDragContext } from "@/components/grid/grid-row-drag"
import { GridRowPositionContext } from "@/components/grid/grid-row-position"

import type { GridCellView, GridDensity, GridFrozenColumn } from "@/components/grid/grid-types"
import { gridCellKey } from "@/components/grid/use-grid-keyboard"
import { resolveGridCellRenderer } from "@/components/grid/grid-cell-renderers"
import { cn } from "@/lib/utils"

/**
 * Design-contract geometry, owned here rather than added to either app's
 * `globals.css`: the two themes already diverge and the grid is shared by both,
 * so a token added to one file would break the other app's build of this
 * component. `text-[13px]` plus inline heights keep both apps byte-identical.
 */
export const GRID_BASE_FONT_CLASS = "text-[13px] [font-family:var(--grid-font)]"

/**
 * One row-density option, and everything the two halves of the contract need.
 *
 * `label` is what the density trigger reads while the option is selected;
 * `height` is what the row actually renders. They used to live apart — two
 * `SelectItem` children in `grid-toolbar.tsx` and one height map here — which
 * meant the control could read "Default rows" over a grid drawing 28px, and
 * nothing failed. Hoisting both onto one record keyed by the option's own value
 * makes that unrepresentable: an option that exists has a height, and a height
 * that changes moves its label with it.
 */
export interface GridDensityOption {
  /** The option's control value, and the key `GRID_ROW_HEIGHT` is derived by. */
  density: GridDensity
  /** What the density trigger reads while this option is selected. */
  label: string
  /**
   * The rendered row height, in px. Load-bearing rather than cosmetic: the
   * virtualizer estimates from it (`grid.tsx`), so it and the estimate cannot
   * disagree. `design-constraints.md` mandates both numbers.
   */
  height: number
}

/**
 * Every density the grid offers, in the order the control lists them.
 *
 * **The first entry is the default**, and `GRID_DEFAULT_DENSITY` reads it from
 * here rather than from a `"default"` literal in each consumer — which is the
 * other half of the same drift, since a consumer's initial state and the
 * control's initial readout are two more places the value was written down.
 */
export const GRID_DENSITY_OPTIONS = [
  { density: "default", label: "Default rows", height: 32 },
  { density: "dense", label: "Dense rows", height: 28 },
] as const satisfies readonly GridDensityOption[]

/** The density every consumer initialises from, and OQ-4's 32px default. */
export const GRID_DEFAULT_DENSITY = GRID_DENSITY_OPTIONS[0].density

/**
 * The height map, derived rather than written.
 *
 * Kept a `Record<GridDensity, number>` because `grid.tsx` (twice) and
 * `grid-panel.tsx` index it by the live density, and a derived array would force
 * a lookup at each of those sites for no gain. The cast is what
 * `Object.fromEntries` needs to say "these keys are all of `GridDensity`" —
 * `_EveryDensityHasAnOption` below is what makes that claim true.
 */
export const GRID_ROW_HEIGHT: Record<GridDensity, number> = Object.fromEntries(
  GRID_DENSITY_OPTIONS.map((option) => [option.density, option.height]),
) as Record<GridDensity, number>

/**
 * Compile-time proof that `GRID_DENSITY_OPTIONS` covers every `GridDensity`.
 *
 * `Object.fromEntries` happily returns a map missing a key, and the failure it
 * produces is a `style={{ height: undefined }}` on a real row — a silently
 * collapsed table rather than a compile error. A density added to the union and
 * not to the record above fails here instead: `Assert<T extends true>` is what
 * turns the `false` branch into an error rather than into a type nobody reads.
 */
type Assert<T extends true> = T

// eslint-disable-next-line @typescript-eslint/no-unused-vars
type _EveryDensityHasAnOption = Assert<
  Exclude<GridDensity, (typeof GRID_DENSITY_OPTIONS)[number]["density"]> extends never ? true : false
>

const ALIGN_CLASS: Record<GridCellView["align"], string> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
}

/**
 * The in-cell editor for a column with no `meta.grid.editor`.
 *
 * Focus on mount leaves the caret at the end of the value, which is the
 * reference grid's behaviour for both `Enter` and a double-click. Type-to-edit
 * seeds the draft with the first character, so the same rule gives a replaced
 * value with the caret after it.
 */
function GridCellEditor({
  draft,
  onDraftChange,
  onDraftKeyDown,
  onDraftBlur,
}: {
  draft: string
  onDraftChange: (value: string) => void
  onDraftKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
  onDraftBlur: () => void
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  return (
    <input
      ref={inputRef}
      value={draft}
      onChange={(event) => onDraftChange(event.target.value)}
      onKeyDown={onDraftKeyDown}
      // Blur commits, through the one path the hook owns: an untouched draft is
      // a no-op there, so a double-click followed by a stray click writes
      // nothing.
      onBlur={onDraftBlur}
      onPointerDown={(event) => event.stopPropagation()}
      aria-label="Edit cell value"
      className="bg-card h-full w-full border-0 p-1.5 text-[13px] outline-none select-text"
    />
  )
}

/**
 * One cell's contents, for a column that opted into a typed editor.
 *
 * **This is the DW-27 fix site.** A cell has two possible renderers beyond the
 * plain text — the consumer's own `cell` widget and a typed editor's
 * `renderDisplay` — and `cell.text` is where the optimistic override, the `—`
 * placeholder and the `title` tooltip all live. A renderer that re-reads the
 * stored value instead of the text it was handed therefore shows the *prior*
 * value for the whole round trip, with nothing in the console and no failing
 * type check.
 *
 * So the rule here is one line: **the editor receives `cell.text`, and whatever
 * it returns is what renders; `undefined` falls back to `cell.text`.** An editor
 * is free to return `undefined` (a plain text column) and free to return a
 * widget (a checkbox, a pill) — but a widget that ignores the override is the
 * defect, and it is a defect in the editor, not here.
 *
 * The editor's renderer wins over `cell.render` rather than losing to it: a
 * column that opts into an editor is asking the grid to draw the cell, so a
 * consumer `cell` on the same column is not a competing claim.
 */
function GridCellContents<TData>({
  cell,
  editor,
}: {
  cell: GridCellView<TData>
  editor: NonNullable<GridCellView<TData>["editor"]>
}) {
  if (cell.editing) {
    // The open control, rendered here rather than by the consumer because the
    // grid owns the draft, the commit and the revert.
    return editor.definition.renderEditor(editor.context)
  }

  const display = editor.definition.renderDisplay?.(editor.context)

  if (display !== undefined) {
    return display
  }

  // An editor that renders no widget of its own falls back to the overridden
  // text, exactly like a column with no editor at all.
  return <GridHighlightedText text={cell.text} />
}

export interface GridRowProps<TData> {
  row: Row<TData>
  /**
   * Builds one cell's view. Called inside the row rather than by the caller so
   * a memoized row can skip the row entirely — including the per-cell
   * factories — when nothing it reads has changed. Identity covers overrides,
   * selection, focus, editing, drafts and column definitions: any of those
   * changing hands the row a new function.
   */
  getCellView: (row: Row<TData>, cell: Cell<TData, unknown>) => GridCellView<TData>
  /**
   * Visible column ids in display order. Compared by reference as the guard
   * for reorder/hide changes, which otherwise leave every other prop intact.
   */
  visibleColumnIds: readonly string[]
  /** Row selection, read by the caller: selection state is uncontrolled. */
  isSelected: boolean
  /** The leading pinned run, in display order; empty when nothing is frozen. */
  frozenColumns: readonly GridFrozenColumn[]
  density: GridDensity
  isFocused: boolean
  isEditing: boolean
  /**
   * Drop-target id for row dragging, supplied only when the consumer opted in.
   * `undefined` leaves the row out of the drag model entirely rather than
   * registering a droppable per row that can never be hit.
   */
  rowDragId?: string
  /** 1-based position in the current (sorted, filtered) view. */
  rowPosition?: number
  /** DOM id referenced by the container's `aria-activedescendant`. */
  domId?: string
  /**
   * Pointer activation on one cell. `extend` carries the `Shift` modifier, which
   * is what separates "focus this cell" from "extend the range to this cell".
   */
  onCellPointerDown: (rowId: string, columnId: string, extend: boolean) => void
  /**
   * Pointer entering one cell while a press is armed.
   *
   * This is what turns a click into a drag: the grid extends the range to every
   * cell the pointer crosses, and ignores the crossing when no press is down.
   */
  onCellPointerEnter: (rowId: string, columnId: string) => void
  /**
   * Double-click on one cell: opens its editor, or commits when the cell's
   * editor is already open. Read-only and checkbox columns no-op.
   */
  onCellDoubleClick: (rowId: string, columnId: string) => void
  /** See `GridProps.onRowOpen`. */
  onRowOpen?: (rowId: string, trigger: HTMLElement) => void
}

/**
 * One virtualized row.
 *
 * Height is fixed at 32px / 28px because the design constraint states those
 * numbers and the virtualizer estimates from them — `measureElement` would let
 * the DOM and the estimate disagree. The consequence is that cells truncate to
 * a single line; a port that needs wrapping must not reintroduce it.
 *
 * Selection is expressed through `data-state="selected"` so a consumer's select
 * column and the `hover`/`selected` idioms from `components/ui/table.tsx` land
 * without re-styling this component. That attribute is **row** selection and
 * belongs to the consumer; the cell range is `data-grid-cell-selected`, and the
 * two never share a signal.
 */
function GridRowInner<TData>({
  row,
  getCellView,
  isSelected,
  frozenColumns,
  density,
  isFocused,
  isEditing,
  domId,
  rowDragId,
  rowPosition,
  onCellPointerDown,
  onCellPointerEnter,
  onCellDoubleClick,
  onRowOpen,
}: GridRowProps<TData>) {
  /**
   * The row is both the draggable node and the droppable slot, which is what
   * makes the sortable strategy's rectangles line up with what is on screen.
   * The activator props go to the consumer's grip through context, so only the
   * grip starts a drag — never a text selection or a cell click.
   *
   * Styles mirror the TanStack row-dnd example, measured during a live drag:
   * the dragged row is `opacity: 0.8` at `z-index: 1` with no transition (it
   * tracks the pointer), and its neighbours carry `transform 200ms` as they
   * slide by one row height.
   */
  const sortable = useSortable({
    id: rowDragId ?? `grid-row-inert:${row.id}`,
    disabled: rowDragId === undefined,
  })
  const find = useGridFindHighlight()
  const stickyLeftByColumn = new Map(frozenColumns.map((entry) => [entry.columnId, entry.left]))
  const lastFrozenColumnId =
    frozenColumns.length === 0 ? null : frozenColumns[frozenColumns.length - 1].columnId
  const cells = row.getVisibleCells().map((cell) => getCellView(row, cell))
  const pressOpensRow = useRef(false)

  return (
    <GridRowPositionContext.Provider value={rowPosition ?? null}>
    <GridRowDragContext.Provider
      value={rowDragId ? { attributes: sortable.attributes, listeners: sortable.listeners } : null}
    >
    <tr
      ref={rowDragId ? sortable.setNodeRef : undefined}
      id={domId}
      data-grid-row={row.id}
      data-grid-row-draggable={rowDragId ? "true" : undefined}
      data-state={isSelected ? "selected" : undefined}
      data-grid-row-focused={isFocused ? "true" : undefined}
      data-grid-row-dragging={sortable.isDragging ? "true" : undefined}
      style={{
        height: GRID_ROW_HEIGHT[density],
        position: "relative",
        zIndex: sortable.isDragging ? 1 : 0,
        opacity: sortable.isDragging ? 0.8 : 1,
        transform: sortable.transform ? CSS.Translate.toString(sortable.transform) : undefined,
        transition: sortable.transition ?? undefined,
      }}
      className={cn(
        GRID_BASE_FONT_CLASS,
        "bg-card",
        // The row owns the hairline and the hover/selected surfaces; the sticky
        // frozen cell needs an opaque background of its own to cover what
        // scrolls beneath it, so the states are driven per-cell. A translucent
        // `bg-*` on a frozen cell turns it into a window: scrolled content
        // bleeds through on hover. Frozen cells therefore take the same tint
        // as an opaque single-fill `color-mix` against `var(--card)` — one
        // background paint, not a 999px inset shadow per cell per frame.
        //
        // Selected rows read `bg-[var(--grid-selected)]` — the tint each app
        // defines in its own theme — rather than a hardcoded value, so the
        // surface can differ per theme without the primitive naming one.
        // No `transition-colors` here: animating every row's background turns
        // hover churn during scroll into per-frame paint.
        "[&>td]:border-b [&>td]:border-r [&>td]:border-[color:var(--grid-cell-border)] [&>td:last-child]:border-r-0",
        "[&>td]:bg-card",
        // Hover is its own token, not `bg-muted/50`: a 50% mix of `--muted`
        // *lightens* a row, which is right on a light canvas but wrong on the
        // dark one — there a lift reads as selection, and selection already has
        // `--grid-selected`. In dark the hover goes darker instead, so the two
        // states stay separable without either borrowing the other's colour.
        "[&:hover>td:not([data-grid-frozen])]:bg-[var(--grid-row-hover,var(--muted))]",
        "[&:hover>td[data-grid-frozen]]:bg-[var(--grid-row-hover,var(--muted))]",
        // The reference paints the active row with the cursor surface even when
        // the pointer is elsewhere. Selected rows are more specific and keep
        // their own tint.
        isFocused && "[&>td]:bg-[var(--grid-row-hover,var(--muted))]",
        isFocused && "[&>td[data-grid-frozen]]:bg-[var(--grid-row-hover,var(--muted))]",
        "data-[state=selected]:[&>td]:bg-[var(--grid-selected,var(--muted))]",
        "data-[state=selected]:[&>td[data-grid-frozen]]:bg-[var(--grid-selected,var(--muted))]",
        // A selected row keeps its selection tint while hovered; otherwise the
        // pointer's cursor surface would repaint the very row just selected.
        "data-[state=selected]:[&:hover>td]:bg-[var(--grid-selected,var(--muted))]!",
        "data-[state=selected]:[&:hover>td[data-grid-frozen]]:bg-[var(--grid-selected,var(--muted))]!",
        // The row itself carries no focus or edit wash: the reference grid marks
        // the active cell with a blue outline and leaves its neighbours on the
        // plain surface, so a full-width tint would be a second, louder signal
        // for the same state.
        // The cell range, applied per cell rather than per row. It has to be
        // qualified by the cell's own attribute instead of being a `bg-*` on the
        // `<td>`: the four rules above target `>td` from this row and would
        // otherwise win on specificity, and the double attribute raises this one
        // above all of them without an `!important` anywhere.
        //
        // The tint is `--grid-selected` — the same token a selected row paints —
        // so the range reads as selection in this product's own blue rather than
        // as the neutral `--accent` wash it used to. A frozen cell takes the
        // token directly too: it already sits on an opaque `bg-card`, and the
        // row's selected state uses the same rule.
        "[&>td[data-grid-cell-selected][data-grid-cell-selected]:not([data-grid-frozen])]:bg-[var(--grid-selected,var(--muted))]",
        "[&>td[data-grid-cell-selected][data-grid-cell-selected][data-grid-frozen]]:bg-[var(--grid-selected,var(--muted))]",
        isEditing && "[&>td:not([data-grid-frozen])]:bg-accent/40",
        isEditing &&
          "[&>td[data-grid-frozen]]:bg-[color-mix(in_oklab,var(--accent)_40%,var(--card))]",
      )}
    >
      {cells.map((cell) => {
        const stickyLeft = stickyLeftByColumn.get(cell.columnId)

        // Resolved here rather than in the keyboard hook because it needs both
        // the type and the resolved renderer, and because `GridCellView` carries
        // no row value for a renderer to reach past — the registry reads
        // `cell.text`, which is where the optimistic override already lives.
        //
        // Guarded on `render` as well as on `fieldType`, so a column supplying
        // its own widget cannot be restyled by a data renderer even if it also
        // declares a type. The hook already withholds `fieldType` in that case;
        // this is the second half of the same rule, and the cheaper of the two to
        // keep honest.
        const typeRender =
          cell.render === undefined
            ? resolveGridCellRenderer(cell.fieldType)?.render({
                text: cell.text,
                unresolvedText: cell.unresolvedText,
              })
            : undefined
        const cellKey = gridCellKey(row.id, cell.columnId)
        const opensRow = onRowOpen !== undefined && !cell.selectable && !cell.editing
        const findMatch =
          find && !cell.editing && find.matchedCellKeys.has(cellKey)
            ? find.activeCellKey === cellKey
              ? "active"
              : "found"
            : undefined

        return (
          <td
            key={cell.columnId}
            data-grid-cell={cellKey}
            data-grid-find-match={findMatch}
            data-grid-cell-selected={cell.isSelected ? "true" : undefined}
            // The **active** cell — the one the pointer or an arrow is on — named
            // as a seam rather than asserted through the ring class beside it.
            // `ring-2` is a Tailwind detail: renaming it to a `box-shadow`
            // silently breaks a spec that was never about rings, while this
            // attribute is the statement that exactly one cell is active at a
            // time. Presence-only, like `-selected` and `-emphasis`, so "exactly
            // one" is a count rather than a scan for `="false"`.
            data-grid-cell-active={cell.isFocused ? "true" : undefined}
            // The two attributes a spec reads to tell an editable cell from a
            // read-only one, and to find the identity column. Both are on every
            // cell rather than only on the ones carrying a class, so the
            // distinction is assertable without a screenshot.
            data-grid-cell-editable={cell.editable ? "true" : "false"}
            data-grid-cell-emphasis={cell.emphasis ? "true" : undefined}
            data-grid-field-type={cell.fieldType}
            // The refusal message, as a real attribute rather than only as `title`.
            // The grid has no status line any more, so the cell is the only place
            // the message can be read from — and `title` is suppressed below for
            // any column carrying a custom renderer, which is exactly the case
            // (`booksRead`, `assignee`) a rejection is most likely to come from.
            data-grid-cell-error={cell.error ?? undefined}
            // The seam the row's state surfaces scope on: translucent tints
            // stop at scrolling cells, and frozen cells take the same tint as
            // an inset shadow over their opaque background.
            data-grid-frozen={stickyLeft !== undefined ? "true" : undefined}
            tabIndex={-1}
            title={
              // Nothing to inspect in an empty cell, and nothing useful to say
              // in a cell whose widget draws its own affordance — the star and
              // the row actions are controls, not values, and a tooltip reading
              // an id or a boolean would be worse than none.
              //
              // A cell the type renderer draws *does* keep its title. Truncation
              // is invisible otherwise, and dropping it here would make the
              // registry the only class of value cell with no inspectable full
              // text.
              cell.render !== undefined || cell.text.length === 0
                ? undefined
                : (cell.error ?? cell.text)
            }
            onPointerDown={(event) => {
              // Shift+click would otherwise extend the browser's native text
              // selection across every row between the two clicks, painting
              // full rows over the cell-range rectangle. The range is the only
              // selection signal, so the native one is suppressed here and
              // cleared in `focusCell` for any path that still produced one.
              if (event.shiftKey) {
                event.preventDefault()
              }

              // Read at the press: by the click, a menu that it put away is gone.
              pressOpensRow.current =
                opensRow &&
                !event.shiftKey &&
                !event.ctrlKey &&
                !event.metaKey &&
                document.querySelector("[data-radix-popper-content-wrapper]") === null

              onCellPointerDown(row.id, cell.columnId, event.shiftKey)
            }}
            // A browser clicks a cell only when it was pressed and released
            // there, so a drag across cells still selects them and opens nothing.
            onClick={
              opensRow
                ? (event) => {
                    if (pressOpensRow.current) {
                      onRowOpen(row.id, event.currentTarget)
                    }
                  }
                : undefined
            }
            onPointerEnter={() => onCellPointerEnter(row.id, cell.columnId)}
            // `preventDefault` is OQ-7's answer, and it is load-bearing: the
            // browser selects a word under the cursor on a double-click, before
            // any handler runs, and inside a 32px fixed-height cell a selected
            // word is not something an operator can read or act on. Editing
            // wins. On the *open* editor the default is left alone, because
            // selecting a word inside a text field is exactly what one wants.
            onDoubleClick={(event) => {
              if (!cell.editing) {
                event.preventDefault()
              }

              onCellDoubleClick(row.id, cell.columnId)
            }}
            className={cn(
              // The metrics contract is the **32px row**, and the padding and line
              // box that reach it are not the ones `Visual-Design/
              // contacts-grid-states-v1.html:62-67` prints.
              //
              // That comp rule reads `padding: 4px 8px` + `line-height: 24px` +
              // `height: 32px`, and 4 + 24 + 4 = 32 — but it is a different table
              // structure. Applied here on top of `[&>td]:border-b`, it measures
              // **35px**: in a CSS table `height` is a minimum and never clamps a
              // cell whose padding and border already exceed it, which is the
              // trap UX-DR19 records. So this cell carries the reference grid's
              // 6px horizontal padding and the middle alignment, and deliberately
              // **no** vertical padding and **no** explicit line height —
              // inheriting the page's is what keeps the row at exactly 32px.
              //
              // `pnpm test:e2e grid-cell-metrics` is what pins that, by measuring
              // the row rather than reading a class.
              "truncate px-1.5 align-middle text-[13px]",
              opensRow && "cursor-pointer",
              // Display cells opt out of the browser's native text selection:
              // a press that crosses cells is a range drag, and the browser's
              // own blue highlight would paint over the rectangle. The open
              // editor keeps selection, because selecting a word inside an
              // input is exactly what one wants.
              !cell.editing && "select-none",
              // The reference's active cell is a 2px blue inset; the open editor
              // narrows that to 1px and puts the 6px inset on the input itself,
              // so the editor's text starts where the display text does rather
              // than 12px in.
              cell.editing && "px-0",
              cell.isFocused && "ring-ring relative z-[5] ring-inset",
              cell.isFocused && (cell.editing ? "ring-1" : "ring-2"),
              ALIGN_CLASS[cell.align],
              cell.tabular && "tabular-nums",
              // Read-only is a behaviour flag, not an ink treatment: the
              // reference grid leaves formula and rollup values on the same
              // foreground as typed ones, and the cell keeps
              // `data-grid-cell-editable="false"` for anything that needs to
              // distinguish them. The identity column stays weighted.
              cell.emphasis && "font-medium",
              cell.error && "text-destructive",
              // 1px divider instead of a scroll shadow, which design-constraints.md bans —
              // and on the last pinned column only, so the frozen region is separated from the
              // scrolling region by one line rather than one line per pinned cell.
              stickyLeft !== undefined && "sticky z-10 bg-card",
              cell.columnId === lastFrozenColumnId && "border-r border-border",
            )}
            style={{
              left: stickyLeft === undefined ? undefined : stickyLeft,
              // The open editor keeps the card surface while the rest of the
              // hovered row goes to the cursor colour, as the reference does.
              backgroundColor: cell.editing ? "var(--card)" : undefined,
              // Let the input fill the full 32px row; the 1px editor ring is
              // the boundary, so the hairline under the cell would only steal a
              // pixel from the text box.
              borderBottomWidth: cell.editing ? 0 : undefined,
            }}
          >
            {/*
              Five cases, and the order is load-bearing twice over.

              An editor wins outright: it renders its own closed display, and it
              does so after the override has been applied. `editing` is checked
              before the widget for the same reason — a cell being edited must not
              have a widget replace the field being typed into.

              Then the consumer's own widget. It is absent for a plain value
              column by construction, and present for the columns that draw their
              own control — the favorite star, the row actions. Those have chosen
              their appearance; nothing after this point may restyle them.

              Then the type-keyed renderer, which only exists for a column that
              declared `meta.grid.fieldType` and no widget. `undefined` from it
              means "render the plain text", which is the correct outcome for an
              empty value and for a type whose text already reads correctly.
            */}
            {cell.editor ? (
              <GridCellContents cell={cell} editor={cell.editor} />
            ) : cell.editing ? (
              <GridCellEditor
                draft={cell.draft}
                onDraftChange={cell.onDraftChange}
                onDraftKeyDown={cell.onDraftKeyDown}
                onDraftBlur={cell.onDraftBlur}
              />
            ) : cell.render !== undefined ? (
              cell.render
            ) : typeRender ? (
              typeRender
            ) : (
              <GridHighlightedText text={cell.text} />
            )}
          </td>
        )
      })}
    </tr>
    </GridRowDragContext.Provider>
    </GridRowPositionContext.Provider>
  )
}

/**
 * Whether a row can reuse its last render.
 *
 * The scroll subscription re-renders `GridVirtualRows` on every range change,
 * so without this every visible row rebuilds ~14 cell views per tick. Each
 * check below names the one thing that invalidates it: same row instance
 * (data), same view factory (overrides, selection, focus, editing, drafts,
 * column defs), same column order/visibility, same frozen run, same flags and
 * same stable callbacks. Anything user-visible that is not named here would
 * go stale — that is the review burden on every future prop.
 */
function gridRowPropsEqual<TData>(prev: GridRowProps<TData>, next: GridRowProps<TData>): boolean {
  return (
    prev.row === next.row &&
    prev.getCellView === next.getCellView &&
    prev.visibleColumnIds === next.visibleColumnIds &&
    prev.frozenColumns === next.frozenColumns &&
    prev.density === next.density &&
    prev.isFocused === next.isFocused &&
    prev.isEditing === next.isEditing &&
    prev.isSelected === next.isSelected &&
    prev.domId === next.domId &&
    prev.rowDragId === next.rowDragId &&
    prev.rowPosition === next.rowPosition &&
    prev.onCellPointerDown === next.onCellPointerDown &&
    prev.onCellPointerEnter === next.onCellPointerEnter &&
    prev.onCellDoubleClick === next.onCellDoubleClick &&
    prev.onRowOpen === next.onRowOpen
  )
}

export const GridRow = memo(GridRowInner, gridRowPropsEqual) as typeof GridRowInner
