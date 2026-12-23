import { describe, expect, it } from "vitest"

import { locationNamesById } from "@/components/campaign/assign-contacts-columns"
import type { AssignableContactView } from "@/components/campaign/assign-contacts-types"
import { EMPTY_GRID_VIEW_CONFIG, type GridViewConfig } from "@/components/grid/grid-view-config"

import { readSavedView, savedViewContacts } from "./saved-view-list"

const LOCATIONS = locationNamesById([
  { id: "adyar", name: "Adyar" },
  { id: "velachery", name: "Velachery" },
])

function contact(id: string, values: Partial<AssignableContactView> = {}): AssignableContactView {
  return {
    contactId: id,
    name: id,
    phone: "",
    initialContact: null,
    collectedByName: null,
    locationIds: [],
    notes: null,
    assignedCallerName: null,
    recentStatus: null,
    profile: { centre: null, level: null, gender: null, language: null },
    ...values,
  }
}

const PEOPLE = [
  contact("deepa", { phone: "9840012345", profile: { centre: null, level: "Level 10", gender: null, language: "Tamil" } }),
  contact("Asha", { initialContact: "2026-12-20", notes: "Hostel, kirtan", locationIds: ["adyar", "velachery"] }),
  contact("bala", { initialContact: "2026-11-02", notes: "Hostel", profile: { centre: null, level: "Level 9", gender: null, language: null } }),
  contact("chitra", { initialContact: "2026-12-01", notes: "Kirtan", assignedCallerName: "Anand K" }),
]

function shown(config: Partial<GridViewConfig>): string[] {
  return savedViewContacts(PEOPLE, readSavedView({ ...EMPTY_GRID_VIEW_CONFIG, ...config }, LOCATIONS)).map(
    (entry) => entry.contactId,
  )
}

describe("readSavedView", () => {
  it("shows everyone, in the list's own order, for a view with nothing set", () => {
    expect(shown({})).toEqual(["deepa", "Asha", "bala", "chitra"])
    expect(readSavedView(EMPTY_GRID_VIEW_CONFIG, LOCATIONS).compare).toBeNull()
  })

  it("follows conditions inside groups, which a phone cannot build", () => {
    expect(
      shown({
        filter: {
          conjunction: "and",
          filterSet: [
            { columnId: "assignedTo", operator: "isEmpty", value: "" },
            {
              type: "nested",
              conjunction: "or",
              filterSet: [
                { columnId: "notes", operator: "contains", value: "kirtan" },
                { columnId: "initialContact", operator: "onOrBefore", value: "2026-11-30" },
              ],
            },
          ],
        },
      }),
    ).toEqual(["Asha", "bala"])
  })

  it("finds the view's search text in any column, hidden ones too", () => {
    expect(shown({ globalFilter: " tamil " })).toEqual(["deepa"])
    expect(shown({ globalFilter: "velachery" })).toEqual(["Asha"])
    expect(shown({ globalFilter: "98400" })).toEqual(["deepa"])
  })

  it("sorts the way the grid does: case aside, numbers by value, nothing recorded first", () => {
    expect(shown({ sorting: [{ id: "name", desc: false }] })).toEqual(["Asha", "bala", "chitra", "deepa"])
    expect(shown({ sorting: [{ id: "name", desc: true }] })).toEqual(["deepa", "chitra", "bala", "Asha"])
    expect(shown({ sorting: [{ id: "level", desc: false }] })).toEqual(["Asha", "chitra", "bala", "deepa"])
    expect(shown({ sorting: [{ id: "initialContact", desc: true }] })).toEqual(["Asha", "chitra", "bala", "deepa"])
  })

  it("uses the second sort only to break a tie in the first", () => {
    expect(
      shown({
        sorting: [
          { id: "assignedTo", desc: true },
          { id: "name", desc: false },
        ],
      }),
    ).toEqual(["chitra", "Asha", "bala", "deepa"])
  })

  it("ignores a column that is no longer there", () => {
    expect(
      shown({
        sorting: [{ id: "ghost", desc: true }],
        filter: { conjunction: "and", filterSet: [{ columnId: "ghost", operator: "contains", value: "x" }] },
      }),
    ).toEqual(["deepa", "Asha", "bala", "chitra"])
  })

  it("leaves the contacts it was given in their order", () => {
    const people = [...PEOPLE]
    savedViewContacts(people, readSavedView({ ...EMPTY_GRID_VIEW_CONFIG, sorting: [{ id: "name", desc: false }] }, LOCATIONS))

    expect(people).toEqual(PEOPLE)
  })
})
