import { beforeEach, describe, expect, it, vi } from "vitest"

import { staffContext } from "@/tests/support/staff"

/**
 * Tables held in memory, with the few query steps the caller reads use. The
 * filters are really applied, so a read that forgot the caller's own id would
 * return another caller's rows here too.
 */
const db = vi.hoisted(() => {
  type Row = Record<string, unknown>
  type Step = { name: string; args: unknown[] }

  const tables: Record<string, Row[]> = {}

  function matches(row: Row, { name, args }: Step): boolean {
    if (name === "eq" || name === "is") {
      return row[args[0] as string] === args[1]
    }

    return name === "in" ? (args[1] as unknown[]).includes(row[args[0] as string]) : true
  }

  function query(table: string): unknown {
    const steps: Step[] = []
    const answer = () => {
      const rows = (tables[table] ?? []).filter((row) => steps.every((step) => matches(row, step)))
      const change = steps.find((step) => step.name === "update")?.args[0]

      rows.forEach((row) => Object.assign(row, change))

      return {
        data: steps.some((step) => step.name === "maybeSingle") ? (rows[0] ?? null) : rows,
        error: null,
      }
    }

    const builder: unknown = new Proxy(
      {},
      {
        get: (_target, name) =>
          name === "then"
            ? (onAnswer: (value: unknown) => unknown) => onAnswer(answer())
            : (...args: unknown[]) => {
                steps.push({ name: String(name), args })
                return builder
              },
      },
    )

    return builder
  }

  return { tables, client: { from: query, rpc: query } }
})

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => db.client,
}))

import { listCallerQueue, setCallerMessageSent } from "@/lib/dialer/caller"

const staff = staffContext()
const program = { program_id: staff.programId }

const NOW_ASSIGNMENT = "11111111-1111-4111-8111-111111111111"
const EARLIER_ASSIGNMENT = "22222222-2222-4222-8222-222222222222"

function call(id: string, calledAt: string) {
  return {
    ...program,
    id,
    assignment_id: EARLIER_ASSIGNMENT,
    caller_id: "other-caller",
    attempt: 1,
    disposition_status: "SWITCHED_OFF",
    status_group: "NOT_REACHABLE",
    follow_up_notes: null,
    called_at: calledAt,
  }
}

/** Priya is in this caller's live campaign, and was in another caller's before it. */
beforeEach(() => {
  Object.assign(db.tables, {
    dialer_callers: [
      { ...program, id: "caller", user_id: staff.userId, display_name: "Karthik R", is_active: true },
    ],
    dialer_campaigns: [
      {
        ...program,
        id: "now",
        name: "Weekend Camp",
        campaign_date: "2026-12-31",
        status: "ACTIVE",
        gap_duration: 20,
        max_attempts: 3,
        whatsapp_message: "Hare Krishna {name}",
      },
    ],
    contacts: [{ ...program, id: "priya", name: "S. Priya", phone: "9876543210" }],
    dialer_assignments: [
      {
        ...program,
        id: NOW_ASSIGNMENT,
        campaign_id: "now",
        contact_id: "priya",
        caller_id: "caller",
        status: "PENDING",
        sort_order: 0,
        whatsapp_sent_at: "2026-12-23T06:34:00+00:00",
      },
      {
        ...program,
        id: EARLIER_ASSIGNMENT,
        campaign_id: "earlier",
        contact_id: "priya",
        caller_id: "other-caller",
        status: "COMPLETED",
        sort_order: 0,
        whatsapp_sent_at: "2026-12-15T09:30:00+00:00",
      },
    ],
    dialer_call_logs: [],
  })
})

describe("listCallerQueue", () => {
  it("carries the campaign's message as written, and when it was marked as sent", async () => {
    const queue = await listCallerQueue(staff)

    expect(queue.campaigns).toEqual([
      expect.objectContaining({ id: "now", whatsAppMessage: "Hare Krishna {name}" }),
    ])
    expect(queue.roster).toEqual([
      expect.objectContaining({
        assignmentId: NOW_ASSIGNMENT,
        messageSentAt: "2026-12-23T06:34:00+00:00",
      }),
    ])
  })

  it("lists another campaign's message among the calls, but not this one's own", async () => {
    db.tables.dialer_call_logs = [
      call("before", "2026-12-15T09:10:00+00:00"),
      call("after", "2026-12-16T09:10:00+00:00"),
    ]

    const [entry] = (await listCallerQueue(staff)).entries

    expect(entry.history).toEqual([
      expect.objectContaining({ kind: "call", callLogId: "after" }),
      { kind: "message", assignmentId: EARLIER_ASSIGNMENT, sentAt: "2026-12-15T09:30:00+00:00" },
      expect.objectContaining({ kind: "call", callLogId: "before" }),
    ])
  })

  it("still shows only the latest three", async () => {
    db.tables.dialer_call_logs = ["16", "17", "18"].map((day) =>
      call(`call-${day}`, `2026-12-${day}T09:10:00+00:00`),
    )

    const [entry] = (await listCallerQueue(staff)).entries

    expect(entry.history.map((item) => (item.kind === "call" ? item.callLogId : "message"))).toEqual([
      "call-18",
      "call-17",
      "call-16",
    ])
  })
})

describe("setCallerMessageSent", () => {
  it("stores when it was sent and nothing else, even after the outcome is saved", async () => {
    const [row, other] = db.tables.dialer_assignments
    Object.assign(row, { status: "COMPLETED", whatsapp_sent_at: null })
    const before = { ...row }
    const otherBefore = { ...other }

    const result = await setCallerMessageSent(staff, NOW_ASSIGNMENT, true)

    expect(Math.abs(Date.now() - Date.parse(String(result.messageSentAt)))).toBeLessThan(5_000)
    expect(row).toEqual({ ...before, whatsapp_sent_at: result.messageSentAt })
    expect(other).toEqual(otherBefore)
  })

  it("takes the mark back", async () => {
    await expect(setCallerMessageSent(staff, NOW_ASSIGNMENT, false)).resolves.toEqual({
      assignmentId: NOW_ASSIGNMENT,
      messageSentAt: null,
    })
  })

  it("answers another caller's contact as if it did not exist, and changes nothing", async () => {
    const before = structuredClone(db.tables.dialer_assignments)

    await expect(setCallerMessageSent(staff, EARLIER_ASSIGNMENT, false)).rejects.toMatchObject({
      status: 404,
    })
    expect(db.tables.dialer_assignments).toEqual(before)
  })
})
