import type { ReactNode } from "react"

import { ContactsSectionColumn } from "@/components/contacts/contacts-section-frame"
import { requireContactsSectionStaff } from "@/lib/contacts/section-server"

/** Refuses above the loading frame: once that is sent, the page can no longer redirect. */
export default async function ContactsOverviewLayout({ children }: { children: ReactNode }) {
  const staff = await requireContactsSectionStaff({ redirectTo: "/contacts" })

  return <ContactsSectionColumn staff={staff}>{children}</ContactsSectionColumn>
}
