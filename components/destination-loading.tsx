"use client"

import { useLayoutEffect, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"

import { cn } from "@/lib/utils"

/**
 * Stands in for the page being opened, from the click until its route commits.
 *
 * It covers everything below the app header with the destination's own loading
 * frame, at the same offset the shell gives its `<main>`, so the real page
 * replaces it in place. Mount it only in response to an interaction: it reads
 * `document`.
 *
 * The frame's own links stay out of reach: following one would retire the link
 * that is holding the frame up, and leave the page behind it uncovered.
 */
export function DestinationLoading({
  className,
  children,
}: {
  /** The page's own gutters, where its `<main>` does not use `p-6`. */
  className?: string
  children: ReactNode
}) {
  const [top, setTop] = useState(0)

  useLayoutEffect(() => {
    const measure = () => {
      setTop(Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom ?? 0))
    }

    measure()
    window.addEventListener("resize", measure)

    return () => window.removeEventListener("resize", measure)
  }, [])

  return createPortal(
    <div
      data-destination-loading=""
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 flex flex-col gap-5 overflow-hidden bg-background p-6 [&_a]:pointer-events-none",
        className,
      )}
      style={{ top }}
      // React events cross a portal, so a click here would reach the link that opened it.
      onClick={(event) => event.stopPropagation()}
    >
      {children}
    </div>,
    document.body,
  )
}
