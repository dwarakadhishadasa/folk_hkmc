"use client"

import { createPortal } from "react-dom"
import { motion, useReducedMotion } from "framer-motion"

import { AuroraRing } from "@/components/dashboard/aurora-ring"
import { EASE_OUT_CUBIC } from "@/lib/motion"
import { cn } from "@/lib/utils"

const ORBIT_GRADIENT =
  "conic-gradient(from 0deg, transparent 12%, rgb(46, 100, 222) 52%, rgb(60, 143, 227) 72%, rgb(152, 123, 233) 100%)"
const ORBIT_GRADIENT_CURRENT = "conic-gradient(from 0deg, transparent 12%, currentColor 100%)"
const ORBIT_MASK = "radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px))"

/** Short waits finish before the veil appears, so a fast response never flashes. */
const REVEAL_DELAY_SECONDS = 0.12

export function OrbitSpinner({
  tone = "aurora",
  className,
}: {
  /** `current` follows the text colour, for use on a filled button. */
  tone?: "aurora" | "current"
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      data-orbit-spinner=""
      className={cn(
        "block size-4 shrink-0 animate-spin rounded-full motion-reduce:animate-none",
        className,
      )}
      style={{
        backgroundImage: tone === "current" ? ORBIT_GRADIENT_CURRENT : ORBIT_GRADIENT,
        maskImage: ORBIT_MASK,
        WebkitMaskImage: ORBIT_MASK,
      }}
    />
  )
}

export function LoaderCard({ label, detail }: { label: string; detail?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="relative isolate flex max-w-[min(88vw,360px)] items-center gap-3.5 rounded-2xl bg-card py-3.5 pl-4 pr-5 text-left shadow-[0_18px_50px_-12px_rgba(15,23,42,0.28)] ring-1 ring-foreground/5"
    >
      <AuroraRing active />
      <OrbitSpinner className="size-7" />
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
