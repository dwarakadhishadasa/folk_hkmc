import { describe, expect, it } from "vitest"

import {
  ASSIGNED_TO_COLUMN_ID,
  COLLECTED_BY_COLUMN_ID,
  INITIAL_CONTACT_COLUMN_ID,
  LOCATION_COLUMN_ID,
  locationNamesById,
  NOTES_COLUMN_ID,
} from "@/components/campaign/assign-contacts-columns"
import type { AssignableContactView, AssignmentConflictView } from "@/components/campaign/assign-contacts-types"

import { filterFieldById, type ContactFilterId } from "./contact-filters"
import {
  conflictGroups,
  conflictTitle,
  contactFilterLine,
  contactLine,
  contactNote,
  contactsStep,
  failureText,
  isDoNotCall,
  listCountText,
  nextStepText,
  resultText,
  sayContacts,
  sayEndDay,
  startedText,
} from "./step-words"

const TODAY = "2026-12-23"
const LOCATIONS = locationNamesById([{ id: "adyar", name: "Adyar" }])

const CONTACT: AssignableContactView = {
  contactId: "c1",
  name: "Aarav R",
  phone: "9840010000",
  initialContact: null,
  collectedByName: null,
  locationIds: ["adyar"],
  notes: null,
  assignedCallerName: null,
  recentStatus: null,
  profile: { centre: null, level: null, gender: null, language: null },
}

function called(group: string, label: string, calledAt = "2026-12-20T09:00:00Z", missedAt: string | null = null) {
  return { ...CONTACT, recentStatus: { status: group, group, label, calledAt, missedAt } }
}

describe("counts", () => {
  it("says one contact and many contacts", () => {
    expect([0, 1, 2].map(sayContacts)).toEqual(["0 contacts", "1 contact", "2 contacts"])
  })

  it("mentions people who asked not to be called only when there are some", () => {
    expect(listCountText(96, 8)).toBe("96 contacts · 8 do not call")
    expect(listCountText(1, 0)).toBe("1 contact")
    expect(listCountText(4000, 1333)).toBe("4,000 contacts · 1,333 do not call")
  })
})

describe("the campaign", () => {
  it("counts the name and end date as a step only for a new campaign", () => {
    expect(contactsStep(false)).toEqual({ title: "Who to call", step: 2, steps: 3 })
    expect(contactsStep(true)).toEqual({ title: "Add contacts", step: 1, steps: 2 })
  })

  it("says whether the end date is still to come, the last day included", () => {
    expect(sayEndDay("2027-01-15", TODAY)).toBe("ends 15 Jan")
    expect(sayEndDay(TODAY, TODAY)).toBe("ends 23 Dec")
    expect(sayEndDay("2026-12-15", TODAY)).toBe("ended 15 Dec")
    expect(sayEndDay("2025-12-15", TODAY)).toBe("ended 15 Dec 2025")
  })

  it("offers to carry on before anything else", () => {
    expect(nextStepText({ running: false, kept: 24, assigned: 0 })).toBe("Continue with 24 contacts")
    expect(nextStepText({ running: true, kept: 1, assigned: 40 })).toBe("Continue with 1 contact")
    expect(nextStepText({ running: true, kept: 0, assigned: 40 })).toBe("Add contacts")
    expect(nextStepText({ running: false, kept: 0, assigned: 0 })).toBe("Choose who to call")
    expect(nextStepText({ running: false, kept: 0, assigned: 12 })).toBe("Ready to start")
  })
})

describe("a contact", () => {
  it("says where they are and how the last call went", () => {
    expect(contactLine(CONTACT, LOCATIONS, TODAY)).toBe("Adyar · No calls yet")
    expect(contactLine({ ...CONTACT, locationIds: [] }, LOCATIONS, TODAY)).toBe("No calls yet")
    expect(contactLine(called("CONFIRMED", "Confirmed"), LOCATIONS, TODAY)).toBe("Adyar · Confirmed, 20 Dec")
    expect(
      contactLine(called("CONFIRMED", "Confirmed", undefined, "2026-12-22T09:00:00Z"), LOCATIONS, TODAY),
    ).toBe("Adyar · Confirmed, 20 Dec · Didn’t pick up 22 Dec")
  })

  it("puts a wish not to be called in plain words", () => {
    const refused = called("NOT_INTERESTED", "Not interested — do not call again")

    expect(isDoNotCall(refused)).toBe(true)
    expect(isDoNotCall(CONTACT)).toBe(false)
    expect(contactLine(refused, LOCATIONS, TODAY)).toBe("Adyar · Do not call again, 20 Dec")
  })

  it("shows what it holds in the fields being filtered on, and nothing it shows already", () => {
    const line = (contact: AssignableContactView, ...ids: ContactFilterId[]) =>
      contactFilterLine(contact, ids.map(filterFieldById), LOCATIONS, TODAY)

    expect(line(CONTACT, INITIAL_CONTACT_COLUMN_ID, COLLECTED_BY_COLUMN_ID)).toBe(
      "No initial contact date · Collector not recorded",
    )
    expect(
      line(
        { ...CONTACT, initialContact: "2026-11-02", collectedByName: "Anand K" },
        INITIAL_CONTACT_COLUMN_ID,
        COLLECTED_BY_COLUMN_ID,
      ),
    ).toBe("Initial contact 2 Nov · Collected by Anand K")
    expect(line(CONTACT, LOCATION_COLUMN_ID, ASSIGNED_TO_COLUMN_ID, NOTES_COLUMN_ID)).toBe("")
    expect(line(CONTACT, "level")).toBe("Level not recorded")
  })

  it("puts a note on one line", () => {
    expect(contactNote({ notes: " Stays in the hostel.\n\nFree on  weekends " })).toBe(
      "Stays in the hostel. Free on weekends",
    )
    expect(contactNote({ notes: " \n " })).toBeNull()
    expect(contactNote({ notes: null })).toBeNull()
  })
})

describe("contacts that already have a caller", () => {
  const conflict = (n: number, callerId: string): AssignmentConflictView => ({
    contactId: `c${n}`,
    contactName: `Contact ${n}`,
    callerId,
    callerName: callerId === "a" ? "Anand K" : "Meghana S",
    status: "PENDING",
  })

  it("groups them by caller and names the first few", () => {
    const conflicts = [conflict(1, "a"), conflict(2, "b"), ...[3, 4, 5, 6, 7, 8, 9].map((n) => conflict(n, "a"))]

    expect(conflictGroups(conflicts)).toEqual([
      {
        callerId: "a",
        callerName: "Anand K",
        names: "Contact 1, Contact 3, Contact 4, Contact 5, Contact 6, Contact 7 and 2 more",
      },
      { callerId: "b", callerName: "Meghana S", names: "Contact 2" },
    ])
  })

  it("counts them in the title", () => {
    expect(conflictTitle(1)).toBe("1 already has a caller")
    expect(conflictTitle(3)).toBe("3 already have a caller")
  })
})

describe("the result", () => {
  const added = { campaignName: "Weekend Camp", started: false, shared: 24, callers: 3, moved: 0 }

  it("says that a campaign started, and who has the contacts", () => {
    expect(resultText({ ...added, started: true })).toBe(
      "Weekend Camp has started. 24 contacts shared with 3 callers.",
    )
    expect(resultText({ ...added, started: true, shared: 1, callers: 1 })).toBe(
      "Weekend Camp has started. 1 contact shared with 1 caller.",
    )
  })

  it("says what was added to a running one, and what was taken over", () => {
    expect(resultText(added)).toBe("24 contacts added to Weekend Camp.")
    expect(resultText({ ...added, moved: 4 })).toBe("24 contacts shared with 3 callers, including 4 moved.")
  })

  it("covers a campaign whose contacts were shared out earlier", () => {
    expect(startedText("Weekend Camp", 12)).toBe("Weekend Camp has started. 12 contacts are with their callers.")
    expect(startedText("Weekend Camp", 1)).toBe("Weekend Camp has started. 1 contact is with its caller.")
  })
})

describe("failureText", () => {
  const refusal = (status: number, error: string | null) =>
    failureText({ ok: false, unreachable: false, status, code: "any_code", error }, "No connection.")

  it("uses the server's own sentence, without its code", () => {
    expect(refusal(409, "This caller is inactive.")).toBe("This caller is inactive.")
  })

  it("has words of its own for a lost connection, a lost sign-in and an answer without words", () => {
    expect(failureText({ ok: false, unreachable: true }, "No connection.")).toBe("No connection.")
    expect(refusal(401, "Staff sign-in is required.")).toBe("You have been signed out. Sign in again to carry on.")
    expect(refusal(500, null)).toBe("The server could not do this. Try again in a moment.")
  })
})
