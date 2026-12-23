"use client"

import { useState } from "react"
import { Search } from "lucide-react"

import type { AssignableCallerView } from "@/components/campaign/assign-contacts-types"
import { MAX_SHARE, MIN_SHARE, type CallerChoice } from "@/components/campaign/phone/kept-picks"
import {
  FOCUS_RING,
  POPPINS,
  STEP_ENTER,
  STEP_FIELD,
  StepOutlineButton,
  TickMark,
} from "@/components/campaign/phone/step-ui"
import { Input } from "@/components/ui/input"
import { formatCount } from "@/lib/dashboard/format"
import { cn } from "@/lib/utils"

/** Fewer callers than this are quicker to read through than to search. */
const FIND_FROM = 12

/** Everyone who can make calls, each with the number of contacts they would get. */
export function CallerList({
  callers,
  currentUserId,
  choices,
  countByCaller,
  sharesOpen,
  busy = false,
  onToggle,
  onShareChange,
  className,
}: {
  callers: readonly AssignableCallerView[]
  currentUserId: string
  choices: readonly CallerChoice[]
  countByCaller: ReadonlyMap<string, number>
  /** Whether each chosen caller can be given more or fewer than the others. */
  sharesOpen: boolean
  /** The choice is being checked, so it holds still until there is an answer. */
  busy?: boolean
  onToggle: (userId: string) => void
  onShareChange: (userId: string, share: number) => void
  className?: string
}) {
  const [find, setFind] = useState("")
  const needle = find.trim().toLowerCase()
  const listed = needle ? callers.filter((caller) => caller.name.toLowerCase().includes(needle)) : callers

  return (
    <div inert={busy} className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", STEP_ENTER, className)}>
      <p className="px-4 pt-0.5 pb-3.5 text-sm leading-5 text-muted-foreground">
        {callers.length > 0
          ? "Tap everyone who will make calls."
          : "There is nobody to make calls yet. Invite a volunteer first."}
      </p>

      {callers.length >= FIND_FROM ? (
        <div className="relative px-4 pb-3">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 left-7.5 size-5 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Find a person"
            value={find}
            onChange={(event) => setFind(event.target.value)}
            placeholder="Find a person"
            autoComplete="off"
            enterKeyHint="done"
            className={cn(STEP_FIELD, "pr-3.5 pl-11")}
          />
        </div>
      ) : null}

      {listed.map((caller) => {
        const choice = choices.find((entry) => entry.userId === caller.userId)
        const count = countByCaller.get(caller.userId) ?? 0

        return (
          <div key={caller.userId} className={cn("border-t border-border", choice && "bg-[var(--grid-selected)]")}>
            <button
              type="button"
              role="checkbox"
              aria-checked={choice !== undefined}
              onClick={() => onToggle(caller.userId)}
              className={cn("flex min-h-[68px] w-full items-center gap-3.5 px-4 py-2.5 text-left", FOCUS_RING)}
            >
              <TickMark on={choice !== undefined} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 text-base leading-[22px] font-medium">{caller.name}</span>
                <span className="text-[13px] leading-[18px] text-muted-foreground">
                  {caller.userId === currentUserId ? `You · ${caller.role}` : caller.role}
                </span>
              </span>
              {choice ? (
                <span className="flex shrink-0 flex-col items-end">
                  <span className={cn("text-xl leading-[26px] font-semibold tabular-nums", POPPINS)}>
                    {formatCount(count)}
                  </span>
                  <span className="text-xs leading-4 text-muted-foreground">{count === 1 ? "contact" : "contacts"}</span>
                </span>
              ) : null}
            </button>

            {choice && sharesOpen ? (
              <div className="flex gap-2 pr-4 pb-3 pl-14">
                <StepOutlineButton
                  aria-label={`Give ${caller.name} fewer`}
                  disabled={choice.share <= MIN_SHARE}
                  onClick={() => onShareChange(caller.userId, choice.share - 1)}
                  className="h-11 w-22 px-0 text-sm"
                >
                  Fewer
                </StepOutlineButton>
                <StepOutlineButton
                  aria-label={`Give ${caller.name} more`}
                  disabled={choice.share >= MAX_SHARE}
                  onClick={() => onShareChange(caller.userId, choice.share + 1)}
                  className="h-11 w-22 px-0 text-sm"
                >
                  More
                </StepOutlineButton>
              </div>
            ) : null}
          </div>
        )
      })}

      {listed.length === 0 && callers.length > 0 ? (
        <p className="border-t border-border px-4 py-6 text-center text-[15px] leading-[22px] text-muted-foreground">
          Nobody by that name.
        </p>
      ) : null}
    </div>
  )
}
