import { AuthzError, getStaffContext } from "@/lib/authz"
import { callPeopleAgain, undoCallAgain } from "@/lib/dialer/caller"
import { dialerErrorResponse } from "@/lib/dialer/scope"

import { readJsonBody } from "@/apps/folk/app/api/dialer/_lib/request-body"

export const dynamic = "force-dynamic"

async function readRequest(request: Request) {
  const staff = await getStaffContext()
  const { campaignId, assignmentIds } = (await readJsonBody(request)) as { [key: string]: unknown }

  if (typeof campaignId !== "string" || !campaignId) {
    throw new AuthzError(400, "missing_campaign_id", "A campaign id is required.")
  }

  return { staff, campaignId, assignmentIds }
}

/** Puts this caller's own people back in their queue: those listed, or everyone who did not pick up. */
export async function POST(request: Request) {
  try {
    const { staff, campaignId, assignmentIds } = await readRequest(request)

    return Response.json(await callPeopleAgain(staff, campaignId, assignmentIds))
  } catch (error) {
    return dialerErrorResponse(error)
  }
}

/** Takes people who were to be called again back out; every earlier result stays. */
export async function DELETE(request: Request) {
  try {
    const { staff, campaignId, assignmentIds } = await readRequest(request)

    return Response.json(await undoCallAgain(staff, campaignId, assignmentIds))
  } catch (error) {
    return dialerErrorResponse(error)
  }
}
