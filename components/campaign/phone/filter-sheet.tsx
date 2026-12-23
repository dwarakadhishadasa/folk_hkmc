"use client"

import { useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { ChevronRight, Plus, Search, X } from "lucide-react"

import {
  ASSIGNED_TO_COLUMN_ID,
  COLLECTED_BY_COLUMN_ID,
  RECENT_STATUS_COLUMN_ID,
  type LocationNames,
} from "@/components/campaign/assign-contacts-columns"
import type { AssignableContactView } from "@/components/campaign/assign-contacts-types"
import { BottomSheet } from "@/components/campaign/phone/bottom-sheet"
import {
  activeFilters,
  clearFilter,
  filterValueText,
  isFilterOn,
  listOptions,
  NO_FILTERS,
  settleFilters,
  toggleListValue,
  type ContactFilterField,
  type ContactFilters,
  type ListField,
} from "@/components/campaign/phone/contact-filters"
import { DayCalendar } from "@/components/campaign/phone/day-calendar"
import {
  matchingQuickRange,
  quickRanges,
  rangeAfterTap,
  sayDay,
  type DayRange,
  type RangeEnd,
} from "@/components/campaign/phone/step-dates"
import {
  ChoiceTile,
  FOCUS_RING,
  LINK_INK,
  OPTION_ROW,
  STEP_FIELD,
  StepButton,
  StepTextButton,
  TickMark,
} from "@/components/campaign/phone/step-ui"
import { sayContacts } from "@/components/campaign/phone/step-words"
import type { GridFilterConnective } from "@/components/grid/grid-filter-operators"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/** Lists shorter than this are quicker to read than to search. */
const FIND_FROM = 8

const NO_RANGE: DayRange = { from: null, to: null }

/** What the date screen is showing, kept apart from the dates themselves. */
interface DateScreenView {
  /** On the calendar, rather than the quick choices. */
  picking: boolean
  /** The end of the range the next tap sets. */
  end: RangeEnd
  month: string
}

function dateScreenView(range: DayRange, today: string): DateScreenView {
  return {
    picking: Boolean(range.from || range.to) && !matchingQuickRange(range, today),
    end: "from",
    month: (range.to ?? range.from ?? today).slice(0, 7),
  }
}

/**
 * Every filter in one sheet: a list of the fields, and one screen for each.
 *
 * What is chosen applies at once, so the button at the bottom can say how many
 * contacts are left before the sheet is closed.
 */
export function FilterSheet({
  open,
  onClose,
  fields,
  field,
  onFieldChange,
  filters,
  onFiltersChange,
  contacts,
  locationNames,
  yourName,
  today,
  shownCount,
}: {
  open: boolean
  onClose: () => void
  fields: ContactFilterField[]
  /** The field whose own screen is on show, or `null` for the list of them. */
  field: ContactFilterField | null
  onFieldChange: (field: ContactFilterField | null) => void
  filters: ContactFilters
  onFiltersChange: (filters: ContactFilters) => void
  contacts: readonly AssignableContactView[]
  locationNames: LocationNames
  yourName: string
  today: string
  shownCount: number
}) {
  const [showsExtra, setShowsExtra] = useState(false)
  const [find, setFind] = useState("")
  const [dates, setDates] = useState<DateScreenView>(() => dateScreenView(NO_RANGE, today))

  const { always, joined } = activeFilters(filters)
  const isOn = field ? isFilterOn(filters, field.id) : always.length + joined.length > 0

  const openField = (next: ContactFilterField) => {
    setFind("")
    setDates(dateScreenView(filters.initialContact ?? NO_RANGE, today))
    onFieldChange(next)
  }

  const clear = () => {
    setFind("")
    setDates((view) => ({ ...view, end: "from", month: today.slice(0, 7) }))
    onFiltersChange(field ? clearFilter(filters, field.id) : NO_FILTERS)
  }

  const inNotes = field?.kind === "words"
  const canMatch = inNotes ? filters.notes.length > 1 : field === null && joined.length > 1

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={field?.title ?? "Filters"}
      screen={field?.id ?? ""}
      {...(field
        ? {
            onBack: () => {
              onFiltersChange(settleFilters(filters))
              onFieldChange(null)
            },
            backLabel: "Back to all filters",
          }
        : {})}
      action={isOn ? <StepTextButton onClick={clear}>{field ? "Clear" : "Clear all"}</StepTextButton> : null}
      footer={
        <>
          {canMatch ? (
            <MatchSwitch
              label={inNotes ? "Must have" : "Must match"}
              value={inNotes ? filters.notesMatch : filters.match}
              onChange={(match) => onFiltersChange({ ...filters, ...(inNotes ? { notesMatch: match } : { match }) })}
            />
          ) : null}
          <StepButton onClick={onClose}>
            {shownCount > 0 ? `Show ${sayContacts(shownCount)}` : "No contacts match"}
          </StepButton>
        </>
      }
    >
      {field === null ? (
        <FieldList
          fields={fields}
          filters={filters}
          today={today}
          showsExtra={showsExtra}
          onShowsExtraChange={setShowsExtra}
          onOpen={openField}
        />
      ) : field.kind === "date" ? (
        <DateScreen
          range={filters.initialContact ?? NO_RANGE}
          onRangeChange={(initialContact) => onFiltersChange({ ...filters, initialContact })}
          view={dates}
          onViewChange={setDates}
          today={today}
        />
      ) : field.kind === "words" ? (
        <WordsScreen notes={filters.notes} onNotesChange={(notes) => onFiltersChange({ ...filters, notes })} />
      ) : (
        <ListScreen
          field={field}
          filters={filters}
          onFiltersChange={onFiltersChange}
          contacts={contacts}
          locationNames={locationNames}
          yourName={yourName}
          find={find}
          onFindChange={setFind}
        />
      )}
    </BottomSheet>
  )
}

function FieldList({
  fields,
  filters,
  today,
  showsExtra,
  onShowsExtraChange,
  onOpen,
}: {
  fields: ContactFilterField[]
  filters: ContactFilters
  today: string
  showsExtra: boolean
  onShowsExtraChange: (shows: boolean) => void
  onOpen: (field: ContactFilterField) => void
}) {
  // A filter that is on is always listed, or there would be no telling why contacts are missing.
  const listed = fields.filter((field) => !field.extra || showsExtra || isFilterOn(filters, field.id))
  const hidden = fields.filter((field) => !listed.includes(field))

  return (
    <>
      {listed.map((field) => (
        <button
          key={field.id}
          type="button"
          onClick={() => onOpen(field)}
          className={cn("flex min-h-14 w-full items-center gap-3 border-b border-border text-left", FOCUS_RING)}
        >
          <span className="shrink-0 text-base leading-[22px]">{field.title}</span>
          <span className={cn("min-w-0 flex-1 truncate text-right text-[15px] leading-[22px] font-semibold", LINK_INK)}>
            {filterValueText(filters, field, today)}
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        </button>
      ))}

      {showsExtra || hidden.length > 0 ? (
        <button
          type="button"
          aria-expanded={showsExtra}
          onClick={() => onShowsExtraChange(!showsExtra)}
          className={cn("block min-h-[52px] w-full text-left text-[15px] leading-5 font-semibold", LINK_INK, FOCUS_RING)}
        >
          {showsExtra ? "Show fewer" : `More: ${hidden.map((field) => field.title.toLowerCase()).join(", ")}`}
        </button>
      ) : null}
    </>
  )
}

function DateScreen({
  range,
  onRangeChange,
  view,
  onViewChange,
  today,
}: {
  range: DayRange
  onRangeChange: (range: DayRange | null) => void
  view: DateScreenView
  onViewChange: (view: DateScreenView) => void
  today: string
}) {
  const quick = matchingQuickRange(range, today)

  if (!view.picking) {
    return (
      <div className="grid grid-cols-3 gap-2 pt-1">
        {quickRanges(today).map(({ label, from, to }) => {
          const isOn = quick?.label === label

          return (
            <ChoiceTile key={label} on={isOn} onClick={() => onRangeChange(isOn ? null : { from, to })}>
              {label}
            </ChoiceTile>
          )
        })}
        <ChoiceTile
          on={quick === null && Boolean(range.from || range.to)}
          onClick={() => onViewChange({ ...dateScreenView(range, today), picking: true })}
        >
          Pick dates
        </ChoiceTile>
      </div>
    )
  }

  const ends: { end: RangeEnd; label: string }[] = [
    { end: "from", label: "From" },
    { end: "to", label: "To" },
  ]

  return (
    <>
      <div className="grid grid-cols-2 gap-2 py-1">
        {ends.map(({ end, label }) => {
          const day = range[end]
          const isActive = view.end === end

          return (
            <button
              key={end}
              type="button"
              aria-pressed={isActive}
              onClick={() => onViewChange({ ...view, end })}
              className={cn(
                "flex h-[60px] flex-col items-start justify-center rounded-xl bg-field px-3.5 ring-inset",
                isActive ? "ring-2 ring-primary" : "ring-1 ring-muted-foreground/65",
                "outline-none focus-visible:ring-[3px] focus-visible:ring-foreground",
              )}
            >
              <span className="text-[13px] leading-[18px] text-muted-foreground">{label}</span>
              <span className="text-base leading-[22px] font-medium">{day ? sayDay(day, { year: true }) : "Any"}</span>
            </button>
          )
        })}
      </div>

      <DayCalendar
        label="Initial contact"
        month={view.month}
        onMonthChange={(month) => onViewChange({ ...view, month })}
        today={today}
        latest={today}
        range={range}
        onPick={(day) => {
          onRangeChange(rangeAfterTap(range, view.end, day))
          onViewChange({ ...view, end: "to", month: day.slice(0, 7) })
        }}
      />

      <StepTextButton className="mt-1.5 w-full" onClick={() => onViewChange({ ...view, picking: false })}>
        Quick choices
      </StepTextButton>
    </>
  )
}

/** One box for each word, so "hostel or weekend" needs no punctuation to learn. */
function WordsScreen({ notes, onNotesChange }: { notes: string[]; onNotesChange: (notes: string[]) => void }) {
  const lastBoxRef = useRef<HTMLInputElement>(null)
  const boxes = notes.length > 0 ? notes : [""]

  const addBox = () => {
    if (boxes[boxes.length - 1].trim()) {
      // Drawn at once: a phone keeps its keyboard up only for a focus that belongs to the tap.
      flushSync(() => onNotesChange([...boxes, ""]))
    }

    lastBoxRef.current?.focus()
  }

  return (
    <>
      {boxes.map((text, index) => (
        <div key={index} className="relative py-1">
          <Input
            ref={index === boxes.length - 1 ? lastBoxRef : undefined}
            aria-label={`Notes contain, word ${index + 1}`}
            value={text}
            onChange={(event) =>
              onNotesChange(boxes.map((box, position) => (position === index ? event.target.value : box)))
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur()
              }
            }}
            placeholder={index === 0 ? "A word or phrase" : "Another word"}
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="done"
            className={cn(STEP_FIELD, "h-[52px] pr-[52px] pl-3.5")}
          />
          {text || boxes.length > 1 ? (
            <button
              type="button"
              aria-label={`Remove ${text.trim() || "this box"}`}
              onClick={() => onNotesChange(boxes.filter((_, position) => position !== index))}
              className={cn(
                "absolute top-2 right-1 flex size-11 items-center justify-center rounded-[10px] text-muted-foreground",
                FOCUS_RING,
              )}
            >
              <X aria-hidden="true" className="size-[18px]" />
            </button>
          ) : null}
        </div>
      ))}

      <StepTextButton
        className="-ml-1 h-12 px-1"
        // Keeps the box being typed in focused, and with it the keyboard.
        onMouseDown={(event) => event.preventDefault()}
        onClick={addBox}
      >
        <Plus aria-hidden="true" className="size-[18px]" />
        Add another word
      </StepTextButton>
    </>
  )
}

function ListScreen({
  field,
  filters,
  onFiltersChange,
  contacts,
  locationNames,
  yourName,
  find,
  onFindChange,
}: {
  field: ListField
  filters: ContactFilters
  onFiltersChange: (filters: ContactFilters) => void
  contacts: readonly AssignableContactView[]
  locationNames: LocationNames
  yourName: string
  find: string
  onFindChange: (find: string) => void
}) {
  const options = useMemo(
    () => listOptions(contacts, field, filters, locationNames, yourName),
    [contacts, field, filters, locationNames, yourName],
  )
  const chosen = filters.lists[field.id] ?? []
  const needle = find.trim().toLowerCase()
  const listed = needle ? options.filter((option) => option.label.toLowerCase().includes(needle)) : options
  const isPeople = field.id === COLLECTED_BY_COLUMN_ID || field.id === ASSIGNED_TO_COLUMN_ID
  const findLabel = `Find a ${isPeople ? "person" : field.title.toLowerCase()}`

  return (
    <>
      {options.length >= FIND_FROM && field.id !== RECENT_STATUS_COLUMN_ID ? (
        <div className="relative pb-1.5">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label={findLabel}
            value={find}
            onChange={(event) => onFindChange(event.target.value)}
            placeholder={findLabel}
            autoComplete="off"
            enterKeyHint="done"
            className={cn(STEP_FIELD, "pr-3.5 pl-11")}
          />
        </div>
      ) : null}

      {listed.map((option) => {
        const isOn = chosen.includes(option.value)

        return (
          <button
            key={option.value}
            type="button"
            role="checkbox"
            aria-checked={isOn}
            onClick={() => onFiltersChange(toggleListValue(filters, field.id, option.value))}
            className={OPTION_ROW}
          >
            <TickMark on={isOn} />
            <span className="min-w-0 flex-1 py-2">{option.label}</span>
          </button>
        )
      })}

      {listed.length === 0 ? (
        <p className="py-6 text-center text-[15px] leading-[22px] text-muted-foreground">
          {isPeople ? "Nobody by that name." : "Nothing by that name."}
        </p>
      ) : null}
    </>
  )
}

/** The one and/or choice: for the filters, or for the words on the Notes screen. */
function MatchSwitch({
  label,
  value,
  onChange,
}: {
  label: string
  value: GridFilterConnective
  onChange: (value: GridFilterConnective) => void
}) {
  const choices: { value: GridFilterConnective; label: string }[] = [
    { value: "all", label: "All of these" },
    { value: "any", label: "Any of these" },
  ]

  return (
    <div role="group" aria-label={label} className="flex items-center gap-3">
      <span aria-hidden="true" className="shrink-0 text-sm leading-5 font-semibold">
        {label}
      </span>
      <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 rounded-[14px] bg-secondary p-1">
        {choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            aria-pressed={value === choice.value}
            onClick={() => onChange(choice.value)}
            className={cn(
              "h-11 rounded-[10px] px-1 text-[15px] font-semibold",
              value === choice.value && "bg-[var(--program-primary)] text-white",
              FOCUS_RING,
            )}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  )
}
