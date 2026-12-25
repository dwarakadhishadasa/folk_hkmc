import { SECTION_TITLE_CLASS } from "@/components/section-page-header"
import { cn } from "@/lib/utils"

import { LoadingRegion } from "./loading-region"
import {
  BarsSkeleton,
  ListSkeleton,
  PageHeaderSkeleton,
  PanelSkeleton,
  RankedListSkeleton,
  StatTilesSkeleton,
  TextSkeleton,
  TrendSkeleton,
} from "./overview-skeletons"
import { Skeleton } from "./skeleton"

export function SessionsOverviewSkeleton() {
  return (
    <LoadingRegion label="Opening sessions" className="flex flex-col gap-5">
      <PageHeaderSkeleton title="Sessions" controls={["hidden w-44 md:block", "w-36"]} />
      <StatTilesSkeleton count={4} className="md:grid-cols-4" captionClassName="hidden md:flex" />

      <div className="flex flex-col gap-4">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <PanelSkeleton className="lg:min-h-[438px]">
            <TrendSkeleton className="min-h-[196px]" />
          </PanelSkeleton>
          <PanelSkeleton>
            <RankedListSkeleton />
          </PanelSkeleton>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <PanelSkeleton className="min-h-[344px]">
            <BarsSkeleton />
          </PanelSkeleton>
          <PanelSkeleton className="min-h-[344px]">
            <TrendSkeleton />
          </PanelSkeleton>
        </div>
      </div>
    </LoadingRegion>
  )
}

export function SessionDetailSkeleton({ name }: { name?: string }) {
  return (
    <LoadingRegion label={`Opening ${name ?? "the session"}`} className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <TextSkeleton line="h-5" className="w-24" />
        <div>
          {name ? (
            <p className={cn(SECTION_TITLE_CLASS, "truncate")}>{name}</p>
          ) : (
            <Skeleton className="h-6 w-56 max-w-full" />
          )}
          <TextSkeleton line="mt-1 h-4" className="w-64" />
        </div>
      </div>
      <StatTilesSkeleton count={3} className="grid-cols-3 gap-2" captionClassName="hidden md:flex" />
      <PanelSkeleton>
        <ListSkeleton rows={7} />
      </PanelSkeleton>
    </LoadingRegion>
  )
}
