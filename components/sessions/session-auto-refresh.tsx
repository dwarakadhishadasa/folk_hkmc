"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { MAX_TIMEOUT_DELAY_MS, nextSessionBoundary } from "@/lib/sessions/format"

/** How often a refresh that has not reached the screen is retried. */
const REFRESH_RETRY_MS = 500

/**
 * Arms one timer at the nearest open/close boundary in the rendered rows and
 * re-arms after each refresh, so a page left open flips `Upcoming` and
 * `Live now` without a reload. No row is written: the status is derived on
 * every server render.
 *
 * `boundaries` is a JSON string rather than an array so the effect can depend
 * on its content instead of a new array identity each render.
 */
export function SessionsAutoRefresh({ boundaries }: { boundaries: string }) {
  const router = useRouter()
  const [isRefreshing, startRefresh] = useTransition()
  const [, retryRender] = useState(0)

  // The React inside Next.js 16.0 can miss that a refresh's data has arrived.
  // The page then keeps the old rows until something on it changes, and on a
  // page left open nothing does. Any state change makes React look again.
  // Remove this once Next.js is on a release with the fix (react/react#37805).
  useEffect(() => {
    if (!isRefreshing) {
      return
    }

    const retry = window.setInterval(() => retryRender((count) => count + 1), REFRESH_RETRY_MS)

    return () => window.clearInterval(retry)
  }, [isRefreshing])

  useEffect(() => {
    let rows: Array<{ opensAt: string | null; closesAt: string | null }>

    try {
      rows = JSON.parse(boundaries) as Array<{ opensAt: string | null; closesAt: string | null }>
    } catch {
      return
    }

    const boundary = nextSessionBoundary(rows, Date.now())
    if (boundary === null) {
      return
    }

    const delay = Math.min(Math.max(boundary - Date.now() + 50, 0), MAX_TIMEOUT_DELAY_MS)
    const timer = window.setTimeout(() => startRefresh(() => router.refresh()), delay)

    return () => window.clearTimeout(timer)
  }, [boundaries, router])

  return null
}
