import { describe, expect, it } from "vitest"

import { locationNamesById } from "@/components/campaign/assign-contacts-columns"
import type { AssignableContactView } from "@/components/campaign/assign-contacts-types"

import {
  activeFilterCount,
  activeFilters,
  BLANK,
  clearFilter,
  contactFilterTest,
  contactSearchTest,
  filterChipText,
  filterFieldById,
  filterFieldsFor,
  filterValueText,
  isFilterOn,
  listOptions,
  NO_FILTERS,
  searchedDigits,
  settleFilters,
  toggleListValue,
  WITHOUT_A_CALLER,
  type ContactFilters,
  type ListField,
} from "./contact-filters"

const TODAY = "2026-12-23"

const LOCATIONS = locationNamesById([
  { id: "adyar", name: "Adyar" },
  { id: "velachery", name: "Velachery" },
])

function contact(id: string, values: Partial<AssignableContactView> = {}): AssignableContactView {
  return {
    contactId: id,
    name: id,
    phone: "9000000000",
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

function status(label: string, group = "DEFERRED"): AssignableContactView["recentStatus"] {
  return { status: label.toUpperCase(), group, label, calledAt: "2026-12-20T06:00:00.000Z", missedAt: null }
}

function filters(values: Partial<ContactFilters>): ContactFilters {
  return { ...NO_FILTERS, ...values }
}

function matching(contacts: AssignableContactView[], values: Partial<ContactFilters>): string[] {
  return contacts.filter(contactFilterTest(filters(values), LOCATIONS)).map((entry) => entry.contactId)
}

function listField(id: Parameters<typeof filterFieldById>[0]): ListField {
  return filterFieldById(id) as ListField
}

describe("contactFilterTest", () => {
  const people = [
    contact("asha", {
      initialContact: "2026-12-20",
      collectedByName: "Divya S",
      notes: "Likes kirtan, plays the flute",
      locationIds: ["adyar", "velachery"],
      recentStatus: status("Call me back"),
    }),
    contact("bala", {
      initialContact: "2026-11-02",
      collectedByName: "Anand K",
      notes: "Asked about the hostel",
      locationIds: ["velachery"],
      assignedCallerName: "Anand K",
    }),
    contact("chitra", { notes: "Hostel and kirtan", recentStatus: status("Confirmed", "CONFIRMED") }),
    contact("deepa"),
  ]

  it("shows everyone when nothing is chosen", () => {
    expect(matching(people, {})).toEqual(["asha", "bala", "chitra", "deepa"])
  })

  it("holds a date range at both ends, or at one", () => {
    expect(matching(people, { initialContact: { from: "2026-12-20", to: "2026-12-23" } })).toEqual(["asha"])
    expect(matching(people, { initialContact: { from: "2026-11-02", to: null } })).toEqual(["asha", "bala"])
    expect(matching(people, { initialContact: { from: null, to: "2026-11-02" } })).toEqual(["bala"])
  })

  it("finds any or all of the words in the notes", () => {
    const notes = ["kirtan", "hostel"]

    expect(matching(people, { notes })).toEqual(["asha", "bala", "chitra"])
    expect(matching(people, { notes, notesMatch: "all" })).toEqual(["chitra"])
    expect(matching(people, { notes: ["  KIRTAN ", ""] })).toEqual(["asha", "chitra"])
  })

  it("finds a contact by any one of their locations", () => {
    expect(matching(people, { lists: { location: ["Adyar"] } })).toEqual(["asha"])
    expect(matching(people, { lists: { location: ["Velachery"] } })).toEqual(["asha", "bala"])
    expect(matching(people, { lists: { location: [BLANK] } })).toEqual(["chitra", "deepa"])
  })

  it("takes any of the values ticked in one list", () => {
    expect(matching(people, { lists: { collectedBy: ["Divya S", BLANK] } })).toEqual(["asha", "chitra", "deepa"])
    expect(matching(people, { lists: { recentStatus: ["Confirmed", BLANK] } })).toEqual(["bala", "chitra", "deepa"])
  })

  it("joins the filters with all, or with any", () => {
    const both = { notes: ["hostel"], lists: { location: ["Velachery"] } }

    expect(matching(people, both)).toEqual(["bala"])
    expect(matching(people, { ...both, match: "any" })).toEqual(["asha", "bala", "chitra"])
  })

  it("always holds to who has a caller, even when the rest is joined with any", () => {
    expect(
      matching(people, {
        notes: ["hostel"],
        lists: { location: ["Velachery"], assignedTo: [BLANK] },
        match: "any",
      }),
    ).toEqual(["asha", "chitra"])
  })

  it("starts a running campaign from the contacts without a caller", () => {
    expect(people.filter(contactFilterTest(WITHOUT_A_CALLER, LOCATIONS)).map((entry) => entry.contactId)).toEqual([
      "asha",
      "chitra",
      "deepa",
    ])
  })
})

describe("what counts as a filter", () => {
  it("counts a box nobody filled in as nothing", () => {
    expect(isFilterOn(filters({ notes: ["", "  "] }), "notes")).toBe(false)
    expect(isFilterOn(filters({ initialContact: { from: null, to: null } }), "initialContact")).toBe(false)
    expect(activeFilterCount(filters({ notes: [""], lists: { gender: [] } }))).toBe(0)
  })

  it("keeps the campaign's own filter apart from the ones about a person", () => {
    const { always, joined } = activeFilters(
      filters({ notes: ["hostel"], lists: { assignedTo: [BLANK], gender: ["Female"] } }),
    )

    expect(always.map((field) => field.id)).toEqual(["assignedTo"])
    expect(joined.map((field) => field.id)).toEqual(["notes", "gender"])
  })

  it("asks who has a contact only once the campaign is running", () => {
    expect(filterFieldsFor(false).some((field) => field.id === "assignedTo")).toBe(false)
    expect(filterFieldsFor(true).some((field) => field.id === "assignedTo")).toBe(true)
  })
})

describe("changing the filters", () => {
  it("ticks and unticks a value, and lets go of an empty list", () => {
    const one = toggleListValue(NO_FILTERS, "location", "Adyar")
    const two = toggleListValue(one, "location", "Velachery")

    expect(two.lists).toEqual({ location: ["Adyar", "Velachery"] })
    expect(toggleListValue(two, "location", "Adyar").lists).toEqual({ location: ["Velachery"] })
    expect(toggleListValue(one, "location", "Adyar").lists).toEqual({})
  })

  it("clears one filter without touching the others", () => {
    const chosen = filters({
      initialContact: { from: "2026-12-01", to: null },
      notes: ["hostel"],
      lists: { location: ["Adyar"], gender: ["Female"] },
    })

    expect(clearFilter(chosen, "location").lists).toEqual({ gender: ["Female"] })
    expect(clearFilter(chosen, "notes").notes).toEqual([])
    expect(clearFilter(chosen, "initialContact").initialContact).toBeNull()
    expect(clearFilter(chosen, "initialContact").notes).toEqual(["hostel"])
  })

  it("settles into words without empty boxes or repeats", () => {
    expect(settleFilters(filters({ notes: [" kirtan ", "", "Kirtan", "hostel"] })).notes).toEqual(["kirtan", "hostel"])
  })

  it("does not bring an old choice of any or all back with the next filter", () => {
    const left = settleFilters(filters({ notes: ["kirtan"], notesMatch: "all", match: "any" }))

    expect(left.match).toBe("all")
    expect(left.notesMatch).toBe("any")

    const kept = settleFilters(
      filters({ notes: ["kirtan", "hostel"], notesMatch: "all", lists: { gender: ["Female"] }, match: "any" }),
    )

    expect(kept.match).toBe("any")
    expect(kept.notesMatch).toBe("all")
  })

  it("does not count the campaign's own filter as one that needs joining", () => {
    const chosen = filters({ notes: ["kirtan"], lists: { assignedTo: [BLANK] }, match: "any" })

    expect(settleFilters(chosen).match).toBe("all")
  })
})

describe("contactSearchTest", () => {
  const ramesh = { name: "Ramesh  Kumar", phone: "+91 98400 12345" }
  const local = { name: "Asha", phone: "9840012345" }

  it("finds part of a name whatever its case and spacing", () => {
    expect(contactSearchTest("  ramesh k ")(ramesh)).toBe(true)
    expect(contactSearchTest("KUMAR")(ramesh)).toBe(true)
    expect(contactSearchTest("ramesh s")(ramesh)).toBe(false)
  })

  it("finds part of a number however it is spaced", () => {
    expect(contactSearchTest("98400-123")(ramesh)).toBe(true)
    expect(contactSearchTest("12345")(local)).toBe(true)
    expect(contactSearchTest("99999")(local)).toBe(false)
  })

  it("finds a number stored without the country code that was typed", () => {
    expect(contactSearchTest("+91 98400 12345")(local)).toBe(true)
    expect(contactSearchTest("0091 98400 12345")(local)).toBe(true)
  })

  it("does not read digits out of a name", () => {
    expect(searchedDigits("camp 2026")).toBeNull()
    expect(searchedDigits("98400 12345")).toBe("9840012345")
    expect(searchedDigits("+")).toBeNull()
    expect(contactSearchTest("camp 98400")(ramesh)).toBe(false)
  })

  it("matches everyone while nothing is typed", () => {
    expect(contactSearchTest("   ")(local)).toBe(true)
  })
})

describe("listOptions", () => {
  const people = [
    contact("a", { collectedByName: "divya s", recentStatus: status("Switched off", "NOT_REACHABLE") }),
    contact("b", { collectedByName: "Anand K", recentStatus: status("Confirmed", "CONFIRMED") }),
    contact("c", { collectedByName: "Divya S", locationIds: ["velachery"] }),
    contact("d", { collectedByName: "Vinod" }),
    contact("e", { locationIds: ["adyar", "velachery"] }),
  ]

  it("puts you first, then the names, then the ones not recorded", () => {
    expect(listOptions(people, listField("collectedBy"), NO_FILTERS, LOCATIONS, "Vinod")).toEqual([
      { value: "Vinod", label: "Vinod (you)" },
      { value: "Anand K", label: "Anand K" },
      { value: "divya s", label: "divya s" },
      { value: BLANK, label: "Not recorded" },
    ])
  })

  it("puts nobody called yet first, then the outcomes in the call screen's order", () => {
    expect(
      listOptions(people, listField("recentStatus"), NO_FILTERS, LOCATIONS, "").map((option) => option.label),
    ).toEqual(["No calls yet", "Confirmed", "Switched off"])
  })

  it("lists each location once, one by one", () => {
    expect(listOptions(people, listField("location"), NO_FILTERS, LOCATIONS, "").map((option) => option.label)).toEqual([
      "Adyar",
      "Velachery",
      "Not recorded",
    ])
  })

  it("keeps a chosen value on the list when nobody holds it any more", () => {
    const chosen = filters({ lists: { centre: ["Tambaram"] } })

    expect(listOptions(people, listField("centre"), chosen, LOCATIONS, "")).toEqual([
      { value: "Tambaram", label: "Tambaram" },
      { value: BLANK, label: "Not recorded" },
    ])
  })
})

describe("how a filter reads", () => {
  const chip = (id: Parameters<typeof filterFieldById>[0], values: Partial<ContactFilters>) =>
    filterChipText(filters(values), filterFieldById(id), TODAY)
  const value = (id: Parameters<typeof filterFieldById>[0], values: Partial<ContactFilters>) =>
    filterValueText(filters(values), filterFieldById(id), TODAY)

  it("says a date range", () => {
    expect(chip("initialContact", { initialContact: { from: "2026-12-17", to: TODAY } })).toBe(
      "Initial contact: last 7 days",
    )
    expect(chip("initialContact", { initialContact: { from: "2026-12-05", to: null } })).toBe(
      "Initial contact: from 5 Dec",
    )
    expect(chip("initialContact", { initialContact: { from: "2026-12-05", to: "2026-12-12" } })).toBe(
      "Initial contact: 5 Dec to 12 Dec",
    )
  })

  it("says the words, or how many there are", () => {
    expect(value("notes", { notes: ["kirtan", "hostel"] })).toBe("kirtan or hostel")
    expect(value("notes", { notes: ["kirtan", "hostel"], notesMatch: "all" })).toBe("kirtan and hostel")
    expect(value("notes", { notes: ["a", "b", "c"] })).toBe("any of 3 words")
    expect(value("notes", { notes: ["a", "b", "c"], notesMatch: "all" })).toBe("all 3 words")
  })

  it("names one or two values and counts the rest", () => {
    expect(value("collectedBy", { lists: { collectedBy: ["Divya S", BLANK] } })).toBe("Divya S or not recorded")
    expect(value("collectedBy", { lists: { collectedBy: ["A", "B", "C"] } })).toBe("3 people")
    expect(value("collectedBy", {})).toBe("")
  })

  it("gives a chip its title only where the value would not make sense alone", () => {
    expect(chip("location", { lists: { location: ["Adyar"] } })).toBe("Adyar")
    expect(chip("collectedBy", { lists: { collectedBy: ["Divya S"] } })).toBe("Collected by: Divya S")
    expect(chip("recentStatus", { lists: { recentStatus: [BLANK] } })).toBe("No calls yet")
    expect(chip("assignedTo", { lists: { assignedTo: [BLANK] } })).toBe("Without a caller")
    expect(chip("location", { lists: { location: [BLANK] } })).toBe("Location: not recorded")
    expect(chip("gender", { lists: { gender: ["Female"] } })).toBe("Female")
  })
})
