import { beforeEach, describe, expect, it, vi } from "vitest"

import { staffContext } from "@/tests/support/staff"

/** Answers every campaign query with one row, and keeps what was written. */
const db = vi.hoisted(() => {
  const row: Record<string, unknown> = {}
  const writes: unknown[] = []

  const builder: unknown = new Proxy(
    {},
    {
      get: (_target, step) =>
        step === "then"
          ? (onAnswer: (answer: unknown) => unknown) => onAnswer({ data: row, error: null })
          : (...args: unknown[]) => {
              if (step === "insert" || step === "update") {
                writes.push(args[0])
              }

              return builder
            },
    },
  )

  return { row, writes, client: { from: () => builder } }
})

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => db.client,
}))

import { createCampaign, updateCampaign } from "@/lib/dialer/campaigns"

const CAMPAIGN_ID = "11111111-1111-4111-8111-111111111111"
const staff = staffContext()
const campaign = { name: "Weekend Camp", campaignDate: "2026-12-31" }

beforeEach(() => {
  db.writes.length = 0
  Object.assign(db.row, {
    id: CAMPAIGN_ID,
    created_by: staff.userId,
    owner_preacher_id: staff.userId,
  })
})

describe("createCampaign's WhatsApp message", () => {
  it.each([
    ["  Hare Krishna {name}!\n\nThis is {caller}. ", "Hare Krishna {name}!\n\nThis is {caller}."],
    ["   ", null],
    [null, null],
    [undefined, null],
  ])("stores %j as %j", async (whatsAppMessage, stored) => {
    await createCampaign(staff, { ...campaign, whatsAppMessage })

    expect(db.writes).toEqual([expect.objectContaining({ whatsapp_message: stored })])
  })

  it.each([
    ["a name FOLK cannot fill in", "Hi {name}, see you on {date}"],
    ["more than 1,000 characters", "a".repeat(1001)],
    ["something that is not text", 42],
  ])("refuses %s and creates nothing", async (_reason, whatsAppMessage) => {
    await expect(
      createCampaign(staff, { ...campaign, whatsAppMessage: whatsAppMessage as string }),
    ).rejects.toMatchObject({ status: 400, code: "invalid_whatsapp_message" })

    expect(db.writes).toEqual([])
  })
})

describe("updateCampaign's WhatsApp message", () => {
  it("is saved on its own, without writing the name or end date back", async () => {
    await updateCampaign(staff, CAMPAIGN_ID, { whatsAppMessage: "Hi {name}" })

    expect(db.writes).toEqual([{ whatsapp_message: "Hi {name}" }])
  })

  it("is taken off the campaign when it is saved blank", async () => {
    await updateCampaign(staff, CAMPAIGN_ID, { whatsAppMessage: "" })

    expect(db.writes).toEqual([{ whatsapp_message: null }])
  })

  it("stays as it is when the name and end date are saved", async () => {
    await updateCampaign(staff, CAMPAIGN_ID, { ...campaign, description: null })

    expect(db.writes).toEqual([
      { name: "Weekend Camp", description: null, campaign_date: "2026-12-31" },
    ])
  })

  it.each([
    ["nothing", {}],
    ["a message and only half of the rest", { whatsAppMessage: "Hi", name: "Weekend Camp" }],
  ])("does not let a save through with %s", async (_reason, input) => {
    await expect(updateCampaign(staff, CAMPAIGN_ID, input)).rejects.toMatchObject({ status: 400 })

    expect(db.writes).toEqual([])
  })
})
