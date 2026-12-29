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

  /** Another table's rows come nested in a row only when the read asks for that table. */
  function asked(value: unknown, columns: string): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => asked(item, columns))
    }

    return typeof value === "object" && value !== null
      ? Object.fromEntries(
          Object.entries(value)
            .filter(([key]) => !key.startsWith("dialer_") || columns.includes(`${key}(`))
            .map(([key, nested]) => [key, asked(nested, columns)]),
        )
      : value
  }

  function query(table: string): unknown {
    const steps: Step[] = []
    const answer = () => {
      const rows = (tables[table] ?? []).filter((row) => steps.every((step) => matches(row, step)))
      const change = steps.find((step) => step.name === "update")?.args[0]

      rows.forEach((row) => Object.assign(row, change))

      const columns = String(steps.find((step) => step.name === "select")?.args[0])
      const data = rows.map((row) => asked(row, columns))

      return {
        data: steps.some((step) => step.name === "maybeSingle") ? (data[0] ?? null) : data,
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

  const storage = {
    from: () => ({
      createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://signed.test/${path}` }, error: null }),
    }),
  }

  return { tables, client: { from: query, rpc: query, storage } }
})

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => db.client,
}))

// A volunteer's own access reaches no contacts, so nothing here may depend on it.
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    throw new Error("read with the caller's own access")
  },
}))

import {
  callPeopleAgain,
  countCallerPendingCalls,
  listCallerQueue,
  setCallerMessageSent,
  undoCallAgain,
} from "@/lib/dialer/caller"
import { loadCallerContactRecord } from "@/lib/dialer/caller-contact"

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
        dialer_call_logs: [],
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
        dialer_call_logs: [],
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

describe("calling people again", () => {
  const CAMPAIGN = "33333333-3333-4333-8333-333333333333"
  const id = (n: number) => `44444444-4444-4444-8444-44444444444${n}`

  /** Makes the caller's list from each person's calls: a group, a status and a day in December. */
  function assign(people: Array<{ status: string; calls?: string[][]; phone?: string; callerId?: string }>) {
    db.tables.dialer_campaigns[0].id = CAMPAIGN
    db.tables.contacts = people.map(({ phone = "9876543210" }, n) => ({ ...program, id: `c${n}`, name: `Person ${n}`, phone }))
    db.tables.dialer_assignments = people.map(({ status, callerId = "caller" }, n) => ({
      ...program,
      id: id(n),
      campaign_id: CAMPAIGN,
      contact_id: `c${n}`,
      caller_id: callerId,
      status,
      sort_order: n,
      assigned_at: "2026-12-18T04:00:00+00:00",
      whatsapp_sent_at: null,
    }))
    db.tables.dialer_call_logs = people.flatMap(({ calls = [] }, n) =>
      calls.map(([group, status, day], attempt) => ({
        ...program,
        id: `log-${n}-${attempt}`,
        assignment_id: id(n),
        caller_id: "caller",
        dial_phone: "9876543210",
        attempt: attempt + 1,
        disposition_status: status,
        status_group: group,
        follow_up_notes: null,
        called_at: `2026-12-${day}T06:00:00+00:00`,
      })),
    )
  }

  const confirmed = ["CONFIRMED", "CONFIRMED", "20"]
  const missed = (day: string) => ["NOT_REACHABLE", "SWITCHED_OFF", day]
  const statuses = () => db.tables.dialer_assignments.map((row) => row.status)

  it("puts back only the people chosen, and changes nothing but their place", async () => {
    assign([
      { status: "COMPLETED", calls: [confirmed] },
      { status: "COMPLETED", calls: [confirmed] },
      { status: "PENDING" },
    ])
    const logs = structuredClone(db.tables.dialer_call_logs)

    const result = await callPeopleAgain(staff, CAMPAIGN, [id(1)])

    expect(result.assignmentIds).toEqual([id(1)])
    expect(statuses()).toEqual(["COMPLETED", "PENDING", "PENDING"])
    expect(db.tables.dialer_call_logs).toEqual(logs)
    // Called again first, with the next attempt, then the person nobody has called.
    expect(result.queue.entries.map((entry) => [entry.assignmentId, entry.attempt])).toEqual([
      [id(1), 2],
      [id(2), 1],
    ])
    expect(result.queue.roster[1]).toMatchObject({ actionable: true, answer: { dispositionStatus: "CONFIRMED" } })
  })

  it("refuses who must not be called, whatever the phone asks for", async () => {
    assign([
      { status: "COMPLETED", calls: [["NOT_INTERESTED", "NOT_INTERESTED", "20"]] },
      { status: "COMPLETED", calls: [["WRONG_NUMBER", "WRONG_NUMBER", "20"]] },
      { status: "COMPLETED", calls: [["WRONG_NUMBER", "WRONG_NUMBER", "20"]], phone: "9000000000" },
      { status: "COMPLETED", calls: [missed("19"), missed("20"), missed("21")] },
      { status: "COMPLETED", calls: [missed("18"), missed("19"), missed("20"), ["CONFIRMED", "CONFIRMED", "21"]] },
      { status: "COMPLETED", calls: [confirmed], callerId: "other-caller" },
    ])

    const result = await callPeopleAgain(staff, CAMPAIGN, [0, 1, 2, 3, 4, 5].map(id))

    expect(result.assignmentIds).toEqual([id(2), id(4)])
  })

  it("without a list, takes everyone who did not pick up last time", async () => {
    assign([
      { status: "COMPLETED", calls: [confirmed] },
      { status: "COMPLETED", calls: [missed("20")] },
      { status: "COMPLETED", calls: [confirmed, missed("21")] },
    ])

    expect((await callPeopleAgain(staff, CAMPAIGN)).assignmentIds).toEqual([id(1), id(2)])
  })

  it("takes people back out as they were, but not someone who still needs a first call", async () => {
    assign([{ status: "PENDING", calls: [confirmed] }, { status: "PENDING" }])

    expect((await undoCallAgain(staff, CAMPAIGN, [id(0), id(1)])).assignmentIds).toEqual([id(0)])
    expect(statuses()).toEqual(["COMPLETED", "PENDING"])
  })

  it("changes nothing in a campaign that is over, or for a list that is not ids", async () => {
    assign([{ status: "COMPLETED", calls: [confirmed] }])
    await expect(callPeopleAgain(staff, CAMPAIGN, "everyone")).rejects.toMatchObject({ status: 400 })

    db.tables.dialer_campaigns[0].status = "COMPLETED"
    await expect(callPeopleAgain(staff, CAMPAIGN, [id(0)])).rejects.toMatchObject({ code: "campaign_not_active" })
    await expect(undoCallAgain(staff, CAMPAIGN, [id(0)])).rejects.toMatchObject({ code: "campaign_not_active" })
    expect(statuses()).toEqual(["COMPLETED"])
  })

  it("stops offering someone who said no after being assigned, and counts the same in the menu", async () => {
    assign([{ status: "PENDING" }, { status: "PENDING" }])
    db.tables.dialer_assignments.push({
      ...program,
      id: EARLIER_ASSIGNMENT,
      campaign_id: "earlier",
      contact_id: "c0",
      caller_id: "other-caller",
      status: "COMPLETED",
      sort_order: 0,
      assigned_at: "2026-12-10T04:00:00+00:00",
      whatsapp_sent_at: null,
    })
    db.tables.dialer_campaigns.push({ ...program, id: "earlier", name: "Gita Class", status: "ACTIVE" })
    const refusal = { ...call("no", "2026-12-20T06:00:00+00:00"), disposition_status: "NOT_INTERESTED", status_group: "NOT_INTERESTED" }
    db.tables.dialer_call_logs = [refusal]

    const queue = await listCallerQueue(staff)
    expect(queue.entries.map((entry) => entry.assignmentId)).toEqual([id(1)])
    expect(queue.roster[0]).toMatchObject({ actionable: false, refusedIn: { campaignName: "Gita Class" } })
    await expect(countCallerPendingCalls(staff)).resolves.toBe(1)

    // Said before an admin assigned them: that choice was made knowing it.
    refusal.called_at = "2026-12-16T06:00:00+00:00"
    await expect(countCallerPendingCalls(staff)).resolves.toBe(2)
  })

  it("lets the message be sent again, keeps the last answer in view, and fills in the survey", async () => {
    assign([{ status: "PENDING", calls: [confirmed, missed("21"), missed("22")] }])
    db.tables.dialer_assignments[0].whatsapp_sent_at = "2026-12-20T06:30:00+00:00"
    db.tables.dialer_survey_responses = [
      { ...program, id: "r1", call_log_id: "log-0-0", question_id: "travel", answer: "Bus", answer_values: null },
    ]

    const { entries, roster } = await listCallerQueue(staff)

    expect(roster[0].messageSentAt).toBeNull()
    expect(entries[0].history.map((item) => (item.kind === "call" ? item.callLogId : "message"))).toEqual([
      "log-0-2",
      "log-0-1",
      "log-0-0",
    ])
    expect(entries[0].previousAnswers).toEqual({
      answeredAt: "2026-12-20T06:00:00+00:00",
      responses: [{ questionId: "travel", answer: "Bus", answerValues: null }],
    })
  })

  it("keeps a finished campaign in the list, so its people can be called again", async () => {
    assign([{ status: "COMPLETED", calls: [confirmed] }])

    const queue = await listCallerQueue(staff)

    expect(queue.entries).toEqual([])
    expect(queue.campaigns.map((campaign) => campaign.id)).toEqual([CAMPAIGN])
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

describe("loadCallerContactRecord", () => {
  beforeEach(() => {
    Object.assign(db.tables.contacts[0], {
      college: "Anna University",
      notes: "Prefers evenings",
      location_ids: ["adyar"],
      collected_by_id: "collector",
      photo_path: "folk/priya.png",
      attachments: [{ kind: "payment_screenshot", path: "folk/priya/receipt.png" }],
    })
    Object.assign(db.tables, {
      locations: [
        { ...program, id: "adyar", name: "Adyar", status: "Active" },
        { ...program, id: "guindy", name: "Guindy", status: "Active" },
      ],
      users: [
        { ...program, id: "collector", name: "Meena" },
        { ...program, id: "someone-else", name: "Ravi" },
      ],
      contact_attendance_counts: [
        { contact_id: "priya", total_attendance_count: 7, past_60_day_attendance_count: 2 },
      ],
      contact_comment_counts: [{ contact_id: "priya", comment_count: 3 }],
      attendance: [],
    })
  })

  it("gives a volunteer the details of the person they are calling, to look at", async () => {
    const record = await loadCallerContactRecord({ ...staff, role: "Volunteer" }, NOW_ASSIGNMENT)

    expect(record).toMatchObject({
      contact: { id: "priya", name: "S. Priya", college: "Anna University", totalAttendanceCount: 7 },
      history: { photoUrl: "https://signed.test/folk/priya.png" },
      capabilities: { canEdit: false, canComment: false },
    })
  })

  it("lists other callers' calls and notes, but not what the person answered in their surveys", async () => {
    const earlierCall = {
      ...call("earlier-call", "2026-12-15T09:10:00+00:00"),
      follow_up_notes: "After her exams",
      dialer_survey_responses: [
        {
          question_id: "question",
          answer: "Yes",
          answer_values: null,
          dialer_survey_questions: {
            question_title: "Coming by bus?",
            question_type: "TEXT",
            sort_order: 0,
            dialer_survey_options: [],
          },
        },
      ],
    }
    // Contact details reads the answers from the calls, not from the assignment.
    db.tables.dialer_assignments[1].dialer_call_logs = [earlierCall]
    db.tables.dialer_call_logs = [earlierCall]

    const { history } = await loadCallerContactRecord(staff, NOW_ASSIGNMENT)

    expect(history.campaigns[1].events).toEqual([
      { kind: "message", id: EARLIER_ASSIGNMENT, at: "2026-12-15T09:30:00+00:00" },
      expect.objectContaining({ kind: "call", id: "earlier-call", notes: "After her exams", answers: [] }),
    ])
  })

  it("leaves out comments, payment files, and names that are not this contact's", async () => {
    const record = await loadCallerContactRecord(staff, NOW_ASSIGNMENT)

    expect(record.comments).toBeNull()
    expect(record.contact).toMatchObject({ attachments: [], commentCount: 0 })
    expect(record.locations.map((location) => location.name)).toEqual(["Adyar"])
    expect(record.staffNames).toEqual({ collector: "Meena" })
    expect(JSON.stringify(record)).not.toContain("receipt")
  })

  it("answers another caller's contact as if it did not exist", async () => {
    db.tables.dialer_assignments[1].status = "PENDING"

    await expect(loadCallerContactRecord(staff, EARLIER_ASSIGNMENT)).rejects.toMatchObject({ status: 404 })
  })

  it.each(["COMPLETED", "SKIPPED"])("stops once the call is %s", async (status) => {
    db.tables.dialer_assignments[0].status = status

    await expect(loadCallerContactRecord(staff, NOW_ASSIGNMENT)).rejects.toMatchObject({ status: 404 })
  })

  it.each(["DRAFT", "COMPLETED", "CANCELLED"])("stops while the campaign is %s", async (status) => {
    db.tables.dialer_campaigns[0].status = status

    await expect(loadCallerContactRecord(staff, NOW_ASSIGNMENT)).rejects.toMatchObject({ status: 404 })
  })
})
