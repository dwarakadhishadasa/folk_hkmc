"use client"

import type { ComponentProps } from "react"
import Link from "next/link"

import { CampaignTabStrip } from "@/components/campaign/campaign-tab-strip"
import { useAuth } from "@/lib/auth-context"

import { LoadingRegion } from "./loading-region"
import {
  ListSkeleton,
  PageHeaderSkeleton,
  PanelSkeleton,
  RankedListSkeleton,
  StatTilesSkeleton,
  TextSkeleton,
} from "./overview-skeletons"
import { ShimmerEffect } from "./shimmer-effect"
import { Skeleton } from "./skeleton"

function FrameTabLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} tabIndex={-1} />
}

/**
 * The page's tabs, so another one can be chosen before this one has loaded. The
 * strip can stand in front of a page that still has its own, so only the
 * pointer reaches it.
 */
function CampaignTabs({ activeHref }: { activeHref: string }) {
  const { role } = useAuth()

  return role ? (
    <div aria-hidden="true" className="hidden md:block">
      <CampaignTabStrip role={role} activeHref={activeHref} tabLink={FrameTabLink} />
    </div>
  ) : null
}

export function CampaignsOverviewSkeleton() {
  return (
    <LoadingRegion label="Opening campaigns" className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <PageHeaderSkeleton title="Overview" controls={["w-40", "w-32"]} />
        <CampaignTabs activeHref="/campaigns" />
      </div>
      <div className="flex flex-col gap-4">
        <StatTilesSkeleton count={5} className="md:grid-cols-5" />
        <TextSkeleton line="h-4" className="w-72" />
        <PanelSkeleton>
          <ListSkeleton />
        </PanelSkeleton>
      </div>
    </LoadingRegion>
  )
}

export function CampaignCallersSkeleton() {
  return (
    <LoadingRegion label="Opening callers" className="flex flex-col gap-5">
      <PageHeaderSkeleton title="Callers" />
      <CampaignTabs activeHref="/campaigns/callers" />
      <PanelSkeleton>
        <ListSkeleton rows={8} />
      </PanelSkeleton>
    </LoadingRegion>
  )
}

export function CampaignReportsSkeleton() {
  return (
    <LoadingRegion label="Opening reports" className="flex flex-col gap-5">
      <PageHeaderSkeleton title="Reports" controls={["w-56", "hidden w-32 md:block"]} />
      <CampaignTabs activeHref="/campaigns/reports" />
      <StatTilesSkeleton count={5} className="md:grid-cols-3 xl:grid-cols-5" />
      <TextSkeleton line="h-4" className="w-72" />
      <div className="grid gap-5 md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] md:items-start">
        <PanelSkeleton className="hidden md:flex">
          <div className="flex items-center gap-8 py-2">
            <Skeleton className="size-44 shrink-0 rounded-full [mask-image:radial-gradient(farthest-side,transparent_64%,#000_65%)]" />
            <div className="flex flex-1 flex-col gap-5">
              {["w-full", "w-11/12", "w-4/5", "w-3/4", "w-3/5"].map((width) => (
                <TextSkeleton key={width} line="h-3" className={width} />
              ))}
            </div>
          </div>
        </PanelSkeleton>
        <PanelSkeleton>
          <RankedListSkeleton rows={4} />
        </PanelSkeleton>
      </div>
    </LoadingRegion>
  )
}

/** A completed campaign opens as its report, not as the assignment grid. */
export function CompletedCampaignSkeleton() {
  return (
    <LoadingRegion label="Opening the campaign report" className="flex flex-col gap-5">
      <StatTilesSkeleton count={5} className="md:grid-cols-5" />
      <PanelSkeleton>
        <ListSkeleton />
      </PanelSkeleton>
    </LoadingRegion>
  )
}

/** The caller's phone screen: the campaign picker, the progress line and one call card. */
export function CallQueueSkeleton() {
  return (
    <LoadingRegion
      label="Opening your call queue"
      className="-m-6 flex flex-col gap-3 p-4 md:mx-auto md:my-0 md:w-full md:max-w-[430px]"
    >
      <PageHeaderSkeleton title="Assignments" />
      <Skeleton className="h-[54px] w-full rounded-[10px]">
        <ShimmerEffect />
      </Skeleton>
      <TextSkeleton line="h-8" className="h-1.5 w-full" />
      <div className="relative flex flex-col gap-3 overflow-hidden rounded-xl border border-[var(--border)] bg-card p-3">
        <Skeleton className="h-7 w-48 max-w-full rounded-md" />
        <TextSkeleton line="h-6" className="h-3 w-32" />
        <div className="h-px bg-[var(--border)]" />
        {["w-full", "w-11/12", "w-4/5"].map((width) => (
          <TextSkeleton key={width} line="h-4" className={width} />
        ))}
        <ShimmerEffect />
      </div>
    </LoadingRegion>
  )
}
