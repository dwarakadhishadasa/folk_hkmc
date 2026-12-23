import { formatCallDay } from "@/components/campaign/campaign-format"
import { shortDispositionLabel } from "@/lib/dialer/disposition"
import { cn } from "@/lib/utils"

/** The same fills the campaign status pill uses, keyed by the call's group. */
const GROUP_CLASSES: Record<string, string> = {
  CONFIRMED: "bg-[#e8f5ec] text-[#15803d] dark:bg-[#10331c] dark:text-[#7ee2a3]",
  MAY_COME: "bg-[color-mix(in_oklab,var(--info)_10%,var(--card))] text-[var(--info)]",
  DEFERRED: "bg-[var(--muted)] text-[var(--grid-linked-fg)]",
  NOT_REACHABLE: "bg-[var(--muted)] text-[var(--muted-foreground)]",
  WRONG_NUMBER: "bg-[color-mix(in_oklab,var(--destructive)_10%,var(--card))] text-[var(--destructive)]",
  NOT_INTERESTED: "bg-[color-mix(in_oklab,var(--destructive)_10%,var(--card))] text-[var(--destructive)]",
}

const FALLBACK_CLASS = "bg-[var(--muted)] text-[var(--muted-foreground)]"

interface CallStatusPillProps {
  /** The result the caller chose, e.g. `CALL_ME_BACK`. */
  status: string
  group: string
  /** Defaults to the result's short words. */
  label?: string
  title?: string
}

/** What came of a call, in its group's colour. */
export function CallStatusPill({ status, group, label, title }: CallStatusPillProps) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex w-fit max-w-full items-center truncate rounded-full px-2 py-[3px] text-[11px] font-medium",
        // A status group is data, so an own-key lookup keeps `constructor` out of `cn`.
        Object.prototype.hasOwnProperty.call(GROUP_CLASSES, group) ? GROUP_CLASSES[group] : FALLBACK_CLASS,
      )}
    >
      {label ?? shortDispositionLabel(status)}
    </span>
  )
}

/** What someone last said, and the day they were called after that and did not pick up. */
export function RecentCallStatus({
  missedAt,
  className,
  ...pill
}: CallStatusPillProps & { missedAt: string | null; className?: string }) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2", className)}>
      <CallStatusPill {...pill} />
      {missedAt ? (
        <span className="truncate text-[12px] text-[var(--muted-foreground)]">
          Didn’t pick up {formatCallDay(missedAt)}
        </span>
      ) : null}
    </span>
  )
}
