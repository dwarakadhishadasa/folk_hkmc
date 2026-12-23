/**
 * The browser's calls to the campaign API, and what the server's refusals say.
 *
 * Each call answers with a result instead of throwing, because a refusal is an
 * ordinary outcome the screen has to put into words. `unreachable` is kept apart
 * from a refusal: the answer never came, or was cut off on the way, so nothing is
 * known about what the server did and the screen may not claim that nothing was
 * saved.
 */

import type {
  AssignmentConflictView,
  AssignmentWriteModeView,
  AssignmentWriteResultView,
} from "@/components/campaign/assign-contacts-types"

export interface Refusal {
  error?: string
  code?: string
}

/** The server's named refusal, never a generic failure. */
export function refusalMessage(payload: Refusal | null): string {
  if (!payload) {
    return "The server refused the request."
  }

  if (payload.code && payload.error) {
    return `${payload.code} — ${payload.error}`
  }

  return payload.error ?? payload.code ?? "The server refused the request."
}

export type CampaignRequestResult<T> =
  | { ok: true; data: T }
  | { ok: false; unreachable: true }
  | { ok: false; unreachable: false; status: number; code: string | null; error: string | null }

async function send<T>(
  path: string,
  method: "POST" | "PATCH",
  body: unknown,
  isExpected: (payload: Partial<T>) => boolean,
): Promise<CampaignRequestResult<T>> {
  let response: Response

  try {
    response = await fetch(`/api/dialer/admin/campaigns${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  } catch {
    return { ok: false, unreachable: true }
  }

  const payload = (await response.json().catch(() => null)) as (Partial<T> & Refusal) | null

  if (response.ok) {
    return payload && isExpected(payload) ? { ok: true, data: payload as T } : { ok: false, unreachable: true }
  }

  return {
    ok: false,
    unreachable: false,
    status: response.status,
    code: payload?.code ?? null,
    error: payload?.error ?? null,
  }
}

export interface CampaignDetailsInput {
  name: string
  description: string | null
  /** `YYYY-MM-DD`, the last day callers can call. */
  campaignDate: string
  /** What callers can send from their own WhatsApp, or empty for nothing. */
  whatsAppMessage: string
}

interface CampaignPayload {
  campaign: { id: string }
}

const hasCampaign = (payload: Partial<CampaignPayload>) => typeof payload.campaign?.id === "string"

export function createCampaignRequest(input: CampaignDetailsInput) {
  return send<CampaignPayload>("", "POST", input, hasCampaign)
}

/**
 * The message is a save of its own, and so are the other three together: a
 * screen sends only the half that was changed, so that it does not put back an
 * older copy of the other.
 */
export function updateCampaignRequest(campaignId: string, input: Partial<CampaignDetailsInput>) {
  return send<CampaignPayload>(`/${campaignId}`, "PATCH", input, hasCampaign)
}

export function startCampaignRequest(campaignId: string) {
  return send<CampaignPayload>(`/${campaignId}/transition`, "POST", { action: "start" }, hasCampaign)
}

/**
 * Whether a refused start means the campaign is running already: an earlier try
 * reached the server and only its answer was lost.
 */
export function isAlreadyRunning(result: CampaignRequestResult<unknown>): boolean {
  return (
    !result.ok &&
    !result.unreachable &&
    result.code === "campaign_status_conflict" &&
    /\bis ACTIVE\b/.test(result.error ?? "")
  )
}

/** Which of these contacts someone in this campaign is already calling. */
export function precheckAssignmentsRequest(campaignId: string, contactIds: readonly string[]) {
  return send<{ conflicts: AssignmentConflictView[] }>(
    `/${campaignId}/assignments/precheck`,
    "POST",
    { contactIds },
    (payload) => Array.isArray(payload.conflicts),
  )
}

/** What the server answers when some of the contacts already have a caller and nobody has decided about them. */
export const CONFLICTS_NEED_A_DECISION = "conflicts_require_decision"

/**
 * Shares the contacts out.
 *
 * Leaving `mode` out is the safe first try: if any of the contacts has a caller
 * already, the server writes nothing and answers `CONFLICTS_NEED_A_DECISION`.
 */
export function writeAssignmentsRequest(
  campaignId: string,
  input: {
    contactIds: readonly string[]
    callers: readonly { userId: string; weight: number }[]
    mode?: AssignmentWriteModeView
  },
) {
  return send<AssignmentWriteResultView>(
    `/${campaignId}/assignments`,
    "POST",
    input,
    (payload) => typeof payload.written === "number",
  )
}
