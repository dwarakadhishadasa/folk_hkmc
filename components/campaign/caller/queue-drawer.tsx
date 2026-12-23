"use client"

import { useEffect, useState } from "react"
import { ArrowUp, Check, Clock, Phone, PhoneMissed, RotateCcw, X } from "lucide-react"
import { useVirtualizer } from "@tanstack/react-virtual"

import { formatMessageSentAt } from "@/components/campaign/campaign-format"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { WhatsAppIcon } from "@/components/whatsapp-icon"
import { callAgainStop, callAllAgain, queueStatus } from "@/lib/dialer/call-again"
import { messageFirstName } from "@/lib/dialer/whatsapp-message"
import { cn } from "@/lib/utils"

import type { CallerQueueCampaign, CallerQueueRosterItem } from "./caller-types"
import {
  ALL,
  TO_CALL,
  callAgainLabel,
  callLine,
  contactCount,
  extraLine,
  isBackInQueue,
  lastResult,
  queueTabs,
} from "./queue-words"

const ROW_HEIGHT = 56
const ROW_GAP = 2

/** What has to be finished before anyone's place in the queue can change. */
export type QueueHold = { kind: "unsaved"; contactName: string } | { kind: "unsent" }

interface QueueDrawerProps {
  campaign: CallerQueueCampaign
  /** The campaign's people, in the order they were assigned. */
  rows: CallerQueueRosterItem[]
  currentId: string | null
  /** A call is on: nobody else can be opened until its result is saved. */
  isCalling: boolean
  hold: QueueHold | null
  unsentIds: string[]
  /** People whose place is being changed now, or everything while results are being sent. */
  isBusy: boolean
  failure: string | null
  /** Set just after someone was taken out, until the caller moves on. */
  removedText: string | null
  onJump: (assignmentId: string) => void
  onCallAgain: (assignmentIds: string[]) => void
  onRemove: (assignmentIds: string[]) => void
  onUndoRemove: () => void
  onFinishHold: () => void
  onMoveOn: () => void
}

function StatusIcon({ row, isCurrent }: { row: CallerQueueRosterItem; isCurrent: boolean }) {
  const status = queueStatus(row)
  const isConfirmed = !row.actionable && status === "Confirmed"

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-[22px] shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-[13px] leading-none font-bold text-[var(--muted-foreground)] dark:bg-[var(--secondary)]",
        isConfirmed && "bg-[#15803D] text-white dark:bg-[#4ADE80] dark:text-[#12311F]",
        isCurrent && "bg-[var(--program-primary)] text-white dark:bg-[var(--program-primary)] dark:text-white",
      )}
    >
      {isCurrent ? (
        <Phone className="size-[11px]" strokeWidth={2.4} />
      ) : row.actionable || !status ? (
        <span className="size-1 rounded-full bg-current" />
      ) : isConfirmed ? (
        <Check className="size-[13px]" strokeWidth={2.6} />
      ) : status === "May come" ? (
        "?"
      ) : status === "Wrong number" ? (
        "!"
      ) : status === "No answer" ? (
        <PhoneMissed className="size-[13px]" strokeWidth={2.6} />
      ) : status === "Not interested" ? (
        <X className="size-[13px]" strokeWidth={2.6} />
      ) : (
        <Clock className="size-[13px]" strokeWidth={2.6} />
      )}
    </span>
  )
}

function RowAction({
  label,
  name,
  disabled,
  onClick,
}: {
  label: string
  name: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={name}
      disabled={disabled}
      onClick={onClick}
      className="h-11 shrink-0 rounded-[10px] px-3 text-[13px] font-semibold whitespace-nowrap text-[var(--program-primary)] focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none disabled:opacity-45 dark:text-[#7DB0FF]"
    >
      {label}
    </button>
  )
}

/**
 * One campaign's people, with a button for each status.
 *
 * "All" and "To call" open a person; a status list is where people are put back
 * to be called again. It mounts with the dialog, so it always opens on "All".
 */
function QueueList({
  campaign,
  rows,
  currentId,
  isCalling,
  hold,
  unsentIds,
  isBusy,
  failure,
  removedText,
  onJump,
  onCallAgain,
  onRemove,
  onUndoRemove,
  onFinishHold,
  onMoveOn,
}: QueueDrawerProps) {
  const [tabId, setTabId] = useState(ALL)
  // An element in state, not a ref: the virtualizer has to run again once it is there.
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null)

  const tabs = queueTabs(rows)
  const tab = tabs.find(({ id }) => id === tabId) ?? tabs[0]
  const isStatusTab = tab.id !== ALL && tab.id !== TO_CALL
  const currentIndex = tab.rows.findIndex((row) => row.assignmentId === currentId)

  // Rows with a second line are taller, so each is measured. A 300–500 row
  // queue must still scroll without jank, which is why only a window is drawn.
  const virtualizer = useVirtualizer({
    count: tab.rows.length,
    getScrollElement: () => scrollElement,
    getItemKey: (index) => `${tab.id}:${tab.rows[index].assignmentId}`,
    estimateSize: () => ROW_HEIGHT,
    gap: ROW_GAP,
    overscan: 8,
    initialRect: { width: 390, height: 640 },
  })

  useEffect(() => {
    if (scrollElement && currentIndex > 0) {
      virtualizer.scrollToIndex(currentIndex, { align: "center" })
    }
    // Only as the list opens: it must not move while someone is reading it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollElement])

  const back = tab.rows.filter(isBackInQueue)
  const callable = isStatusTab ? callAllAgain(tab.rows, campaign.maxAttempts) : []
  const isLocked = isBusy || hold !== null

  const note =
    removedText ??
    (tab.id === TO_CALL && !hold
      ? back.length > 0
        ? "Removing someone keeps their earlier result."
        : "These people haven’t been called yet."
      : null)
  const canRemoveAll = tab.id === TO_CALL && !hold && back.length > 1
  const hasFooter = Boolean(note || failure || hold || canRemoveAll || callable.length > 0)

  return (
    <>
      <div className="flex h-16 shrink-0 items-center gap-3 pr-3 pl-4">
        <DialogTitle className="font-[family-name:var(--font-poppins)] text-[22px] leading-tight font-semibold text-[var(--program-text)]">
          Queue
        </DialogTitle>
        <span className="flex-1" />
        <DialogClose asChild>
          <button
            type="button"
            aria-label="Close the queue"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#F2F4F7] text-[#24324A] focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none dark:bg-[var(--secondary)] dark:text-[var(--foreground)]"
          >
            <X className="size-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </DialogClose>
      </div>

      <DialogDescription className="shrink-0 px-4 pb-3.5 text-[13px] leading-4 text-[var(--muted-foreground)]">
        {campaign.name} · {tab.id === ALL ? contactCount(rows.length) : `${tab.rows.length} of ${rows.length}`}
      </DialogDescription>

      <div
        role="group"
        aria-label="Show people by status"
        className="flex shrink-0 [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-3.5 [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map(({ id, label, rows: people }) => {
          const isOn = id === tab.id

          return (
            <button
              key={id}
              type="button"
              aria-pressed={isOn}
              onClick={(event) => {
                event.currentTarget.scrollIntoView({ block: "nearest", inline: "center" })
                setTabId(id)
                scrollElement?.scrollTo({ top: 0 })
                onMoveOn()
              }}
              className={cn(
                "flex h-11 shrink-0 items-center gap-[7px] rounded-full border px-3.5 text-[13px] leading-5 font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none focus-visible:ring-inset",
                isOn
                  ? "border-transparent bg-[var(--program-primary)] font-semibold text-white focus-visible:ring-white"
                  : "border-[#E2E8F0] bg-card text-[var(--program-text)] dark:border-[var(--border)]",
              )}
            >
              {label}
              <span className="font-bold">{people.length}</span>
            </button>
          )
        })}
      </div>

      <div className="h-px w-full shrink-0 bg-[#E2E8F0] dark:bg-[var(--border)]" />

      <div ref={setScrollElement} data-queue-list className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <div role="list" className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
          {virtualizer.getVirtualItems().map((item) => {
            const row = tab.rows[item.index]
            const isCurrent = row.actionable && row.assignmentId === currentId
            const isUnsent = unsentIds.includes(row.assignmentId)
            const extra = isUnsent
              ? "Not sent yet"
              : row.actionable
                ? null
                : extraLine(row, campaign.maxAttempts)
            const line = isStatusTab ? callLine(row) : row.actionable ? lastResult(row) : extra
            const status = isCurrent
              ? "← you"
              : row.actionable
                ? "To call"
                : row.status === "SKIPPED"
                  ? "Skipped"
                  : (queueStatus(row) ?? "Closed")

            const person = (
              <>
                <StatusIcon row={row} isCurrent={isCurrent} />
                <span data-queue-number className="w-6 shrink-0 text-[12px] text-[var(--muted-foreground)]">
                  {item.index + 1}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className={cn(
                      "truncate text-[14px] leading-5 text-[var(--program-text)]",
                      isStatusTab && "font-medium",
                      isCurrent && "font-semibold",
                    )}
                  >
                    {row.contactName}
                  </span>
                  {line ? (
                    <span className="truncate text-[12px] leading-4 text-[var(--muted-foreground)]">{line}</span>
                  ) : null}
                  {isStatusTab && extra ? (
                    <span className="text-[12px] leading-4 font-medium text-balance text-[var(--program-text)]">
                      {extra}
                    </span>
                  ) : null}
                  {!isStatusTab && row.messageSentAt ? (
                    <span className="flex items-center gap-[5px] text-[12px] leading-4 text-[var(--muted-foreground)]">
                      <WhatsAppIcon className="size-3" />
                      Message sent {formatMessageSentAt(row.messageSentAt)}
                    </span>
                  ) : null}
                </span>
                {tab.id === ALL ? (
                  <span
                    className={cn(
                      "shrink-0 text-[12px] text-[var(--muted-foreground)]",
                      isCurrent && "font-semibold text-[var(--program-text)]",
                    )}
                  >
                    {status}
                  </span>
                ) : null}
              </>
            )
            const personClass = cn(
              "flex min-h-14 min-w-0 flex-1 items-center gap-4 rounded-[10px] py-1.5 pl-3 text-left",
              tab.id === ALL && "pr-3",
            )

            return (
              <div
                key={item.key}
                ref={virtualizer.measureElement}
                role="listitem"
                data-index={item.index}
                className={cn(
                  "absolute top-0 left-0 flex w-full items-center gap-1 rounded-[10px]",
                  isCurrent && !isStatusTab && "bg-[#EEF1F8] dark:bg-[var(--secondary)]",
                )}
                style={{ transform: `translateY(${item.start}px)` }}
              >
                {isStatusTab ? (
                  <div className={personClass}>{person}</div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onJump(row.assignmentId)}
                    disabled={!row.actionable || isCalling}
                    aria-current={isCurrent ? "true" : undefined}
                    className={cn(
                      personClass,
                      "focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none focus-visible:ring-inset enabled:hover:bg-[var(--secondary)] disabled:cursor-default",
                    )}
                  >
                    {person}
                  </button>
                )}

                {tab.id === TO_CALL ? (
                  isBackInQueue(row) ? (
                    <RowAction
                      label="Remove"
                      name={`Remove ${row.contactName} from your queue`}
                      disabled={isLocked}
                      onClick={() => onRemove([row.assignmentId])}
                    />
                  ) : (
                    <span className="shrink-0 px-3 text-[12px] text-[var(--muted-foreground)]">New</span>
                  )
                ) : null}

                {isStatusTab && row.actionable ? (
                  <span className="shrink-0 px-3 text-[12px] text-[var(--muted-foreground)]">To call</span>
                ) : isStatusTab && !callAgainStop(row, campaign.maxAttempts) ? (
                  <RowAction
                    label="Call again"
                    name={`Call ${row.contactName} again`}
                    disabled={isLocked}
                    onClick={() => onCallAgain([row.assignmentId])}
                  />
                ) : null}
              </div>
            )
          })}
        </div>
      </div>

      {hasFooter ? (
        <div className="flex shrink-0 flex-col gap-2.5 border-t border-[#E2E8F0] bg-card px-4 pt-3.5 pb-4 dark:border-[var(--border)]">
          {failure ? (
            <p role="alert" className="text-center text-[13px] leading-[18px] text-[#B91C1C] dark:text-[#FCA5A5]">
              {failure}
            </p>
          ) : null}

          {note ? (
            <div className="flex items-center justify-center gap-4">
              <p
                role="status"
                className={cn(
                  "text-[13px] leading-[18px] text-balance text-[var(--muted-foreground)]",
                  removedText && "flex-1 text-[var(--program-text)]",
                )}
              >
                {note}
              </p>
              {removedText ? (
                <button
                  type="button"
                  onClick={onUndoRemove}
                  disabled={isLocked}
                  className="relative shrink-0 rounded-sm text-[14px] leading-[18px] font-semibold text-[var(--program-primary)] after:absolute after:-inset-x-3 after:-inset-y-3.5 focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none disabled:opacity-45 dark:text-[#7DB0FF]"
                >
                  Undo
                </button>
              ) : null}
            </div>
          ) : null}

          {hold ? (
            <button type="button" onClick={onFinishHold} disabled={isBusy} className={MAIN_BUTTON}>
              {hold.kind === "unsaved" ? (
                <>
                  <Check className="size-[17px] shrink-0" strokeWidth={2.4} aria-hidden="true" />
                  <span className="truncate">Save {messageFirstName(hold.contactName)}’s result</span>
                </>
              ) : (
                <>
                  <ArrowUp className="size-[18px] shrink-0" strokeWidth={2.2} aria-hidden="true" />
                  {isBusy ? "Sending…" : "Send now"}
                </>
              )}
            </button>
          ) : canRemoveAll ? (
            <button
              type="button"
              onClick={() => onRemove(back.map((row) => row.assignmentId))}
              disabled={isBusy}
              className={SIDE_BUTTON}
            >
              {isBusy ? "Updating…" : `Remove all ${back.length}`}
            </button>
          ) : callable.length > 0 ? (
            <button
              type="button"
              onClick={() => onCallAgain(callable.map((row) => row.assignmentId))}
              disabled={isBusy}
              className={MAIN_BUTTON}
            >
              <RotateCcw className="size-[18px] shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span className="truncate">
                {isBusy
                  ? "Adding…"
                  : callAgainLabel(
                      callable,
                      tab.rows.every((row) => callable.includes(row) || callAgainStop(row, campaign.maxAttempts)),
                    )}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  )
}

export const MAIN_BUTTON =
  "flex h-14 w-full min-w-0 items-center justify-center gap-2.5 rounded-xl bg-[var(--program-primary)] px-3 text-[16px] font-semibold text-white transition-opacity hover:opacity-95 focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"

export const SIDE_BUTTON =
  "flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-card text-[15px] font-semibold text-[var(--program-text)] focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-[var(--border)]"

/** The queue, over the card as a full screen: frame 2360, with status buttons in place of its four counts. */
export function QueueDrawer({
  open,
  onOpenChange,
  ...list
}: QueueDrawerProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="fixed inset-0 top-0 left-0 flex h-[var(--app-viewport-height,100dvh)] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-background p-0 shadow-none"
      >
        <QueueList {...list} />
      </DialogContent>
    </Dialog>
  )
}
