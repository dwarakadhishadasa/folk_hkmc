import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { StaffContext } from "@/lib/authz"
import { staffContext } from "@/tests/support/staff"

interface SessionRow {
  id: string
  program_id: string
  created_by: string
  attendance_opens_at: string
  attendance_closes_at: string
  duration_minutes: number
}

/**
 * The sessions table held in memory. A read returns the caller's own sessions
 * with the status their window gives at that moment, as `sessions_overview`
 * does. A write really applies its filters, so one that forgot the session's id
 * would close every session here too.
 */
const db = vi.hoisted(() => {
  const state = { sessions: [] as SessionRow[], writeError: null as { message: string } | null }

  function status(session: SessionRow): string {
    if (Date.now() >= Date.parse(session.attendance_closes_at)) {
      return "Completed"
    }

    return Date.now() >= Date.parse(session.attendance_opens_at) ? "Live now" : "Upcoming"
  }

  const client = {
    rpc: async (_name: string, scope: { p_program_id: string; p_user_id: string }) => ({
      data: state.sessions
        .filter((row) => row.program_id === scope.p_program_id && row.created_by === scope.p_user_id)
        .map((row) => ({ id: row.id, name: "Sunday Session", status: status(row) })),
      error: null,
    }),
    from: () => ({
      update: (change: Partial<SessionRow>) => {
        let rows = state.sessions
        const query = {
          eq: (column: keyof SessionRow, value: unknown) => {
            rows = rows.filter((row) => row[column] === value)
            return query
          },
          then: (onAnswer: (answer: { error: typeof state.writeError }) => unknown) => {
            if (!state.writeError) {
              rows.forEach((row) => Object.assign(row, change))
            }

            return onAnswer({ error: state.writeError })
          },
        }

        return query
      },
    }),
  }

  return { state, client }
})

const signedIn = vi.hoisted(() => ({ staff: undefined as StaffContext | undefined }))

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => db.client,
}))

vi.mock("@/lib/authz", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/authz")>()),
  getStaffContext: async () => signedIn.staff,
}))

import { handleEndSession } from "@/lib/sessions/end"

const NOW = "2026-12-24T10:30:00.000Z"
const MINE = "11111111-1111-4111-8111-111111111111"
const ANOTHER = "22222222-2222-4222-8222-222222222222"

const staff = staffContext()

function minutesFromNow(minutes: number): string {
  return new Date(Date.parse(NOW) + minutes * 60_000).toISOString()
}

/** A one-hour session that opened, or will open, this many minutes from now. */
function addSession(opensIn: number, overrides: Partial<SessionRow> = {}): SessionRow {
  const session: SessionRow = {
    id: MINE,
    program_id: staff.programId,
    created_by: staff.userId,
    attendance_opens_at: minutesFromNow(opensIn),
    attendance_closes_at: minutesFromNow(opensIn + 60),
    duration_minutes: 60,
    ...overrides,
  }

  db.state.sessions.push(session)
  return session
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(NOW), toFake: ["Date"] })
  db.state.sessions = []
  db.state.writeError = null
  signedIn.staff = staff
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("handleEndSession", () => {
  it("closes a live session's attendance now and keeps its planned length", async () => {
    const session = addSession(-10)
    const other = addSession(-10, { id: ANOTHER })

    const response = await handleEndSession(MINE)

    expect(response.status).toBe(204)
    expect(session.attendance_closes_at).toBe(NOW)
    expect(session.duration_minutes).toBe(60)
    expect(other.attendance_closes_at).toBe(minutesFromNow(50))
  })

  it("leaves a session that is already over as it is", async () => {
    const session = addSession(-90)

    const response = await handleEndSession(MINE)

    expect(response.status).toBe(204)
    expect(session.attendance_closes_at).toBe(minutesFromNow(-30))
  })

  it("refuses a session that has not started", async () => {
    const session = addSession(30)

    const response = await handleEndSession(MINE)

    expect(response.status).toBe(409)
    expect(session.attendance_closes_at).toBe(minutesFromNow(90))
  })

  it("does not find another person's or another programme's session", async () => {
    const theirs = addSession(-10, { created_by: ANOTHER })
    const elsewhere = addSession(-10, { id: ANOTHER, program_id: "gita-life" })

    expect((await handleEndSession(MINE)).status).toBe(404)
    expect((await handleEndSession(ANOTHER)).status).toBe(404)
    expect((await handleEndSession("not-a-session")).status).toBe(404)
    expect(theirs.attendance_closes_at).toBe(minutesFromNow(50))
    expect(elsewhere.attendance_closes_at).toBe(minutesFromNow(50))
  })

  it("refuses a Volunteer", async () => {
    const session = addSession(-10)
    signedIn.staff = staffContext({ role: "Volunteer" })

    const response = await handleEndSession(MINE)

    expect(response.status).toBe(403)
    expect(session.attendance_closes_at).toBe(minutesFromNow(50))
  })

  it("answers a failed save in plain words, without the database's own message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    addSession(-10)
    db.state.writeError = { message: "canceling statement due to statement timeout" }

    const response = await handleEndSession(MINE)

    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({ error: "The session could not be ended." })
  })
})
