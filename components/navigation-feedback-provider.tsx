"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { usePathname } from "next/navigation"

interface NavigationFeedbackContextValue {
  isNavigating: boolean
  pendingPath: string | null
  /** The page whose loading frame is on screen. The header already counts it as open. */
  openingPath: string | null
  startNavigation: (href: string, force?: boolean) => void
  /** Called by a loading frame while it is on screen; returns its own undo. */
  showOpening: (path: string) => () => void
}

const NavigationFeedbackContext = createContext<NavigationFeedbackContextValue>({
  isNavigating: false,
  pendingPath: null,
  openingPath: null,
  startNavigation: () => {},
  showOpening: () => () => {},
})

function getLocalPathname(href: string): string | null {
  if (!href || href.startsWith("#")) {
    return null
  }

  try {
    const url = new URL(href, window.location.href)

    if (url.origin !== window.location.origin) {
      return null
    }

    return url.pathname || "/"
  } catch {
    return href.startsWith("/") ? href.split(/[?#]/)[0] || "/" : null
  }
}

function isSamePathOrChild(pathname: string, targetPath: string): boolean {
  if (targetPath === "/") {
    return pathname === "/"
  }

  return pathname === targetPath || pathname.startsWith(`${targetPath}/`)
}

export function NavigationFeedbackProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [pendingPath, setPendingPath] = useState<string | null>(null)
  const [openingPath, setOpeningPath] = useState<string | null>(null)

  const startNavigation = useCallback(
    (href: string, force = false) => {
      const targetPath = getLocalPathname(href)

      // A tab inside a section is a *sibling* of the current page, and the
      // parent-path rule below treats every child of `/contacts` as already
      // arrived at `/contacts`. `force` is for exactly that case: the caller
      // knows the navigation is real even though the path is a child.
      if (!targetPath || (!force && isSamePathOrChild(pathname, targetPath))) {
        return
      }

      setPendingPath(targetPath)
    },
    [pathname],
  )

  const showOpening = useCallback((path: string) => {
    setOpeningPath(path)
    // The frame is the feedback from here on; the header's spinner would be a second one.
    setPendingPath(null)

    return () => setOpeningPath((current) => (current === path ? null : current))
  }, [])

  useEffect(() => {
    if (pendingPath && isSamePathOrChild(pathname, pendingPath)) {
      setPendingPath(null)
    }
  }, [pathname, pendingPath])

  useEffect(() => {
    if (!pendingPath) {
      return
    }

    const timeout = window.setTimeout(() => setPendingPath(null), 12000)

    return () => window.clearTimeout(timeout)
  }, [pendingPath])

  const value = useMemo(
    () => ({
      isNavigating: Boolean(pendingPath),
      pendingPath,
      openingPath,
      startNavigation,
      showOpening,
    }),
    [openingPath, pendingPath, showOpening, startNavigation],
  )

  return <NavigationFeedbackContext.Provider value={value}>{children}</NavigationFeedbackContext.Provider>
}

export function useNavigationFeedback() {
  return useContext(NavigationFeedbackContext)
}
