import { describe, expect, it } from "vitest"

import { splitAssignments, type AssignmentWeight } from "./assignment-split"
import { previewAssignmentSplit } from "./assignments"

function counts(total: number, weights: number[]): number[] {
  return splitAssignments(
    total,
    weights.map((weight, index) => ({ callerId: `caller-${index}`, weight })),
  ).map((entry) => entry.count)
}

describe("splitAssignments", () => {
  it("gives everyone the same number when the shares are equal", () => {
    expect(counts(24, [1, 1, 1])).toEqual([8, 8, 8])
  })

  it("hands what is left over to the first callers when the shares are equal", () => {
    expect(counts(11, [1, 1, 1])).toEqual([4, 4, 3])
    expect(counts(2, [1, 1, 1])).toEqual([1, 1, 0])
  })

  it("follows uneven shares", () => {
    expect(counts(24, [2, 1, 1])).toEqual([12, 6, 6])
    expect(counts(24, [10, 1, 1])).toEqual([20, 2, 2])
  })

  it("gives a leftover to the largest remainder, then to the bigger share", () => {
    // 7 × 3/5 = 4.2 and 7 × 2/5 = 2.8: the second caller is closer to one more.
    expect(counts(7, [3, 2])).toEqual([4, 3])
    // 2 × 1/4 = 0.5, 2 × 2/4 = 1, 2 × 1/4 = 0.5: a tie between equals goes by order.
    expect(counts(2, [1, 2, 1])).toEqual([1, 1, 0])
    // 3 × 3/6 = 1.5 and 3 × 1/6 = 0.5 three times: a tie goes to the bigger share first.
    expect(counts(3, [1, 1, 3, 1])).toEqual([1, 0, 2, 0])
  })

  it("keeps the callers in the order they were given", () => {
    expect(
      splitAssignments(5, [
        { callerId: "divya", weight: 1 },
        { callerId: "anand", weight: 4 },
      ]),
    ).toEqual([
      { callerId: "divya", weight: 1, count: 1 },
      { callerId: "anand", weight: 4, count: 4 },
    ])
  })

  it("answers for nobody and for nothing", () => {
    expect(splitAssignments(5, [])).toEqual([])
    expect(counts(0, [1, 1])).toEqual([0, 0])
  })

  it("stays exact past the largest safe number", () => {
    const big = Number.MAX_SAFE_INTEGER

    expect(counts(3, [big, big, big])).toEqual([1, 1, 1])
    expect(counts(big, [2, 2])).toEqual([(big - 1) / 2 + 1, (big - 1) / 2])
  })

  it("always shares out every contact, and never strays a whole contact from the exact part", () => {
    for (let total = 0; total <= 60; total += 1) {
      for (const weights of [[1], [1, 1], [2, 1], [3, 2, 2], [10, 1, 1, 7], [1, 1, 1, 1, 1, 1, 1]]) {
        const shared = counts(total, weights)
        const sum = weights.reduce((left, right) => left + right, 0)

        expect(shared.reduce((left, right) => left + right, 0)).toBe(total)

        shared.forEach((count, index) => {
          expect(Math.abs(count - (total * weights[index]) / sum)).toBeLessThan(1)
        })
      }
    }
  })
})

describe("previewAssignmentSplit", () => {
  const callers: AssignmentWeight[] = [
    { callerId: "divya", weight: 3 },
    { callerId: "anand", weight: 2 },
  ]

  it("is the same share-out, so the count on a phone is the count that is written", () => {
    expect(previewAssignmentSplit(7, callers)).toEqual(splitAssignments(7, callers))
  })

  it("still refuses what the arithmetic assumes away", () => {
    expect(() => previewAssignmentSplit(7, [])).toThrow("Select at least one caller.")
    expect(() => previewAssignmentSplit(-1, callers)).toThrow("The contact count must be a non-negative whole number.")
    expect(() => previewAssignmentSplit(7, [callers[0], callers[0]])).toThrow("Each caller must appear exactly once.")
    expect(() => previewAssignmentSplit(7, [{ callerId: "divya", weight: 0 }])).toThrow(
      "Every weight must be a positive whole number.",
    )
    expect(() => previewAssignmentSplit(7, [{ callerId: "divya", weight: 1.5 }])).toThrow(
      "Every weight must be a positive whole number.",
    )
  })
})
