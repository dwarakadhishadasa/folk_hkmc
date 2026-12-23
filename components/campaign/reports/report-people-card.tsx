"use client"

import { useEffect, useRef, useState, type MouseEvent } from "react"
import { useRouter } from "next/navigation"
import { Check, Clock, PhoneMissed, X } from "lucide-react"

import { RecentCallStatus } from "@/components/campaign/call-status"
import { formatCallDay, formatCallTime } from "@/components/campaign/campaign-format"
import {
  preloadContactRecordFrames,
  useContactRecordContext,
} from "@/components/contacts/contact-record-provider"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { CalledPerson } from "@/lib/dialer/called-people"
import { shortDispositionLabel } from "@/lib/dialer/disposition"
import { REPORT_STATUS_GROUPS, reportGroupLabel } from "@/lib/dialer/reports"
import { cn } from "@/lib/utils"

import { ReportCard } from "./report-card"

const ALL = "ALL"

/** A campaign can have called thousands, so the rest are drawn as the reader comes near them. */
const ROWS_AT_A_TIME = 60

const HEAD_CLASS = "h-11 px-4 text-[13px] font-semibold text-[var(--program-text)]"
const CELL_CLASS = "px-4 py-3 text-[14px] break-words whitespace-normal"

const COLUMNS = [
  { title: "Name", width: "15%" },
  { title: "Recent status", width: "21%" },
  { title: "Notes", width: "35%" },
  { title: "Caller", width: "10%" },
  { title: "Calls", width: "7%" },
  { title: "Last call", width: "12%" },
]

/** The result as the caller's queue draws it, for the phone's narrow rows. */
function ResultIcon({ group }: { group: string }) {
  const icon = { className: "size-[13px]", strokeWidth: 2.6 }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-[22px] shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-[13px] leading-none font-bold text-[var(--muted-foreground)] dark:bg-[var(--secondary)]",
        group === "CONFIRMED" && "bg-[#15803D] text-white dark:bg-[#4ADE80] dark:text-[#12311F]",
      )}
    >
      {group === "CONFIRMED" ? (
        <Check {...icon} />
      ) : group === "MAY_COME" ? (
        "?"
      ) : group === "WRONG_NUMBER" ? (
        "!"
      ) : group === "NOT_REACHABLE" ? (
        <PhoneMissed {...icon} />
      ) : group === "NOT_INTERESTED" ? (
        <X {...icon} />
      ) : (
        <Clock {...icon} />
      )}
    </span>
  )
}

/**
 * Everyone called in the campaign, one row each, with a button for each result.
 *
 * A row is where the call notes are read: it carries the latest one, and opens
 * the person's Contact details, where every call and note is. On a computer the
 * whole row opens them and the name is the button a keyboard reaches.
 */
export function ReportPeopleCard({ people }: { people: CalledPerson[] }) {
  const router = useRouter()
  const contactRecord = useContactRecordContext()
  const [group, setGroup] = useState(ALL)
  const [drawn, setDrawn] = useState(ROWS_AT_A_TIME)
  const listEnd = useRef<HTMLDivElement>(null)
  const pressedAt = useRef({ x: 0, y: 0 })

  const filters = [
    { id: ALL, label: "All", people },
    ...REPORT_STATUS_GROUPS.map((id) => ({
      id: id as string,
      label: reportGroupLabel(id),
      people: people.filter((person) => person.statusGroup === id),
    })).filter((filter) => filter.people.length > 0),
  ]
  const filter = filters.find(({ id }) => id === group) ?? filters[0]
  const rows = filter.people.slice(0, drawn)
  const hasMore = rows.length < filter.people.length

  useEffect(() => {
    if (!hasMore || !listEnd.current) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setDrawn((count) => count + ROWS_AT_A_TIME)
        }
      },
      { rootMargin: "800px" },
    )

    observer.observe(listEnd.current)
    return () => observer.disconnect()
    // `drawn`: an end still in sight after more rows came is looked at again.
  }, [drawn, hasMore])

  const open = (contactId: string, trigger: HTMLElement | null) =>
    contactRecord?.openContactRecord({
      contactId,
      sequence: filter.people.map((person) => person.contactId),
      trigger,
      // The list was read before the change, and shows the same name.
      onSaved: () => router.refresh(),
    })

  const openRow = (contactId: string, event: MouseEvent<HTMLTableRowElement>) => {
    const { x, y } = pressedAt.current
    const dragged = Math.hypot(event.clientX - x, event.clientY - y) > 4

    // Dragging across a note marks its words for copying, and is not a click on the row.
    if (dragged && window.getSelection()?.isCollapsed === false) {
      return
    }

    open(contactId, event.currentTarget.querySelector("button"))
  }

  return (
    <ReportCard
      title="People called"
      subtitle="One row for each person, newest call first. Open a person to see every call."
    >
      <div
        role="group"
        aria-label="Show people by status"
        className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-3 md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {filters.map(({ id, label, people: matching }) => {
          const isOn = id === filter.id

          return (
            <button
              key={id}
              type="button"
              aria-pressed={isOn}
              data-report-people-filter={id}
              onClick={(event) => {
                event.currentTarget.scrollIntoView({ block: "nearest", inline: "center" })
                setGroup(id)
                setDrawn(ROWS_AT_A_TIME)
              }}
              className={cn(
                "flex h-11 shrink-0 items-center gap-[7px] rounded-full border px-3.5 text-[13px] leading-5 font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none focus-visible:ring-inset md:h-9",
                isOn
                  ? "border-transparent bg-[var(--program-primary)] font-semibold text-white focus-visible:ring-white"
                  : "border-[#E2E8F0] bg-card text-[var(--program-text)] dark:border-[var(--border)]",
              )}
            >
              {label}
              <span className="font-bold">{matching.length}</span>
            </button>
          )
        })}
      </div>

      <div onPointerEnter={preloadContactRecordFrames}>
        <div className="hidden overflow-hidden rounded-xl border border-[var(--border)] bg-card md:block">
          <Table aria-label="People called" className="min-w-[900px] table-fixed">
            <TableHeader>
              <TableRow className="border-b border-[var(--border)] bg-[#f8fafc] hover:bg-[#f8fafc] dark:bg-[var(--secondary)] dark:hover:bg-[var(--secondary)]">
                {COLUMNS.map(({ title, width }) => (
                  <TableHead key={title} scope="col" className={HEAD_CLASS} style={{ width }}>
                    {title}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((person) => (
                <TableRow
                  key={person.contactId}
                  data-report-person={person.contactId}
                  onPointerDown={({ clientX, clientY }) => {
                    pressedAt.current = { x: clientX, y: clientY }
                  }}
                  onClick={(event) => openRow(person.contactId, event)}
                  className="h-12 cursor-pointer border-b border-[var(--border)]"
                >
                  <TableCell className={CELL_CLASS}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onFocus={preloadContactRecordFrames}
                      className="max-w-full rounded-sm text-left font-medium text-[var(--program-text)] underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none"
                    >
                      {person.name}
                    </button>
                  </TableCell>
                  <TableCell className={CELL_CLASS}>
                    <RecentCallStatus
                      status={person.dispositionStatus}
                      group={person.statusGroup}
                      missedAt={person.missedAt}
                      className="flex-wrap gap-y-1"
                    />
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, "text-[var(--program-text)]")}>
                    {person.notes ?? "—"}
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, "text-[var(--muted-foreground)]")}>
                    {person.callerName}
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, "text-[var(--program-text)] tabular-nums")}>
                    {person.calls}
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, "whitespace-nowrap text-[var(--muted-foreground)] tabular-nums")}>
                    <time dateTime={person.lastCalledAt}>{formatCallTime(person.lastCalledAt)}</time>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <ul aria-label="People called" className="-mx-1 flex flex-col gap-0.5 md:hidden">
          {rows.map((person, index) => (
            <li key={person.contactId}>
              <button
                type="button"
                aria-haspopup="dialog"
                data-report-person={person.contactId}
                onClick={(event) => open(person.contactId, event.currentTarget)}
                className="flex min-h-14 w-full items-start gap-3 rounded-[10px] px-1 py-2 text-left focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none"
              >
                <ResultIcon group={person.statusGroup} />
                <span className="min-w-4 shrink-0 text-[12px] leading-[22px] text-[var(--muted-foreground)]">
                  {index + 1}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-[14px] leading-[22px] font-medium text-[var(--program-text)]">
                      {person.name}
                    </span>
                    <span className="shrink-0 text-[12px] text-[var(--muted-foreground)]">
                      {shortDispositionLabel(person.dispositionStatus)}
                    </span>
                  </span>
                  <span className="text-[12px] leading-4 text-[var(--muted-foreground)]">
                    {person.missedAt ? "Didn’t pick up " : ""}
                    {formatCallDay(person.lastCalledAt)} · {person.callerName}
                  </span>
                  {person.notes ? (
                    <span className="text-[12px] leading-4 break-words text-[var(--program-text)]">{person.notes}</span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div ref={listEnd} />
      </div>
    </ReportCard>
  )
}
