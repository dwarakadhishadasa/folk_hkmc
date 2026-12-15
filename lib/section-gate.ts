import "server-only"

import { redirect } from "next/navigation"

import { AuthzError } from "@/lib/authz"

/**
 * Answers a refusal from a layout above a `loading.tsx`.
 *
 * A loading frame streams as a 200, so once it is sent the page beneath it can
 * no longer answer with a redirect. Any other failure is left to the page, which
 * reads the same cached context and reports it.
 */
export async function refuseBeforeLoading(path: string, check: () => Promise<unknown>): Promise<void> {
  try {
    await check()
  } catch (error) {
    if (!(error instanceof AuthzError)) {
      return
    }

    if (error.status === 401) {
      redirect(`/login?redirect=${path}`)
    }

    if (error.status === 403) {
      redirect("/auth/error?code=staff-authorization-failed")
    }
  }
}
