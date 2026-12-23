import { PROGRAM_TIME_ZONE, programDay } from "@/lib/program-day"

/**
 * The campaign surfaces' date and duration formatting.
 *
 * `campaign_date` is a `DATE` column, so it arrives as `YYYY-MM-DD` with no
 * time zone. Parsing it at midnight UTC and formatting in UTC keeps the day the
 * admin picked on every machine — a local-zone parse would show the previous
 * day west of Greenwich.
 */
const CAMPAIGN_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

export function formatCampaignDate(value: string): string {
  const parsed = new Date(`${value}T00:00:00.000Z`)

  // A value the database holds but this formatter cannot read is shown as it
  // is stored rather than replaced by a placeholder that pretends it is absent.
  return Number.isNaN(parsed.getTime()) ? value : CAMPAIGN_DATE_FORMATTER.format(parsed)
}

/**
 * A campaign timestamp — today, its creation date — shown as a programme day.
 *
 * `created_at` is an instant, not a DATE: formatting it in UTC would name the
 * previous day for every campaign created before 05:30 IST. The programme's day
 * is the one the operator remembers, so it is formatted in Asia/Kolkata.
 */
const CAMPAIGN_TIMESTAMP_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
})

export function formatCampaignTimestamp(value: string): string {
  const parsed = new Date(value)

  return Number.isNaN(parsed.getTime()) ? value : CAMPAIGN_TIMESTAMP_FORMATTER.format(parsed)
}

const TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: PROGRAM_TIME_ZONE,
})

const DAY_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: PROGRAM_TIME_ZONE,
})

/** When a WhatsApp message was marked as sent: its time today, its day before that. */
export function formatMessageSentAt(value: string, now: Date = new Date()): string {
  const sent = new Date(value)

  return programDay(sent) === programDay(now)
    ? TIME_FORMATTER.format(sent)
    : DAY_FORMATTER.format(sent)
}

/** The day of a call: `22 Dec`. */
export function formatCallDay(value: string): string {
  return DAY_FORMATTER.format(new Date(value))
}

/** When a call was made: `22 Dec, 18:40`. */
export function formatCallTime(value: string): string {
  return `${formatCallDay(value)}, ${TIME_FORMATTER.format(new Date(value))}`
}

export function formatGapDuration(seconds: number): string {
  return `${seconds} ${seconds === 1 ? "second" : "seconds"}`
}
