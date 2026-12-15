"use client"

import type { ReactNode } from "react"

import { ShimmerEffect } from "@/apps/folk/app/_components/loading/shimmer-effect"
import { cn } from "@/lib/utils"

/**
 * Swaps a form for its shimmering outline while a save is in flight. The form
 * stays mounted underneath, so its size and values survive a failed save.
 */
export function FormShimmer({
  busy,
  label,
  fields,
  children,
}: {
  busy: boolean
  label: string
  fields: number
  children: ReactNode
}) {
  return (
    <div className="relative" aria-busy={busy || undefined}>
      <div inert={busy} className={cn("transition-opacity duration-200", busy && "opacity-0")}>
        {children}
      </div>

      {busy ? (
        <div
          data-form-shimmer=""
          className="absolute inset-0 flex flex-col justify-between gap-3 overflow-hidden rounded-lg"
        >
          <span role="status" className="sr-only">
            {label}
          </span>
          {Array.from({ length: fields }, (_, index) => (
            <span key={index} aria-hidden="true" className="flex flex-col gap-2">
              <span className="h-3 w-24 rounded-full bg-muted" />
              <span className="h-10 w-full rounded-lg bg-muted" />
            </span>
          ))}
          <span
            aria-hidden="true"
            className="flex h-10 w-full items-center justify-center rounded-lg bg-[color-mix(in_oklab,var(--primary)_14%,var(--card))] text-[13px] font-medium text-[var(--program-text)]"
          >
            {label}
          </span>
          <ShimmerEffect className="via-card/70" />
        </div>
      ) : null}
    </div>
  )
}
