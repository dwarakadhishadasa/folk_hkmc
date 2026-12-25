import { getStaffContext } from "@/lib/authz"
import { loadCallerContactRecord } from "@/lib/dialer/caller-contact"
import { dialerErrorResponse } from "@/lib/dialer/scope"

export const dynamic = "force-dynamic"

interface CallerContactContext {
  params: Promise<{ assignmentId: string }>
}

/**
 * The details of the contact behind one of the caller's own open assignments,
 * to look at. It takes an assignment, never a contact id, so it cannot be used
 * to read anyone the caller was not given.
 */
export async function GET(_request: Request, context: CallerContactContext) {
  try {
    const staff = await getStaffContext()
    const { assignmentId } = await context.params
    return Response.json(await loadCallerContactRecord(staff, assignmentId), {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    return dialerErrorResponse(error)
  }
}
