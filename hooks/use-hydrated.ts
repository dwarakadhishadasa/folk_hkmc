import { useSyncExternalStore } from "react"

const subscribe = () => () => undefined

/**
 * Whether the page can react yet: `false` in the server's HTML, and until React
 * has taken it over.
 *
 * For a form, which must not be shown any earlier. Text typed into it before then
 * stays on the screen, but the form never learns of it and clears it at the next
 * change.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
