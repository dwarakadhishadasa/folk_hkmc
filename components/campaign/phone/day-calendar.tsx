"use client"

import { useEffect, useRef, type ComponentProps } from "react"
import { format, parseISO } from "date-fns"
import { useDayPicker, type DayButton, type Week } from "react-day-picker"

import { sayDay, type DayRange } from "@/components/campaign/phone/step-dates"
import { FOCUS_RING } from "@/components/campaign/phone/step-ui"
import { Calendar } from "@/components/ui/calendar"
import { cn } from "@/lib/utils"

const DAY_FORMAT = "yyyy-MM-dd"
const NAV_BUTTON = cn(
  "flex size-11 items-center justify-center rounded-full aria-disabled:opacity-40 [&>svg]:size-[22px]",
  FOCUS_RING,
)

/**
 * One month to tap a day in, with cells a thumb can hit.
 *
 * Days are `YYYY-MM-DD` on the way in and out, as everywhere else in these
 * steps. The caller owns the month on show, because after a tap it follows the
 * day that was chosen.
 */
export function DayCalendar({
  label,
  month,
  onMonthChange,
  today,
  earliest,
  latest,
  chosen,
  range,
  onPick,
}: {
  label: string
  /** `YYYY-MM`. */
  month: string
  onMonthChange: (month: string) => void
  today: string
  /** Days before `earliest` or after `latest` cannot be chosen. */
  earliest?: string
  latest?: string
  /** The day that is chosen, when there is only one to choose. */
  chosen?: string | null
  range?: DayRange
  onPick: (day: string) => void
}) {
  const ends = [chosen, range?.from, range?.to].filter((day): day is string => Boolean(day)).map((day) => parseISO(day))
  const span = range?.from && range.to && range.from !== range.to
    ? { from: parseISO(range.from), to: parseISO(range.to) }
    : null

  return (
    <Calendar
      aria-label={label}
      weekStartsOn={0}
      month={parseISO(`${month}-01`)}
      onMonthChange={(next) => onMonthChange(format(next, "yyyy-MM"))}
      today={parseISO(today)}
      startMonth={earliest ? parseISO(earliest) : undefined}
      endMonth={latest ? parseISO(latest) : undefined}
      disabled={[
        ...(earliest ? [{ before: parseISO(earliest) }] : []),
        ...(latest ? [{ after: parseISO(latest) }] : []),
      ]}
      modifiers={{
        selected: ends,
        between: span ? { after: span.from, before: span.to } : [],
        opens: span ? span.from : [],
        closes: span ? span.to : [],
      }}
      modifiersClassNames={{
        // Half a cell of colour behind each end joins it to the days between.
        opens: "bg-linear-to-r from-transparent from-50% to-secondary to-50%",
        closes: "bg-linear-to-l from-transparent from-50% to-secondary to-50%",
      }}
      onDayClick={(date, { disabled }) => {
        if (!disabled) {
          onPick(format(date, DAY_FORMAT))
        }
      }}
      formatters={{ formatWeekdayName: (date) => format(date, "EEE") }}
      labels={{
        labelDayButton: (date, { selected }) =>
          `${sayDay(format(date, DAY_FORMAT), { weekday: true, year: true })}${selected ? ", chosen" : ""}`,
        labelPrevious: () => "Previous month",
        labelNext: () => "Next month",
      }}
      className="w-full bg-transparent p-0"
      classNames={{
        root: "w-full",
        months: "relative",
        month: "flex w-full flex-col",
        nav: "absolute inset-x-0 top-0 flex items-center justify-between",
        button_previous: cn(NAV_BUTTON, "-ml-2.5"),
        button_next: cn(NAV_BUTTON, "-mr-2.5"),
        month_caption: "flex h-11 items-center justify-center",
        caption_label: "text-base font-semibold",
        month_grid: "block w-full [&>tbody]:block [&>thead]:block",
        weekdays: "flex",
        weekday: "h-6 min-w-0 flex-1 text-center text-xs leading-6 font-normal text-muted-foreground",
        week: "mt-0.5 flex",
        day: "min-w-0 flex-1 p-0",
        today: "",
        outside: "",
        disabled: "",
        hidden: "invisible",
      }}
      components={{ DayButton: StepDayButton, Week: StepWeek }}
    />
  )
}

/** At module scope for the reason `ui/calendar.tsx` gives: an inline one loses the tap that re-renders it. */
function StepDayButton({ day, modifiers, className, ...props }: ComponentProps<typeof DayButton>) {
  const ref = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (modifiers.focused) {
      ref.current?.focus({ preventScroll: true })
    }
  }, [modifiers.focused])

  return (
    <button
      ref={ref}
      data-day={format(day.date, DAY_FORMAT)}
      className={cn(
        "h-11 w-full rounded-xl text-base",
        modifiers.outside && "text-muted-foreground",
        modifiers.today && "font-semibold",
        modifiers.disabled && "text-muted-foreground opacity-45",
        modifiers.between && "rounded-none bg-secondary",
        modifiers.selected && "bg-primary font-semibold text-primary-foreground",
        FOCUS_RING,
        className,
      )}
      {...props}
    />
  )
}

/** A week with no day left to choose is left out, which keeps the sheet short. */
function StepWeek({ week, ...props }: ComponentProps<typeof Week>) {
  const { getModifiers } = useDayPicker()
  const canChoose = week.days.some((day) => {
    const { disabled, hidden } = getModifiers(day)

    return !disabled && !hidden
  })

  return canChoose ? <tr {...props} /> : <></>
}
