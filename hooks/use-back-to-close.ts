"use client"

import { useEffect, useRef } from "react"

interface CloseWatcherLike {
  onclose: (() => void) | null
  destroy: () => void
}

/**
 * Android's Back closes what is open rather than leaving the page behind it.
 *
 * `CloseWatcher` is Chrome's, and newer than TypeScript's own list of browser
 * features. Without it Back does what it always did. One of them hears a single
 * press, so every screen of a sheet has its own.
 */
export function useBackToClose(open: boolean, screen: string, onClose: () => void) {
  const closeRef = useRef(onClose)

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const Watcher = (window as { CloseWatcher?: new () => CloseWatcherLike }).CloseWatcher

    if (!open || !Watcher) {
      return
    }

    const watcher = new Watcher()
    watcher.onclose = () => closeRef.current()

    return () => watcher.destroy()
  }, [open, screen])
}
