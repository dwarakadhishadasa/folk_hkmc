import { ContactsTabStrip } from "@/components/contacts/contacts-tab-strip"
import { cn } from "@/lib/utils"

import { LoadingRegion } from "./loading-region"
import {
  BAR_WIDTHS,
  FrameTabLink,
  NAME_WIDTHS,
  PageHeaderSkeleton,
  PanelHeadSkeleton,
  PanelSkeleton,
  StatTilesSkeleton,
  TextSkeleton,
  TrendSkeleton,
} from "./overview-skeletons"
import { Skeleton, SkeletonAvatar } from "./skeleton"

/** A card's year and month selects. */
function MonthYearFilterSkeleton() {
  return (
    <div className="flex shrink-0 gap-1.5">
      <Skeleton className="h-8 w-[79px]" />
      <Skeleton className="h-8 w-[92px]" />
    </div>
  )
}

/** A card's small print. `second` says where its sentence needs another line. */
function FootnoteSkeleton({ second }: { second?: string }) {
  return (
    <div className="mt-auto border-t border-[var(--border)] pt-3">
      <TextSkeleton line="h-4" className="h-2 w-11/12" />
      {second === undefined ? null : <TextSkeleton line={cn("h-4", second)} className="h-2 w-1/3" />}
    </div>
  )
}

function MonthTilesSkeleton() {
  return (
    <div className="grid grid-cols-3 gap-1.5 @[420px]:grid-cols-6">
      {Array.from({ length: 6 }, (_, month) => (
        <div key={month} className="rounded-lg border border-[var(--border)] px-2.5 py-2">
          <TextSkeleton line="h-[15px]" className="h-2 w-6" />
          <Skeleton className="mt-1 h-[18px] w-8" />
        </div>
      ))}
    </div>
  )
}

function CollectorRowsSkeleton() {
  return (
    <div className="flex flex-col gap-1">
      {NAME_WIDTHS.map((width, index) => (
        <div key={width} className="flex items-center gap-3 py-2">
          <SkeletonAvatar size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex h-5 items-center justify-between gap-3">
              <Skeleton className={cn("h-2.5 rounded-full", width)} />
              <Skeleton className="h-4 w-14 shrink-0" />
            </div>
            <Skeleton className={cn("mt-1.5 h-1.5 rounded-full", BAR_WIDTHS[index])} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Labels and figures, each over the meter that measures it. */
function MeterRowsSkeleton({
  rows,
  className,
  line,
  marker,
  meter,
}: {
  rows: number
  className: string
  line: string
  marker?: string
  meter: string
}) {
  return (
    <div className="flex flex-col gap-1">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={cn("flex flex-col", className)}>
          <div className={cn("flex items-center gap-2.5", line)}>
            {marker ? <Skeleton className={cn("shrink-0 rounded-full", marker)} /> : null}
            <Skeleton className={cn("h-2.5 rounded-full", NAME_WIDTHS[index % NAME_WIDTHS.length])} />
            <Skeleton className="ml-auto h-4 w-14 shrink-0" />
          </div>
          <Skeleton className={cn("rounded-full", meter, BAR_WIDTHS[index % BAR_WIDTHS.length])} />
        </div>
      ))}
    </div>
  )
}

export function ContactsOverviewSkeleton() {
  return (
    <LoadingRegion label="Opening contacts" className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-3">
        <PageHeaderSkeleton title="Overview" titleClassName="py-0.5 md:py-0" />
        <div aria-hidden="true" className="hidden md:block">
          <ContactsTabStrip pathname="/contacts" tabLink={FrameTabLink} />
        </div>
      </div>

      {/* The real cards scroll inside this column, so it keeps their scrollbar's width. */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-4">
        <StatTilesSkeleton
          count={4}
          className="shrink-0 grid-rows-[auto_minmax(122px,auto)] md:grid-cols-4 md:grid-rows-none"
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <PanelSkeleton
            head={
              <PanelHeadSkeleton
                title="w-[178px]"
                subtitle={<TextSkeleton line="mt-0.5 h-[18px]" className="w-[164px]" />}
              />
            }
          >
            <div className="@container flex flex-1 flex-col gap-4">
              <TrendSkeleton className="hidden h-[132px] flex-none md:block" />
              <MonthTilesSkeleton />
              <FootnoteSkeleton />
            </div>
          </PanelSkeleton>

          <PanelSkeleton
            head={
              <PanelHeadSkeleton
                title="w-[167px]"
                subtitle={
                  <>
                    <TextSkeleton line="mt-0.5 h-[18px]" className="w-[420px]" />
                    <TextSkeleton line="h-[18px] sm:hidden" className="w-1/3" />
                  </>
                }
                control={<MonthYearFilterSkeleton />}
              />
            }
          >
            <div className="flex flex-1 flex-col gap-1">
              <CollectorRowsSkeleton />
              <FootnoteSkeleton second="sm:hidden" />
            </div>
          </PanelSkeleton>
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <PanelSkeleton
            head={
              <PanelHeadSkeleton
                title="w-[131px]"
                subtitle={<TextSkeleton line="mt-0.5 h-[18px]" className="w-[274px]" />}
                control={<MonthYearFilterSkeleton />}
              />
            }
          >
            <div className="flex flex-1 flex-col gap-1">
              <MeterRowsSkeleton rows={3} className="gap-2 py-2.5" line="h-7" marker="size-7" meter="h-2" />
              <FootnoteSkeleton second="sm:max-xl:hidden" />
            </div>
          </PanelSkeleton>

          <PanelSkeleton
            head={
              <PanelHeadSkeleton
                title="w-[161px]"
                subtitle={<TextSkeleton line="mt-0.5 h-[18px]" className="w-[299px]" />}
                control={<MonthYearFilterSkeleton />}
              />
            }
          >
            <div className="flex flex-col gap-3">
              <Skeleton className="h-2.5 rounded-full" />
              <MeterRowsSkeleton rows={4} className="gap-1.5 py-1.5" line="h-5" marker="size-2" meter="h-1" />
            </div>
          </PanelSkeleton>

          <PanelSkeleton
            className="hidden md:flex"
            head={
              <PanelHeadSkeleton
                title="w-[98px]"
                subtitle={<TextSkeleton line="mt-0.5 h-[18px]" className="w-[71px]" />}
              />
            }
          >
            <MeterRowsSkeleton rows={3} className="gap-2 py-2.5" line="h-6" meter="h-1.5" />
          </PanelSkeleton>
        </div>
      </div>
    </LoadingRegion>
  )
}
