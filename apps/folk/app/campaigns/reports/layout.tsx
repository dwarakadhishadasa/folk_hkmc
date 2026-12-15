import type { ReactNode } from "react"

import { requireCampaignAdmin } from "@/lib/dialer/scope"
import { refuseBeforeLoading } from "@/lib/section-gate"

import { getCampaignStaff } from "../staff"

export default async function CampaignReportsLayout({ children }: { children: ReactNode }) {
  await refuseBeforeLoading("/campaigns/reports", async () => requireCampaignAdmin(await getCampaignStaff()))

  return children
}
