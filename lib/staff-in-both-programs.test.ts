import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The staff table, the caller profiles and the sign-in accounts held in memory.
 *
 * Filters are really applied, and an insert is refused for the same clashes the
 * database refuses, so a second record that reused the first one's id would fail
 * here as it did in Gita Life.
 */
const db = vi.hoisted(() => {
  type Row = Record<string, unknown>
  type Answer = { data: Row | null; error: { message: string } | null }

  const state = {
    users: [] as Row[],
    callers: [] as Row[],
    signIns: [] as Array<{ id: string; email: string }>,
    connected: true,
  }

  function insert(values: Row): Answer {
    const row: Row = { id: `record-${state.users.length + 1}`, assigned_preacher_id: null, ...values }
    const clash = state.users.some(
      (user) =>
        user.id === row.id ||
        (user.program_id === row.program_id &&
          (user.auth_user_id === row.auth_user_id || user.email === row.email)),
    )
    if (clash) {
      return { data: null, error: { message: "duplicate key value violates unique constraint" } }
    }

    state.users.push(row)
    return { data: row, error: null }
  }

  /** The staff table, and the caller profiles nested in it when a read asks for them. */
  function staffTable() {
    const filters: Array<[column: string, value: unknown]> = []
    let columns = ""
    let inserted: Row | undefined
    let change: Row | undefined

    function answer(): Answer {
      if (!state.connected) {
        return { data: null, error: { message: "connection reset" } }
      }
      if (inserted) {
        return insert(inserted)
      }

      const nested = filters.filter(([column]) => column.startsWith("dialer_callers."))
      const row = state.users.find((user) =>
        filters.every((filter) => nested.includes(filter) || user[filter[0]] === filter[1]),
      )
      if (!row) {
        return { data: null, error: null }
      }

      Object.assign(row, change)
      const callers = state.callers.filter(
        (caller) =>
          caller.user_id === row.id &&
          nested.every(([column, value]) => caller[column.replace("dialer_callers.", "")] === value),
      )
      return { data: columns.includes("dialer_callers") ? { ...row, dialer_callers: callers } : row, error: null }
    }

    const query = {
      select: (asked: string) => {
        columns = asked
        return query
      },
      eq: (column: string, value: unknown) => {
        filters.push([column, value])
        return query
      },
      insert: (values: Row) => {
        inserted = values
        return query
      },
      update: (values: Row) => {
        change = values
        return query
      },
      single: async () => answer(),
      maybeSingle: async () => answer(),
    }

    return query
  }

  const client = {
    from: staffTable,
    auth: {
      admin: {
        listUsers: async ({ page, perPage }: { page: number; perPage: number }) => ({
          data: {
            users: state.signIns.slice((page - 1) * perPage, page * perPage),
            nextPage: page * perPage < state.signIns.length ? page + 1 : null,
          },
          error: null,
        }),
        createUser: async ({ email }: { email: string }) => {
          const user = { id: `sign-in-${state.signIns.length + 1}`, email }
          state.signIns.push(user)
          return { data: { user }, error: null }
        },
      },
    },
  }

  return { state, client }
})

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => db.client,
}))

// Neither works outside a running app.
vi.mock("next/cache", () => ({
  revalidateTag: () => undefined,
  unstable_cache: (read: unknown) => read,
}))

import { syncStaffProfileByEmail } from "@/lib/authz"
import { upsertStaffUser, type StaffRole } from "@/lib/supabase/data"

type Program = "folk" | "gita-life"

const EMAIL = "anand@example.test"
const SIGN_IN = "sign-in-anand"

/** Each app runs with its own program, so naming one is standing in that app. */
function inApp(program: Program): void {
  vi.stubEnv("PROGRAM_ID", program)
}

function invite(program: Program, role: StaffRole, email = EMAIL) {
  inApp(program)
  return upsertStaffUser({ email, name: `Anand in ${program}`, role, invitedByUserId: "an-admin" })
}

function signInTo(program: Program) {
  inApp(program)
  return syncStaffProfileByEmail({ supabaseUserId: SIGN_IN, email: EMAIL })
}

function record(program: Program) {
  return db.state.users.find((user) => user.program_id === program)
}

/** Anand is a Preacher in FOLK, and was before a person could be staff in both. */
beforeEach(() => {
  db.state.connected = true
  db.state.callers = []
  db.state.signIns = [{ id: SIGN_IN, email: EMAIL }]
  db.state.users = [
    {
      id: SIGN_IN,
      auth_user_id: SIGN_IN,
      program_id: "folk",
      email: EMAIL,
      name: "Anand",
      role: "Preacher",
      status: "Active",
      location_ids: ["a-folk-location"],
      assigned_preacher_id: null,
    },
  ]
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("a FOLK Preacher invited into Gita Life", () => {
  it("gets a record there with an id of its own, and keeps the FOLK one as it was", async () => {
    const before = { ...record("folk") }

    const invited = await invite("gita-life", "Volunteer")

    expect(invited).toMatchObject({ supabaseUserId: SIGN_IN, role: "Volunteer" })
    expect(invited.id).not.toBe(SIGN_IN)
    expect(record("gita-life")).toMatchObject({ id: invited.id, auth_user_id: SIGN_IN, location_ids: [] })
    expect(record("folk")).toEqual(before)
    expect(db.state.signIns).toHaveLength(1)
  })

  it("signs in to each app as who they are there", async () => {
    const invited = await invite("gita-life", "Volunteer")

    expect(await signInTo("folk")).toMatchObject({
      programId: "folk",
      supabaseUserId: SIGN_IN,
      userId: SIGN_IN,
      role: "Preacher",
      locationIds: ["a-folk-location"],
    })
    expect(await signInTo("gita-life")).toMatchObject({
      programId: "gita-life",
      supabaseUserId: SIGN_IN,
      userId: invited.id,
      role: "Volunteer",
      locationIds: [],
    })
  })

  it("is a caller only in the app that made them one", async () => {
    const invited = await invite("gita-life", "Volunteer")
    db.state.callers = [{ id: "caller", user_id: invited.id, is_active: true }]

    expect((await signInTo("gita-life")).hasActiveCallerProfile).toBe(true)
    expect((await signInTo("folk")).hasActiveCallerProfile).toBe(false)

    db.state.callers[0].is_active = false
    expect((await signInTo("gita-life")).hasActiveCallerProfile).toBe(false)
  })

  it("can be switched off in one app and still use the other", async () => {
    await invite("gita-life", "Volunteer")
    Object.assign(record("folk")!, { status: "Inactive" })

    await expect(signInTo("folk")).rejects.toMatchObject({ status: 403, code: "staff_inactive" })
    await expect(signInTo("gita-life")).resolves.toMatchObject({ role: "Volunteer" })
  })

  it("keeps one record there when they are invited again", async () => {
    const first = await invite("gita-life", "Volunteer")
    const second = await invite("gita-life", "Assistant")

    expect(second.id).toBe(first.id)
    expect(db.state.users).toHaveLength(2)
    expect(record("gita-life")).toMatchObject({ role: "Assistant" })
    expect(record("folk")).toMatchObject({ role: "Preacher" })
  })
})

describe("staff in one app only", () => {
  it("are refused by the other", async () => {
    await expect(signInTo("gita-life")).rejects.toMatchObject({ status: 403, code: "staff_not_found" })
  })

  it("get a sign-in and a first record that share one id", async () => {
    const invited = await invite("gita-life", "Preacher", "new@example.test")

    expect(db.state.signIns[1]).toEqual({ id: invited.id, email: "new@example.test" })
    expect(invited.supabaseUserId).toBe(invited.id)
  })

  it("are never told a failed read means they are not a caller", async () => {
    db.state.connected = false

    await expect(signInTo("folk")).rejects.toMatchObject({ status: 500, code: "staff_user_read_failed" })
  })
})

describe("finding an existing sign-in", () => {
  it("looks past the first page of accounts", async () => {
    const others = Array.from({ length: 1000 }, (_, i) => ({ id: `other-${i}`, email: `other-${i}@example.test` }))
    db.state.signIns = [...others, { id: SIGN_IN, email: "Anand@Example.test" }]

    const invited = await invite("gita-life", "Volunteer")

    expect(invited.supabaseUserId).toBe(SIGN_IN)
    expect(db.state.signIns).toHaveLength(1001)
  })
})
