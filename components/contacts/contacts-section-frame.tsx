import type { ReactNode } from "react"

import { ContactsSectionShell } from "@/components/contacts/contacts-section-shell"
import { summarizeContactsSection } from "@/components/contacts/contacts-types"
import type { ContactsSectionPayload } from "@/components/contacts/contacts-types"
import { Header } from "@/components/header"
import { StaffAuthShell } from "@/components/staff-auth-shell"
import type { StaffContext } from "@/lib/authz"
import { toClientStaff } from "@/lib/staff-dto"

interface ContactsSectionProps {
  title: string
  payload: ContactsSectionPayload
  headerAction?: ReactNode
  phoneAction?: ReactNode
  children: ReactNode
}

/** The section frame every `/contacts*` page shares. */
export function ContactsSectionFrame({
  staff,
  ...section
}: ContactsSectionProps & { staff: StaffContext }) {
  return (
    <ContactsSectionColumn staff={staff}>
      <ContactsSection {...section} />
    </ContactsSectionColumn>
  )
}

/**
 * The header, and the column the section fills beneath it.
 *
 * The height is a bounded column, not the page-scrolling shape Campaigns uses:
 * the grid must own the only scroller on its page, and a page-level scroller
 * above it is the nested scrollbar `grid-scroll-surface.spec.ts` exists to
 * prevent. Overview and Reports scroll inside the same bound instead.
 */
export function ContactsSectionColumn({ staff, children }: { staff: StaffContext; children: ReactNode }) {
  return (
    <StaffAuthShell staff={toClientStaff(staff)}>
      <div className="flex h-[calc(var(--app-viewport-height,100dvh)_-_var(--mobile-app-nav-inset,0px))] flex-col overflow-hidden bg-background">
        <Header />
        <main className="flex min-h-0 w-full flex-1 flex-col px-4 py-6 sm:px-6">{children}</main>
      </div>
    </StaffAuthShell>
  )
}

/** The section's title, counts and tabs, around one page's content. */
export function ContactsSection({ title, payload, headerAction, phoneAction, children }: ContactsSectionProps) {
  const summary = summarizeContactsSection(payload)

  return (
    <ContactsSectionShell
      title={title}
      contactCount={summary.contactCount}
      locationCount={summary.locationCount}
      headerAction={headerAction}
      phoneAction={phoneAction}
    >
      {children}
    </ContactsSectionShell>
  )
}
