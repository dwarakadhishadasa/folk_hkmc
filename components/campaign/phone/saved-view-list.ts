/**
 * The contacts a saved view shows, read on a phone.
 *
 * Views are made on a computer, with conditions and groups the phone has no room
 * to build. It can still open them: the stored settings go through the same two
 * codecs the desktop opens a view with, then through the grid's own filter
 * evaluation, search and sort order. So a view holds the same people, in the
 * same order, on both.
 *
 * Reading only. Nothing here changes a view or records that it was opened.
 */

import { sortingFns, type Row } from "@tanstack/react-table"

import {
  ASSIGN_COLUMN_IDS,
  ASSIGN_DATA_COLUMN_IDS,
  ASSIGN_FIELD_TYPES,
  ASSIGN_HIDDEN_COLUMN_IDS,
  assignColumnText,
  type AssignDataColumnId,
  type LocationNames,
} from "@/components/campaign/assign-contacts-columns"
import type { AssignableContactView } from "@/components/campaign/assign-contacts-types"
import { normalizeFilterValue } from "@/components/grid/grid-filter-fn"
import { evaluateFilterGroup } from "@/components/grid/grid-filter-tree"
import type { GridFieldType } from "@/components/grid/grid-types"
import { gridViewConfigToParams, type GridViewConfig } from "@/components/grid/grid-view-config"
import { parseGridViewState } from "@/components/grid/grid-view-state"

export interface SavedViewReader {
  shows: (contact: AssignableContactView) => boolean
  /** `null` when the view does not sort, which leaves the list in its own order. */
  compare: ((left: AssignableContactView, right: AssignableContactView) => number) | null
}

const FIELD_TYPE_BY_ID: ReadonlyMap<string, GridFieldType> = new Map(Object.entries(ASSIGN_FIELD_TYPES))

function isDataColumnId(id: string): id is AssignDataColumnId {
  return (ASSIGN_DATA_COLUMN_IDS as readonly string[]).includes(id)
}

/**
 * The desktop grid's comparison: case aside, numbers by value. For a view of ten
 * contacts or fewer the grid itself goes by capital letters first.
 */
function compareText(left: string, right: string): number {
  const cell = (value: string) => ({ getValue: () => value }) as unknown as Row<AssignableContactView>

  return sortingFns.alphanumeric(cell(left), cell(right), "")
}

export function readSavedView(config: GridViewConfig, locationNames: LocationNames): SavedViewReader {
  const { filterTree, globalFilter, sorting } = parseGridViewState(
    new URLSearchParams(
      gridViewConfigToParams(config, ASSIGN_COLUMN_IDS, {
        fieldTypes: ASSIGN_FIELD_TYPES,
        defaultHiddenColumnIds: ASSIGN_HIDDEN_COLUMN_IDS,
      }),
    ),
    ASSIGN_COLUMN_IDS,
    ASSIGN_FIELD_TYPES,
    ASSIGN_HIDDEN_COLUMN_IDS,
  )

  const text = (contact: AssignableContactView, id: string) =>
    isDataColumnId(id) ? assignColumnText(contact, id, locationNames) : ""

  const needle = normalizeFilterValue(globalFilter)
  const order = sorting.filter((entry) => isDataColumnId(entry.id))

  return {
    shows: (contact) =>
      evaluateFilterGroup(filterTree, (id) => text(contact, id), FIELD_TYPE_BY_ID) &&
      // The grid's search looks in every column, the ones a view hides included.
      (needle.length === 0 ||
        ASSIGN_DATA_COLUMN_IDS.some((id) => normalizeFilterValue(text(contact, id)).includes(needle))),
    compare:
      order.length === 0
        ? null
        : (left, right) => {
            for (const { id, desc } of order) {
              const result = compareText(text(left, id), text(right, id))

              if (result !== 0) {
                return desc ? -result : result
              }
            }

            return 0
          },
  }
}

/** The contacts a view shows, in the order it shows them. */
export function savedViewContacts(
  contacts: readonly AssignableContactView[],
  { shows, compare }: SavedViewReader,
): AssignableContactView[] {
  const shown = contacts.filter(shows)

  return compare ? shown.sort(compare) : shown
}
