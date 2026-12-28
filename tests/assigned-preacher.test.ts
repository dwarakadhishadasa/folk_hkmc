import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { StaffContext, StaffRole } from "@/lib/authz"
import { db } from "@/tests/support/memory-db"
import { staffContext } from "@/tests/support/staff"

const signedIn = vi.hoisted(() => ({ staff: undefined as StaffContext | undefined }))

vi.mock("@/lib/supabase/admin", async () => {
  const { memoryClient } = await import("@/tests/support/memory-db")
  return { createSupabaseAdminClient: () => memoryClient }
})

// The reader's own client. These tests only name contacts the person may open.
vi.mock("@/lib/supabase/server", async () => {
  const { memoryClient } = await import("@/tests/support/memory-db")
  return { createSupabaseServerClient: async () => memoryClient }
})

vi.mock("@/lib/authz", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/authz")>()),
  getStaffContext: async () => signedIn.staff,
}))

import { PATCH as changeManyInFolk } from "@/apps/folk/app/api/manage/contacts/bulk/route"
import { PATCH as changeInFolk, POST as addInFolk } from "@/apps/folk/app/api/manage/contacts/route"
import { PATCH as changeManyInGitaLife } from "@/apps/gita-life/app/api/manage/contacts/bulk/route"
import { PATCH as changeInGitaLife, POST as addInGitaLife } from "@/apps/gita-life/app/api/manage/contacts/route"
import { loadPreacherOptions } from "@/lib/supabase/manage"

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

const ADMIN = id(1)
const OTHER_ADMIN = id(2)
const TEMPLE_PREACHER = id(3)
const SALEM_PREACHER = id(4)
const FORMER_PREACHER = id(5)
const VOLUNTEER = id(6)
const ASSISTANT = id(7)
const FOREIGN_PREACHER = id(8)

const MEERA = id(101)
const ARUN = id(102)

const APPS = [
  { program: "folk", otherProgram: "gita-life", change: changeInFolk, changeMany: changeManyInFolk, add: addInFolk },
  { program: "gita-life", otherProgram: "folk", change: changeInGitaLife, changeMany: changeManyInGitaLife, add: addInGitaLife },
] as const

describe.each(APPS)("a contact's preacher in $program", ({ program, otherProgram, change, changeMany, add }) => {
  function person(userId: string, name: string, role: StaffRole, more: Record<string, unknown> = {}) {
    return { id: userId, program_id: program, name, role, status: "Active", email: `${name}@example.test`, ...more }
  }

  function contact(contactId: string, name: string, phone: string) {
    return { id: contactId, program_id: program, name, phone, notes: null, assigned_preacher_id: TEMPLE_PREACHER }
  }

  function signIn(userId: string, role: StaffRole): void {
    signedIn.staff = staffContext({
      programId: program,
      userId,
      role,
      // An Assistant works in the contacts of the preacher they are assigned to.
      ...(role === "Assistant"
        ? { patchOwner: { userId: TEMPLE_PREACHER, role: "Preacher", name: "Temple", locationIds: [] } }
        : {}),
    })
  }

  beforeEach(() => {
    db.unreadable = ""
    db.tables = {
      users: [
        person(TEMPLE_PREACHER, "Temple", "Preacher"),
        person(OTHER_ADMIN, "Other Admin", "Admin"),
        person(FORMER_PREACHER, "Former", "Preacher", { status: "Inactive" }),
        person(VOLUNTEER, "Volunteer", "Volunteer"),
        person(ADMIN, "Admin", "Admin"),
        person(ASSISTANT, "Assistant", "Assistant"),
        person(SALEM_PREACHER, "Salem", "Preacher"),
        person(FOREIGN_PREACHER, "Foreign", "Preacher", { program_id: otherProgram }),
      ],
      contacts: [contact(MEERA, "Meera", "9876543210"), contact(ARUN, "Arun", "9876543211")],
      audit_events: [],
    }
    signIn(ADMIN, "Admin")
  })

  afterEach(() => {
    signedIn.staff = undefined
  })

  async function send(route: (request: Request) => Promise<Response>, method: string, answers: unknown) {
    const response = await route(
      new Request("https://app.test/api/manage/contacts", { method, body: JSON.stringify(answers) }),
    )

    return { status: response.status, body: await response.json() }
  }

  const give = (assignedPreacherId: unknown, more: Record<string, unknown> = {}) =>
    send(change, "PATCH", { contactId: MEERA, assignedPreacherId, ...more })

  const stored = (contactId: string) => db.tables.contacts.find((row) => row.id === contactId)

  it("is changed by an Admin, for that one contact", async () => {
    const { status, body } = await give(SALEM_PREACHER)

    expect(status).toBe(200)
    expect(body.contact).toMatchObject({ id: MEERA, assignedPreacherId: SALEM_PREACHER })
    expect(stored(MEERA)).toMatchObject({ name: "Meera", assigned_preacher_id: SALEM_PREACHER })
    expect(stored(ARUN)).toMatchObject({ assigned_preacher_id: TEMPLE_PREACHER })
    expect(db.tables.audit_events).toMatchObject([
      { action: "manage.contact.update", target_id: MEERA, metadata: { fields: ["assignedPreacherId"] } },
    ])
  })

  it("can be exactly the people the list offers", async () => {
    const options = await loadPreacherOptions(signedIn.staff!)

    expect(options).toEqual([
      { id: ADMIN, name: "Admin", role: "Admin" },
      { id: OTHER_ADMIN, name: "Other Admin", role: "Admin" },
      { id: SALEM_PREACHER, name: "Salem", role: "Preacher" },
      { id: TEMPLE_PREACHER, name: "Temple", role: "Preacher" },
    ])
    for (const option of options) {
      expect((await give(option.id)).status).toBe(200)
      expect(stored(MEERA)).toMatchObject({ assigned_preacher_id: option.id })
    }
  })

  it.each([
    ["a preacher who has left", FORMER_PREACHER],
    ["a volunteer", VOLUNTEER],
    ["an assistant", ASSISTANT],
    ["the other program's preacher", FOREIGN_PREACHER],
    ["somebody who does not exist", id(999)],
    ["nobody", ""],
    ["nothing", null],
    ["something that is no person at all", "Salem'; --"],
  ])("cannot become %s", async (_case, assignedPreacherId) => {
    const { status } = await give(assignedPreacherId, { notes: "Met at the temple" })

    expect(status).toBe(400)
    expect(stored(MEERA)).toMatchObject({ assigned_preacher_id: TEMPLE_PREACHER, notes: null })
  })

  it.each([
    ["Preacher", TEMPLE_PREACHER],
    ["Assistant", ASSISTANT],
  ] as const)("is not a %s's to change, or to be offered", async (role, userId) => {
    signIn(userId, role)

    const { status, body } = await give(SALEM_PREACHER, { notes: "Met at the temple" })

    expect(status).toBe(403)
    expect(body.error).toBe("Only an Admin can change a contact's preacher.")
    expect(stored(MEERA)).toMatchObject({ assigned_preacher_id: TEMPLE_PREACHER, notes: null })
    expect(await loadPreacherOptions(signedIn.staff!)).toEqual([])
  })

  it("stays as it is when something else is changed", async () => {
    signIn(TEMPLE_PREACHER, "Preacher")

    const { status } = await send(change, "PATCH", { contactId: MEERA, notes: "Met at the temple" })

    expect(status).toBe(200)
    expect(stored(MEERA)).toMatchObject({ assigned_preacher_id: TEMPLE_PREACHER, notes: "Met at the temple" })
  })

  it("follows the same rules when many contacts are changed at once", async () => {
    const { status, body } = await send(changeMany, "PATCH", {
      items: [
        { contactId: MEERA, patch: { assignedPreacherId: FORMER_PREACHER } },
        { contactId: ARUN, patch: { assignedPreacherId: SALEM_PREACHER } },
      ],
    })

    expect(status).toBe(200)
    expect(body.results).toMatchObject([
      { contactId: MEERA, ok: false },
      { contactId: ARUN, ok: true },
    ])
    expect(stored(MEERA)).toMatchObject({ assigned_preacher_id: TEMPLE_PREACHER })
    expect(stored(ARUN)).toMatchObject({ assigned_preacher_id: SALEM_PREACHER })
  })

  it("is the person who adds the contact, unless an Admin names somebody", async () => {
    const own = await send(add, "POST", { name: "Kavya", phone: "9876543212" })
    const given = await send(add, "POST", { name: "Ravi", phone: "9876543213", assignedPreacherId: SALEM_PREACHER })

    expect([own.status, given.status]).toEqual([201, 201])
    expect(own.body.contact).toMatchObject({ assignedPreacherId: ADMIN, collectedById: ADMIN })
    expect(given.body.contact).toMatchObject({ assignedPreacherId: SALEM_PREACHER, collectedById: ADMIN })
  })
})
