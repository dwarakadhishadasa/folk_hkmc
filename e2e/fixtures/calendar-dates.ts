/**
 * Dates counted from today, for specs that need a day in the future or a day
 * the open calendar can show.
 *
 * A date written into a spec works until that day passes. The app, for one,
 * completes an ACTIVE campaign once its end date is behind it.
 */

import { programDay } from "../../lib/program-day"

const DAY_MS = 24 * 60 * 60 * 1000

/** An end date `daysAhead` days from today, as `YYYY-MM-DD`. */
export function campaignEndDate(daysAhead = 30): string {
  return programDay(new Date(Date.now() + daysAhead * DAY_MS))
}

/** Day `day` of the month `offset` months from this one, as `YYYY-MM-DD`. */
export function monthDate(offset: number, day: number): string {
  const [year, month] = programDay().split("-").map(Number)
  return new Date(Date.UTC(year, month - 1 + offset, day)).toISOString().slice(0, 10)
}

/** The calendar's `data-day` for a date, for example `1/15/2027`. */
export function calendarDay(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number)
  return `${month}/${day}/${year}`
}

/** A date as the campaign list prints it, for example `15 Jan 2027`. */
export function listedDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`))
}
