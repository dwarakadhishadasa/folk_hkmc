import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { StaffContext } from "@/lib/authz"

/**
 * The record gateway against a database that takes 100 ms to answer anything.
 *
 * Every wait is a round trip, and opening a record was slow because eleven of
 * them ran in a row. The clock is faked, so "how long did it take" is exactly
 * "how many trips had to wait for one another".
 */
const db = vi.hoisted(() => {
  const TRIP_MS = 100
  const calls: string[] = []
  const answers: Record<string, { data: unknown; error: unknown }> = {}

  function trip(target: string): Promise<{ data: unknown; error: unknown }> {
    calls.push(target)

    return new Promise((resolve) => {
      setTimeout(() => resolve(answers[target] ?? { data: null, error: null }), TRIP_MS)
    })
  }

  /** A query builder: every step returns the builder, and awaiting it is the request. */
  function query(target: string): unknown {
    const builder: unknown = new Proxy(
      {},
      {
        get: (_object, step) =>
          step === "then"
            ? (onAnswer: (answer: unknown) => unknown, onError: (cause: unknown) => unknown) =>
                trip(target).then(onAnswer, onError)
            : () => builder,
      },
    )

    return builder
  }

  function client(role: "reader" | "service") {
    return {
      from: (table: string) => query(`${role}:${table}`),
      rpc: (name: string) => query(`${role}:${name}`),
      storage: {
        from: (bucket: string) => ({
          createSignedUrl: () => trip(`${role}:${bucket}`),
          createSignedUrls: () => trip(`${role}:${bucket}`),
        }),
      },
    }
  }

  return { TRIP_MS, calls, answers, client }
})

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => db.client("service"),
}))

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => db.client("reader"),
}))

import { loadContactRecord } from "@/lib/contacts/record"

const CONTACT_ID = "11111111-1111-4111-8111-111111111111"
const PREACHER_ID = "22222222-2222-4222-8222-222222222222"
const COLLECTOR_ID = "33333333-3333-4333-8333-333333333333"
const LOCATION_ID = "44444444-4444-4444-8444-444444444444"

const staff: StaffContext = {
  programId: "folk",
  supabaseUserId: PREACHER_ID,
  email: "preacher@example.test",
  userId: PREACHER_ID,
  name: "Preacher",
  role: "Preacher",
  status: "Active",
  locationIds: [LOCATION_ID],
  patchOwner: {
    userId: PREACHER_ID,
    name: "Preacher",
    role: "Preacher",
    locationIds: [LOCATION_ID],
  },
  hasActiveCallerProfile: false,
  lastSyncedAt: "2026-12-15T00:00:00.000Z",
}

const ok = (data: unknown) => ({ data, error: null })
const failed = { data: null, error: { message: "connection reset" } }

/** One call as the assignment read nests it. */
function callLog(id: string, calledAt: string, more: Record<string, unknown> = {}) {
  return {
    id,
    disposition_status: "CONFIRMED",
    status_group: "CONFIRMED",
    follow_up_notes: null,
    called_at: calledAt,
    ...more,
  }
}

/** Puts these calls, and the WhatsApp message, in the contact's one campaign. */
function answerWithCampaign(calls: Array<ReturnType<typeof callLog>>, messageSentAt: string | null = null): void {
  db.answers["reader:dialer_assignments"] = ok([
    {
      id: "assignment-1",
      status: "COMPLETED",
      campaign_id: "campaign-1",
      whatsapp_sent_at: messageSentAt,
      dialer_campaigns: { name: "Drive", status: "ACTIVE", created_at: null },
      dialer_callers: { display_name: "Caller" },
      dialer_call_logs: calls,
    },
  ])
}

function answerWithOneContact(): void {
  Object.assign(db.answers, {
    "reader:contacts": ok({
      id: CONTACT_ID,
      name: "Asha",
      phone: "9000000001",
      source: "college-fest",
      books_read: ["Book A"],
      location_ids: [LOCATION_ID],
      assigned_preacher_id: PREACHER_ID,
      collected_by_id: COLLECTOR_ID,
      photo_path: "folk/asha.png",
      attachments: [{ kind: "payment_screenshot", path: "folk/asha/receipt.png" }],
    }),
    "reader:contact_attendance_counts": ok([
      { contact_id: CONTACT_ID, total_attendance_count: 7, past_60_day_attendance_count: 2 },
    ]),
    "service:contact_comment_counts": ok([{ contact_id: CONTACT_ID, comment_count: 3 }]),
    "service:locations": ok([{ id: LOCATION_ID, name: "T. Nagar", status: "Active" }]),
    "service:users": ok([
      { id: PREACHER_ID, name: "Preacher" },
      { id: COLLECTOR_ID, name: "Collector" },
    ]),
    "reader:contact_books_read_options": ok(["Book B", "Book A"]),
    "reader:attendance": ok([
      {
        id: "attendance-1",
        session_id: "session-1",
        created_at: "2026-12-01T00:00:00Z",
        sessions: { name: "Sunday", session_date: "2026-12-01", locations: { name: "T. Nagar" } },
      },
    ]),
    "service:contact-photos": ok({ signedUrl: "https://signed.test/photo" }),
    "service:gita-life-payment-screenshots": ok([
      { path: "folk/asha/receipt.png", signedUrl: "https://signed.test/receipt" },
    ]),
  })
  answerWithCampaign([callLog("call-1", "2026-12-20T06:00:00+00:00", { follow_up_notes: "Call again" })])
}

/** Runs the load to its end and says how long it spent waiting on the database. */
async function openRecord(reader: StaffContext = staff) {
  const load = loadContactRecord({ staff: reader, contactId: CONTACT_ID }).then(
    (payload) => ({ payload, error: null, waitedMs: Date.now() }),
    (error: unknown) => ({ payload: null, error, waitedMs: Date.now() }),
  )

  await vi.runAllTimersAsync()
  return load
}

describe("loadContactRecord", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: 0 })
    db.calls.length = 0
    for (const target of Object.keys(db.answers)) {
      delete db.answers[target]
    }
    answerWithOneContact()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("waits for the database twice, however many reads the record needs", async () => {
    const { payload, waitedMs } = await openRecord()

    expect(payload).not.toBeNull()
    expect(db.calls.length).toBeGreaterThan(2)
    expect(waitedMs).toBe(2 * db.TRIP_MS)
  })

  it("delivers the whole record", async () => {
    const { payload } = await openRecord()

    expect(payload).toMatchObject({
      contact: {
        id: CONTACT_ID,
        name: "Asha",
        totalAttendanceCount: 7,
        past60DayAttendanceCount: 2,
        commentCount: 3,
        attachments: [{ kind: "payment_screenshot", url: "https://signed.test/receipt" }],
      },
      locationOptions: [{ id: LOCATION_ID, name: "T. Nagar" }],
      preacherOptions: [],
      staffNames: { [PREACHER_ID]: "Preacher", [COLLECTOR_ID]: "Collector" },
      booksReadOptions: ["Book A", "Book B"],
      history: {
        attendance: [{ sessionName: "Sunday", locationName: "T. Nagar" }],
        campaigns: [{ campaignName: "Drive", callerName: "Caller", events: [{ kind: "call", notes: "Call again" }] }],
        photoUrl: "https://signed.test/photo",
      },
      comments: null,
      capabilities: { canEdit: true, canComment: true },
    })
    expect(payload?.sourceOptions).toContain("college-fest")
  })

  it("brings an Admin the people a contact can be given to, without a third wait", async () => {
    const { payload, waitedMs } = await openRecord({ ...staff, role: "Admin" })

    expect(payload?.preacherOptions).toEqual([
      { id: PREACHER_ID, name: "Preacher" },
      { id: COLLECTOR_ID, name: "Collector" },
    ])
    expect(waitedMs).toBe(2 * db.TRIP_MS)
  })

  it("lists every call in a campaign newest first, with its WhatsApp message in its place", async () => {
    answerWithCampaign(
      [
        callLog("first", "2026-12-18T06:00:00+00:00", { follow_up_notes: "  Ask for Priya  " }),
        callLog("fourth", "2026-12-22T13:10:00+00:00", { disposition_status: "SWITCHED_OFF", status_group: "NOT_REACHABLE" }),
        callLog("second", "2026-12-19T06:00:00+00:00", { follow_up_notes: "   " }),
        callLog("third", "2026-12-21T06:00:00+00:00"),
      ],
      "2026-12-20T06:00:00+00:00",
    )

    const { payload } = await openRecord()
    const events = payload?.history.campaigns[0].events ?? []

    expect(events.map((event) => (event.kind === "call" ? event.id : event.kind))).toEqual([
      "fourth",
      "third",
      "message",
      "second",
      "first",
    ])
    expect(events[0]).toMatchObject({ dispositionStatus: "SWITCHED_OFF", statusGroup: "NOT_REACHABLE", notes: null })
    expect(events[3]).toMatchObject({ notes: null })
    expect(events[4]).toMatchObject({ notes: "Ask for Priya" })
  })

  it("shows survey answers under their call, in the survey's order and in the words the caller saw", async () => {
    const answer = (
      sortOrder: number,
      [title, type]: [string, string],
      given: { answer?: string; answer_values?: string[] },
      options: Array<[string, string]> = [],
    ) => ({
      question_id: `question-${sortOrder}`,
      answer: given.answer ?? null,
      answer_values: given.answer_values ?? null,
      dialer_survey_questions: {
        question_title: title,
        question_type: type,
        sort_order: sortOrder,
        dialer_survey_options: options.map(([value, label]) => ({ value, label })),
      },
    })

    answerWithCampaign([callLog("call-1", "2026-12-20T06:00:00+00:00"), callLog("call-2", "2026-12-19T06:00:00+00:00")])
    db.answers["service:dialer_call_logs"] = ok([
      {
        id: "call-1",
        dialer_survey_responses: [
          answer(3, ["Which day suits you?", "DATE"], { answer: "2026-12-26" }),
          answer(1, ["Coming by bus?", "RADIO"], { answer: "yes" }, [["yes", "Yes, by bus"], ["no", "No"]]),
          answer(2, ["Which days?", "MULTI_SELECT"], { answer_values: ["sat", "removed"] }, [["sat", "Saturday"]]),
          answer(4, ["Anything else?", "TEXT"], { answer: "Vegetarian" }),
          answer(5, ["Skipped", "TEXT"], { answer: "" }),
        ],
      },
      { id: "call-2", dialer_survey_responses: [] },
    ])

    const { payload, waitedMs } = await openRecord()

    expect(payload?.history.campaigns[0].events).toEqual([
      expect.objectContaining({
        id: "call-1",
        answers: [
          { questionId: "question-1", question: "Coming by bus?", answer: "Yes, by bus" },
          { questionId: "question-2", question: "Which days?", answer: "Saturday, removed" },
          { questionId: "question-3", question: "Which day suits you?", answer: "26 Dec 2026" },
          { questionId: "question-4", question: "Anything else?", answer: "Vegetarian" },
        ],
      }),
      expect.objectContaining({ id: "call-2", answers: [] }),
    ])
    expect(waitedMs).toBe(2 * db.TRIP_MS)
  })

  it("asks for survey answers only when the reader was shown a call", async () => {
    answerWithCampaign([])

    const { payload } = await openRecord()

    expect(payload?.history.campaigns).toHaveLength(1)
    // The answers are read without the row rules, so only a call that came through them may be named.
    expect(db.calls).not.toContain("service:dialer_call_logs")
  })

  it("refuses a contact outside the reader's scope, whatever else was read", async () => {
    db.answers["reader:contacts"] = ok(null)
    db.answers["service:contacts"] = ok({ id: CONTACT_ID })
    // The refusal must win over a read that failed beside it.
    db.answers["reader:attendance"] = failed

    const { payload, error } = await openRecord()

    expect(payload).toBeNull()
    expect(error).toMatchObject({ status: 403 })
  })

  it("never asks for the figures or files of a contact it refuses", async () => {
    db.answers["reader:contacts"] = ok(null)
    db.answers["service:contacts"] = ok({ id: CONTACT_ID })

    await openRecord()

    // These answer for any contact, so only a row read in scope may reach them.
    expect(db.calls).not.toContain("reader:contact_attendance_counts")
    expect(db.calls).not.toContain("service:contact_comment_counts")
    expect(db.calls).not.toContain("service:users")
    expect(db.calls).not.toContain("service:contact-photos")
    expect(db.calls).not.toContain("service:gita-life-payment-screenshots")
  })

  it("says a contact is not there when the programme does not have it", async () => {
    db.answers["reader:contacts"] = ok(null)
    db.answers["service:contacts"] = ok(null)

    const { error } = await openRecord()

    expect(error).toMatchObject({ status: 404 })
  })

  it.each([
    ["reader:attendance", "Unable to read attendance."],
    ["reader:dialer_assignments", "Unable to read campaign history."],
    ["service:dialer_call_logs", "Unable to read campaign history."],
  ])("fails the record when %s cannot be read, rather than showing none", async (target, message) => {
    db.answers[target] = failed

    const { payload, error } = await openRecord()

    expect(payload).toBeNull()
    expect(error).toMatchObject({ status: 500, message })
  })

  it("gives up the photo, not the record, when the photo cannot be signed", async () => {
    db.answers["service:contact-photos"] = failed

    const { payload } = await openRecord()

    expect(payload?.history.photoUrl).toBeNull()
    expect(payload?.contact.name).toBe("Asha")
  })
})
