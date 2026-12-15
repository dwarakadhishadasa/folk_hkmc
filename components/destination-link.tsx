"use client"

import { useState, useTransition, type ComponentProps, type ComponentType, type ReactNode } from "react"
import Link, { useLinkStatus } from "next/link"
import { useRouter } from "next/navigation"

import {
  AssignContactsLoading,
  AssignHeaderSkeleton,
} from "@/apps/folk/app/_components/loading/assign-contacts-loading"
import {
  CallQueueSkeleton,
  CampaignCallersSkeleton,
  CampaignReportsSkeleton,
  CampaignsOverviewSkeleton,
  CompletedCampaignSkeleton,
} from "@/apps/folk/app/_components/loading/campaign-skeletons"
import { LiveSessionSkeleton } from "@/apps/folk/app/_components/loading/live-session-skeleton"
import {
  SessionDetailSkeleton,
  SessionsOverviewSkeleton,
} from "@/apps/folk/app/_components/loading/session-skeletons"
import { DestinationLoading } from "@/components/destination-loading"
import { currentProgramProfile } from "@/lib/current-program"

interface DestinationRecord {
  /** The session's or campaign's own name, shown while the rest of it is read. */
  recordName?: string
  /** A completed campaign opens as its report instead of the assignment grid. */
  completed?: boolean
}

const SECTION_FRAMES: Record<string, ComponentType> = {
  "/sessions": SessionsOverviewSkeleton,
  "/campaigns": CampaignsOverviewSkeleton,
  "/campaigns/new": CampaignsOverviewSkeleton,
  "/campaigns/callers": CampaignCallersSkeleton,
  "/campaigns/reports": CampaignReportsSkeleton,
  "/campaigns/assignments": CallQueueSkeleton,
}

/** The loading frame of a Sessions or Campaign page; `null` for every other path. */
function destinationFrame(href: string, { recordName, completed }: DestinationRecord): ReactNode {
  const path = href.split(/[?#]/, 1)[0] ?? ""
  const SectionFrame = SECTION_FRAMES[path]

  if (SectionFrame) {
    return <SectionFrame />
  }

  if (path.startsWith("/sessions/")) {
    return path.endsWith("/live") ? <LiveSessionSkeleton /> : <SessionDetailSkeleton name={recordName} />
  }

  if (path.startsWith("/campaigns/")) {
    return (
      <>
        <AssignHeaderSkeleton name={recordName} hasEndDate={!completed} />
        {completed ? <CompletedCampaignSkeleton /> : <AssignContactsLoading />}
      </>
    )
  }

  return null
}

function OpeningDestination({ href, ...record }: DestinationRecord & { href: string }) {
  // The frames draw FOLK's pages; Gita Life serves different ones at these paths.
  const frame = currentProgramProfile.id === "folk" ? destinationFrame(href, record) : null

  return frame ? <DestinationLoading>{frame}</DestinationLoading> : null
}

/** Inside a `Link`: the page it opens, from the click until the route commits. */
export function PendingDestination(props: DestinationRecord & { href: string }) {
  const { pending } = useLinkStatus()

  return pending ? <OpeningDestination {...props} /> : null
}

/** A link into Sessions or Campaign that shows its page's loading frame from the click. */
export function DestinationLink({
  recordName,
  completed,
  children,
  ...props
}: DestinationRecord & Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return (
    <Link {...props}>
      {children}
      <PendingDestination href={props.href} recordName={recordName} completed={completed} />
    </Link>
  )
}

/**
 * The same feedback for a control that is not a link, or whose link unmounts on
 * the click, such as a menu item. Render `openingDestination` beside the control.
 */
export function useDestination(record: DestinationRecord = {}) {
  const router = useRouter()
  const [href, setHref] = useState("")
  const [isOpening, startOpening] = useTransition()

  const openDestination = (next: string) => {
    setHref(next)
    startOpening(() => router.push(next))
  }

  return {
    openDestination,
    openingDestination: isOpening ? <OpeningDestination href={href} {...record} /> : null,
  }
}
