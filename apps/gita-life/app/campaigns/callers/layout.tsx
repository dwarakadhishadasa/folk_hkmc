import type { ReactNode } from "react"

import { requireCampaignAdmin } from "@/lib/dialer/scope"
import { refuseBeforeLoading } from "@/lib/section-gate"

import { getCampaignStaff } from "../staff"

export default async function CampaignCallersLayout({ children }: { children: ReactNode }) {
  await refuseBeforeLoading("/campaigns/callers", async () => requireCampaignAdmin(await getCampaignStaff()))

  return children
}
