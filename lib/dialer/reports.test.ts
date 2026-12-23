import { describe, expect, it } from "vitest"

import type { CalledPerson } from "./called-people"
import type { CampaignProgress } from "./progress"
import { buildCampaignReportCsv, leaderboardRows, reportFileName } from "./reports"

const CAMPAIGN = { name: "Weekend Camp", campaign_date: "2026-08-12", status: "ACTIVE" }

function person(overrides: Partial<CalledPerson> = {}): CalledPerson {
  return {
    contactId: "contact-1",
    name: "Ravi, \"the elder\"",
    dispositionStatus: "CONFIRMED",
    statusGroup: "CONFIRMED",
    missedAt: null,
    notes: null,
    callerName: "Divya",
    calls: 1,
    lastCalledAt: "2026-08-12T12:04:00+00:00",
    ...overrides,
  }
}

function progressFixture(overrides: Partial<CampaignProgress> = {}): CampaignProgress {
  return {
    campaignId: "campaign-1",
    programId: "folk",
    programScope: true,
    summary: {
      assigned: 10,
      attempted: 6,
      reached: 4,
      confirmed: 2,
      neverAttempted: 4,
      completed: 5,
      skipped: 1,
      pending: 4,
    },
    outcomes: [
      { statusGroup: "CONFIRMED", count: 2, lastCalledAt: "2026-08-12T12:04:00.000Z" },
      { statusGroup: "NOT_REACHABLE", count: 3, lastCalledAt: "2026-08-12T11:52:00.000Z" },
    ],
    callers: [
      {
        callerId: "caller-a",
        callerName: "Anand",
        assigned: 4,
        attempted: 2,
        reached: 1,
        confirmed: 1,
        neverAttempted: 2,
        callsMade: 2,
      },
      {
        callerId: "caller-b",
        callerName: "Divya",
        assigned: 6,
        attempted: 4,
        reached: 3,
        confirmed: 1,
        neverAttempted: 2,
        callsMade: 7,
      },
    ],
    recent: [],
    ...overrides,
  }
}

describe("campaign report CSV", () => {
  it("carries the four sections the screen renders", () => {
    const csv = buildCampaignReportCsv(CAMPAIGN, { progress: progressFixture(), people: [person()] })

    expect(csv).toContain("Campaign,Weekend Camp")
    expect(csv).toContain("Funnel")
    expect(csv).toContain("Assigned,10")
    expect(csv).toContain("Attempted,6")
    expect(csv).toContain("Reached,4")
    expect(csv).toContain("Confirmed,2")
    expect(csv).toContain("Never attempted,4")
    expect(csv).toContain("Calls by outcome")
    expect(csv).toContain("Caller rollup")
    expect(csv).toContain("People called")
  })

  it("lists all six status groups, with a zero for a group that has no calls", () => {
    const csv = buildCampaignReportCsv(CAMPAIGN, { progress: progressFixture(), people: [person()] })
    const lines = csv.split("\n")

    expect(lines).toContain("Confirmed,2")
    expect(lines).toContain("May come,0")
    expect(lines).toContain("Deferred,0")
    expect(lines).toContain("No answer,3")
    expect(lines).toContain("Wrong number,0")
    expect(lines).toContain("Not interested,0")
  })

  it("ranks the rollup on completed attempts, the same order the leaderboard shows", () => {
    const progress = progressFixture()

    expect(leaderboardRows(progress.callers).map((caller) => caller.callerName)).toEqual(["Divya", "Anand"])

    const csv = buildCampaignReportCsv(CAMPAIGN, { progress, people: [] })
    const rollup = csv.slice(csv.indexOf("Caller rollup"), csv.indexOf("People called"))
    const divya = rollup.indexOf("Divya,6,4,3,1,2,7")
    const anand = rollup.indexOf("Anand,4,2,1,1,2,2")

    expect(divya).toBeGreaterThan(-1)
    expect(anand).toBeGreaterThan(divya)
  })

  it("quotes a value carrying a comma or a quote, so the row keeps its columns", () => {
    const csv = buildCampaignReportCsv(CAMPAIGN, { progress: progressFixture(), people: [person()] })

    expect(csv).toContain('"Ravi, ""the elder"""')
    expect(csv).not.toContain("call_duration")
  })

  it("lists each person as the page does, with the programme's own days and times", () => {
    const csv = buildCampaignReportCsv(CAMPAIGN, {
      progress: progressFixture(),
      people: [
        person({
          name: "Asha",
          missedAt: "2026-08-12T19:04:00+00:00",
          notes: "Bring a friend",
          calls: 3,
          lastCalledAt: "2026-08-12T19:04:00+00:00",
        }),
        person({ name: "Bala", dispositionStatus: "NOT_INTERESTED", statusGroup: "NOT_INTERESTED" }),
      ],
    })

    expect(csv.slice(csv.indexOf("People called")).trimEnd().split("\n")).toEqual([
      "People called",
      "Name,Recent status,Didn't pick up,Notes,Caller,Calls,Last call",
      "Asha,Confirmed,2026-08-13,Bring a friend,Divya,3,2026-08-13 00:34",
      "Bala,Not interested,,,Divya,1,2026-08-12 17:34",
    ])
  })

  it.each([
    ["+91 98400 12345 is his number", "'+91 98400 12345 is his number"],
    ["- call after 6, not before", "\"'- call after 6, not before\""],
    ["=1+1", "'=1+1"],
  ])("keeps the note %s as text in a spreadsheet", (notes, cell) => {
    const csv = buildCampaignReportCsv(CAMPAIGN, { progress: progressFixture(), people: [person({ name: "Asha", notes })] })

    expect(csv).toContain(`Asha,Confirmed,,${cell},Divya,1,`)
  })

  it("builds a safe file name and falls back when the name has no letters", () => {
    expect(reportFileName("Weekend Camp 2026")).toBe("weekend-camp-2026-report.csv")
    expect(reportFileName("  !!!  ")).toBe("campaign-report.csv")
  })
})
