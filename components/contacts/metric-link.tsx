"use client"

import type { ComponentProps } from "react"
import Link, { useLinkStatus } from "next/link"

import { AuroraRing } from "@/components/dashboard/aurora-ring"
import { PageLoadingVeil } from "@/components/loading-veil"
import { cn } from "@/lib/utils"

function MetricLinkStatus({ plateClassName }: { plateClassName?: string }) {
  const { pending } = useLinkStatus()

  return (
    <>
      <AuroraRing active={pending} plateClassName={plateClassName} />
      {pending ? (
        // Clicks pass through so another figure can still be chosen mid-wait.
        <PageLoadingVeil
          label="Opening contacts"
          detail="Gathering the matching records"
          className="pointer-events-none"
        />
      ) : null}
    </>
  )
}

/** A figure that opens the grid rows it counts. */
export function MetricLink({
  count,
  plateClassName,
  className,
  children,
  ...props
}: ComponentProps<typeof Link> & {
  count?: number
  /** The link's own surface, when it is not the card colour. */
  plateClassName?: string
}) {
  return (
    <Link
      {...props}
      {...(count === undefined ? {} : { "data-metric-link": "", "data-metric-count": count })}
      className={cn("relative isolate", className)}
    >
      <MetricLinkStatus plateClassName={plateClassName} />
      {children}
    </Link>
  )
}
