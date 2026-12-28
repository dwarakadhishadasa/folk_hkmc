import "server-only"

import type { User } from "@supabase/supabase-js"
import type { createSupabaseAdminClient } from "@/lib/supabase/admin"

/**
 * The sign-in account for an email, in any program.
 *
 * Supabase Auth has no look-up by email, so this reads every page. FOLK and
 * Gita Life share the accounts, and stopping at the first page would report a
 * person further down the list as having none.
 */
export async function findSupabaseUserByEmail(
  supabaseAdmin: ReturnType<typeof createSupabaseAdminClient>,
  email: string,
): Promise<User | null> {
  const normalizedEmail = email.trim().toLowerCase()
  let page = 1

  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) {
      throw error
    }

    const user = data.users.find((candidate) => candidate.email?.trim().toLowerCase() === normalizedEmail)
    if (user || !data.nextPage) {
      return user || null
    }

    page = data.nextPage
  }
}
