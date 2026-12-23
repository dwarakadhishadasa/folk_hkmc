"use client"

import { useEffect, useState } from "react"

const RESULT_KEY = "hkmc.campaigns.result"
const SHOWN_FOR_MS = 8000

/** Leaves the Overview something to say when it opens: how sharing out the contacts went. */
export function leaveCampaignResult(text: string): void {
  try {
    window.sessionStorage.setItem(RESULT_KEY, text)
  } catch {
    // Without it the Overview still shows the campaign with its new numbers.
  }
}

function takeCampaignResult(): string | null {
  try {
    const text = window.sessionStorage.getItem(RESULT_KEY)
    window.sessionStorage.removeItem(RESULT_KEY)

    return text
  } catch {
    return null
  }
}

/** Says it once, above the phone's bottom bar, and then goes away by itself. */
export function CampaignResult() {
  const [text, setText] = useState<string | null>(null)

  useEffect(() => {
    const left = takeCampaignResult()

    if (left) {
      setText(left)
    }
  }, [])

  useEffect(() => {
    if (!text) {
      return
    }

    const timer = window.setTimeout(() => setText(null), SHOWN_FOR_MS)

    return () => window.clearTimeout(timer)
  }, [text])

  // Always on the page, because a screen reader only speaks up for text that
  // arrives in a region it already knows.
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--mobile-app-nav-inset,0px)_+_0.75rem)] z-30 md:hidden"
    >
      {text ? (
        <p className="rounded-xl bg-foreground px-4 py-3.5 text-sm leading-5 text-white shadow-[0_8px_28px_rgba(0,0,0,0.24)] duration-300 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-10 dark:bg-secondary">
          {text}
        </p>
      ) : null}
    </div>
  )
}
