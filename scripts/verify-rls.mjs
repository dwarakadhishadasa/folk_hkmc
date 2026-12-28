#!/usr/bin/env node
/**
 * verify-rls.mjs — Story 2: scoped RLS policies on contacts, attendance,
 * sessions, locations, public.users.
 *
 * Seeds fixture users and in-scope / out-of-scope operational rows per
 * program (folk, gita-life), then asserts every row of the story's I/O
 * matrix per role per table. Prints a pass/fail matrix and exits non-zero on
 * any failure.
 *
 * Every read names its program in `x-program-id`, as the apps do. One fixture
 * person is staff in both programs, to prove that each app shows them only that
 * app's record and rows.
 *
 * Modes (auto-detected; force with --http / --sql):
 *   http — primary: fixtures created via the service-role admin API
 *          (email_confirm: true), real user JWTs via signInWithPassword.
 *   sql  — fallback when HTTP to the project host is blocked: fixtures are
 *          inserted via SQL and probes run via psql with
 *          SET ROLE authenticated + request.jwt.claims = {sub: <sign-in id>}
 *          + request.headers = {x-program-id: <program>}.
 *
 * Usage:
 *   node scripts/verify-rls.mjs            # seed + verify + cleanup
 *   node scripts/verify-rls.mjs --cleanup  # remove fixtures only
 *
 * Credentials are read from .env.migration.local (gitignored); secret values
 * are never printed.
 */

import { fileURLToPath } from "node:url"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { createClient } from "@supabase/supabase-js"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
try {
  process.loadEnvFile(path.join(repoRoot, ".env.migration.local"))
} catch {
  // fall back to already-exported environment
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const ANON_KEY = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
)?.trim()
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
const POSTGRES_URL = process.env.POSTGRES_URL_NON_POOLING?.trim()

const PROGRAMS = ["folk", "gita-life"]
const ROLES = ["admin", "preacher", "volunteer", "assistant"]
const EXTRA_ROLES = ["assistant_admin", "assistant_wrong_role", "assistant_cross_program"]
const FIXTURE_PASSWORD = `Rls-Fixture-${crypto.randomUUID()}!`
const EMAIL = (role, program) => `rls-fixture-${role}-${program}@example.com`
// One sign-in with a staff record in each program, and a different role in each.
// The first record reuses the sign-in id; the second has an id of its own.
const SHARED_EMAIL = "rls-fixture-shared@example.com"
const SHARED_ROLE = { folk: "Preacher", "gita-life": "Admin" }
const TAG = "RLS-FIXTURE"
const TABLES = ["contacts", "sessions", "attendance", "locations", "users"]
const FIXTURE_CONTACTS = 6 // three in each program

// ---------------------------------------------------------------------------
// Result bookkeeping
// ---------------------------------------------------------------------------
const results = []
function check(name, pass, detail = "") {
  results.push({ name, pass, detail })
}
function eqSet(actual, expected) {
  return actual.size === expected.size && [...expected].every((id) => actual.has(id))
}
function containsAll(actual, expected) {
  return [...expected].every((id) => actual.has(id))
}
function containsNone(actual, forbidden) {
  return [...forbidden].every((id) => !actual.has(id))
}
function fmt(actual) {
  return `got ${actual.size} row(s)`
}

function buildFixtureIds() {
  const fx = { sharedSignIn: crypto.randomUUID() }
  for (const program of PROGRAMS) {
    fx[program] = {
      users: {
        ...Object.fromEntries(
          [...ROLES, ...EXTRA_ROLES].map((r) => [r, crypto.randomUUID()]),
        ),
        shared: program === PROGRAMS[0] ? fx.sharedSignIn : crypto.randomUUID(),
      },
      locations: { loc1: crypto.randomUUID(), loc2: crypto.randomUUID() },
      contacts: {
        c_in: crypto.randomUUID(),
        c_out: crypto.randomUUID(),
        c_shared: crypto.randomUUID(),
      },
      sessions: {
        s1: crypto.randomUUID(),
        s2: crypto.randomUUID(),
        s3: crypto.randomUUID(),
        s4: crypto.randomUUID(),
        s5: crypto.randomUUID(),
        s6: crypto.randomUUID(),
      },
      attendance: {
        a1: crypto.randomUUID(),
        a2: crypto.randomUUID(),
        a3: crypto.randomUUID(),
        a4: crypto.randomUUID(),
        a6: crypto.randomUUID(),
      },
    }
  }
  return fx
}

/**
 * Shared assertion matrix. `get(role, table, program)` must return
 * { ids: Set<string> } or { error } for the fixture persona's reads with the
 * CURRENT database state (callers re-invoke after status toggles).
 */
async function assertReadMatrix(fx, get) {
  const [pA, pB] = PROGRAMS
  for (const program of PROGRAMS) {
    const other = program === pA ? pB : pA
    const f = fx[program]
    const o = fx[other]
    const tag = `[${program}]`
    const oVals = (obj) => Object.values(obj)

    // --- Admin -------------------------------------------------------------
    let r = await get("admin", "contacts", program)
    check(`${tag} Admin contacts: all in program, none cross-program`,
      !r.error && containsAll(r.ids, Object.values(f.contacts)) && containsNone(r.ids, oVals(o.contacts)),
      r.error?.message ?? fmt(r.ids))
    r = await get("admin", "sessions", program)
    check(`${tag} Admin sessions: all in program, none cross-program`,
      !r.error && containsAll(r.ids, oVals(f.sessions)) && containsNone(r.ids, oVals(o.sessions)),
      r.error?.message ?? fmt(r.ids))
    r = await get("admin", "attendance", program)
    check(`${tag} Admin attendance: all in program, none cross-program`,
      !r.error && containsAll(r.ids, oVals(f.attendance)) && containsNone(r.ids, oVals(o.attendance)),
      r.error?.message ?? fmt(r.ids))
    r = await get("admin", "locations", program)
    check(`${tag} Admin locations: all in program, none cross-program`,
      !r.error && containsAll(r.ids, oVals(f.locations)) && containsNone(r.ids, oVals(o.locations)),
      r.error?.message ?? fmt(r.ids))
    r = await get("admin", "users", program)
    check(`${tag} Admin users: all program rows, none cross-program`,
      !r.error && containsAll(r.ids, oVals(f.users)) && containsNone(r.ids, oVals(o.users)),
      r.error?.message ?? fmt(r.ids))

    // --- Preacher ----------------------------------------------------------
    r = await get("preacher", "contacts", program)
    check(`${tag} Preacher contacts: only assigned to them`,
      !r.error && eqSet(r.ids, new Set([f.contacts.c_in])), r.error?.message ?? fmt(r.ids))
    r = await get("preacher", "sessions", program)
    // s1 is their own creation, s2 is someone else's creation they lead — a
    // session the preacher preaches must be readable however it was created.
    check(`${tag} Preacher sessions: created_by them OR preacher_id = them`,
      !r.error && eqSet(r.ids, new Set([f.sessions.s1, f.sessions.s2])), r.error?.message ?? fmt(r.ids))
    r = await get("preacher", "attendance", program)
    check(`${tag} Preacher attendance: preached, created, or created by their active staff`,
      !r.error && eqSet(r.ids, new Set([f.attendance.a1, f.attendance.a2, f.attendance.a4])),
      r.error?.message ?? fmt(r.ids))
    r = await get("preacher", "locations", program)
    check(`${tag} Preacher locations: only own location_ids`,
      !r.error && eqSet(r.ids, new Set([f.locations.loc1])), r.error?.message ?? fmt(r.ids))
    r = await get("preacher", "users", program)
    check(`${tag} Preacher users: own row only`,
      !r.error && eqSet(r.ids, new Set([f.users.preacher])), r.error?.message ?? fmt(r.ids))

    // --- Assistant ---------------------------------------------------------
    r = await get("assistant", "contacts", program)
    check(`${tag} Assistant contacts: assigned preacher's contacts`,
      !r.error && eqSet(r.ids, new Set([f.contacts.c_in])), r.error?.message ?? fmt(r.ids))
    r = await get("assistant", "sessions", program)
    // s4 own-created; s1 the assigned preacher's own creation; s2 led by the
    // assigned preacher but created by the Admin.
    check(`${tag} Assistant sessions: own + assigned preacher's created or led`,
      !r.error && eqSet(r.ids, new Set([f.sessions.s1, f.sessions.s2, f.sessions.s4])), r.error?.message ?? fmt(r.ids))
    r = await get("assistant", "attendance", program)
    check(`${tag} Assistant attendance: assigned preacher's sessions plus own-created`,
      !r.error && eqSet(r.ids, new Set([f.attendance.a1, f.attendance.a2, f.attendance.a4])),
      r.error?.message ?? fmt(r.ids))
    r = await get("assistant", "locations", program)
    check(`${tag} Assistant locations: assigned preacher's location_ids`,
      !r.error && eqSet(r.ids, new Set([f.locations.loc1])), r.error?.message ?? fmt(r.ids))
    r = await get("assistant", "users", program)
    check(`${tag} Assistant users: own row only`,
      !r.error && eqSet(r.ids, new Set([f.users.assistant])), r.error?.message ?? fmt(r.ids))

    // --- Assistant of an Admin ---------------------------------------------
    r = await get("assistant_admin", "contacts", program)
    check(`${tag} Admin-supervised Assistant contacts: the Admin's contacts`,
      !r.error && eqSet(r.ids, new Set([f.contacts.c_out])), r.error?.message ?? fmt(r.ids))
    r = await get("assistant_admin", "sessions", program)
    check(`${tag} Admin-supervised Assistant sessions: the Admin's patch plus own creations`,
      !r.error &&
        eqSet(
          r.ids,
          new Set([f.sessions.s2, f.sessions.s3, f.sessions.s4, f.sessions.s5, f.sessions.s6]),
        ),
      r.error?.message ?? fmt(r.ids))
    r = await get("assistant_admin", "attendance", program)
    check(`${tag} Admin-supervised Assistant attendance: through the Admin's patch`,
      !r.error &&
        eqSet(r.ids, new Set([f.attendance.a2, f.attendance.a3, f.attendance.a4, f.attendance.a6])),
      r.error?.message ?? fmt(r.ids))
    r = await get("assistant_admin", "locations", program)
    check(`${tag} Admin-supervised Assistant locations: the Admin's location_ids`,
      !r.error && eqSet(r.ids, new Set([f.locations.loc1, f.locations.loc2])),
      r.error?.message ?? fmt(r.ids))
    r = await get("assistant_admin", "users", program)
    check(`${tag} Admin-supervised Assistant users: own row only`,
      !r.error && eqSet(r.ids, new Set([f.users.assistant_admin])), r.error?.message ?? fmt(r.ids))

    // --- Ineligible and cross-programme assignments ------------------------
    for (const role of ["assistant_wrong_role", "assistant_cross_program"]) {
      for (const table of ["contacts", "sessions", "attendance", "locations"]) {
        r = await get(role, table, program)
        check(`${tag} ${role} ${table}: zero rows`,
          !r.error && r.ids.size === 0, r.error?.message ?? fmt(r.ids))
      }
      r = await get(role, "users", program)
      check(`${tag} ${role} users: own row only`,
        !r.error && eqSet(r.ids, new Set([f.users[role]])), r.error?.message ?? fmt(r.ids))
    }

    // --- Volunteer ---------------------------------------------------------
    for (const table of ["contacts", "sessions", "attendance"]) {
      r = await get("volunteer", table, program)
      check(`${tag} Volunteer ${table}: zero rows`,
        !r.error && r.ids.size === 0, r.error?.message ?? fmt(r.ids))
    }
    r = await get("volunteer", "locations", program)
    check(`${tag} Volunteer locations: assigned preacher's location_ids`,
      !r.error && eqSet(r.ids, new Set([f.locations.loc1])), r.error?.message ?? fmt(r.ids))
    r = await get("volunteer", "users", program)
    check(`${tag} Volunteer users: own row only`,
      !r.error && eqSet(r.ids, new Set([f.users.volunteer])), r.error?.message ?? fmt(r.ids))
  }
}

async function assertStatusCollapse(fx, get, setStatus) {
  for (const program of PROGRAMS) {
    const f = fx[program]
    const tag = `[${program}]`

    // Suspended caller: zero rows everywhere (JWT outlives suspension)
    await setStatus(f.users.volunteer, "Suspended")
    for (const table of TABLES) {
      const r = await get("volunteer", table, program)
      check(`${tag} Suspended volunteer ${table}: zero rows`,
        !r.error && r.ids.size === 0, r.error?.message ?? fmt(r.ids))
    }
    await setStatus(f.users.volunteer, "Active")

    // Inactive assigned preacher: dependent Volunteer/Assistant scope collapses
    // (Assistant keeps own-created sessions — that term does not resolve
    // through the assigned preacher).
    await setStatus(f.users.preacher, "Inactive")
    let r = await get("volunteer", "locations", program)
    check(`${tag} Volunteer locations with Inactive preacher: zero rows`,
      !r.error && r.ids.size === 0, r.error?.message ?? fmt(r.ids))
    for (const table of ["contacts", "attendance", "locations"]) {
      r = await get("assistant", table, program)
      check(`${tag} Assistant ${table} with Inactive preacher: zero rows`,
        !r.error && r.ids.size === 0, r.error?.message ?? fmt(r.ids))
    }
    r = await get("assistant", "sessions", program)
    check(`${tag} Assistant sessions with Inactive preacher: zero rows`,
      !r.error && r.ids.size === 0, r.error?.message ?? fmt(r.ids))
    await setStatus(f.users.preacher, "Active")
  }
}

/**
 * `read(signIn, table, header)` returns { ids } or { error } for a sign-in
 * calling with that `x-program-id`, or with none when `header` is null. A
 * sign-in is "shared", or a program name for that program's own Admin.
 */
const SHARED_READS = [
  ...[...PROGRAMS, null, "unknown-program"].flatMap((header) =>
    TABLES.map((table) => ["shared", table, header]),
  ),
  ...TABLES.map((table) => [PROGRAMS[0], table, PROGRAMS[1]]),
  ...TABLES.map((table) => [PROGRAMS[1], table, PROGRAMS[0]]),
]

async function assertSharedPerson(fx, read) {
  const [first, second] = PROGRAMS
  const f = fx[first]
  const g = fx[second]
  const all = (obj) => Object.values(obj)

  // A Preacher in the first program. A request with no header comes from an app
  // version older than the header, which only knows the first record.
  for (const [header, label] of [[first, first], [null, "no header"]]) {
    const own = { users: [f.users.shared], contacts: [f.contacts.c_shared], sessions: [], attendance: [], locations: [f.locations.loc2] }
    for (const table of TABLES) {
      const r = await read("shared", table, header)
      check(`[shared] ${label}: ${table} as a ${SHARED_ROLE[first]} there`,
        !r.error && eqSet(r.ids, new Set(own[table])), r.error?.message ?? fmt(r.ids))
    }
  }

  // An Admin in the second.
  for (const table of TABLES) {
    const r = await read("shared", table, second)
    check(`[shared] ${second}: ${table} as an ${SHARED_ROLE[second]} there, none from ${first}`,
      !r.error && containsAll(r.ids, all(g[table])) && containsNone(r.ids, all(f[table])),
      r.error?.message ?? fmt(r.ids))
  }

  for (const table of TABLES) {
    const r = await read("shared", table, "unknown-program")
    check(`[shared] unknown program: ${table} zero rows`,
      !r.error && r.ids.size === 0, r.error?.message ?? fmt(r.ids))
  }

  // Naming a program does not grant it.
  for (const [own, other] of [[first, second], [second, first]]) {
    for (const table of TABLES) {
      const r = await read(own, table, other)
      check(`[${own}] Admin naming ${other}: ${table} zero rows`,
        !r.error && r.ids.size === 0, r.error?.message ?? fmt(r.ids))
    }
  }
}

// ===========================================================================
// HTTP mode (primary): admin-API fixtures + real user JWTs
// ===========================================================================
function httpClients() {
  if (!SUPABASE_URL || !ANON_KEY || !SERVICE_ROLE_KEY) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL / anon key / SUPABASE_SERVICE_ROLE_KEY in .env.migration.local")
  }
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  return { admin }
}

async function httpReachable() {
  if (!SUPABASE_URL) return false
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    await fetch(`${SUPABASE_URL}/auth/v1/health`, { signal: controller.signal })
    clearTimeout(timer)
    return true
  } catch {
    return false
  }
}

async function httpCleanup(admin) {
  await admin.from("attendance").delete().like("phone", "rls-fixture-%")
  await admin.from("sessions").delete().like("name", `${TAG}-%`)
  await admin.from("contacts").delete().like("phone", "rls-fixture-%")
  await admin.from("locations").delete().like("name", `${TAG}-%`)
  let page = 1
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error(`listUsers failed: ${error.message}`)
    for (const u of data.users) {
      if (/^rls-fixture-.*@example\.com$/.test(u.email ?? "")) {
        await admin.auth.admin.deleteUser(u.id) // cascades public.users
      }
    }
    if (data.users.length < 1000) break
    page += 1
  }
}

async function httpSeed(admin, fx) {
  for (const program of PROGRAMS) {
    const f = fx[program]

    for (const [key, id] of Object.entries(f.locations)) {
      const { error } = await admin.from("locations").insert({ id, program_id: program, name: `${TAG}-${program}-${key}`, status: "Active" })
      if (error) throw new Error(`seed locations ${program}/${key}: ${error.message}`)
    }

    for (const role of ROLES) {
      const email = EMAIL(role, program)
      const { data, error } = await admin.auth.admin.createUser({
        id: f.users[role],
        email,
        password: FIXTURE_PASSWORD,
        email_confirm: true,
      })
      if (error) throw new Error(`createUser ${email} failed: ${error.message}`)
      f.users[role] = data.user.id
      const row = { id: data.user.id, program_id: program, email, name: `${TAG} ${role} ${program}`, role: role[0].toUpperCase() + role.slice(1), status: "Active" }
      if (role === "admin") row.location_ids = [f.locations.loc1, f.locations.loc2]
      if (role === "preacher") row.location_ids = [f.locations.loc1]
      if (role === "volunteer" || role === "assistant") row.assigned_preacher_id = f.users.preacher
      const { error: uErr } = await admin.from("users").insert(row)
      if (uErr) throw new Error(`seed users ${program}/${role}: ${uErr.message}`)
    }

    const extraAssignments = {
      assistant_admin: f.users.admin,
      assistant_wrong_role: f.users.volunteer,
      assistant_cross_program: null,
    }
    for (const role of EXTRA_ROLES) {
      const email = EMAIL(role, program)
      const { data, error } = await admin.auth.admin.createUser({
        id: f.users[role],
        email,
        password: FIXTURE_PASSWORD,
        email_confirm: true,
      })
      if (error) throw new Error(`createUser ${email} failed: ${error.message}`)
      f.users[role] = data.user.id
      const row = {
        id: data.user.id,
        program_id: program,
        email,
        name: `${TAG} ${role} ${program}`,
        role: "Assistant",
        status: "Active",
        assigned_preacher_id: extraAssignments[role],
      }
      const { error: uErr } = await admin.from("users").insert(row)
      if (uErr) throw new Error(`seed users ${program}/${role}: ${uErr.message}`)
    }

    // The first program's pass creates the sign-in; the second adds a record to it.
    if (program === PROGRAMS[0]) {
      const { error } = await admin.auth.admin.createUser({
        id: fx.sharedSignIn,
        email: SHARED_EMAIL,
        password: FIXTURE_PASSWORD,
        email_confirm: true,
      })
      if (error) throw new Error(`createUser ${SHARED_EMAIL} failed: ${error.message}`)
    }
    const { error: sharedErr } = await admin.from("users").insert({
      id: f.users.shared, auth_user_id: fx.sharedSignIn, program_id: program, email: SHARED_EMAIL,
      name: `${TAG} shared ${program}`, role: SHARED_ROLE[program], status: "Active", location_ids: [f.locations.loc2],
    })
    if (sharedErr) throw new Error(`seed users ${program}/shared: ${sharedErr.message}`)

    for (const [key, id, assignee] of [
      ["c_in", f.contacts.c_in, f.users.preacher],
      ["c_out", f.contacts.c_out, f.users.admin],
      ["c_shared", f.contacts.c_shared, f.users.shared],
    ]) {
      const { error } = await admin.from("contacts").insert({
        id, program_id: program, name: `${TAG} Contact ${program} ${key}`,
        phone: `rls-fixture-${program}-${key}`, assigned_preacher_id: assignee,
      })
      if (error) throw new Error(`seed contacts ${program}/${key}: ${error.message}`)
    }

    // s1 preacher-created/preacher-led; s2 admin-created/preacher-led;
    // s3 admin-created/admin-led; s4 assistant-created/admin-led
    const sessionDefs = [
      ["s1", f.users.preacher, f.users.preacher],
      ["s2", f.users.admin, f.users.preacher],
      ["s3", f.users.admin, f.users.admin],
      ["s4", f.users.assistant, f.users.admin],
      // Legacy shape: the Assistant is preacher_id but not created_by.
      ["s5", f.users.admin, f.users.assistant],
      ["s6", f.users.assistant_admin, f.users.admin],
    ]
    for (const [key, created_by, preacher_id] of sessionDefs) {
      const { error } = await admin.from("sessions").insert({
        id: f.sessions[key], program_id: program, name: `${TAG}-${program}-${key}`,
        session_date: "2026-10-06", created_by, preacher_id, location_id: f.locations.loc1,
      })
      if (error) throw new Error(`seed sessions ${program}/${key}: ${error.message}`)
    }

    for (const [key, sessionKey, contactKey] of [
      ["a1", "s1", "c_in"],
      ["a2", "s2", "c_in"],
      ["a3", "s3", "c_in"],
      ["a4", "s4", "c_in"],
      ["a6", "s6", "c_out"],
    ]) {
      const { error } = await admin.from("attendance").insert({
        id: f.attendance[key], program_id: program, contact_id: f.contacts[contactKey],
        session_id: f.sessions[sessionKey], phone: `rls-fixture-att-${program}-${key}`,
        name: `${TAG} Attendee ${program} ${key}`,
      })
      if (error) throw new Error(`seed attendance ${program}/${key}: ${error.message}`)
    }
  }

  // Cross-programme assignment: point each programme's fixture Assistant at the
  // other programme's Admin, now that both staff sets exist.
  const [pA, pB] = PROGRAMS
  for (const [program, other] of [[pA, pB], [pB, pA]]) {
    const { error } = await admin
      .from("users")
      .update({ assigned_preacher_id: fx[other].users.admin })
      .eq("id", fx[program].users.assistant_cross_program)
    if (error) throw new Error(`cross-programme assignment ${program}: ${error.message}`)
  }
}

async function httpSignIn(email, programHeader) {
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: programHeader ? { "x-program-id": programHeader } : {} },
  })
  const { error } = await client.auth.signInWithPassword({ email, password: FIXTURE_PASSWORD })
  if (error) throw new Error(`signIn ${email} failed: ${error.message}`)
  return client
}

async function httpVerify(admin, fx) {
  const clients = {}
  for (const program of PROGRAMS) {
    clients[program] = {}
    for (const role of [...ROLES, ...EXTRA_ROLES]) {
      clients[program][role] = await httpSignIn(EMAIL(role, program), program)
    }
  }

  const get = async (role, table, program) => {
    const { data, error } = await clients[program][role].from(table).select("id")
    if (error) return { error }
    return { ids: new Set(data.map((r) => r.id)) }
  }
  const setStatus = async (userId, status) => {
    const { error } = await admin.from("users").update({ status }).eq("id", userId)
    if (error) throw new Error(`setStatus ${status}: ${error.message}`)
  }

  await assertReadMatrix(fx, get)
  await assertStatusCollapse(fx, get, setStatus)

  const sharedClients = new Map()
  await assertSharedPerson(fx, async (signIn, table, header) => {
    const key = `${signIn}|${header}`
    if (!sharedClients.has(key)) {
      sharedClients.set(key, await httpSignIn(signIn === "shared" ? SHARED_EMAIL : EMAIL("admin", signIn), header))
    }
    const { data, error } = await sharedClients.get(key).from(table).select("id")
    return error ? { error } : { ids: new Set(data.map((r) => r.id)) }
  })

  // Authenticated write rejection (preacher persona)
  for (const program of PROGRAMS) {
    const tag = `[${program}]`
    const preacher = clients[program].preacher
    const f = fx[program]
    const inserts = {
      contacts: { id: crypto.randomUUID(), program_id: program, name: "x", phone: "rls-fixture-writeprobe" },
      locations: { id: crypto.randomUUID(), program_id: program, name: "x" },
      sessions: { id: crypto.randomUUID(), program_id: program, name: "x" },
      attendance: { id: crypto.randomUUID(), program_id: program, contact_id: f.contacts.c_in, session_id: f.sessions.s1, phone: "x", name: "x" },
      users: { id: crypto.randomUUID(), program_id: program, email: `rls-fixture-writeprobe-${program}@example.com`, role: "Admin" },
    }
    for (const table of TABLES) {
      const { error } = await preacher.from(table).insert(inserts[table])
      check(`${tag} authenticated INSERT on ${table}: rejected (RLS)`,
        Boolean(error), error ? `code=${error.code}` : "unexpectedly succeeded")
    }
    const upd = await preacher.from("contacts").update({ notes: "rls-bypass-attempt" }).eq("id", f.contacts.c_in).select("id")
    check(`${tag} authenticated UPDATE on contacts: no effect`,
      Boolean(upd.error) || (upd.data?.length ?? 0) === 0,
      upd.error ? `code=${upd.error.code}` : `rows=${upd.data?.length}`)
    const del = await preacher.from("contacts").delete().eq("id", f.contacts.c_in).select("id")
    check(`${tag} authenticated DELETE on contacts: no effect`,
      Boolean(del.error) || (del.data?.length ?? 0) === 0,
      del.error ? `code=${del.error.code}` : `rows=${del.data?.length}`)
    const { data: stillThere, error: stErr } = await admin.from("contacts").select("id,notes").eq("id", f.contacts.c_in).single()
    check(`${tag} contact survives authenticated write attempts`,
      !stErr && stillThere.notes === null, stErr?.message ?? "notes unchanged")
  }

  // Service role unaffected (bypasses RLS)
  const svc = await admin.from("contacts").select("id").like("phone", "rls-fixture-%")
  check("service role reads all fixture contacts (bypasses RLS)",
    !svc.error && svc.data.length === FIXTURE_CONTACTS, svc.error?.message ?? `got ${svc.data?.length}`)
  const roundtrip = await admin.from("contacts").insert({ program_id: "folk", name: `${TAG} svc roundtrip`, phone: "rls-fixture-svc-roundtrip" }).select("id").single()
  check("service role INSERT succeeds", !roundtrip.error, roundtrip.error?.message ?? "ok")
  if (!roundtrip.error) await admin.from("contacts").delete().eq("id", roundtrip.data.id)

  // Caller with no public.users row: zero rows
  const orphanEmail = "rls-fixture-orphan-folk@example.com"
  const { data: orphan, error: orphanErr } = await admin.auth.admin.createUser({ email: orphanEmail, password: FIXTURE_PASSWORD, email_confirm: true })
  if (orphanErr) throw new Error(`createUser orphan: ${orphanErr.message}`)
  const orphanClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { autoRefreshToken: false, persistSession: false } })
  const { error: orphanSignIn } = await orphanClient.auth.signInWithPassword({ email: orphanEmail, password: FIXTURE_PASSWORD })
  if (orphanSignIn) throw new Error(`signIn orphan: ${orphanSignIn.message}`)
  const { data: orphanRows, error: orphanReadErr } = await orphanClient.from("contacts").select("id")
  check("caller with no users row: zero rows",
    !orphanReadErr && orphanRows.length === 0, orphanReadErr?.message ?? `got ${orphanRows?.length}`)
  await admin.auth.admin.deleteUser(orphan.user.id)

  for (const program of PROGRAMS) for (const role of [...ROLES, ...EXTRA_ROLES]) await clients[program][role].auth.signOut()
}

// ===========================================================================
// SQL mode (fallback): psql probes with SET ROLE authenticated + JWT claims
// ===========================================================================
function pgEnv() {
  if (!POSTGRES_URL) throw new Error("POSTGRES_URL_NON_POOLING is required for SQL fallback mode")
  const u = new URL(POSTGRES_URL)
  return {
    PGHOST: u.hostname,
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: u.pathname.replace(/^\//, "") || "postgres",
    PGSSLMODE: u.searchParams.get("sslmode") || "require",
  }
}

function psql(sql, { file = false } = {}) {
  const args = ["-X", "-q", "-At", "-F", "|", "-v", "ON_ERROR_STOP=1"]
  if (file) args.push("-f", sql)
  else args.push("-c", sql)
  try {
    const out = execFileSync("psql", args, {
      env: { ...process.env, ...pgEnv() },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
    return { ok: true, out }
  } catch (e) {
    return { ok: false, out: e.stdout?.toString() ?? "", err: e.stderr?.toString() ?? "" }
  }
}

const SQL_CLEANUP = `
DELETE FROM public.attendance WHERE phone LIKE 'rls-fixture-%';
DELETE FROM public.sessions WHERE name LIKE '${TAG}-%';
DELETE FROM public.contacts WHERE phone LIKE 'rls-fixture-%';
DELETE FROM public.locations WHERE name LIKE '${TAG}-%';
DELETE FROM auth.users WHERE email LIKE 'rls-fixture-%@example.com';
`

function sqlCleanup() {
  const r = psql(SQL_CLEANUP)
  if (!r.ok) throw new Error(`cleanup failed: ${r.err.trim()}`)
}

function sqlSeedScript(fx) {
  const stmts = []
  for (const program of PROGRAMS) {
    const f = fx[program]
    for (const [key, id] of Object.entries(f.locations)) {
      stmts.push(`INSERT INTO public.locations (id, program_id, name, status) VALUES ('${id}', '${program}', '${TAG}-${program}-${key}', 'Active');`)
    }
    for (const role of ROLES) {
      const email = EMAIL(role, program)
      stmts.push(`INSERT INTO auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at)
        VALUES ('${f.users[role]}', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '${email}', now(), now(), now());`)
      const roleName = role[0].toUpperCase() + role.slice(1)
      const loc =
        role === "admin"
          ? `ARRAY['${f.locations.loc1}', '${f.locations.loc2}']::uuid[]`
          : role === "preacher"
            ? `ARRAY['${f.locations.loc1}']::uuid[]`
            : `'{}'::uuid[]`
      const ap = role === "volunteer" || role === "assistant" ? `'${f.users.preacher}'` : "NULL"
      stmts.push(`INSERT INTO public.users (id, program_id, email, name, role, status, location_ids, assigned_preacher_id)
        VALUES ('${f.users[role]}', '${program}', '${email}', '${TAG} ${role} ${program}', '${roleName}', 'Active', ${loc}, ${ap});`)
    }

    const extraAssignments = {
      assistant_admin: f.users.admin,
      assistant_wrong_role: f.users.volunteer,
      assistant_cross_program: null,
    }
    for (const role of EXTRA_ROLES) {
      const email = EMAIL(role, program)
      stmts.push(`INSERT INTO auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at)
        VALUES ('${f.users[role]}', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '${email}', now(), now(), now());`)
      const assigned = extraAssignments[role] ? `'${extraAssignments[role]}'` : "NULL"
      stmts.push(`INSERT INTO public.users (id, program_id, email, name, role, status, location_ids, assigned_preacher_id)
        VALUES ('${f.users[role]}', '${program}', '${email}', '${TAG} ${role} ${program}', 'Assistant', 'Active', '{}'::uuid[], ${assigned});`)
    }
    // The first program's pass creates the sign-in; the second adds a record to it.
    if (program === PROGRAMS[0]) {
      stmts.push(`INSERT INTO auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at)
        VALUES ('${fx.sharedSignIn}', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '${SHARED_EMAIL}', now(), now(), now());`)
    }
    stmts.push(`INSERT INTO public.users (id, auth_user_id, program_id, email, name, role, status, location_ids)
        VALUES ('${f.users.shared}', '${fx.sharedSignIn}', '${program}', '${SHARED_EMAIL}', '${TAG} shared ${program}', '${SHARED_ROLE[program]}', 'Active', ARRAY['${f.locations.loc2}']::uuid[]);`)

    for (const [key, assignee] of [["c_in", f.users.preacher], ["c_out", f.users.admin], ["c_shared", f.users.shared]]) {
      stmts.push(`INSERT INTO public.contacts (id, program_id, name, phone, assigned_preacher_id)
        VALUES ('${f.contacts[key]}', '${program}', '${TAG} Contact ${program} ${key}', 'rls-fixture-${program}-${key}', '${assignee}');`)
    }
    const sessionDefs = [
      ["s1", f.users.preacher, f.users.preacher],
      ["s2", f.users.admin, f.users.preacher],
      ["s3", f.users.admin, f.users.admin],
      ["s4", f.users.assistant, f.users.admin],
      // Legacy shape: the Assistant is preacher_id but not created_by.
      ["s5", f.users.admin, f.users.assistant],
      ["s6", f.users.assistant_admin, f.users.admin],
    ]
    for (const [key, created_by, preacher_id] of sessionDefs) {
      stmts.push(`INSERT INTO public.sessions (id, program_id, name, session_date, created_by, preacher_id, location_id)
        VALUES ('${f.sessions[key]}', '${program}', '${TAG}-${program}-${key}', '2026-10-06', '${created_by}', '${preacher_id}', '${f.locations.loc1}');`)
    }
    for (const [key, sessionKey, contactKey] of [
      ["a1", "s1", "c_in"],
      ["a2", "s2", "c_in"],
      ["a3", "s3", "c_in"],
      ["a4", "s4", "c_in"],
      ["a6", "s6", "c_out"],
    ]) {
      stmts.push(`INSERT INTO public.attendance (id, program_id, contact_id, session_id, phone, name)
        VALUES ('${f.attendance[key]}', '${program}', '${f.contacts[contactKey]}', '${f.sessions[sessionKey]}', 'rls-fixture-att-${program}-${key}', '${TAG} Attendee ${program} ${key}');`)
    }
  }

  const [pA, pB] = PROGRAMS
  for (const [program, other] of [[pA, pB], [pB, pA]]) {
    stmts.push(`UPDATE public.users SET assigned_preacher_id = '${fx[other].users.admin}' WHERE id = '${fx[program].users.assistant_cross_program}';`)
  }

  return stmts.join("\n")
}

function sqlProbe(key, sub, table, header) {
  const claims = `{"sub":"${sub}","role":"authenticated","aud":"authenticated"}`
  const headers = header ? `{"x-program-id":"${header}"}` : "{}"
  return `BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '${claims}';
SET LOCAL request.headers = '${headers}';
SELECT '${key}', COALESCE(json_agg(id::text)::text, '[]') FROM public.${table};
COMMIT;`
}

function sqlVerify(fx) {
  // Seed
  const seed = psql(sqlSeedScript(fx))
  if (!seed.ok) throw new Error(`seed failed: ${seed.err.trim()}`)

  // Read probes: one batch per phase so status toggles interleave correctly.
  const runProbes = (blocks) => {
    const tmp = path.join(os.tmpdir(), `verify-rls-probes-${process.pid}-${crypto.randomUUID()}.sql`)
    fs.writeFileSync(tmp, blocks.join("\n"))
    try {
      const r = psql(tmp, { file: true })
      if (!r.ok) throw new Error(`probes failed: ${r.err.trim()}`)
      const map = new Map()
      for (const line of r.out.split(/\r?\n/)) {
        const m = line.match(/^((?:folk|gita-life)\|[a-z_]+\|[a-z]+(?:\|[a-z-]+)?)\|(\[.*\])$/)
        if (!m) continue
        map.set(m[1], new Set(JSON.parse(m[2])))
      }
      return map
    } finally {
      fs.unlinkSync(tmp)
    }
  }

  const keyOf = (role, table, program, label = "") =>
    [program, role, table, ...(label ? [label] : [])].join("|")
  const probeBlock = (role, table, program, label = "") =>
    sqlProbe(keyOf(role, table, program, label), fx[program].users[role], table, program)

  const allBlocks = []
  for (const program of PROGRAMS) {
    for (const role of [...ROLES, ...EXTRA_ROLES]) {
      for (const table of TABLES) allBlocks.push(probeBlock(role, table, program))
    }
  }
  const baseMap = runProbes(allBlocks)

  const getFrom = (map, label = "") => async (role, table, program) => {
    const ids = map.get(keyOf(role, table, program, label))
    if (!ids) return { error: new Error(`probe ${keyOf(role, table, program, label)} missing`) }
    return { ids }
  }

  // Status-collapse phases: toggle as postgres, probe, restore.
  const collapseBlocks = []
  for (const program of PROGRAMS) {
    const f = fx[program]
    collapseBlocks.push(`UPDATE public.users SET status = 'Suspended' WHERE id = '${f.users.volunteer}';`)
    for (const table of TABLES) collapseBlocks.push(probeBlock("volunteer", table, program, "suspended"))
    collapseBlocks.push(`UPDATE public.users SET status = 'Active' WHERE id = '${f.users.volunteer}';`)
    collapseBlocks.push(`UPDATE public.users SET status = 'Inactive' WHERE id = '${f.users.preacher}';`)
    collapseBlocks.push(probeBlock("volunteer", "locations", program, "inactive-preacher"))
    for (const table of ["contacts", "sessions", "attendance", "locations"]) {
      collapseBlocks.push(probeBlock("assistant", table, program, "inactive-preacher"))
    }    collapseBlocks.push(`UPDATE public.users SET status = 'Active' WHERE id = '${f.users.preacher}';`)
  }
  const collapseMap = runProbes(collapseBlocks)

  // The probe key borrows the matrix's shape: program | role | table | label.
  const sharedKey = (signIn, table, header) => keyOf("shared", table, "folk", `${signIn}-calls-${header ?? "none"}`)
  const sharedMap = runProbes(
    SHARED_READS.map(([signIn, table, header]) =>
      sqlProbe(
        sharedKey(signIn, table, header),
        signIn === "shared" ? fx.sharedSignIn : fx[signIn].users.admin,
        table,
        header,
      ),
    ),
  )
  const readShared = async (signIn, table, header) => {
    const ids = sharedMap.get(sharedKey(signIn, table, header))
    return ids ? { ids } : { error: new Error(`probe ${sharedKey(signIn, table, header)} missing`) }
  }

  return { baseMap, collapseMap, getFrom, readShared }
}

async function sqlRunAssertions(fx, maps) {
  const { baseMap, collapseMap, getFrom, readShared } = maps

  await assertReadMatrix(fx, getFrom(baseMap))
  await assertSharedPerson(fx, readShared)

  for (const program of PROGRAMS) {
    const tag = `[${program}]`
    for (const table of TABLES) {
      const ids = collapseMap.get([program, "volunteer", table, "suspended"].join("|"))
      check(`${tag} Suspended volunteer ${table}: zero rows`,
        ids !== undefined && ids.size === 0, ids ? fmt(ids) : "probe missing")
    }
    const volLoc = collapseMap.get([program, "volunteer", "locations", "inactive-preacher"].join("|"))
    check(`${tag} Volunteer locations with Inactive preacher: zero rows`,
      volLoc !== undefined && volLoc.size === 0, volLoc ? fmt(volLoc) : "probe missing")
    for (const table of ["contacts", "attendance", "locations"]) {
      const ids = collapseMap.get([program, "assistant", table, "inactive-preacher"].join("|"))
      check(`${tag} Assistant ${table} with Inactive preacher: zero rows`,
        ids !== undefined && ids.size === 0, ids ? fmt(ids) : "probe missing")
    }
    const asstSess = collapseMap.get([program, "assistant", "sessions", "inactive-preacher"].join("|"))
    check(`${tag} Assistant sessions with Inactive preacher: zero rows`,
      asstSess !== undefined && asstSess.size === 0,
      asstSess ? fmt(asstSess) : "probe missing")
  }
}

function sqlWriteProbes(fx) {
  for (const program of PROGRAMS) {
    const tag = `[${program}]`
    const f = fx[program]
    const claims = `{"sub":"${f.users.preacher}","role":"authenticated","aud":"authenticated"}`
    const prefix = `SET ROLE authenticated; SET request.jwt.claims = '${claims}';`
    const inserts = {
      contacts: `INSERT INTO public.contacts (id, program_id, name, phone) VALUES (gen_random_uuid(), '${program}', 'x', 'rls-fixture-writeprobe');`,
      locations: `INSERT INTO public.locations (id, program_id, name) VALUES (gen_random_uuid(), '${program}', 'x');`,
      sessions: `INSERT INTO public.sessions (id, program_id, name) VALUES (gen_random_uuid(), '${program}', 'x');`,
      attendance: `INSERT INTO public.attendance (id, program_id, contact_id, session_id, phone, name) VALUES (gen_random_uuid(), '${program}', '${f.contacts.c_in}', '${f.sessions.s1}', 'x', 'x');`,
      users: `INSERT INTO public.users (id, program_id, email, role) VALUES (gen_random_uuid(), '${program}', 'rls-fixture-writeprobe-${program}@example.com', 'Admin');`,
    }
    for (const table of TABLES) {
      const r = psql(`${prefix} ${inserts[table]}`)
      const denied = !r.ok && /42501|row-level security/i.test(r.err)
      check(`${tag} authenticated INSERT on ${table}: rejected (RLS)`,
        denied, r.ok ? "unexpectedly succeeded" : r.err.trim().split("\n")[0])
    }
    // UPDATE/DELETE with no policies silently affect zero rows; verify no effect.
    psql(`${prefix} UPDATE public.contacts SET notes = 'rls-bypass-attempt' WHERE id = '${f.contacts.c_in}';`)
    psql(`${prefix} DELETE FROM public.contacts WHERE id = '${f.contacts.c_in}';`)
    const verify = psql(`SELECT COALESCE(notes, '<null>') FROM public.contacts WHERE id = '${f.contacts.c_in}';`)
    check(`${tag} authenticated UPDATE/DELETE on contacts: no effect`,
      verify.ok && verify.out.trim() === "<null>", verify.ok ? verify.out.trim() : verify.err.trim())
  }

  // Service role (postgres connection bypasses RLS) unaffected
  const svc = psql(`SELECT count(*) FROM public.contacts WHERE phone LIKE 'rls-fixture-%';`)
  check("service role reads all fixture contacts (bypasses RLS)",
    svc.ok && svc.out.trim() === String(FIXTURE_CONTACTS), svc.ok ? `got ${svc.out.trim()}` : svc.err.trim())
  const rt = psql(`INSERT INTO public.contacts (id, program_id, name, phone) VALUES (gen_random_uuid(), 'folk', '${TAG} svc roundtrip', 'rls-fixture-svc-roundtrip');`)
  check("service role INSERT succeeds", rt.ok, rt.ok ? "ok" : rt.err.trim())
  psql(`DELETE FROM public.contacts WHERE phone = 'rls-fixture-svc-roundtrip';`)

  // Caller with no public.users row: zero rows
  const orphanClaims = `{"sub":"${crypto.randomUUID()}","role":"authenticated","aud":"authenticated"}`
  const orphan = psql(`SET ROLE authenticated; SET request.jwt.claims = '${orphanClaims}'; SELECT count(*) FROM public.contacts;`)
  check("caller with no users row: zero rows",
    orphan.ok && orphan.out.trim() === "0", orphan.ok ? `got ${orphan.out.trim()}` : orphan.err.trim())
}

// ===========================================================================
// Main
// ===========================================================================
const cleanupOnly = process.argv.includes("--cleanup")
const forcedMode = process.argv.includes("--sql") ? "sql" : process.argv.includes("--http") ? "http" : null
const mode = forcedMode ?? ((await httpReachable()) ? "http" : "sql")

if (mode === "sql") {
  console.log("NOTE: HTTP to the project host is unreachable from this environment;")
  console.log("      using the documented SQL fallback (psql probes with SET ROLE authenticated")
  console.log("      + request.jwt.claims sub = fixture user id) per the story spec.")
}

try {
  if (mode === "http") {
    const { admin } = httpClients()
    await httpCleanup(admin)
    if (!cleanupOnly) {
      const fx = buildFixtureIds()
      await httpSeed(admin, fx)
      try {
        await httpVerify(admin, fx)
      } finally {
        await httpCleanup(admin)
      }
    }
  } else {
    sqlCleanup()
    if (!cleanupOnly) {
      const fx = buildFixtureIds()
      try {
        const maps = sqlVerify(fx)
        await sqlRunAssertions(fx, maps)
        sqlWriteProbes(fx)
      } finally {
        sqlCleanup()
      }
    }
  }
} catch (err) {
  console.error(`FATAL: ${err.message}`)
  process.exit(2)
}

if (!cleanupOnly) {
  const passed = results.filter((r) => r.pass).length
  const failed = results.filter((r) => !r.pass)
  console.log(`\n=== RLS verification matrix (mode: ${mode}) ===`)
  for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.pass ? "" : `  (${r.detail})`}`)
  console.log(`\n${passed}/${results.length} passed`)
  if (failed.length > 0) process.exit(1)
} else {
  console.log("Fixture cleanup complete.")
}
