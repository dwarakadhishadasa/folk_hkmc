import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The tables a registration touches, held in memory.
 *
 * Filters, order and limits are really applied, so a search that forgot the
 * program, the role or the status would find the wrong person here too. An id that
 * is no UUID is refused in a filter, as Postgres refuses it.
 */
const db = vi.hoisted(() => {
  type Row = Record<string, unknown>
  type Answer = { data: Row[] | null; error: { message: string } | null }

  const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
  const state = { tables: {} as Record<string, Row[]>, unreadable: "" }

  function query(table: string) {
    const filters: Array<(row: Row) => boolean> = []
    let ids: unknown[] = []
    let order: ((left: Row, right: Row) => number) | undefined
    let limit = Number.POSITIVE_INFINITY
    let added: Row | undefined

    function run(): Answer {
      if (state.unreadable === table) {
        return { data: null, error: { message: "connection reset" } }
      }
      if (ids.some((id) => !UUID.test(String(id)))) {
        return { data: null, error: { message: "invalid input syntax for type uuid" } }
      }
      if (added) {
        const row = { id: `${table}-${state.tables[table].length + 1}`, ...added }
        state.tables[table].push(row)
        return { data: [row], error: null }
      }

      const rows = state.tables[table].filter((row) => filters.every((matches) => matches(row)))
      return { data: rows.sort(order).slice(0, limit), error: null }
    }

    async function first() {
      const { data, error } = run()
      return { data: data?.[0] ?? null, error }
    }

    const builder = {
      select: () => builder,
      eq: (column: string, value: unknown) => {
        if (column === "id") ids = [...ids, value]
        filters.push((row) => row[column] === value)
        return builder
      },
      contains: (column: string, values: unknown[]) => {
        ids = [...ids, ...values]
        filters.push((row) => values.every((value) => (row[column] as unknown[]).includes(value)))
        return builder
      },
      order: (column: string, { ascending }: { ascending: boolean }) => {
        order = (left, right) =>
          String(left[column]).localeCompare(String(right[column])) * (ascending ? 1 : -1)
        return builder
      },
      limit: (count: number) => {
        limit = count
        return builder
      },
      insert: (row: Row) => {
        added = row
        return builder
      },
      maybeSingle: first,
      single: first,
      then: (onAnswer: (answer: Answer) => unknown) => onAnswer(run()),
    }

    return builder
  }

  return { state, client: { from: query } }
})

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => db.client,
}))

// Neither works outside a running app.
vi.mock("next/cache", () => ({
  revalidateTag: () => undefined,
  unstable_cache: (read: unknown) => read,
}))

import { POST as registerInFolk } from "@/apps/folk/app/api/registration/route"
import { POST as registerInGitaLife } from "@/apps/gita-life/app/api/registration/route"
import { loadRegistrationCenters } from "@/lib/public-registration"

const TEMPLE = "00000000-0000-4000-8000-00000000000a"
const SALEM = "00000000-0000-4000-8000-00000000000b"
/** Open, and nobody's. */
const AVADI = "00000000-0000-4000-8000-00000000000c"
const CLOSED = "00000000-0000-4000-8000-00000000000d"
const SESSION = "00000000-0000-4000-8000-0000000000aa"

const PHONE = "9876543210"

const APPS = [
  { program: "folk", otherProgram: "gita-life", register: registerInFolk },
  { program: "gita-life", otherProgram: "folk", register: registerInGitaLife },
] as const

function minutesFromNow(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString()
}

describe.each(APPS)("registering in $program", ({ program, otherProgram, register }) => {
  function person(id: string, role: string, joined: string, locationIds: string[] = [], programId: string = program) {
    return {
      id,
      auth_user_id: id,
      program_id: programId,
      email: `${id}@example.test`,
      name: id,
      role,
      status: "Active",
      location_ids: locationIds,
      created_at: joined,
    }
  }

  function location(id: string, name: string, status = "Active") {
    return { id, program_id: program, name, status }
  }

  beforeEach(() => {
    vi.stubEnv("PROGRAM_ID", program)
    db.state.unreadable = ""
    db.state.tables = {
      users: [
        // By name the newer Admin comes first, by date the volunteer does, and the other
        // program's people come first by both.
        person("a-new-admin", "Admin", "2026-11-01"),
        person("first-admin", "Admin", "2026-10-01"),
        person("early-volunteer", "Volunteer", "2026-09-01"),
        person("temple-preacher", "Preacher", "2026-10-02", [TEMPLE]),
        person("salem-preacher", "Preacher", "2026-10-03", [SALEM]),
        person("a-foreign-admin", "Admin", "2026-01-01", [], otherProgram),
        person("a-foreign-preacher", "Preacher", "2026-01-01", [SALEM, AVADI], otherProgram),
      ],
      locations: [
        location(TEMPLE, "Temple"),
        location(SALEM, "Salem"),
        location(AVADI, "Avadi"),
        location(CLOSED, "Closed", "Inactive"),
        { ...location("00000000-0000-4000-8000-0000000000ff", "Elsewhere"), program_id: otherProgram },
      ],
      sessions: [
        {
          id: SESSION,
          program_id: program,
          name: "Sunday Session",
          preacher_id: "salem-preacher",
          location_id: SALEM,
          public_attendance_enabled: true,
          attendance_opens_at: minutesFromNow(-10),
          attendance_closes_at: minutesFromNow(50),
        },
      ],
      contacts: [],
      attendance: [],
    }
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  function leave(...names: string[]): void {
    for (const user of db.state.tables.users) {
      if (names.includes(String(user.id))) user.status = "Inactive"
    }
  }

  async function send(answers: Record<string, unknown>) {
    const response = await register(
      new Request("https://app.test/api/registration", {
        method: "POST",
        body: JSON.stringify({ name: "Meera", mobile: PHONE, address: "12 Car Street", ...answers }),
      }),
    )

    return { status: response.status, body: await response.json(), contact: db.state.tables.contacts.at(-1) }
  }

  describe("on the public page", () => {
    it("goes to the preacher of the chosen center", async () => {
      const { status, contact } = await send({ locationId: SALEM })

      expect(status).toBe(201)
      expect(contact).toMatchObject({
        program_id: program,
        assigned_preacher_id: "salem-preacher",
        location_ids: [SALEM],
        address: "12 Car Street",
        source: "Public Registration",
      })
    })

    it("goes to the first Admin when the center has no preacher", async () => {
      const { contact } = await send({ locationId: AVADI })

      expect(contact).toMatchObject({ assigned_preacher_id: "first-admin", location_ids: [AVADI] })
    })

    it("goes to the only active preacher left, whatever the center", async () => {
      leave("salem-preacher")

      const { contact } = await send({ locationId: SALEM })

      expect(contact).toMatchObject({ assigned_preacher_id: "temple-preacher", location_ids: [SALEM] })
    })

    it("goes to the Admin when no preacher is active", async () => {
      leave("salem-preacher", "temple-preacher")

      const { contact } = await send({ locationId: SALEM })

      expect(contact).toMatchObject({ assigned_preacher_id: "first-admin", location_ids: [SALEM] })
    })

    it("is saved even when nobody is left to take it", async () => {
      leave("salem-preacher", "temple-preacher", "first-admin", "a-new-admin")

      const { status, contact } = await send({ locationId: SALEM })

      expect(status).toBe(201)
      expect(contact).toMatchObject({ name: "Meera", location_ids: [SALEM] })
      expect(contact).not.toHaveProperty("assigned_preacher_id")
    })

    it.each([
      ["no center", undefined],
      ["an empty center", ""],
      ["a center that has closed", CLOSED],
      ["the other program's center", "00000000-0000-4000-8000-0000000000ff"],
      ["something that is no center at all", "Salem'; --"],
    ])("is saved with somebody when it names %s", async (_case, locationId) => {
      const { status, contact } = await send({ locationId })

      expect(status).toBe(201)
      expect(contact).toMatchObject({ assigned_preacher_id: "first-admin", address: "12 Car Street" })
      expect(contact).not.toHaveProperty("location_ids")
    })

    it("leaves a person who is already registered with the preacher they have", async () => {
      const known = { id: "known", program_id: program, name: "Meera", phone: PHONE, assigned_preacher_id: "temple-preacher" }
      db.state.tables.contacts = [{ ...known }]

      const { status, body } = await send({ locationId: SALEM })

      expect(status).toBe(409)
      expect(body.alreadyRegistered).toBe(true)
      expect(db.state.tables.contacts).toEqual([known])
    })
  })

  describe("through a session's link", () => {
    it("takes the session's preacher and center, and marks attendance", async () => {
      const { status, body, contact } = await send({ sessionId: SESSION })

      expect(status).toBe(201)
      expect(body).toMatchObject({ completed: true, attendanceOutcome: "attendance_marked" })
      expect(contact).toMatchObject({
        assigned_preacher_id: "salem-preacher",
        location_ids: [SALEM],
        source: "Attendance Registration",
      })
      expect(contact).not.toHaveProperty("address")
      expect(db.state.tables.attendance).toMatchObject([{ contact_id: contact?.id, session_id: SESSION }])
    })

    it("does not let a center in the request overrule the session", async () => {
      const { contact } = await send({ sessionId: SESSION, locationId: TEMPLE })

      expect(contact).toMatchObject({ assigned_preacher_id: "salem-preacher", location_ids: [SALEM] })
    })
  })

  describe("the center list on the page", () => {
    it("names this program's open centers in order", async () => {
      expect(await loadRegistrationCenters()).toEqual([
        { id: AVADI, name: "Avadi" },
        { id: SALEM, name: "Salem" },
        { id: TEMPLE, name: "Temple" },
      ])
    })

    it("is empty when it cannot be read, so the form still opens", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined)
      db.state.unreadable = "locations"

      expect(await loadRegistrationCenters()).toEqual([])
    })
  })
})
