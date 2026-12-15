import { cn } from "@/lib/utils"

/**
 * A single soft pass across a skeleton surface.
 *
 * The parent must be positioned and clipped. The motion is a CSS animation so
 * that server-rendered markup already moves before the page has hydrated.
 */
export function ShimmerEffect({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-shimmer=""
      className={cn(
        "animate-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent motion-reduce:hidden dark:via-white/10",
        className,
      )}
    />
  )
}
