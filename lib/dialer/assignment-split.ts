/**
 * AD-11's share-out arithmetic, on its own so a browser can run it too.
 *
 * The write is still the server's: `previewAssignmentSplit` in `assignments.ts`
 * validates the request and calls this. The phone steps call it directly to
 * show each caller's count as people are ticked, and because it is the same
 * function the count on screen is the count that gets written.
 */

export interface AssignmentWeight {
  callerId: string
  weight: number
}

export interface AssignmentSplitEntry {
  callerId: string
  weight: number
  count: number
}

/**
 * Every caller gets `floor(N × weight ÷ total weight)`, then the leftover units
 * go one at a time to the largest remainders, ties by higher weight and then
 * list order. BigInt keeps the numerator and remainder exact when
 * `total × weight` exceeds `Number.MAX_SAFE_INTEGER`.
 *
 * `total` must be a non-negative safe integer and every weight a positive one;
 * checking that is the caller's job.
 */
export function splitAssignments(
  total: number,
  callers: readonly AssignmentWeight[],
): AssignmentSplitEntry[] {
  if (callers.length === 0) {
    return []
  }

  const totalWeight = callers.reduce((sum, caller) => sum + BigInt(caller.weight), 0n)
  const totalCount = BigInt(total)

  const parts = callers.map((caller, index) => {
    const numerator = totalCount * BigInt(caller.weight)

    return {
      callerId: caller.callerId,
      weight: caller.weight,
      index,
      count: Number(numerator / totalWeight),
      remainder: numerator % totalWeight,
    }
  })

  const allocated = parts.reduce((sum, part) => sum + part.count, 0)
  const leftovers = total - allocated

  const ranked = [...parts].sort((left, right) => {
    if (left.remainder !== right.remainder) {
      return left.remainder > right.remainder ? -1 : 1
    }

    if (left.weight !== right.weight) {
      return left.weight > right.weight ? -1 : 1
    }

    return left.index - right.index
  })

  for (let index = 0; index < leftovers; index += 1) {
    ranked[index].count += 1
  }

  return parts.map((part) => ({
    callerId: part.callerId,
    weight: part.weight,
    count: part.count,
  }))
}
