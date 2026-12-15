import type { ReactNode } from "react"

import { refuseBeforeLoading } from "@/lib/section-gate"

import { getCampaignCaller } from "../staff"

export default async function CampaignAssignmentsLayout({ children }: { children: ReactNode }) {
  await refuseBeforeLoading("/campaigns/assignments", getCampaignCaller)

  return children
}
