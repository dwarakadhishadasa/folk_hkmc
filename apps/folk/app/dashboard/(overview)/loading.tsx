"use client"

import { useSearchParams } from "next/navigation"

import { DashboardSkeleton } from "../../_components/loading/dashboard-skeletons"

export default function DashboardOverviewLoading() {
  return <DashboardSkeleton ownScope={useSearchParams().get("mode") === "preacher"} />
}
