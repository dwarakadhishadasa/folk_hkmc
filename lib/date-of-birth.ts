/**
 * The rules behind a date of birth that can be typed: how the text is laid out
 * as it goes in, and which dates it accepts.
 */

import { format, isValid, parseISO } from "date-fns"

const ISO_FORMAT = "yyyy-MM-dd"
const EARLIEST = "1900-01-01"
const UNREADABLE = "Check the date. Type it like 15/08/1995."
const OUT_OF_RANGE = "The date must be between 1900 and today."

export interface TypedDateOfBirth {
  /** `YYYY-MM-DD`, or empty while the text does not name a real day. */
  iso: string
  /** What to fix, or null when the date is usable or nothing is typed. */
  problem: string | null
}

/**
 * The day, month and year typed so far. A long run of digits spills into the next
 * part only while that part is missing, so correcting the day of a finished date
 * never pushes digits into its month.
 */
function splitTypedDate(text: string): string[] {
  const parts = text.replace(/^\D+/, "").split(/\D+/).slice(0, 3)

  for (const index of [0, 1]) {
    if (parts.length === index + 1 && parts[index].length > 2) {
      parts.push(parts[index].slice(2))
      parts[index] = parts[index].slice(0, 2)
    }
  }

  return parts
}

/**
 * What the field shows after an edit. A phone's number pad has no slash, so the
 * slashes are added here, each one only once the digit after it is typed: added
 * any earlier, a slash would come straight back when deleted.
 */
export function formatTypedDate(text: string, previous: string): string {
  const isDeletion = text.length < previous.length && /^[\d/]*$/.test(text)

  if (isDeletion) {
    return text
  }

  return splitTypedDate(text)
    .map((part, index) => (index === 2 ? part.slice(0, 4) : part))
    .join("/")
}

/** `YYYY-MM-DD` as the typed field shows it. */
export function formatDateOfBirth(iso: string): string {
  return iso.split("-").reverse().join("/")
}

/** Reads the day first. `new Date(text)` expects the month first, and would make 05/03/1996 the 3rd of May. */
export function readDateOfBirth(text: string, today: Date = new Date()): TypedDateOfBirth {
  if (text === "") {
    return { iso: "", problem: null }
  }

  const [day = "", month = "", year = ""] = splitTypedDate(text)
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`

  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !isValid(parseISO(iso))) {
    return { iso: "", problem: UNREADABLE }
  }

  const isInRange = iso >= EARLIEST && iso <= format(today, ISO_FORMAT)

  return { iso, problem: isInRange ? null : OUT_OF_RANGE }
}
