import type { ComponentProps, ReactNode } from "react"
import Link from "next/link"

import { SECTION_TITLE_CLASS } from "@/components/section-page-header"
import { STAT_TILE_CLASS } from "@/components/stat-tile"
import { cn } from "@/lib/utils"

import { ShimmerEffect } from "./shimmer-effect"
import { Skeleton } from "./skeleton"

export const NAME_WIDTHS = ["w-40", "w-52", "w-36", "w-48", "w-44"]
export const BAR_WIDTHS = ["w-full", "w-11/12", "w-4/5", "w-3/4", "w-3/5"]

/**
 * One line of text to come. `line` is the height of the real text's line box,
 * so nothing moves when the text takes its place.
 */
export function TextSkeleton({ line, className }: { line: string; className?: string }) {
  return (
    <div className={cn("flex items-center", line)}>
      <Skeleton className={cn("h-2.5 max-w-full rounded-full", className)} />
    </div>
  )
}

/**
 * A frame's own tab. The strip can stand in front of a page that still has its
 * own, so only the pointer reaches it.
 */
export function FrameTabLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} tabIndex={-1} />
}

/** The page's real title; its scope line and controls are still being read. */
export function PageHeaderSkeleton({
  title,
  titleClassName,
  meta = false,
  controls = [],
}: {
  title: string
  titleClassName?: string
  /** A third, smaller line under the scope line. */
  meta?: boolean
  controls?: string[]
}) {
  return (
    <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className={cn(SECTION_TITLE_CLASS, "truncate", titleClassName)}>{title}</p>
        <TextSkeleton line="mt-0.5 h-4" className="w-44" />
        {meta ? <TextSkeleton line="mt-1 h-[16.5px]" className="h-2 w-24" /> : null}
      </div>
      {controls.length > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {controls.map((className) => (
            <Skeleton key={className} className={cn("h-10 rounded-lg", className)}>
              <ShimmerEffect />
            </Skeleton>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function StatTilesSkeleton({
  count,
  className,
  captionClassName,
}: {
  count: number
  className?: string
  captionClassName?: string
}) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 md:gap-4", className)}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={STAT_TILE_CLASS}>
          <TextSkeleton line="h-4" className="w-20" />
          <Skeleton className="h-6 w-14 rounded-md md:h-8 md:w-20" />
          <TextSkeleton line={cn("h-[18px]", captionClassName)} className="w-28" />
          <Skeleton className="absolute top-4 right-4 hidden size-8 rounded-lg md:block" />
          <ShimmerEffect />
        </div>
      ))}
    </div>
  )
}

/**
 * A `SectionCard` title row drawn at the real text's widths, so a control wraps
 * beneath the title at the same card widths as the real one.
 */
export function PanelHeadSkeleton({
  title,
  subtitle,
  control,
}: {
  title: string
  subtitle?: ReactNode
  control?: ReactNode
}) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <TextSkeleton line="h-[22.5px]" className={cn("h-3.5", title)} />
        {subtitle}
      </div>
      {control}
    </div>
  )
}

/** The `SectionCard` shell, with its title row still to come. */
export function PanelSkeleton({
  className,
  head,
  children,
}: {
  className?: string
  head?: ReactNode
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-card p-4 md:p-5",
        className,
      )}
    >
      {head ?? (
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <TextSkeleton line="h-[22px]" className="h-3.5 w-36" />
            <TextSkeleton line="mt-0.5 h-[18px]" className="w-60" />
          </div>
          <Skeleton className="h-5 w-14 shrink-0 rounded-full" />
        </div>
      )}
      {children}
      <ShimmerEffect />
    </div>
  )
}

export function TrendSkeleton({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 160"
      preserveAspectRatio="none"
      className={cn("w-full flex-1 text-foreground/12", className)}
    >
      <path
        fill="currentColor"
        d="M0 120C30 112 50 70 92 74C132 78 150 124 190 116C234 107 252 40 296 46C336 52 358 88 400 62V160H0Z"
      />
    </svg>
  )
}

export function BarsSkeleton() {
  return (
    <div className="flex flex-1 flex-col justify-evenly gap-4">
      {BAR_WIDTHS.slice(1).map((width) => (
        <div key={width} className="flex items-center gap-3">
          <Skeleton className="h-2.5 w-20 shrink-0 rounded-full" />
          <div className="flex-1">
            <Skeleton className={cn("h-4 rounded-md", width)} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function RankedListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-1 flex-col gap-1">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex flex-col gap-3 px-2 py-3">
          <div className="flex items-center gap-2">
            <Skeleton className="size-5 shrink-0 rounded-full" />
            <Skeleton className={cn("h-3 rounded-full", NAME_WIDTHS[index % NAME_WIDTHS.length])} />
            <Skeleton className="ml-auto h-5 w-10 shrink-0 rounded-md" />
          </div>
          <Skeleton className={cn("h-1.5 rounded-full", BAR_WIDTHS[index % BAR_WIDTHS.length])} />
        </div>
      ))}
    </div>
  )
}

/** A list to come. It fades out downwards because its length is not known yet. */
export function ListSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("[mask-image:linear-gradient(to_bottom,#000_35%,transparent)]", className)}>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex h-14 items-center gap-6 border-b border-[var(--border)] last:border-b-0"
        >
          <div className="min-w-0 flex-1 space-y-2.5">
            <Skeleton
              className={cn("h-3 max-w-full rounded-full", NAME_WIDTHS[index % NAME_WIDTHS.length])}
            />
            <Skeleton className="h-2 w-28 max-w-full rounded-full" />
          </div>
          <Skeleton className="hidden h-2.5 w-24 rounded-full md:block" />
          <Skeleton className="hidden h-2.5 w-24 rounded-full lg:block" />
          <Skeleton className="h-5 w-20 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  )
}
