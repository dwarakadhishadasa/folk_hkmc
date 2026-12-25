import type { ReactNode } from "react"

import { requireRole } from "@/lib/authz"
import { refuseBeforeLoading } from "@/lib/section-gate"

import { getSessionsStaff } from "../staff"

export default async function SessionsOverviewLayout({ children }: { children: ReactNode }) {
  await refuseBeforeLoading("/sessions", async () =>
    requireRole(await getSessionsStaff(), ["Admin", "Preacher", "Assistant"]),
  )

  return children
}
