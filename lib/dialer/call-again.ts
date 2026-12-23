import { DISPOSITION_OPTIONS, dispositionLabel } from "@/lib/dialer/disposition"
import { programDay } from "@/lib/program-day"

/**
 * Who in a caller's queue can be called again, and what they are listed under.
 *
 * The server decides and the queue draws, from the same functions, so a person
 * with a "Call again" button is one the server will take back. No `server-only`
 * import, for that reason.
 */

const NO_ANSWER = "No answer"
const WRONG_NUMBER = "Wrong number"

export interface CallOutcome {
  dispositionStatus: string
  statusGroup: string
  notes: string | null
  calledAt: string
}

/**
 * Where one assignment stands after its calls.
 *
 * A call nobody picked up never replaces what the person said before it: they
 * stay Confirmed, and the missed reminder is counted beside that.
 */
export interface CallStanding {
  calls: number
  /** What they last said, or that the number was wrong; null when nobody has picked up yet. */
  answer: CallOutcome | null
  /** Calls missed since that answer. The campaign's limit counts these. */
  missedInARow: number
  lastMissedAt: string | null
}

export const NOT_CALLED: CallStanding = { calls: 0, answer: null, missedInARow: 0, lastMissedAt: null }

export function standingAfter(standing: CallStanding, call: CallOutcome): CallStanding {
  const calls = standing.calls + 1

  return call.statusGroup === "NOT_REACHABLE"
    ? { ...standing, calls, missedInARow: standing.missedInARow + 1, lastMissedAt: call.calledAt }
    : { calls, answer: call, missedInARow: 0, lastMissedAt: null }
}

/** One person in the queue, as far as calling them again goes. */
export interface CallableRow extends CallStanding {
  /** The number has been changed since it was marked as wrong. */
  isNumberCorrected: boolean
  /** They asked not to be called again: where they said so, or null. */
  refusedIn: { campaignName: string | null } | null
  /** Waiting for a call now. */
  actionable: boolean
}

/** The status button a person is listed under; null when nobody has called them. */
export function queueStatus(row: Omit<CallableRow, "refusedIn" | "actionable">): string | null {
  const isOldNumberOnly = row.answer?.statusGroup === "WRONG_NUMBER" && row.isNumberCorrected && row.missedInARow > 0

  if (row.answer && !isOldNumberOnly) {
    return dispositionLabel(row.answer.dispositionStatus).split(" — ")[0]
  }

  return row.missedInARow > 0 ? NO_ANSWER : null
}

/** The status buttons, in order: what people said first, then the calls that went nowhere. */
export const QUEUE_STATUSES: readonly string[] = [
  ...DISPOSITION_OPTIONS.filter(
    ({ group }) => group !== "NOT_REACHABLE" && group !== "WRONG_NUMBER" && group !== "NOT_INTERESTED",
  ).map(({ label }) => label),
  NO_ANSWER,
  WRONG_NUMBER,
  "Not interested",
]

export type CallAgainStop = "refused" | "wrong-number" | "limit"

/** Why someone cannot be called again; null when they can. */
export function callAgainStop(
  row: Omit<CallableRow, "actionable">,
  maxAttempts: number,
): CallAgainStop | null {
  if (row.refusedIn) {
    return "refused"
  }

  if (queueStatus(row) === WRONG_NUMBER && !row.isNumberCorrected) {
    return "wrong-number"
  }

  return row.missedInARow >= maxAttempts ? "limit" : null
}

/**
 * Who "Call all again" takes from a list.
 *
 * People who already answered today are left out, or a second tap part way
 * through a round would bring back everyone just spoken to. When that would
 * leave nobody, the tap can only mean them, so they are all taken.
 */
export function callAllAgain<Row extends CallableRow>(rows: Row[], maxAttempts: number, now = new Date()): Row[] {
  const today = programDay(now)
  const callable = rows.filter((row) => !row.actionable && row.calls > 0 && !callAgainStop(row, maxAttempts))
  const due = callable.filter(
    (row) => row.missedInARow > 0 || !row.answer || programDay(new Date(row.answer.calledAt)) !== today,
  )

  return due.length > 0 ? due : callable
}
