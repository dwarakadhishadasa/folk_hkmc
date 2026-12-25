import type { ReactNode } from "react"

import { DashboardShell } from "@/components/dashboard/dashboard-route"

export default function DashboardOverviewLayout({ children }: { children: ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>
}
