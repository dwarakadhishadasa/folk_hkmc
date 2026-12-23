import { afterEach, describe, expect, it, vi } from "vitest"

import {
  createCampaignRequest,
  isAlreadyRunning,
  precheckAssignmentsRequest,
  startCampaignRequest,
  writeAssignmentsRequest,
} from "./campaign-requests"

function answer(status: number, body: unknown) {
  const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
    body === undefined ? new Response("<html>", { status }) : Response.json(body, { status }),
  )

  vi.stubGlobal("fetch", fetchMock)

  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe("campaign requests", () => {
  it("sends the contacts without a decision until one has been made", async () => {
    const fetchMock = answer(201, { written: 2, skipped: 0, split: [] })
    const input = { contactIds: ["c1", "c2"], callers: [{ userId: "u1", weight: 1 }] }

    await expect(writeAssignmentsRequest("camp", input)).resolves.toEqual({
      ok: true,
      data: { written: 2, skipped: 0, split: [] },
    })

    const [url, init] = fetchMock.mock.calls[0]

    expect(url).toBe("/api/dialer/admin/campaigns/camp/assignments")
    expect(init.method).toBe("POST")
    expect(JSON.parse(String(init.body))).toEqual(input)
  })

  it("hands back a refusal with its code and its words", async () => {
    answer(409, { error: "Choose skip or move.", code: "conflicts_require_decision" })

    await expect(writeAssignmentsRequest("camp", { contactIds: ["c1"], callers: [] })).resolves.toEqual({
      ok: false,
      unreachable: false,
      status: 409,
      code: "conflicts_require_decision",
      error: "Choose skip or move.",
    })
  })

  it("does not take an answer it cannot read for a success", async () => {
    // Cut off on the way: the server did something, and this side cannot know what.
    answer(200, undefined)
    await expect(precheckAssignmentsRequest("camp", ["c1"])).resolves.toEqual({ ok: false, unreachable: true })

    answer(201, { campaign: null })
    await expect(
      createCampaignRequest({ name: "Camp", description: null, campaignDate: "2027-01-15", whatsAppMessage: "" }),
    ).resolves.toEqual({ ok: false, unreachable: true })
  })

  it("keeps a lost connection apart from a refusal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch")
      }),
    )

    await expect(startCampaignRequest("camp")).resolves.toEqual({ ok: false, unreachable: true })
  })

  it("recognises a campaign that is running already, and no other refused start", async () => {
    const start = async (error: string, code = "campaign_status_conflict") => {
      answer(409, { error, code })

      return isAlreadyRunning(await startCampaignRequest("camp"))
    }

    // The service's own sentence, from `transitionCampaign` in lib/dialer/campaigns.ts.
    await expect(start("The campaign is ACTIVE and cannot be started.")).resolves.toBe(true)
    await expect(start("The campaign is COMPLETED and cannot be started.")).resolves.toBe(false)
    await expect(start("The campaign is ACTIVE and cannot be started.", "forbidden")).resolves.toBe(false)

    answer(200, { campaign: { id: "camp" } })
    expect(isAlreadyRunning(await startCampaignRequest("camp"))).toBe(false)
  })
})
