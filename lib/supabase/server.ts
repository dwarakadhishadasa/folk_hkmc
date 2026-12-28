import "server-only"

import { cookies } from "next/headers"
import { createServerClient } from "@supabase/ssr"
import { resolveProgramId } from "@hkmc/program-config/server"
import { getSupabaseAuthCookieName, getSupabasePublicUrl, getSupabaseServerPublicKey } from "@/lib/supabase/env"

export async function createSupabaseServerClient() {
  const cookieStore = await cookies()

  return createServerClient(getSupabasePublicUrl(), getSupabaseServerPublicKey(), {
    cookieOptions: { name: getSupabaseAuthCookieName() },
    // One person can be staff in both programs. The database's read rules use this
    // to pick their record for this app (`caller_user_id()`).
    global: { headers: { "x-program-id": resolveProgramId() } },
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Server Components cannot set cookies. Route handlers and proxy refresh paths can.
        }
      },
    },
  })
}
