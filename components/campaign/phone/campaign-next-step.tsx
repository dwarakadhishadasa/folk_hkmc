"use client"

import { useSyncExternalStore } from "react"
import { ChevronRight } from "lucide-react"

import { picksKey, readPicks } from "@/components/campaign/phone/kept-picks"
import { LINK_INK } from "@/components/campaign/phone/step-ui"
import { nextStepText } from "@/components/campaign/phone/step-words"
import { cn } from "@/lib/utils"

/** The picks change only while this page is out of sight, so there is nothing to listen for. */
const neverChanges = () => () => {}

/** Where a tap on the campaign's card leads, contacts already chosen on this phone included. */
export function CampaignNextStep({
  campaignId,
  userId,
  status,
  assigned,
}: {
  campaignId: string
  userId: string
  status: string
  assigned: number
}) {
  const kept = useSyncExternalStore(
    neverChanges,
    () => readPicks(picksKey(userId, campaignId))?.contactIds.length ?? 0,
    () => 0,
  )

  return (
    <p className={cn("flex items-center gap-1 pt-1 text-sm leading-5 font-semibold", LINK_INK)}>
      {nextStepText({ running: status === "ACTIVE", kept, assigned })}
      <ChevronRight aria-hidden="true" className="size-4" />
    </p>
  )
}
