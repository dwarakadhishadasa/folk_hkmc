/**
 * The pieces every phone step is made of: the full screen, its header, and the
 * controls sized for a thumb.
 *
 * No hooks and no `"use client"`, so the loading frame can draw the same screen
 * from the server and the real one takes its place without anything moving.
 */

import type { ComponentProps, ReactNode, Ref } from "react"
import { Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Text that does something when tapped. The dark card needs a lighter step of the control hue. */
export const LINK_INK = "text-primary dark:text-info"

/** The outline of a control, strong enough to be seen in daylight. */
export const CONTROL_EDGE = "border-muted-foreground/65"

/** Keyboard focus, drawn inside the control so that a scrolling list cannot clip it. */
export const FOCUS_RING =
  "outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-foreground"

/** A text field big enough to tap, at a size iPhones do not zoom in on. */
export const STEP_FIELD = cn("h-12 rounded-xl bg-field text-base shadow-none md:text-base dark:bg-field", CONTROL_EDGE)

export const POPPINS = "font-[family-name:var(--font-poppins)]"

/**
 * The whole phone screen while contacts are being chosen for a campaign.
 *
 * For as long as `data-phone-flow` is on the page, `globals.css` takes the app's
 * header and bottom bar away: two bars of navigation would leave a small phone
 * with room for four contacts. It follows the visible viewport, so the button at
 * the bottom stays above the on-screen keyboard.
 */
export function StepScreen({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-phone-flow=""
      className={cn(
        "group/steps fixed inset-x-0 top-[var(--app-viewport-offset-top,0px)] z-50 flex h-[var(--app-viewport-height,100dvh)] flex-col overflow-hidden bg-card pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-[var(--program-text)] [container-type:size]",
        className,
      )}
      {...props}
    />
  )
}

/**
 * For this long after something new has come up, a tap counts as the second half
 * of the double tap that brought it, and not as an answer to it.
 */
export const DOUBLE_TAP_MS = 400

/** A step coming into view, from the side it was reached from. Set beside one of the `slide-in-from` classes. */
export const STEP_ENTER = "duration-200 ease-out motion-safe:animate-in motion-safe:fade-in-40"

/**
 * Leaves the room to the list while someone types on a short screen: with the
 * keyboard up, a small phone would otherwise show the bars and hardly a contact.
 */
export const HIDDEN_WHILE_TYPING =
  "[@container(max-height:480px)]:group-has-[[data-step-search]:focus]/steps:hidden"

export function StepHeader({
  title,
  detail,
  step,
  steps,
  back,
  edit,
  headingRef,
}: {
  title: string
  /** The campaign and when it ends. */
  detail: ReactNode
  step: number
  steps: number
  back: ReactNode
  edit?: ReactNode
  headingRef?: Ref<HTMLHeadingElement>
}) {
  return (
    <>
      <header className="flex h-16 shrink-0 items-center gap-1.5 px-2">
        {back}
        <div className="min-w-0 flex-1">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className={cn("truncate text-lg leading-6 font-semibold outline-none", POPPINS)}
          >
            {title}
          </h1>
          <div className="flex min-w-0 text-[13px] leading-[18px] text-muted-foreground">{detail}</div>
        </div>
        {edit}
      </header>

      <div
        className={cn(
          "flex shrink-0 items-center gap-1 px-4 pb-3 text-xs leading-4 text-muted-foreground",
          HIDDEN_WHILE_TYPING,
        )}
      >
        {Array.from({ length: steps }, (_, index) => (
          <span
            key={index}
            aria-hidden="true"
            className={cn("h-1 flex-1 rounded-full", index < step ? "bg-primary" : "bg-secondary")}
          />
        ))}
        <span className="shrink-0 pl-2">
          Step {step} of {steps}
        </span>
      </div>
    </>
  )
}

/** "Weekend Camp 2026 · ends 28 Dec". A long name is cut short; the date never is. */
export function CampaignLine({ name, endText }: { name: string; endText?: string }) {
  return (
    <>
      <span className="truncate">{name}</span>
      {endText ? <span className="shrink-0 whitespace-pre"> · {endText}</span> : null}
    </>
  )
}

/** The bar at the bottom of a step, clear of the phone's own home indicator. */
export function StepFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "shrink-0 border-t border-border bg-card px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]",
        className,
      )}
      {...props}
    />
  )
}

/** The one button a step or a sheet leads to. Switched off, it still says what is missing. */
export function StepButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      className={cn(
        "h-14 w-full rounded-xl px-4 text-base font-semibold disabled:bg-[var(--grid-linked-bg)] disabled:text-[var(--grid-linked-fg)] disabled:opacity-100",
        FOCUS_RING,
        className,
      )}
      {...props}
    />
  )
}

/** A second choice beside or below the main button. */
export function StepOutlineButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      className={cn("h-12 rounded-xl border px-5 text-[15px] font-semibold", CONTROL_EDGE, FOCUS_RING, className)}
      {...props}
    />
  )
}

/** One of a few ready-made choices, such as "Last 7 days". */
export function ChoiceTile({ on, className, ...props }: ComponentProps<typeof Button> & { on: boolean }) {
  return (
    <StepOutlineButton
      aria-pressed={on}
      className={cn(
        "h-14 px-1 font-medium",
        on &&
          "border-[var(--program-primary)] bg-[var(--program-primary)] text-white hover:bg-[var(--program-primary)] hover:text-white dark:hover:bg-[var(--program-primary)]",
        className,
      )}
      {...props}
    />
  )
}

export function StepTextButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      className={cn("h-11 rounded-[10px] px-2.5 text-[15px] font-semibold", LINK_INK, FOCUS_RING, className)}
      {...props}
    />
  )
}

export function StepIconButton({ className, ...props }: ComponentProps<typeof Button> & { "aria-label": string }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn("size-11 rounded-full [&_svg:not([class*='size-'])]:size-[22px]", FOCUS_RING, className)}
      {...props}
    />
  )
}

/** One line of a list to choose from; the whole line is the control. */
export const OPTION_ROW = cn(
  "flex min-h-14 w-full items-center gap-3.5 border-b border-border text-left text-base leading-[22px]",
  FOCUS_RING,
)

export function TickMark({ on, round = false }: { on: boolean; round?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-[26px] shrink-0 items-center justify-center border-2 text-primary-foreground",
        // Set in pixels: the app's own steps would round a box this small into a circle, which reads as "pick one".
        round ? "rounded-full" : "rounded-[8px]",
        on ? "border-primary bg-primary" : CONTROL_EDGE,
      )}
    >
      {on ? <Check className="size-4" strokeWidth={3} /> : null}
    </span>
  )
}

/** Something that did not work, next to the button that will try it again. */
export function StepProblem({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="text-sm leading-5 text-destructive">
      {children}
    </p>
  ) : null
}
