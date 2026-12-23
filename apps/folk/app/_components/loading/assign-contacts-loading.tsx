import { LoaderCard } from "@/components/loading-veil"
import { SECTION_TITLE_CLASS } from "@/components/section-page-header"
import { cn } from "@/lib/utils"

import { ShimmerEffect } from "./shimmer-effect"
import { Skeleton, SkeletonText } from "./skeleton"

export function AssignHeaderSkeleton({
  name,
  hasEndDate = true,
}: {
  name?: string
  hasEndDate?: boolean
}) {
  return (
    <div className="flex items-start gap-4">
      <Skeleton className="size-10 shrink-0 rounded-full" />
      <div className="flex min-h-10 min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
        {name ? (
          <p className={cn(SECTION_TITLE_CLASS, "min-w-0 flex-1 basis-full truncate py-0.5 lg:basis-0")}>{name}</p>
        ) : (
          <div className="flex-1 basis-full py-1 lg:basis-0">
            <Skeleton className="h-6 w-56 max-w-full" />
          </div>
        )}
        {hasEndDate ? (
          <>
            <Skeleton className="h-9 w-48 shrink-0 rounded-lg" />
            <Skeleton className="h-9 w-36 shrink-0 rounded-lg" />
          </>
        ) : null}
      </div>
    </div>
  )
}

/** The grid waits behind a loader card; the assignment panel beside it shimmers. */
export function AssignContactsLoading() {
  return (
    <div
      aria-busy="true"
      data-assign-contacts-loading=""
      className="flex h-[calc(var(--app-viewport-height,100dvh)_-_200px)] min-h-[420px] items-stretch overflow-hidden border border-[var(--border)] bg-card"
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="h-12 shrink-0 border-b border-[var(--border)] bg-muted/40" />
        <div className="flex flex-1 items-center justify-center p-4">
          <LoaderCard label="Preparing your campaign" detail="Gathering contacts and callers" />
        </div>
      </div>

      <div
        aria-hidden="true"
        className="relative hidden w-[408px] shrink-0 flex-col overflow-hidden border-l border-[var(--border)] lg:flex"
      >
        <div className="border-b border-[var(--border)] px-4 py-4">
          <Skeleton className="h-4 w-24 rounded-full" />
        </div>
        <div className="flex flex-1 flex-col gap-5 p-4">
          <SkeletonText lines={2} />
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className="h-3.5 flex-1 rounded-full" />
              <Skeleton className="h-8 w-[100px] shrink-0 rounded-lg" />
            </div>
          ))}
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="mt-auto h-10 w-full rounded-lg" />
        </div>
        <ShimmerEffect />
      </div>
    </div>
  )
}
