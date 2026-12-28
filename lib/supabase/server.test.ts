import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => undefined }),
}))

import { createSupabaseServerClient } from "@/lib/supabase/server"

/** The program each request to the database named. */
let named: Array<string | null> = []

beforeEach(() => {
  named = []
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "a-public-key")
  vi.stubGlobal("fetch", async (_url: string, request?: RequestInit) => {
    named.push(new Headers(request?.headers).get("x-program-id"))
    return new Response("[]", { headers: { "content-type": "application/json" } })
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

/**
 * Without the header the database falls back to a person's first record, so
 * someone in both programs would be shown FOLK's contacts inside Gita Life.
 */
describe("createSupabaseServerClient", () => {
  it.each(["folk", "gita-life"])("names %s in every read", async (program) => {
    vi.stubEnv("PROGRAM_ID", program)

    const supabase = await createSupabaseServerClient()
    await supabase.from("contacts").select("id")
    await supabase.rpc("sessions_visible")

    expect(named).toEqual([program, program])
  })
})
