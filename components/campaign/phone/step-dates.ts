/**
 * Dates for the phone's campaign steps: plain `YYYY-MM-DD` days, said short.
 *
 * A day here never becomes an instant. The end date and `initial_contact` are
 * both `date` columns, so the arithmetic runs in UTC and the phone's own time
 * zone cannot move a day. Month names are written out rather than left to
 * `Intl`, which says "Sept" on some phones and "Sep" on others.
 */

import { programDay } from "@/lib/program-day"

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export interface DayRange {
  from: string | null
  to: string | null
}

function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`)
}

export function plusDays(day: string, count: number): string {
  const date = toDate(day)
  date.setUTCDate(date.getUTCDate() + count)

  return date.toISOString().slice(0, 10)
}

/** "15 Jan", "Fri 15 Jan" or "Fri 15 Jan 2027". A value that is not a day is shown as it is stored. */
export function sayDay(day: string, { weekday = false, year = false } = {}): string {
  const date = toDate(day)

  if (Number.isNaN(date.getTime())) {
    return day
  }

  return [
    ...(weekday ? [WEEKDAYS[date.getUTCDay()]] : []),
    String(date.getUTCDate()),
    MONTHS[date.getUTCMonth()],
    ...(year ? [String(date.getUTCFullYear())] : []),
  ].join(" ")
}

/** A day that may be from any year: the year is said only when it is not this one. */
export function sayPastDay(day: string, today: string): string {
  return sayDay(day, { year: day.slice(0, 4) !== today.slice(0, 4) })
}

/** The programme day an instant falls on, such as when a call was made. */
export function dayOfInstant(instant: string): string | null {
  const date = new Date(instant)

  return Number.isNaN(date.getTime()) ? null : programDay(date)
}

export interface QuickRange {
  label: string
  from: string
  to: string
}

/** The date ranges a thumb can pick without opening the calendar. */
export function quickRanges(today: string): QuickRange[] {
  const monthStart = `${today.slice(0, 8)}01`
  const lastMonthEnd = plusDays(monthStart, -1)

  return [
    { label: "Today", from: today, to: today },
    { label: "Last 7 days", from: plusDays(today, -6), to: today },
    { label: "Last 30 days", from: plusDays(today, -29), to: today },
    { label: "This month", from: monthStart, to: today },
    { label: "Last month", from: `${lastMonthEnd.slice(0, 8)}01`, to: lastMonthEnd },
  ]
}

export function matchingQuickRange(range: DayRange, today: string): QuickRange | null {
  return quickRanges(today).find((quick) => quick.from === range.from && quick.to === range.to) ?? null
}

export function sayRange(range: DayRange, today: string): string {
  const quick = matchingQuickRange(range, today)

  if (quick) {
    return quick.label
  }

  if (range.from && range.to) {
    return range.from === range.to
      ? sayPastDay(range.from, today)
      : `${sayPastDay(range.from, today)} to ${sayPastDay(range.to, today)}`
  }

  if (range.from) {
    return `From ${sayPastDay(range.from, today)}`
  }

  return range.to ? `Until ${sayPastDay(range.to, today)}` : ""
}

export type RangeEnd = "from" | "to"

/**
 * The range after a day is tapped while `end` is the one being chosen.
 *
 * Tapping a start past the current end drops that end; tapping an end before
 * the current start swaps the two, so the range is never the wrong way round.
 */
export function rangeAfterTap(range: DayRange, end: RangeEnd, day: string): DayRange {
  if (end === "from") {
    return { from: day, to: range.to && range.to >= day ? range.to : null }
  }

  return range.from && day < range.from
    ? { from: day, to: range.from }
    : { from: range.from, to: day }
}

/** The end dates offered without the calendar. */
export function quickEndDates(today: string): { label: string; day: string }[] {
  return [
    { label: "3 days", day: plusDays(today, 3) },
    { label: "1 week", day: plusDays(today, 7) },
    { label: "2 weeks", day: plusDays(today, 14) },
  ]
}
