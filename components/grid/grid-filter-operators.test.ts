import { describe, expect, it } from "vitest"

import {
  decodeCondition,
  encodeCondition,
  evaluateCondition,
  filterOperatorsFor,
  isConditionUnfilled,
  isConditionValueInvalid,
} from "@/components/grid/grid-filter-operators"
import type { GridFieldType } from "@/components/grid/grid-types"

/** Reads a URL token the way a shared link is read, then runs it against one cell. */
function matches(token: string, fieldType: GridFieldType, cell: unknown): boolean {
  const condition = decodeCondition(token, "column", fieldType)

  if (!condition) throw new Error(`"${token}" did not decode`)
  return evaluateCondition(cell, condition, fieldType)
}

const labels = (fieldType: GridFieldType) => filterOperatorsFor(fieldType).map((operator) => operator.label)

describe("the operators each field type offers", () => {
  it.each<[GridFieldType, string[]]>([
    ["text", ["contains", "does not contain", "is", "is not", "is empty", "is not empty"]],
    ["linked", ["contains", "does not contain", "is", "is not", "is empty", "is not empty"]],
    ["number", ["=", "≠", ">", "<", "≥", "≤", "is empty", "is not empty"]],
    [
      "date",
      ["is", "is not", "is within", "is after", "is before", "is on or before", "is on or after", "is empty", "is not empty"],
    ],
    // A single select holds one value, so it offers nothing set-shaped.
    ["select", ["is", "is not", "is empty", "is not empty"]],
    ["multiselect", ["has all of", "has any of", "is exactly", "has none of", "is empty", "is not empty"]],
    ["boolean", ["is"]],
  ])("%s", (fieldType, expected) => {
    expect(labels(fieldType)).toEqual(expected)
  })
})

describe("reading a condition back from a link", () => {
  it("keeps an operator that takes no value", () => {
    const condition = { columnId: "notes", operator: "isEmpty", value: "" }

    expect(encodeCondition(condition)).toBe("isEmpty:")
    expect(decodeCondition("isEmpty:", "notes", "longtext")).toEqual(condition)
  })

  it("splits on the first colon only, so a value may contain one", () => {
    expect(decodeCondition("contains:call: 9900", "notes", "text")).toMatchObject({
      operator: "contains",
      value: "call: 9900",
    })
  })

  it.each<[GridFieldType, string]>([
    ["text", "contains"],
    ["linked", "contains"],
    ["select", "is"],
    // "5 or more" in an old link must not turn into "exactly 5".
    ["number", "gte"],
  ])("reads an old link with no operator on a %s column as `%s`", (fieldType, operator) => {
    expect(decodeCondition("5", "column", fieldType)).toEqual({ columnId: "column", operator, value: "5" })
  })

  it("reads the multiselect operators' old names", () => {
    expect(decodeCondition("anyOf:Gita", "books", "multiselect")).toMatchObject({ operator: "hasAnyOf", value: ["Gita"] })
    expect(decodeCondition("noneOf:Gita", "books", "multiselect")).toMatchObject({ operator: "hasNoneOf" })
    // A select column never had them, so the old name is dropped, not searched for.
    expect(decodeCondition("anyOf:Gita", "source", "select")).toMatchObject({ operator: "is", value: "Gita" })
  })

  it("keeps list entries that contain the list separator", () => {
    const condition = { columnId: "books", operator: "hasAnyOf", value: ["a|b", "c\\d", "e"] }

    expect(decodeCondition(encodeCondition(condition), "books", "multiselect")).toEqual(condition)
  })

  it("keeps a condition that has no value yet", () => {
    expect(decodeCondition("contains:", "name", "text")).toMatchObject({ operator: "contains", value: "" })
    expect(decodeCondition("hasAllOf:", "books", "multiselect")).toMatchObject({ operator: "hasAllOf", value: [] })
    expect(decodeCondition("", "name", "text")).toBeNull()
  })
})

describe("what a condition matches", () => {
  it("tells `contains` from `is`, ignoring case", () => {
    expect(matches("contains:anan", "text", "Anand Narayanan")).toBe(true)
    expect(matches("is:anan", "text", "Anand Narayanan")).toBe(false)
    expect(matches("is:anand narayanan", "text", "Anand Narayanan")).toBe(true)
    expect(matches("notContains:anan", "text", "Anand Narayanan")).toBe(false)
  })

  it("compares multiselect entries whole, never by substring", () => {
    expect(matches("hasAnyOf:EC", "multiselect", ["ECE"])).toBe(false)
    expect(matches("hasAnyOf:EC", "multiselect", ["ECE", "EC"])).toBe(true)
  })

  it("answers three different questions with the set operators", () => {
    const cell = ["A", "B"]

    expect(matches("hasAllOf:A", "multiselect", cell)).toBe(true)
    expect(matches("isExactly:A", "multiselect", cell)).toBe(false)
    expect(matches("isExactly:A|B", "multiselect", cell)).toBe(true)
    expect(matches("hasNoneOf:A", "multiselect", cell)).toBe(false)
    expect(matches("hasNoneOf:C", "multiselect", cell)).toBe(true)
  })

  it("compares numbers at the boundary", () => {
    expect(matches("5", "number", 5)).toBe(true)
    expect(matches("5", "number", 6)).toBe(true)
    expect(matches("5", "number", 4)).toBe(false)
    expect(matches("gt:5", "number", 5)).toBe(false)
  })

  it("includes both ends of a date range", () => {
    const range = "within:2026-03-01..2026-03-31"

    expect(matches(range, "date", "2026-03-01")).toBe(true)
    expect(matches(range, "date", "2026-03-31")).toBe(true)
    expect(matches(range, "date", "2026-04-01")).toBe(false)
  })

  it("leaves out a row with no date instead of comparing it", () => {
    for (const operator of ["after", "before", "is", "isNot"]) {
      expect(matches(`${operator}:2020-01-01`, "date", null)).toBe(false)
    }
    expect(matches("isEmpty:", "date", null)).toBe(true)
  })

  it("matches nothing, and says so, when the date is not a real one", () => {
    for (const value of ["not-a-date", "2026-02-31"]) {
      const condition = { columnId: "dob", operator: "after", value }

      expect(isConditionValueInvalid(condition, "date")).toBe(true)
      expect(evaluateCondition("2026-01-01", condition, "date")).toBe(false)
    }
  })

  it("matches every row until the condition has a value", () => {
    const unfinished = { columnId: "name", operator: "contains", value: "" }

    expect(evaluateCondition("anyone", unfinished, "text")).toBe(true)
    expect(isConditionUnfilled(unfinished, "text")).toBe(true)
    expect(isConditionUnfilled({ columnId: "name", operator: "isEmpty", value: "" }, "text")).toBe(false)
  })
})
