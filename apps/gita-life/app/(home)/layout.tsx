import type { ReactNode } from "react"

import { AuthzError, getStaffContext } from "@/lib/authz"
import { toClientStaff, type ClientStaff } from "@/lib/staff-dto"

import { HomeAuthShell } from "./home-auth-shell"

export const dynamic = "force-dynamic"

/** Home is public, so an unresolved session is not an error: it means the anonymous header. */
async function loadHomeStaff(): Promise<ClientStaff | null> {
  try {
    return toClientStaff(await getStaffContext())
  } catch (error) {
    if (!(error instanceof AuthzError) || error.status >= 500) {
      console.error("[home] staff resolution failed", error)
    }

    return null
  }
}

export default async function HomeLayout({ children }: { children: ReactNode }) {
  return <HomeAuthShell staff={await loadHomeStaff()}>{children}</HomeAuthShell>
}
