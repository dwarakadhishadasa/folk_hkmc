import type { ReactNode } from "react"

import { requireCampaignAdmin } from "@/lib/dialer/scope"
import { refuseBeforeLoading } from "@/lib/section-gate"

import { getCampaignStaff } from "../staff"

export default async function CampaignsOverviewLayout({ children }: { children: ReactNode }) {
  await refuseBeforeLoading("/campaigns", async () => requireCampaignAdmin(await getCampaignStaff()))

  return children
}
