"use client"

import type { ReactNode } from "react"

import { useAuth } from "@/lib/auth-context"
import { cn } from "@/lib/utils"

import { LoadingRegion } from "./loading-region"
import {
  NAME_WIDTHS,
  PageHeaderSkeleton,
  PanelHeadSkeleton,
  PanelSkeleton,
  StatTilesSkeleton,
  TextSkeleton,
  TrendSkeleton,
} from "./overview-skeletons"
import { Skeleton } from "./skeleton"

const PERIOD_CONTROL = "w-[150px] sm:w-44"
const ADMIN_CONTROLS = ["w-full sm:w-44", "h-[42px] w-[243px] rounded-full"]

/** The three boxed totals that open a card. */
function TotalsSkeleton({ className, boxClassName }: { className?: string; boxClassName?: string }) {
  return (
    <div className={cn("grid grid-cols-3 gap-2", className)}>
      {["w-12", "w-20", "w-16"].map((width) => (
        <div
          key={width}
          className={cn(
            "flex flex-col items-center gap-1 rounded-lg border border-[var(--border)] p-2",
            boxClassName,
          )}
        >
          <Skeleton className="h-[18px] w-10" />
          <TextSkeleton line="h-[16.5px]" className={cn("h-2", width)} />
        </div>
      ))}
    </div>
  )
}

/** A twelve-month trend under its totals and its legend. */
function TrendPanelSkeleton({
  title,
  subtitle,
  chartClassName,
  children,
}: {
  title: string
  subtitle: string
  chartClassName: string
  children?: ReactNode
}) {
  return (
    <PanelSkeleton
      head={
        <PanelHeadSkeleton
          title={title}
          subtitle={<TextSkeleton line="mt-0.5 h-[18px]" className={subtitle} />}
          control={<Skeleton className="h-5 w-[69px] shrink-0 rounded-full" />}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <TotalsSkeleton />
        <div className="flex gap-4">
          <TextSkeleton line="h-[16.5px]" className="h-2 w-24" />
          <TextSkeleton line="h-[16.5px]" className="h-2 w-16" />
        </div>
        <TrendSkeleton className={cn("flex-none", chartClassName)} />
        {children}
      </div>
    </PanelSkeleton>
  )
}

function FocusCardSkeleton() {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-[var(--border)] p-4">
      <div className="flex items-start gap-2.5">
        <Skeleton className="size-9 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <TextSkeleton line="h-5" className="w-32" />
          <TextSkeleton line="mt-0.5 h-4" className="h-2 w-64" />
          <TextSkeleton line="h-4 sm:hidden" className="h-2 w-24" />
        </div>
        <Skeleton className="h-6 w-8 shrink-0" />
      </div>
      <div className="mt-3 divide-y divide-[var(--border)]">
        {NAME_WIDTHS.slice(0, 3).map((width) => (
          <div key={width} className="flex items-start gap-2 px-1 py-2.5">
            <Skeleton className="mt-0.5 size-7 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <TextSkeleton line="h-5" className={width} />
              <TextSkeleton line="mt-0.5 h-4" className="h-2 w-56" />
              <TextSkeleton line="h-4 sm:hidden" className="h-2 w-20" />
            </div>
          </div>
        ))}
      </div>
      <TextSkeleton line="mt-3 h-6" className="h-2 w-12" />
    </div>
  )
}

/** Rows that open with a date block, and the lines of detail each one carries. */
function DateListSkeleton({ lines }: { lines: string[] }) {
  return (
    <div className="divide-y divide-[var(--border)]">
      {NAME_WIDTHS.map((width) => (
        <div key={width} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1">
            <TextSkeleton line="h-5" className={width} />
            {lines.map((line) => (
              <TextSkeleton key={line} line={cn("h-[16.5px]", line)} className="h-2 w-36" />
            ))}
          </div>
          <Skeleton className="h-[18px] w-9 shrink-0" />
        </div>
      ))}
    </div>
  )
}

/** One reader's own rows: a Preacher, an Assistant, or an Admin in their own scope. */
function OwnScopePanels() {
  return (
    <>
      <TrendPanelSkeleton title="w-[92px]" subtitle="w-[296px]" chartClassName="h-64" />

      <PanelSkeleton
        head={
          <PanelHeadSkeleton
            title="w-[82px]"
            subtitle={
              <>
                <TextSkeleton line="mt-0.5 h-[18px]" className="w-[333px]" />
                <TextSkeleton line="h-[18px] sm:hidden" className="w-16" />
              </>
            }
          />
        }
      >
        <div className="grid gap-3 lg:grid-cols-2">
          <FocusCardSkeleton />
          <FocusCardSkeleton />
        </div>
        <TextSkeleton line="mt-3 h-4" className="h-2 w-80" />
        <TextSkeleton line="h-4 sm:hidden" className="h-2 w-12" />
      </PanelSkeleton>

      <div className="grid gap-5 lg:grid-cols-2">
        <PanelSkeleton
          head={
            <PanelHeadSkeleton
              title="w-[123px]"
              subtitle={<TextSkeleton line="mt-0.5 h-[18px]" className="w-[282px]" />}
            />
          }
        >
          <DateListSkeleton lines={["mt-1", "mt-0.5"]} />
        </PanelSkeleton>
        <PanelSkeleton head={<PanelHeadSkeleton title="w-[157px]" />}>
          <DateListSkeleton lines={["mt-1"]} />
        </PanelSkeleton>
      </div>
    </>
  )
}

function PreacherCardSkeleton({ name }: { name: string }) {
  return (
    <div className="rounded-xl border border-[var(--border)] p-4">
      <TextSkeleton line="h-5" className={cn("h-3", name)} />
      <div className="mt-3 flex flex-col gap-4">
        {["w-14", "w-28", "w-16"].map((measure) => (
          <div key={measure}>
            <div className="flex h-5 items-center justify-between gap-3">
              <Skeleton className={cn("h-2.5 rounded-full", measure)} />
              <Skeleton className="h-[18px] w-8 shrink-0" />
            </div>
            <Skeleton className="mt-1.5 h-2 rounded-full" />
            <TextSkeleton line="mt-2 h-4" className="h-2 w-40" />
          </div>
        ))}
        <div className="border-t border-[var(--border)] pt-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <TextSkeleton line="h-[18px]" className="w-36" />
              <TextSkeleton line="mt-0.5 h-4" className="h-2 w-full" />
              <TextSkeleton line="h-4 sm:hidden" className="h-2 w-full" />
              <TextSkeleton line="h-4 sm:hidden" className="h-2 w-16" />
            </div>
            <Skeleton className="h-[38.5px] w-16 shrink-0" />
          </div>
          <Skeleton className="mt-2 h-2.5 rounded-full" />
          <div className="mt-2 flex h-[16.5px] items-center justify-between">
            <Skeleton className="h-2 w-16 rounded-full" />
            <Skeleton className="h-2 w-20 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  )
}

/** The whole programme, by preacher. */
function ProgrammePanels() {
  return (
    <>
      <PanelSkeleton
        head={
          <PanelHeadSkeleton
            title="w-[129px]"
            subtitle={
              <>
                <TextSkeleton line="mt-0.5 h-[18px]" className="w-[575px]" />
                <TextSkeleton line="h-[18px] sm:hidden" className="w-3/4" />
              </>
            }
          />
        }
      >
        <TotalsSkeleton className="gap-3" boxClassName="rounded-xl py-[13px]" />
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {NAME_WIDTHS.slice(0, 4).map((name) => (
            <PreacherCardSkeleton key={name} name={name} />
          ))}
        </div>
      </PanelSkeleton>

      <TrendPanelSkeleton title="w-[174px]" subtitle="w-[319px]" chartClassName="h-80">
        <TextSkeleton line="h-4" className="h-2 w-80" />
      </TrendPanelSkeleton>
    </>
  )
}

export function DashboardSkeleton({
  ownScope = false,
}: {
  /** An Admin reading only their own rows, which are laid out as a Preacher's. */
  ownScope?: boolean
}) {
  const { isAdmin, isAssistant } = useAuth()

  return (
    <LoadingRegion label="Opening the dashboard" className="relative flex flex-col gap-5">
      <PageHeaderSkeleton
        title="Dashboard"
        meta
        controls={isAdmin ? ADMIN_CONTROLS : [PERIOD_CONTROL]}
      />
      {isAssistant ? (
        <div className="rounded-lg border border-[var(--border)] bg-card px-4 py-3">
          <TextSkeleton line="h-10 sm:h-5" className="w-96" />
        </div>
      ) : null}
      <StatTilesSkeleton
        count={4}
        className="grid-rows-[auto_minmax(126px,auto)] md:grid-cols-4 md:grid-rows-none"
        captionClassName="h-9 md:h-[18px]"
      />
      {isAdmin && !ownScope ? <ProgrammePanels /> : <OwnScopePanels />}
    </LoadingRegion>
  )
}
