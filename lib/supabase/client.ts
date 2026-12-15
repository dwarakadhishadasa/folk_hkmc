"use client"

import { createBrowserClient } from "@supabase/ssr"
import {
  getSupabaseAuthCookieName,
  getSupabaseBrowserKey,
  getSupabaseBrowserUrl,
} from "@/lib/supabase/env"

export function createSupabaseBrowserClient() {
  return createBrowserClient(getSupabaseBrowserUrl(), getSupabaseBrowserKey(), {
    cookieOptions: { name: getSupabaseAuthCookieName() },
  })
}
