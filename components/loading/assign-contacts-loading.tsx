import { ArrowLeft } from "lucide-react"

import { CampaignLine, StepFooter, StepHeader, StepScreen } from "@/components/campaign/phone/step-ui"
import { contactsStep, sayEndDay } from "@/components/campaign/phone/step-words"
import { LoaderCard } from "@/components/loading-veil"
import { SECTION_TITLE_CLASS } from "@/components/section-page-header"
import { programDay } from "@/lib/program-day"
import { cn } from "@/lib/utils"

import { LoadingRegion } from "./loading-region"
import { ShimmerEffect } from "./shimmer-effect"
import { Skeleton, SkeletonText } from "./skeleton"

export function AssignHeaderSkeleton({
  name,
  hasEndDate = true,
  className,
}: {
  name?: string
  hasEndDate?: boolean
  className?: string
}) {
  return (
    <div className={cn("flex items-start gap-4", className)}>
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

/** The grid waits behind a loader card; the assignment panel beside it shimmers. Phones have their own frame. */
export function AssignContactsLoading() {
  return (
    <div
      aria-busy="true"
      data-assign-contacts-loading=""
      className="hidden h-[calc(var(--app-viewport-height,100dvh)_-_200px)] min-h-[420px] items-stretch overflow-hidden border border-[var(--border)] bg-card md:flex"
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

/** The phone's own first screen: its real title, with the contacts still to come. */
export function AssignContactsPhoneLoading({
  name,
  endDay,
  running = false,
}: {
  name?: string
  /** `YYYY-MM-DD` */
  endDay?: string
  running?: boolean
}) {
  return (
    <LoadingRegion label="Opening the campaign" className="md:hidden">
      <StepScreen>
        <StepHeader
          {...contactsStep(running)}
          detail={
            name ? (
              <CampaignLine name={name} endText={endDay ? sayEndDay(endDay, programDay()) : undefined} />
            ) : (
              <Skeleton className="my-1 h-2.5 w-40 rounded-full" />
            )
          }
          back={
            <span className="flex size-11 shrink-0 items-center justify-center">
              <ArrowLeft aria-hidden="true" className="size-[22px]" />
            </span>
          }
        />

        <div aria-hidden="true" className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 gap-2 px-4 pb-2.5">
            <Skeleton className="h-12 flex-1 rounded-xl" />
            <Skeleton className="h-12 w-[104px] rounded-xl" />
          </div>
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
            <Skeleton className="h-3.5 w-36 rounded-full" />
            <Skeleton className="h-3.5 w-20 rounded-full" />
          </div>
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className="flex h-16 shrink-0 items-center gap-3.5 border-b border-border px-4">
              <Skeleton className="size-[26px] shrink-0 rounded-[8px]" />
              <div className="flex flex-1 flex-col gap-2.5">
                <Skeleton className={cn("h-3.5 rounded-full", ["w-2/5", "w-1/2", "w-1/3"][index % 3])} />
                <Skeleton className="h-2.5 w-3/5 rounded-full" />
              </div>
            </div>
          ))}
          <ShimmerEffect />
        </div>

        <StepFooter>
          <Skeleton className="h-14 w-full rounded-xl" />
        </StepFooter>
      </StepScreen>
    </LoadingRegion>
  )
}

/**
 * The whole assign page before any of it has arrived, for a link that opens it.
 *
 * A cancelled campaign has nothing to choose, so on a phone it keeps to its title.
 */
export function AssignPageLoading({
  name,
  endDay,
  status = "DRAFT",
}: {
  name?: string
  /** `YYYY-MM-DD` */
  endDay?: string
  status?: string
}) {
  const hasPhoneSteps = status !== "CANCELLED"

  return (
    <>
      <AssignHeaderSkeleton name={name} className={hasPhoneSteps ? "hidden md:flex" : undefined} />
      <AssignContactsLoading />
      {hasPhoneSteps ? (
        <AssignContactsPhoneLoading name={name} endDay={endDay} running={status === "ACTIVE"} />
      ) : null}
    </>
  )
}
