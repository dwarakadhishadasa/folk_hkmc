"use client"

import { usePathname } from "next/navigation"

import { DestinationLink } from "@/components/destination-link"
import type { StaffRole } from "@hkmc/data-contracts"

import { activeHrefFor, campaignNavItems } from "./campaign-nav"
import { CampaignTabStrip } from "./campaign-tab-strip"

/**
 * The Campaign sub-nav.
 *
 * An underline strip rather than a pill row, on the shared tab tokens: the
 * active tab is a 2px underline plus weight, never a new colour, so it stays
 * legible in both themes. It is a **desktop** control — the phone frame
 * (1752) opens the Campaign menu from the page title instead, and five
 * labels wrap onto two rows at 390px. Assignments is phone-only, so this
 * strip never carries it.
 *
 * The destinations come from `campaign-nav.ts`; the surface argument is the
 * one place the desktop strip and the phone menu deliberately differ.
 */
export function CampaignSubNav({ role }: { role: StaffRole }) {
  const pathname = usePathname()
  const items = campaignNavItems(role, "desktop")

  if (items.length === 0) {
    return null
  }

  return (
    <nav aria-label="Campaign" className="hidden w-full shrink-0 md:block">
      <CampaignTabStrip
        role={role}
        activeHref={activeHrefFor(pathname, items)}
        tabLink={DestinationLink}
      />
    </nav>
  )
}
