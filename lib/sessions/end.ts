import "server-only"

import { AuthzError, authzErrorResponse, getStaffContext, requireRole, type StaffContext } from "@/lib/authz"
import { isSessionId, listSessionsOverview } from "@/lib/sessions/data"
import { sessionsScope } from "@/lib/sessions/scope"
import { OPERATIONAL_ROLES } from "@/lib/staff-roles"
import { createSupabaseAdminClient } from "@/lib/supabase/admin"

/**
 * Ends a live session before its duration is up.
 *
 * No status is written, because none is stored: moving the close to now is what
 * makes the session `Completed` everywhere and refuses the next check-in.
 * `duration_minutes` keeps the length the session was started with.
 *
 * Whoever can open a session's live dashboard can end it; both read the same
 * scope. A session that is already over is left as it is, so two people ending
 * it at once, or one just as its time runs out, is not an error.
 */
async function endSession(staff: StaffContext, sessionId: string): Promise<void> {
  const rows = isSessionId(sessionId) ? await listSessionsOverview(await sessionsScope(staff)) : []
  const session = rows.find((row) => row.id === sessionId)

  if (!session) {
    throw new AuthzError(404, "session_not_found", "Session not found.")
  }

  if (session.status === "Completed") {
    return
  }

  if (session.status === "Upcoming") {
    throw new AuthzError(409, "session_not_started", "This session has not started yet.")
  }

  const { error } = await createSupabaseAdminClient()
    .from("sessions")
    .update({ attendance_closes_at: new Date().toISOString() })
    .eq("program_id", staff.programId)
    .eq("id", session.id)

  if (error) {
    console.error("[sessions] ending a session failed", error)
    throw new AuthzError(500, "session_end_failed", "The session could not be ended.")
  }
}

/** `POST /api/sessions/[sessionId]/end`, the same route in both apps. */
export async function handleEndSession(sessionId: string): Promise<Response> {
  try {
    const staff = await getStaffContext()
    requireRole(staff, OPERATIONAL_ROLES)

    await endSession(staff, sessionId)
    return new Response(null, { status: 204 })
  } catch (error) {
    return authzErrorResponse(error)
  }
}
