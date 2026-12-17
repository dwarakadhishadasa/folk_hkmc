import { describe, expect, it } from "vitest"

import { gridFindRanges, normalizeGridFindQuery } from "@/components/grid/grid-find"

describe("Find in view matching", () => {
  it("matches literal substrings case-insensitively and keeps every occurrence", () => {
    expect(gridFindRanges("Ramana Raman", "ram")).toEqual([
      { start: 0, end: 3 },
      { start: 7, end: 10 },
    ])
  })

  it("trims the query, and treats a whitespace-only query as empty", () => {
    expect(normalizeGridFindQuery(" ram ")).toBe("ram")
    expect(gridFindRanges("Ramana", " ram ")).toEqual([{ start: 0, end: 3 }])
    expect(gridFindRanges("Ramana", "   ")).toEqual([])
  })

  it("escapes regex metacharacters instead of treating them as a pattern", () => {
    expect(gridFindRanges("a.b(c)+", ".")).toEqual([{ start: 1, end: 2 }])
    expect(gridFindRanges("a.b(c)+", "(c)+")).toEqual([{ start: 3, end: 7 }])
    expect(gridFindRanges("123", ".*")).toEqual([])
  })

  it("returns no ranges for an empty query or text", () => {
    expect(gridFindRanges("Ramana", "")).toEqual([])
    expect(gridFindRanges("", "ram")).toEqual([])
  })
})
