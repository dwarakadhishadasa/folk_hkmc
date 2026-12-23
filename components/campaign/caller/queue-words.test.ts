import { describe, expect, it } from "vitest"

import { NOT_CALLED, standingAfter } from "@/lib/dialer/call-again"
import { dispositionGroupFor, type DispositionStatus } from "@/lib/dialer/disposition"

import type { CallerQueueEntry, CallerQueueRosterItem, CallerSurveyQuestion } from "./caller-types"
import {
  backInQueue,
  callAgainLabel,
  callLine,
  extraLine,
  lastResult,
  missedLine,
  missedPeople,
  outOfQueue,
  queueProgress,
  queueTabs,
  startingAnswers,
} from "./queue-words"

const NOW = new Date("2026-12-23T10:00:00Z")

type Call = [status: DispositionStatus, day: string, notes?: string]

function person(name: string, calls: Call[] = [], more: Partial<CallerQueueRosterItem> = {}): CallerQueueRosterItem {
  return {
    ...calls.reduce(
      (standing, [dispositionStatus, day, notes = null]) =>
        standingAfter(standing, {
          dispositionStatus,
          statusGroup: dispositionGroupFor(dispositionStatus),
          notes,
          calledAt: `2026-12-${day}T06:00:00Z`,
        }),
      NOT_CALLED,
    ),
    assignmentId: name,
    campaignId: "camp",
    campaignName: "Weekend Camp",
    campaignDate: "2026-12-31",
    contactId: name,
    contactName: name,
    sortOrder: 0,
    status: calls.length > 0 ? "COMPLETED" : "PENDING",
    messageSentAt: null,
    isNumberCorrected: false,
    refusedIn: null,
    actionable: calls.length === 0,
    ...more,
  }
}

const back = { status: "PENDING", actionable: true } as const

describe("the status buttons", () => {
  it("puts people being called again before new ones, and shows only statuses somebody has", () => {
    const tabs = queueTabs([
      person("Sandhya"),
      person("Priya", [["CONFIRMED", "20"]], back),
      person("Arjun", [["CONFIRMED", "20"]]),
      person("Bhavya", [["SWITCHED_OFF", "20"]]),
    ])

    expect(tabs.map((tab) => [tab.label, tab.rows.map((row) => row.contactName)])).toEqual([
      ["All", ["Priya", "Sandhya", "Arjun", "Bhavya"]],
      ["To call", ["Priya", "Sandhya"]],
      ["Confirmed", ["Priya", "Arjun"]],
      ["No answer", ["Bhavya"]],
    ])
  })
})

describe("the lines under a name", () => {
  it.each<[CallerQueueRosterItem, string, string | null]>([
    [person("a", [["CONFIRMED", "20", "Coming with a friend"]]), "20 Dec · Coming with a friend", null],
    [person("b", [["CONFIRMED", "23"]]), "Called today", null],
    [person("c", [["CONFIRMED", "20"], ["SWITCHED_OFF", "23"]]), "Called 20 Dec", "Didn’t pick up today"],
    [person("d", [["SWITCHED_OFF", "20"], ["SWITCHED_OFF", "21"]]), "Called 2 times, last on 21 Dec", null],
    [
      person("e", [["SWITCHED_OFF", "19"], ["SWITCHED_OFF", "20"], ["SWITCHED_OFF", "21"]]),
      "Called 3 times, last on 21 Dec",
      "Closed after 3 missed calls in a row",
    ],
    [person("f", [["WRONG_NUMBER", "21"]]), "Called 21 Dec", "Number needs correcting"],
    [person("g", [["WRONG_NUMBER", "21"]], { isNumberCorrected: true }), "Called 21 Dec", "Number corrected"],
    [
      person("h", [["CONFIRMED", "21"]], { refusedIn: { campaignName: "Sunday Gita Class" } }),
      "Called 21 Dec",
      "Asked not to be called again, in Sunday Gita Class",
    ],
    [person("i", [["NOT_INTERESTED", "21"]], { refusedIn: { campaignName: null } }), "Called 21 Dec", null],
  ])("%#", (row, line, extra) => {
    expect(callLine(row, NOW)).toBe(line)
    expect(extraLine(row, 3, NOW)).toBe(extra)
  })

  it("says what someone waiting said last", () => {
    expect(lastResult(person("a", [["CONFIRMED", "20"], ["SWITCHED_OFF", "23"]]), NOW)).toBe("Confirmed on 20 Dec")
    expect(lastResult(person("b", [["SWITCHED_OFF", "23"]]), NOW)).toBe("No answer today")
    expect(lastResult(person("c"), NOW)).toBe("Not called yet")
  })
})

describe("the words around the list", () => {
  const people = [person("Kavya R", [["CONFIRMED", "20"]]), person("Arjun M", [["CONFIRMED", "20"]])]

  it("counts who a button moves", () => {
    expect(callAgainLabel(people.slice(0, 1), true)).toBe("Call Kavya again")
    expect(callAgainLabel(people, true)).toBe("Call all 2 again")
    expect(callAgainLabel(people, false)).toBe("Call 2 people again")
    expect(backInQueue(people)).toBe("2 people are back in your queue")
    expect(outOfQueue(people.slice(1))).toBe("Arjun is out of your queue. The earlier result is kept.")
  })

  it("shows the bar only while nobody is being called again", () => {
    expect(queueProgress([person("a"), people[0]])).toEqual({ text: "1 of 2 called", share: 0.5 })
    expect(queueProgress([person("a"), person("b", [["CONFIRMED", "20"]], back)])).toEqual({
      text: "1 to call again, then 1 new",
      share: null,
    })
  })

  it("says who did not pick up when a campaign is done", () => {
    const closed = person("Pranav", [["SWITCHED_OFF", "19"], ["SWITCHED_OFF", "20"], ["SWITCHED_OFF", "21"]])
    const missed = missedPeople([person("Bhavya N", [["SWITCHED_OFF", "20"]]), closed, people[0]], 3)

    expect(missedLine(missed.open, missed.closed, 3)).toBe(
      "Bhavya didn’t pick up. 1 more is closed after 3 missed calls in a row.",
    )
    expect(missedLine([], 0, 3)).toBeNull()
  })
})

describe("answers from last time", () => {
  const question = (id: string, questionType: CallerSurveyQuestion["questionType"], values: string[] = []) => ({
    id,
    questionTitle: id,
    questionType,
    isRequired: false,
    sortOrder: 0,
    options: values.map((value) => ({ value, label: value })),
  })

  it("fills in what can still be answered, and drops what is gone", () => {
    const entry = {
      previousAnswers: {
        answeredAt: "2026-12-20T06:00:00Z",
        responses: [
          { questionId: "text", answer: "By bus", answerValues: null },
          { questionId: "radio", answer: "removed", answerValues: null },
          { questionId: "multi", answer: null, answerValues: ["kept", "removed"] },
          { questionId: "retired", answer: "Yes", answerValues: null },
        ],
      },
    } as unknown as CallerQueueEntry

    expect(
      startingAnswers(entry, [question("text", "TEXT"), question("radio", "RADIO", ["yes"]), question("multi", "MULTI_SELECT", ["kept"])]),
    ).toEqual({
      text: { answer: "By bus", answerValues: [] },
      multi: { answer: "", answerValues: ["kept"] },
    })
    expect(startingAnswers(null, [])).toEqual({})
  })
})
