import type { ComponentProps, ComponentType } from "react"
import type Link from "next/link"

import { cn } from "@/lib/utils"
import type { StaffRole } from "@hkmc/data-contracts"

import { campaignNavItems } from "./campaign-nav"

/**
 * The underline strip on its own, for the sub-nav and for the loading frames
 * that stand in for the pages it opens. The two differ only in their links.
 */
export function CampaignTabStrip({
  role,
  activeHref,
  tabLink: TabLink,
}: {
  role: StaffRole
  activeHref: string | null
  tabLink: ComponentType<Omit<ComponentProps<typeof Link>, "href"> & { href: string }>
}) {
  return (
    <ul className="flex w-full flex-wrap items-start gap-x-8 gap-y-2 border-b border-[var(--tab-border)]">
      {campaignNavItems(role, "desktop").map((item) => {
        const isActive = item.href === activeHref

        return (
          <li key={item.href} className="flex">
            <TabLink
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "border-b-2 border-transparent px-0 pb-2.5 text-[13px] font-medium whitespace-nowrap text-[var(--tab-inactive-text)] transition-colors hover:text-[var(--tab-active-text)]",
                isActive && "border-[var(--tab-active-underline)] font-semibold text-[var(--tab-active-text)]",
              )}
            >
              {item.label}
            </TabLink>
          </li>
        )
      })}
    </ul>
  )
}
