import { LoadingRegion } from "./loading-region"
import { ShimmerEffect } from "./shimmer-effect"
import { Skeleton } from "./skeleton"

const CARD_CLASS = "relative overflow-hidden rounded-lg border border-border bg-card shadow-overlay"

function PanelHeaderSkeleton() {
  return (
    <div className="relative z-10 space-y-2.5 overflow-hidden bg-panel-header px-6 py-5">
      <Skeleton className="h-4 w-44 rounded-full bg-white/25" />
      <Skeleton className="h-3 w-60 max-w-full rounded-full bg-white/15" />
      <ShimmerEffect className="via-white/20" />
    </div>
  )
}

export function LiveSessionSkeleton() {
  return (
    <LoadingRegion label="Opening live attendance" className="flex flex-col gap-5">
      <Skeleton className="h-4 w-24 rounded-full" />

      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-3">
            <Skeleton className="h-8 w-60 max-w-full rounded-lg" />
            <Skeleton className="h-4 w-40 rounded-full" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-20 rounded-full" />
            <Skeleton className="h-10 w-28 rounded-full" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className={CARD_CLASS}>
            <PanelHeaderSkeleton />
            <div className="flex min-h-[356px] flex-col items-center justify-center gap-4 p-6">
              <Skeleton className="size-[252px] rounded-lg" />
              <Skeleton className="h-9 w-40 rounded-full" />
              <div className="grid w-full max-w-[250px] grid-cols-2 gap-2">
                <Skeleton className="h-10 rounded-full" />
                <Skeleton className="h-10 rounded-full" />
              </div>
            </div>
            <ShimmerEffect />
          </div>

          <div className={CARD_CLASS}>
            <PanelHeaderSkeleton />
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="flex items-center gap-3 rounded-lg p-3">
                  <Skeleton className="size-9 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-2/5 rounded-full" />
                    <Skeleton className="h-3 w-1/4 rounded-full" />
                  </div>
                  <Skeleton className="h-3 w-14 rounded-full" />
                </div>
              ))}
            </div>
            <ShimmerEffect />
          </div>
        </div>
      </div>
    </LoadingRegion>
  )
}
