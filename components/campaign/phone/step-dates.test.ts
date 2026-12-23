import { describe, expect, it } from "vitest"

import {
  dayOfInstant,
  matchingQuickRange,
  plusDays,
  quickEndDates,
  quickRanges,
  rangeAfterTap,
  sayDay,
  sayPastDay,
  sayRange,
} from "./step-dates"

const TODAY = "2026-12-23"

describe("plusDays", () => {
  it("crosses months, years and a leap day", () => {
    expect(plusDays("2026-12-30", 3)).toBe("2027-01-02")
    expect(plusDays("2027-01-01", -1)).toBe("2026-12-31")
    expect(plusDays("2028-02-28", 1)).toBe("2028-02-29")
  })
})

describe("sayDay", () => {
  it("says a day with as much as is asked for", () => {
    expect(sayDay("2027-01-15")).toBe("15 Jan")
    expect(sayDay("2027-01-15", { weekday: true })).toBe("Fri 15 Jan")
    expect(sayDay("2027-01-15", { weekday: true, year: true })).toBe("Fri 15 Jan 2027")
    expect(sayDay("2026-09-05")).toBe("5 Sep")
  })

  it("shows a value that is not a day as it is stored", () => {
    expect(sayDay("soon")).toBe("soon")
  })

  it("says the year of a past day only when it is not this one", () => {
    expect(sayPastDay("2026-01-05", TODAY)).toBe("5 Jan")
    expect(sayPastDay("2024-03-10", TODAY)).toBe("10 Mar 2024")
  })
})

describe("dayOfInstant", () => {
  it("reads the day in the programme's time zone", () => {
    // 20:00 in London is already past midnight in Chennai.
    expect(dayOfInstant("2026-12-22T20:00:00.000Z")).toBe("2026-12-23")
    expect(dayOfInstant("2026-12-22T18:00:00.000Z")).toBe("2026-12-22")
  })

  it("answers nothing for a value that is not an instant", () => {
    expect(dayOfInstant("yesterday")).toBeNull()
  })
})

describe("quickRanges", () => {
  it("counts today in, and ends this month on today", () => {
    expect(quickRanges(TODAY)).toEqual([
      { label: "Today", from: "2026-12-23", to: "2026-12-23" },
      { label: "Last 7 days", from: "2026-12-17", to: "2026-12-23" },
      { label: "Last 30 days", from: "2026-11-24", to: "2026-12-23" },
      { label: "This month", from: "2026-12-01", to: "2026-12-23" },
      { label: "Last month", from: "2026-11-01", to: "2026-11-30" },
    ])
  })

  it("finds last month across the new year", () => {
    expect(quickRanges("2027-01-04").at(-1)).toEqual({
      label: "Last month",
      from: "2026-12-01",
      to: "2026-12-31",
    })
  })

  it("names a picked range that happens to be a quick one", () => {
    expect(matchingQuickRange({ from: "2026-11-01", to: "2026-11-30" }, TODAY)?.label).toBe("Last month")
    expect(matchingQuickRange({ from: "2026-11-02", to: "2026-11-30" }, TODAY)).toBeNull()
    expect(matchingQuickRange({ from: "2026-12-23", to: null }, TODAY)).toBeNull()
  })
})

describe("sayRange", () => {
  it("prefers the quick name", () => {
    expect(sayRange({ from: "2026-12-17", to: "2026-12-23" }, TODAY)).toBe("Last 7 days")
  })

  it("says both ends, one end, or a single day", () => {
    expect(sayRange({ from: "2026-12-05", to: "2026-12-12" }, TODAY)).toBe("5 Dec to 12 Dec")
    expect(sayRange({ from: "2025-12-05", to: "2026-01-12" }, TODAY)).toBe("5 Dec 2025 to 12 Jan")
    expect(sayRange({ from: "2026-12-05", to: null }, TODAY)).toBe("From 5 Dec")
    expect(sayRange({ from: null, to: "2026-12-05" }, TODAY)).toBe("Until 5 Dec")
    expect(sayRange({ from: "2026-12-05", to: "2026-12-05" }, TODAY)).toBe("5 Dec")
    expect(sayRange({ from: null, to: null }, TODAY)).toBe("")
  })
})

describe("rangeAfterTap", () => {
  it("fills in the end being chosen", () => {
    expect(rangeAfterTap({ from: null, to: null }, "from", "2026-12-05")).toEqual({ from: "2026-12-05", to: null })
    expect(rangeAfterTap({ from: "2026-12-05", to: null }, "to", "2026-12-12")).toEqual({
      from: "2026-12-05",
      to: "2026-12-12",
    })
    expect(rangeAfterTap({ from: null, to: null }, "to", "2026-12-12")).toEqual({ from: null, to: "2026-12-12" })
  })

  it("keeps the end when the start moves but stays before it", () => {
    expect(rangeAfterTap({ from: "2026-12-05", to: "2026-12-12" }, "from", "2026-12-08")).toEqual({
      from: "2026-12-08",
      to: "2026-12-12",
    })
  })

  it("never leaves the range the wrong way round", () => {
    expect(rangeAfterTap({ from: "2026-12-05", to: "2026-12-12" }, "from", "2026-12-14")).toEqual({
      from: "2026-12-14",
      to: null,
    })
    expect(rangeAfterTap({ from: "2026-12-05", to: null }, "to", "2026-12-01")).toEqual({
      from: "2026-12-01",
      to: "2026-12-05",
    })
  })
})

describe("quickEndDates", () => {
  it("counts from today", () => {
    expect(quickEndDates(TODAY)).toEqual([
      { label: "3 days", day: "2026-12-26" },
      { label: "1 week", day: "2026-12-30" },
      { label: "2 weeks", day: "2027-01-06" },
    ])
  })
})
