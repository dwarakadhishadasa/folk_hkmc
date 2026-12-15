"use client"

import { createPortal } from "react-dom"
import { motion, useReducedMotion } from "framer-motion"

import { AuroraRing } from "@/components/dashboard/aurora-ring"
import { EASE_OUT_CUBIC } from "@/lib/motion"
import { cn } from "@/lib/utils"

/** Short waits finish before the veil appears, so a fast response never flashes. */
const REVEAL_DELAY_SECONDS = 0.12

export function LoaderCard({ label, detail }: { label: string; detail?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="relative isolate flex max-w-[min(88vw,360px)] items-center rounded-2xl bg-card px-5 py-3.5 text-left shadow-[0_18px_50px_-12px_rgba(15,23,42,0.28)] ring-1 ring-foreground/5"
    >
      <AuroraRing active />
      <span className="min-w-0">
        <span className="block truncate font-[family-name:var(--font-poppins)] text-[13px] font-semibold text-[var(--program-text)]">
          {label}
        </span>
        {detail ? (
          <span className="mt-0.5 block truncate text-[12px] text-[var(--muted-foreground)]">
            {detail}
          </span>
        ) : null}
      </span>
    </div>
  )
}

interface LoadingVeilProps {
  label: string
  detail?: string
  className?: string
}

/** Covers its nearest positioned ancestor. */
export function LoadingVeil({ label, detail, className }: LoadingVeilProps) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      data-loading-veil=""
      className={cn(
        "absolute inset-0 z-40 flex items-center justify-center bg-background/55 backdrop-blur-[2px]",
        className,
      )}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{
        delay: REVEAL_DELAY_SECONDS,
        duration: reduceMotion ? 0 : 0.22,
        ease: EASE_OUT_CUBIC,
      }}
    >
      <LoaderCard label={label} detail={detail} />
    </motion.div>
  )
}

/**
 * Covers the viewport. Rendered on `<body>` because the page's `<main>` can
 * carry a transform, which would become the containing block for `fixed`.
 * Mount it only in response to an interaction: it reads `document`.
 */
export function PageLoadingVeil({ className, ...props }: LoadingVeilProps) {
  return createPortal(<LoadingVeil {...props} className={cn("fixed z-[60]", className)} />, document.body)
}
