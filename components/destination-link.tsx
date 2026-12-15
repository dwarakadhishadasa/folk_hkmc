"use client"

import { useLayoutEffect, useState, useTransition, type ComponentProps, type ReactNode } from "react"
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
import { ContactsOverviewSkeleton } from "@/apps/folk/app/_components/loading/contacts-skeletons"
import { DashboardSkeleton } from "@/apps/folk/app/_components/loading/dashboard-skeletons"
import { ContactFormSkeleton, InviteSkeleton } from "@/apps/folk/app/_components/loading/form-skeletons"
import { LiveSessionSkeleton } from "@/apps/folk/app/_components/loading/live-session-skeleton"
import {
  SessionDetailSkeleton,
  SessionsOverviewSkeleton,
} from "@/apps/folk/app/_components/loading/session-skeletons"
import { DashboardGlow } from "@/components/dashboard/dashboard-glow"
import { DestinationLoading } from "@/components/destination-loading"
import { PageLoadingVeil } from "@/components/loading-veil"
import { useNavigationFeedback } from "@/components/navigation-feedback-provider"
import { currentProgramProfile } from "@/lib/current-program"

interface DestinationRecord {
  /** The session's or campaign's own name, shown while the rest of it is read. */
  recordName?: string
  /** A completed campaign opens as its report instead of the assignment grid. */
  completed?: boolean
}

const SECTION_FRAMES: Record<string, ReactNode> = {
  "/contacts": <ContactsOverviewSkeleton />,
  "/contact": <ContactFormSkeleton />,
  "/admin/invite": <InviteSkeleton admin />,
  "/volunteers": <InviteSkeleton />,
  "/sessions": <SessionsOverviewSkeleton />,
  "/campaigns": <CampaignsOverviewSkeleton />,
  "/campaigns/new": <CampaignsOverviewSkeleton />,
  "/campaigns/callers": <CampaignCallersSkeleton />,
  "/campaigns/reports": <CampaignReportsSkeleton />,
  "/campaigns/assignments": <CallQueueSkeleton />,
}

/** A form's frame brings its own centred column, so the overlay adds no gutter to it. */
const FRAME_GUTTERS: Record<string, string> = {
  "/dashboard": "px-4 sm:px-6",
  "/contacts": "px-4 sm:px-6",
  "/contact": "p-0",
  "/admin/invite": "p-0",
  "/volunteers": "p-0",
}

/** The loading frame of the page at `path`; `null` for a page that has none. */
function destinationFrame(
  path: string,
  query: URLSearchParams,
  { recordName, completed }: DestinationRecord,
): ReactNode {
  if (path === "/dashboard") {
    return (
      <>
        <DashboardGlow />
        <DashboardSkeleton ownScope={query.get("mode") === "preacher"} />
      </>
    )
  }

  if (SECTION_FRAMES[path]) {
    return SECTION_FRAMES[path]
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

/** What stands in for the page at `path`, frame or loader; `null` for a page that has neither. */
function destinationView(path: string, query: URLSearchParams, record: DestinationRecord): ReactNode {
  // A grid opens behind the loader its figures use, rather than a frame of rows.
  if (path === "/contacts/grid") {
    return (
      <PageLoadingVeil
        label="Opening contacts"
        detail="Gathering the full list"
        className="pointer-events-none"
      />
    )
  }

  const frame = destinationFrame(path, query, record)

  return frame ? <DestinationLoading className={FRAME_GUTTERS[path]}>{frame}</DestinationLoading> : null
}

function OpeningDestination({ href, ...record }: DestinationRecord & { href: string }) {
  const { showOpening } = useNavigationFeedback()
  const { pathname: path, searchParams } = new URL(href, window.location.origin)
  // The frames draw FOLK's pages; Gita Life serves different ones at these paths.
  const view = currentProgramProfile.id === "folk" ? destinationView(path, searchParams, record) : null
  const hasView = view !== null

  // Before paint, so the header never shows its spinner for a page that has a frame.
  useLayoutEffect(() => (hasView ? showOpening(path) : undefined), [hasView, path, showOpening])

  return view
}

/** Inside a `Link`: the page it opens, from the click until the route commits. */
export function PendingDestination(props: DestinationRecord & { href: string }) {
  const { pending } = useLinkStatus()

  return pending ? <OpeningDestination {...props} /> : null
}

/** A link that shows its page's loading frame from the click. */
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
