"use client"

import { useId, useState } from "react"
import { ChevronRight } from "lucide-react"

import { BottomSheet } from "@/components/campaign/phone/bottom-sheet"
import { DayCalendar } from "@/components/campaign/phone/day-calendar"
import { quickEndDates, sayDay } from "@/components/campaign/phone/step-dates"
import {
  ChoiceTile,
  CONTROL_EDGE,
  FOCUS_RING,
  STEP_FIELD,
  StepButton,
  StepProblem,
  StepTextButton,
} from "@/components/campaign/phone/step-ui"
import {
  WhatsAppMessageBox,
  WhatsAppMessagePreview,
  whatsAppMessageError,
} from "@/components/campaign/whatsapp-message-field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { WhatsAppIcon } from "@/components/whatsapp-icon"
import { cn } from "@/lib/utils"

interface CampaignDetails {
  name: string
  onNameChange: (name: string) => void
  /** `YYYY-MM-DD`, or empty until one is chosen. */
  endDay: string
  onEndDayChange: (day: string) => void
  today: string
  /** The WhatsApp message callers can send, or empty for none. */
  message: string
}

/**
 * The campaign's name, last day and WhatsApp message: the first step of a new
 * one, and where all three are changed later. The message is written on a screen
 * of its own, because it needs the room and most campaigns do without one.
 */
export function CampaignDetailsSheet({
  open,
  onClose,
  title,
  onMessageChange,
  messageHelp,
  callerName,
  submitLabel,
  note,
  problem,
  busy = false,
  onSubmit,
  ...details
}: CampaignDetails & {
  open: boolean
  onClose: () => void
  title: string
  onMessageChange: (message: string) => void
  /** When callers get to see what is written. */
  messageHelp: string
  /** Stands in for the caller in the message preview. */
  callerName: string
  submitLabel: string
  /** Below the button: what happens to what was typed. */
  note?: string
  /** Why the last try did not go through. */
  problem?: string | null
  busy?: boolean
  /** Called only once there is a name, an end date still to come, and no mistake in the message. */
  onSubmit: () => void
}) {
  const formId = useId()
  const [isWriting, setIsWriting] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  const { message } = details
  const messageProblem = whatsAppMessageError(message)
  const backToDetails = () => setIsWriting(false)

  // The page can close the sheet from any screen, and it always opens on the first.
  if (open !== wasOpen) {
    setWasOpen(open)

    if (open) {
      setIsWriting(false)
    }
  }

  if (isWriting) {
    return (
      <BottomSheet
        open={open}
        // Every way out leads back to the details, so a stray swipe cannot lose what was written.
        onClose={backToDetails}
        title="WhatsApp message"
        screen="message"
        onBack={backToDetails}
        backLabel="Back to the campaign"
        action={message ? <StepTextButton onClick={() => onMessageChange("")}>Clear</StepTextButton> : null}
        footer={
          <StepButton disabled={messageProblem !== null} onClick={backToDetails}>
            Done
          </StepButton>
        }
      >
        <p id={`${formId}-message-help`} className="mb-3 text-sm leading-5 text-muted-foreground">
          {messageHelp}
        </p>
        <WhatsAppMessageBox
          id={`${formId}-message`}
          aria-label="WhatsApp message"
          aria-describedby={`${formId}-message-help`}
          value={message}
          onChange={onMessageChange}
          className={cn("rounded-xl bg-field px-3.5 shadow-none dark:bg-field", CONTROL_EDGE)}
        />
        {messageProblem ? (
          <div className="mt-3">
            <StepProblem>{messageProblem}</StepProblem>
          </div>
        ) : null}
        <WhatsAppMessagePreview message={message} callerName={callerName} className="mt-4 rounded-2xl p-4" />
      </BottomSheet>
    )
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <StepProblem>{problem}</StepProblem>
          <StepButton type="submit" form={formId} disabled={busy}>
            {submitLabel}
          </StepButton>
          {note ? (
            <p className="-mt-0.5 text-center text-[13px] leading-[18px] text-muted-foreground">{note}</p>
          ) : null}
        </>
      }
    >
      <DetailsForm
        {...details}
        id={formId}
        onOpenMessage={() => setIsWriting(true)}
        onSubmit={() => {
          if (messageProblem) {
            setIsWriting(true)
          } else if (!busy) {
            onSubmit()
          }
        }}
      />
    </BottomSheet>
  )
}

/** On its own so that every opening starts without the last one's complaints. */
function DetailsForm({
  id,
  name,
  onNameChange,
  endDay,
  onEndDayChange,
  today,
  message,
  onOpenMessage,
  onSubmit,
}: CampaignDetails & {
  id: string
  onOpenMessage: () => void
  onSubmit: () => void
}) {
  const [picksDate, setPicksDate] = useState(false)
  const [month, setMonth] = useState("")
  const [hasTried, setHasTried] = useState(false)

  const nameProblem = name.trim() ? null : "Give the campaign a name."
  const endProblem = !endDay
    ? "Choose when it ends."
    : endDay < today
      ? "This day has passed. Choose a new one."
      : null

  const toggleCalendar = () => {
    setMonth((endDay > today ? endDay : today).slice(0, 7))
    setPicksDate(!picksDate)
  }

  return (
    <form
      id={id}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        setHasTried(true)

        if (!nameProblem && !endProblem) {
          onSubmit()
        }
      }}
      className="flex flex-col"
    >
      <Label htmlFor={`${id}-name`} className="text-sm leading-5 font-semibold">
        Campaign name
      </Label>
      <Input
        id={`${id}-name`}
        value={name}
        onChange={(event) => onNameChange(event.target.value)}
        onKeyDown={(event) => {
          // The keyboard's own button puts it away, to show the end dates behind it.
          if (event.key === "Enter") {
            event.preventDefault()
            event.currentTarget.blur()
          }
        }}
        placeholder="Weekend Camp 2026"
        maxLength={120}
        autoComplete="off"
        enterKeyHint="done"
        aria-invalid={hasTried && nameProblem !== null}
        aria-describedby={hasTried && nameProblem ? `${id}-name-problem` : undefined}
        className={cn(STEP_FIELD, "mt-1.5 h-[52px] shrink-0 px-3.5")}
      />
      {hasTried && nameProblem ? (
        <p id={`${id}-name-problem`} role="alert" className="mt-1.5 text-[13px] leading-[18px] text-destructive">
          {nameProblem}
        </p>
      ) : null}

      <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
        <p className="text-sm leading-5 font-semibold">
          End date{" "}
          <span className="font-normal text-muted-foreground">
            {endDay ? sayDay(endDay, { weekday: true, year: true }) : ""}
          </span>
        </p>
        <StepTextButton className="-mr-2 px-2 text-sm" onClick={toggleCalendar}>
          {picksDate ? "Quick choices" : "Pick a date"}
        </StepTextButton>
      </div>

      {picksDate ? (
        <DayCalendar
          label="End date"
          month={month}
          onMonthChange={setMonth}
          today={today}
          earliest={today}
          chosen={endDay}
          onPick={(day) => {
            onEndDayChange(day)
            setMonth(day.slice(0, 7))
          }}
        />
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {quickEndDates(today).map(({ label, day }) => (
            <ChoiceTile
              key={label}
              on={day === endDay}
              onClick={() => onEndDayChange(day)}
              className="h-16 flex-col gap-0"
            >
              <span className="text-[15px] leading-[22px] font-semibold">{label}</span>
              <span
                className={cn(
                  "text-[13px] leading-[18px] font-normal",
                  day === endDay ? "text-white" : "text-muted-foreground",
                )}
              >
                {sayDay(day, { weekday: true })}
              </span>
            </ChoiceTile>
          ))}
        </div>
      )}
      {hasTried && endProblem ? (
        <p role="alert" className="mt-2 text-[13px] leading-[18px] text-destructive">
          {endProblem}
        </p>
      ) : null}

      <p className="mt-2.5 text-[13px] leading-[18px] text-muted-foreground">
        Callers can call until the end of this day.
      </p>

      <p id={`${id}-message-label`} className="mt-4 text-sm leading-5 font-semibold">
        WhatsApp message <span className="font-normal text-muted-foreground">optional</span>
      </p>
      <button
        type="button"
        aria-labelledby={`${id}-message-label ${id}-message-text`}
        onClick={onOpenMessage}
        className={cn(
          "mt-1.5 flex h-[52px] w-full shrink-0 items-center gap-2.5 rounded-xl border bg-field pr-3 pl-3.5 text-left text-base",
          CONTROL_EDGE,
          FOCUS_RING,
        )}
      >
        <WhatsAppIcon className="size-5" />
        <span
          id={`${id}-message-text`}
          className={cn("min-w-0 flex-1 truncate", message.trim() ? undefined : "text-muted-foreground")}
        >
          {message.trim() || "Add a message"}
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      </button>
    </form>
  )
}
