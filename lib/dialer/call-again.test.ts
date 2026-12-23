import { describe, expect, it } from "vitest"

import {
  NOT_CALLED,
  QUEUE_STATUSES,
  callAgainStop,
  callAllAgain,
  queueStatus,
  standingAfter,
  type CallableRow,
} from "./call-again"
import { DISPOSITION_OPTIONS, dispositionGroupFor, type DispositionStatus } from "./disposition"

const NOW = new Date("2026-12-23T10:00:00Z")

/** Someone after these calls, each a status and the day it was made. */
function person(calls: Array<[DispositionStatus, string]>, more: Partial<CallableRow> = {}): CallableRow {
  return {
    ...calls.reduce(
      (standing, [dispositionStatus, day]) =>
        standingAfter(standing, {
          dispositionStatus,
          statusGroup: dispositionGroupFor(dispositionStatus),
          notes: null,
          calledAt: `2026-12-${day}T06:00:00Z`,
        }),
      NOT_CALLED,
    ),
    isNumberCorrected: false,
    refusedIn: null,
    actionable: false,
    ...more,
  }
}

describe("where someone stands", () => {
  it("keeps what they said when a later call is missed", () => {
    const row = person([["CONFIRMED", "20"], ["SWITCHED_OFF", "23"]])

    expect(queueStatus(row)).toBe("Confirmed")
    expect(row).toMatchObject({ calls: 2, missedInARow: 1, lastMissedAt: "2026-12-23T06:00:00Z" })
  })

  it("starts counting missed calls again once they answer", () => {
    const row = person([["SWITCHED_OFF", "19"], ["CALL_DID_NOT_CONNECT", "20"], ["MAY_COME", "21"], ["SWITCHED_OFF", "22"]])

    expect(row).toMatchObject({ calls: 4, missedInARow: 1 })
  })

  it("is no answer only until somebody picks up", () => {
    expect(queueStatus(person([]))).toBeNull()
    expect(queueStatus(person([["SWITCHED_OFF", "20"]]))).toBe("No answer")
    expect(queueStatus(person([["WRONG_NUMBER", "20"], ["SWITCHED_OFF", "22"]], { isNumberCorrected: true }))).toBe("No answer")
  })

  it("has a button for every status a call can end in", () => {
    for (const { status } of DISPOSITION_OPTIONS) {
      expect(QUEUE_STATUSES).toContain(queueStatus(person([[status, "20"]])))
    }
    expect(new Set(QUEUE_STATUSES).size).toBe(QUEUE_STATUSES.length)
  })
})

describe("who can be called again", () => {
  it.each<[string, CallableRow, string | null]>([
    ["confirmed", person([["CONFIRMED", "20"]]), null],
    ["missed twice", person([["SWITCHED_OFF", "20"], ["SWITCHED_OFF", "21"]]), null],
    ["missed three times in a row", person([["SWITCHED_OFF", "20"], ["SWITCHED_OFF", "21"], ["SWITCHED_OFF", "22"]]), "limit"],
    ["answered after three missed calls", person([["SWITCHED_OFF", "19"], ["SWITCHED_OFF", "20"], ["SWITCHED_OFF", "21"], ["CONFIRMED", "22"]]), null],
    ["a wrong number", person([["WRONG_NUMBER", "20"]]), "wrong-number"],
    ["a wrong number since corrected", person([["WRONG_NUMBER", "20"]], { isNumberCorrected: true }), null],
    ["asked not to be called", person([["NOT_INTERESTED", "20"]], { refusedIn: { campaignName: null } }), "refused"],
    ["asked in another campaign", person([["CONFIRMED", "20"]], { refusedIn: { campaignName: "Gita Class" } }), "refused"],
  ])("%s", (_name, row, stop) => {
    expect(callAgainStop(row, 3)).toBe(stop)
  })

  it("leaves out of Call all: people waiting, people who stopped, and who answered today", () => {
    const due = person([["CONFIRMED", "20"]])
    const missedToday = person([["CONFIRMED", "20"], ["SWITCHED_OFF", "23"]])
    const rows = [
      due,
      missedToday,
      person([["CONFIRMED", "23"]]),
      person([["CONFIRMED", "20"]], { actionable: true }),
      person([["CONFIRMED", "20"]], { refusedIn: { campaignName: "Gita Class" } }),
      person([]),
    ]

    expect(callAllAgain(rows, 3, NOW)).toEqual([due, missedToday])
  })

  it("takes those who answered today when there is nobody else", () => {
    const rows = [person([["CONFIRMED", "23"]]), person([["CONFIRMED", "23"]])]

    expect(callAllAgain(rows, 3, NOW)).toEqual(rows)
  })
})
