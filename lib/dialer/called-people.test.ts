import { describe, expect, it } from "vitest"

import { calledPeople, type CampaignCall } from "./called-people"
import { dispositionGroupFor, type DispositionStatus } from "./disposition"

/** A campaign's calls, newest first: who, the result, the day in December, the note and the caller. */
function calls(...rows: Array<[string, DispositionStatus, string, (string | null)?, string?]>): CampaignCall[] {
  return rows.map(([contactId, dispositionStatus, day, notes = null, callerName = "Ravi"]) => ({
    contactId,
    contactName: contactId.toUpperCase(),
    callerName,
    dispositionStatus,
    statusGroup: dispositionGroupFor(dispositionStatus),
    notes,
    calledAt: `2026-12-${day}T06:00:00+00:00`,
  }))
}

describe("calledPeople", () => {
  it("gives each person one row, in the order they were last called", () => {
    const people = calledPeople(calls(["asha", "MAY_COME", "22"], ["bala", "CONFIRMED", "21"], ["asha", "SWITCHED_OFF", "20"]))

    expect(people.map(({ contactId, calls: count }) => [contactId, count])).toEqual([["asha", 2], ["bala", 1]])
  })

  it("keeps what they said when a later call is missed, and says when that was", () => {
    const [person] = calledPeople(
      calls(["asha", "SWITCHED_OFF", "22"], ["asha", "CALL_DID_NOT_CONNECT", "21"], ["asha", "CONFIRMED", "20"], ["asha", "MAY_COME", "18"]),
    )

    expect(person).toMatchObject({
      dispositionStatus: "CONFIRMED",
      statusGroup: "CONFIRMED",
      missedAt: "2026-12-22T06:00:00+00:00",
      lastCalledAt: "2026-12-22T06:00:00+00:00",
      calls: 4,
    })
  })

  it("shows the latest missed call only while nobody has picked up", () => {
    const [person] = calledPeople(calls(["asha", "SWITCHED_OFF", "22"], ["asha", "CALL_DID_NOT_CONNECT", "21"]))

    expect(person).toMatchObject({ dispositionStatus: "SWITCHED_OFF", missedAt: null })
  })

  it("shows the latest note, even when a later call has none, and the latest caller", () => {
    const [person] = calledPeople(
      calls(["asha", "SWITCHED_OFF", "22", null, "Divya"], ["asha", "MAY_COME", "21", "After her exams"], ["asha", "MAY_COME", "20", "Older"]),
    )

    expect(person).toMatchObject({ notes: "After her exams", callerName: "Divya" })
  })

  it("is empty for a campaign nobody has been called in", () => {
    expect(calledPeople([])).toEqual([])
  })
})
