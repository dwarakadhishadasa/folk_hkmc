import type { ComponentProps, ComponentType } from "react"
import type Link from "next/link"

import { CONTACTS_SECTION_TABS, isContactsTabActive } from "@/components/contacts/contact-nav"

/**
 * The underline strip on its own, for the section shell and for the loading
 * frame that stands in for its Overview. The two differ only in their links.
 */
export function ContactsTabStrip({
  pathname,
  tabLink: TabLink,
}: {
  pathname: string
  tabLink: ComponentType<Omit<ComponentProps<typeof Link>, "href"> & { href: string }>
}) {
  return (
    <div className="flex w-full flex-wrap items-center justify-start gap-x-8 gap-y-2 border-b border-[var(--tab-border)]">
      {CONTACTS_SECTION_TABS.map((tab) => {
        const active = isContactsTabActive(pathname, tab.href)

        return (
          <TabLink
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "border-b-2 border-[var(--tab-active-underline)] pb-2.5 text-[13px] font-semibold whitespace-nowrap text-[var(--tab-active-text)]"
                : "border-b-2 border-transparent pb-2.5 text-[13px] font-medium whitespace-nowrap text-[var(--tab-inactive-text)] transition-colors hover:text-[var(--tab-active-text)]"
            }
          >
            {tab.label}
          </TabLink>
        )
      })}
    </div>
  )
}
