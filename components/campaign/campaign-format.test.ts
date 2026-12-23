import { describe, expect, it } from "vitest"

import { formatCallTime, formatMessageSentAt } from "@/components/campaign/campaign-format"

const NOW = new Date("2026-12-23T07:00:00Z")

describe("formatMessageSentAt", () => {
  it.each([
    ["the time today", "2026-12-23T06:34:00+00:00", "12:04"],
    ["the time just after midnight in India, still yesterday in UTC", "2026-12-22T18:35:00+00:00", "00:05"],
    ["the day before today", "2026-12-22T18:25:00+00:00", "22 Dec"],
    ["the day for the same time a week ago", "2026-12-16T06:34:00+00:00", "16 Dec"],
  ])("shows %s", (_what, sentAt, shown) => {
    expect(formatMessageSentAt(sentAt, NOW)).toBe(shown)
  })
})

describe("formatCallTime", () => {
  it.each([
    ["2026-12-22T13:10:00+00:00", "22 Dec, 18:40"],
    ["2026-12-22T18:35:00+00:00", "23 Dec, 00:05"],
  ])("shows %s as the programme's day and time", (calledAt, shown) => {
    expect(formatCallTime(calledAt)).toBe(shown)
  })
})
