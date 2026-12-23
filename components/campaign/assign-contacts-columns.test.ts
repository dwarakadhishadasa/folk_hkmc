import { describe, expect, it } from "vitest"

import {
  ASSIGN_COLUMN_IDS,
  ASSIGN_DATA_COLUMN_IDS,
  ASSIGN_FIELD_TYPES,
  ASSIGN_HIDDEN_COLUMN_IDS,
  assignColumnText,
  contactLocationNames,
  locationNamesById,
  UNRESOLVED_LOCATION,
} from "./assign-contacts-columns"
import type { AssignableContactView } from "./assign-contacts-types"

const LOCATIONS = locationNamesById([
  { id: "adyar", name: "Adyar" },
  { id: "velachery", name: "Velachery" },
])

const FULL: AssignableContactView = {
  contactId: "contact-1",
  name: "Asha",
  phone: "9840012345",
  initialContact: "2026-12-20",
  collectedByName: "Divya S",
  locationIds: ["adyar", "velachery"],
  notes: "Hostel",
  assignedCallerName: "Anand K",
  recentStatus: {
    status: "CONFIRMED",
    group: "CONFIRMED",
    label: "Confirmed",
    calledAt: "2026-12-20T06:00:00.000Z",
    missedAt: null,
  },
  profile: { centre: "Tambaram", level: "Level 2", gender: "Female", language: "Tamil" },
}

const BARE: AssignableContactView = {
  contactId: "contact-2",
  name: "Bala",
  phone: "",
  initialContact: null,
  collectedByName: null,
  locationIds: [],
  notes: null,
  assignedCallerName: null,
  recentStatus: null,
  profile: { centre: null, level: null, gender: null, language: null },
}

describe("the assigning columns", () => {
  it("gives every column of data a field type, and draws the tick column first", () => {
    expect(Object.keys(ASSIGN_FIELD_TYPES).sort()).toEqual([...ASSIGN_DATA_COLUMN_IDS].sort())
    expect(ASSIGN_COLUMN_IDS).toEqual(["select", ...ASSIGN_DATA_COLUMN_IDS])
  })

  it("hides only columns that exist", () => {
    for (const id of ASSIGN_HIDDEN_COLUMN_IDS) {
      expect(ASSIGN_DATA_COLUMN_IDS).toContain(id)
    }
  })

  it("reads each column off a contact", () => {
    expect(ASSIGN_DATA_COLUMN_IDS.map((id) => assignColumnText(FULL, id, LOCATIONS))).toEqual([
      "Asha",
      "9840012345",
      "2026-12-20",
      "Adyar, Velachery",
      "Anand K",
      "Confirmed",
      "Divya S",
      "Hostel",
      "Tambaram",
      "Level 2",
      "Female",
      "Tamil",
    ])
  })

  it("reads a missing value as empty text, never as the word null", () => {
    expect(ASSIGN_DATA_COLUMN_IDS.map((id) => assignColumnText(BARE, id, LOCATIONS))).toEqual([
      "Bala",
      ...ASSIGN_DATA_COLUMN_IDS.slice(1).map(() => ""),
    ])
  })
})

describe("contactLocationNames", () => {
  it("says when a stored location is not on the programme's list", () => {
    expect(contactLocationNames({ locationIds: ["closed"] }, LOCATIONS)).toEqual([UNRESOLVED_LOCATION])
    expect(contactLocationNames({ locationIds: ["closed", "adyar"] }, LOCATIONS)).toEqual(["Adyar"])
    expect(contactLocationNames({ locationIds: [] }, LOCATIONS)).toEqual([])
  })
})
