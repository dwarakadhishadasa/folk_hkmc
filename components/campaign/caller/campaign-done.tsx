"use client"

import { ArrowUp, ChevronRight, List, RotateCcw } from "lucide-react"

import type { CallerQueueCampaign, CallerQueueRosterItem } from "./caller-types"
import { MAIN_BUTTON, SIDE_BUTTON } from "./queue-drawer"
import { callAgainLabel, missedLine, missedPeople } from "./queue-words"

/** What a campaign shows once nobody in it is waiting for a call. */
export function CampaignDone({
  campaign,
  rows,
  receipt,
  next,
  onNext,
}: {
  campaign: CallerQueueCampaign
  rows: CallerQueueRosterItem[]
  /** Whether the last result was saved or is still waiting to be sent. */
  receipt: string | null
  /** Another campaign that still has calls. */
  next: { campaign: CallerQueueCampaign; toCall: number } | null
  onNext: (campaignId: string) => void
}) {
  const { open, closed } = missedPeople(rows, campaign.maxAttempts)
  const missed = missedLine(open, closed, campaign.maxAttempts)

  return (
    <section className="flex flex-col gap-1.5 rounded-xl border border-[#E2E8F0] bg-card px-4 py-5 text-[14px] leading-[21px] text-[var(--program-text)] dark:border-[var(--border)]">
      {receipt ? (
        <p role="status" className="text-[12px] leading-4 text-[var(--muted-foreground)]">
          {receipt}
        </p>
      ) : null}
      <h2 className="font-[family-name:var(--font-poppins)] text-[18px] leading-[26px] font-semibold">
        {rows.length === 1 ? "Your call is done" : `All ${rows.length} calls are done`}
      </h2>
      {missed ? <p>{missed}</p> : null}
      <p className="text-[var(--muted-foreground)]">
        To call {open.length > 0 ? "others" : "people"} again, open your queue and pick a status.
      </p>
      {next ? (
        <button
          type="button"
          onClick={() => onNext(next.campaign.id)}
          className="mt-1 -mb-2.5 flex h-11 w-full items-center justify-between gap-2 rounded-sm text-left font-semibold text-[var(--program-primary)] focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none dark:text-[#7DB0FF]"
        >
          <span className="truncate">
            Next: {next.campaign.name}, {next.toCall} to call
          </span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </button>
      ) : null}
    </section>
  )
}

export function CampaignDoneActions({
  campaign,
  rows,
  isUnsent,
  isBusy,
  onSend,
  onCallAgain,
  onOpenQueue,
}: {
  campaign: CallerQueueCampaign
  rows: CallerQueueRosterItem[]
  /** A result has not reached the server, so nobody can be put back yet. */
  isUnsent: boolean
  isBusy: boolean
  onSend: () => void
  onCallAgain: (assignmentIds: string[]) => void
  onOpenQueue: () => void
}) {
  const { open } = missedPeople(rows, campaign.maxAttempts)

  return (
    <div className="flex flex-col gap-2.5">
      {isUnsent ? (
        <button type="button" onClick={onSend} disabled={isBusy} className={MAIN_BUTTON}>
          <ArrowUp className="size-[18px] shrink-0" strokeWidth={2.2} aria-hidden="true" />
          {isBusy ? "Sending…" : "Send now"}
        </button>
      ) : open.length > 0 ? (
        <button
          type="button"
          onClick={() => onCallAgain(open.map((row) => row.assignmentId))}
          disabled={isBusy}
          className={MAIN_BUTTON}
        >
          <RotateCcw className="size-[18px] shrink-0" strokeWidth={2.2} aria-hidden="true" />
          <span className="truncate">
            {isBusy ? "Adding…" : open.length === 1 ? callAgainLabel(open, true) : `Call those ${open.length} again`}
          </span>
        </button>
      ) : null}
      <button type="button" onClick={onOpenQueue} className={isUnsent || open.length > 0 ? SIDE_BUTTON : MAIN_BUTTON}>
        <List className="size-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
        Open queue
      </button>
    </div>
  )
}
