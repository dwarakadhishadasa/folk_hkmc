import { getStaffContext } from "@/lib/authz"
import { setCallerMessageSent } from "@/lib/dialer/caller"
import { dialerErrorResponse } from "@/lib/dialer/scope"

export const dynamic = "force-dynamic"

interface CallerMessageContext {
  params: Promise<{ assignmentId: string }>
}

async function setMessageSent(context: CallerMessageContext, sent: boolean): Promise<Response> {
  try {
    const staff = await getStaffContext()
    const { assignmentId } = await context.params
    return Response.json(await setCallerMessageSent(staff, assignmentId, sent))
  } catch (error) {
    return dialerErrorResponse(error)
  }
}

/** The caller opened this contact's chat with the campaign's message typed. */
export async function POST(_request: Request, context: CallerMessageContext) {
  return setMessageSent(context, true)
}

/** "Not sent?": the caller came back without sending it. */
export async function DELETE(_request: Request, context: CallerMessageContext) {
  return setMessageSent(context, false)
}
