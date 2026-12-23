"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

import {
  AssignContactsLoading,
  AssignContactsPhoneLoading,
} from "@/apps/folk/app/_components/loading/assign-contacts-loading"
import { AssignContactsSelect } from "@/components/campaign/assign-contacts-select"
import type {
  AssignableCallerView,
  AssignableContactView,
  AssigningCampaignView,
  LocationOption,
} from "@/components/campaign/assign-contacts-types"
import { AssignContactsPhone } from "@/components/campaign/phone/assign-contacts-phone"
import type { SavedGridView } from "@/components/grid/saved-view-types"
import { useDeviceView } from "@/hooks/use-mobile"

/**
 * Contacts, as read for one opening of this page, that have been given callers since.
 *
 * Going Back to a page shows what was read for it the first time, down to the
 * very same objects. For these that would be a campaign that has not started.
 */
const sharedOut = new WeakSet<readonly AssignableContactView[]>()

/**
 * Choosing contacts and callers: the grid on a desktop, one step at a time on a phone.
 *
 * Only the arrangement that is shown is mounted. Hiding the other in CSS would
 * still run its fetches and its selection behind a display rule. The server
 * cannot know which one that is, so until the browser says, the loading frame
 * stays up: it is drawn for both widths.
 */
export function AssignContactsSurface({
  campaign,
  contacts,
  callers,
  locations,
  views,
  lastViewId,
  currentUserId,
  yourName,
}: {
  campaign: AssigningCampaignView
  contacts: AssignableContactView[]
  callers: AssignableCallerView[]
  locations: LocationOption[]
  views: SavedGridView[]
  lastViewId: string | null
  currentUserId: string
  yourName: string
}) {
  const router = useRouter()
  const device = useDeviceView()
  // Decided once, on opening: the phone's steps are still on show when they share the contacts out.
  const [outdated] = useState(() => (sharedOut.has(contacts) ? contacts : null))
  const isOutdated = outdated === contacts
  // A cancelled campaign is only looked at, and on a phone the page says so itself.
  const isOpen = campaign.status !== "CANCELLED"

  useEffect(() => {
    if (isOutdated) {
      router.refresh()
    }
  }, [isOutdated, router])

  if (device === "desktop" && !isOutdated) {
    return (
      <AssignContactsSelect
        campaignId={campaign.id}
        campaignStatus={campaign.status}
        contacts={contacts}
        callers={callers}
        locations={locations}
        views={views}
        lastViewId={lastViewId}
        currentUserId={currentUserId}
      />
    )
  }

  if (device === "mobile" && !isOutdated) {
    return isOpen ? (
      <AssignContactsPhone
        campaign={campaign}
        contacts={contacts}
        callers={callers}
        locations={locations}
        views={views}
        currentUserId={currentUserId}
        yourName={yourName}
        onSharedOut={() => sharedOut.add(contacts)}
      />
    ) : null
  }

  return (
    <>
      <AssignContactsLoading />
      {isOpen ? (
        <AssignContactsPhoneLoading
          name={campaign.name}
          endDay={campaign.campaignDate}
          running={isOutdated || campaign.status === "ACTIVE"}
        />
      ) : null}
    </>
  )
}
