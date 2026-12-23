import { queueStatus, callAgainStop, QUEUE_STATUSES } from "@/lib/dialer/call-again"
import { messageFirstName } from "@/lib/dialer/whatsapp-message"
import { PROGRAM_TIME_ZONE, programDay } from "@/lib/program-day"

import type { CallerQueueEntry, CallerQueueRosterItem, CallerSurveyQuestion } from "./caller-types"
import type { DispositionAnswers } from "./disposition-screen"

export const ALL = "all"
export const TO_CALL = "to-call"

export interface QueueTab {
  id: string
  label: string
  rows: CallerQueueRosterItem[]
}

/** Who is waiting for a call: people being called again, then those nobody has called yet. */
export function waitingRows(rows: CallerQueueRosterItem[]): CallerQueueRosterItem[] {
  const waiting = rows.filter((row) => row.actionable)

  return [...waiting.filter((row) => row.calls > 0), ...waiting.filter((row) => row.calls === 0)]
}

/** The buttons above the list, each with its people. A status nobody has gets no button. */
export function queueTabs(rows: CallerQueueRosterItem[]): QueueTab[] {
  const waiting = waitingRows(rows)

  return [
    { id: ALL, label: "All", rows: [...waiting, ...rows.filter((row) => !row.actionable)] },
    { id: TO_CALL, label: "To call", rows: waiting },
    ...QUEUE_STATUSES.map((status) => ({
      id: status,
      label: status,
      rows: rows.filter((row) => queueStatus(row) === status),
    })),
  ].filter((tab) => tab.id === ALL || tab.rows.length > 0)
}

const DAY_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: PROGRAM_TIME_ZONE,
})

/** "today" or "20 Dec". */
export function callDay(calledAt: string, now = new Date()): string {
  const date = new Date(calledAt)
  return programDay(date) === programDay(now) ? "today" : DAY_FORMATTER.format(date)
}

/** `callDay` inside a sentence: "today" or "on 20 Dec". */
function onDay(calledAt: string, now: Date): string {
  const day = callDay(calledAt, now)
  return day === "today" ? day : `on ${day}`
}

/** What someone waiting said last: "Confirmed on 20 Dec". */
export function lastResult(row: CallerQueueRosterItem, now = new Date()): string {
  const status = queueStatus(row)
  const calledAt = status === "No answer" ? row.lastMissedAt : row.answer?.calledAt

  return status && calledAt ? `${status} ${onDay(calledAt, now)}` : "Not called yet"
}

/** The line under a name in a status list: the note, or when they were called. */
export function callLine(row: CallerQueueRosterItem, now = new Date()): string {
  if (!row.answer) {
    if (!row.lastMissedAt) {
      return "Not called yet"
    }

    return row.missedInARow > 1
      ? `Called ${row.missedInARow} times, last ${onDay(row.lastMissedAt, now)}`
      : `Called ${callDay(row.lastMissedAt, now)}`
  }

  const day = callDay(row.answer.calledAt, now)
  const note = row.answer.notes?.trim()

  return note ? `${day === "today" ? "Today" : day} · ${note}` : `Called ${day}`
}

/** What the status alone does not say; null when there is nothing to add. */
export function extraLine(row: CallerQueueRosterItem, maxAttempts: number, now = new Date()): string | null {
  const status = queueStatus(row)

  switch (callAgainStop(row, maxAttempts)) {
    case "refused":
      if (row.refusedIn?.campaignName) {
        return `Asked not to be called again, in ${row.refusedIn.campaignName}`
      }
      return status === "Not interested" ? null : "Asked not to be called again"
    case "wrong-number":
      return "Number needs correcting"
    case "limit":
      return maxAttempts === 1 ? "Closed after a missed call" : `Closed after ${maxAttempts} missed calls in a row`
    case null:
      break
  }

  if (row.answer && row.lastMissedAt) {
    return `Didn’t pick up ${onDay(row.lastMissedAt, now)}`
  }

  return status === "Wrong number" ? "Number corrected" : null
}

export function contactCount(count: number): string {
  return `${count} ${count === 1 ? "contact" : "contacts"}`
}

export function isBackInQueue(row: CallerQueueRosterItem): boolean {
  return row.actionable && row.calls > 0
}

/** "Call Kavya again", "Call all 9 again", or "Call 8 people again" when some of the list is left out. */
export function callAgainLabel(people: CallerQueueRosterItem[], isWholeList: boolean): string {
  if (people.length === 1) {
    return `Call ${messageFirstName(people[0].contactName)} again`
  }

  return isWholeList ? `Call all ${people.length} again` : `Call ${people.length} people again`
}

export function backInQueue(people: CallerQueueRosterItem[]): string {
  return people.length === 1
    ? `${messageFirstName(people[0].contactName)} is back in your queue`
    : `${people.length} people are back in your queue`
}

export function outOfQueue(people: CallerQueueRosterItem[]): string {
  return people.length === 1
    ? `${messageFirstName(people[0].contactName)} is out of your queue. The earlier result is kept.`
    : `${people.length} people are out of your queue. Earlier results are kept.`
}

/** The line beside the Queue button, and how full its bar is; no bar while people are being called again. */
export function queueProgress(rows: CallerQueueRosterItem[]): { text: string; share: number | null } {
  const back = rows.filter(isBackInQueue).length

  if (back > 0) {
    const fresh = rows.filter((row) => row.actionable).length - back
    return { text: `${back} to call again${fresh > 0 ? `, then ${fresh} new` : ""}`, share: null }
  }

  const called = rows.filter((row) => row.calls > 0).length
  return { text: `${called} of ${rows.length} called`, share: rows.length > 0 ? called / rows.length : 0 }
}

/** Who did not pick up last time: those who can be tried again, and how many are closed. */
export function missedPeople(rows: CallerQueueRosterItem[], maxAttempts: number) {
  const missed = rows.filter((row) => !row.actionable && row.missedInARow > 0)

  return {
    open: missed.filter((row) => callAgainStop(row, maxAttempts) === null),
    closed: missed.filter((row) => callAgainStop(row, maxAttempts) === "limit").length,
  }
}

/** The sentence for `missedPeople` when a campaign is done; null when everyone picked up. */
export function missedLine(open: CallerQueueRosterItem[], closed: number, maxAttempts: number): string | null {
  const who = open.length === 1 ? messageFirstName(open[0].contactName) : `${open.length} people`
  const count = open.length > 0 ? `${closed} more` : closed === 1 ? "1 person" : `${closed} people`
  const limit = maxAttempts === 1 ? "a missed call" : `${maxAttempts} missed calls in a row`

  return (
    [
      open.length > 0 ? `${who} didn’t pick up.` : "",
      closed > 0 ? `${count} ${closed === 1 ? "is" : "are"} closed after ${limit}.` : "",
    ]
      .filter(Boolean)
      .join(" ") || null
  )
}

/**
 * The survey as they answered it last time, so a second call only changes what
 * is new. An answer whose question or option has since gone is left out.
 */
export function startingAnswers(
  entry: CallerQueueEntry | null,
  survey: CallerSurveyQuestion[],
): DispositionAnswers {
  const answers: DispositionAnswers = {}

  for (const response of entry?.previousAnswers?.responses ?? []) {
    const question = survey.find(({ id }) => id === response.questionId)

    if (!question) {
      continue
    }

    const isOffered = (value: string) => question.options.some((option) => option.value === value)

    if (question.questionType === "MULTI_SELECT") {
      const answerValues = (response.answerValues ?? []).filter(isOffered)

      if (answerValues.length > 0) {
        answers[question.id] = { answer: "", answerValues }
      }
    } else if (
      response.answer &&
      (question.questionType === "TEXT" || question.questionType === "DATE" || isOffered(response.answer))
    ) {
      answers[question.id] = { answer: response.answer, answerValues: [] }
    }
  }

  return answers
}
