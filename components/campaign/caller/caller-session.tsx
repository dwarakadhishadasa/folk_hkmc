"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { Check, ChevronDown, List, Megaphone, Phone, Undo2 } from "lucide-react"

import { CampaignEmptyState } from "@/components/campaign/campaign-empty-state"
import { CampaignPageHeader } from "@/components/campaign/campaign-page-header"
import { CampaignSubNav } from "@/components/campaign/campaign-sub-nav"
import { createBrowserId } from "@/lib/browser-id"
import { standingAfter, type CallOutcome } from "@/lib/dialer/call-again"
import {
  dispositionGroupFor,
  isDispositionStatus,
  isReachedGroup,
  type DispositionStatus,
} from "@/lib/dialer/disposition"
import { callHref } from "@/lib/dialer/phone-link"
import { fillWhatsAppMessage, messageFirstName, whatsAppHref } from "@/lib/dialer/whatsapp-message"
import type { StaffRole } from "@hkmc/data-contracts"

import { CallCard } from "./call-card"
import { CampaignDone, CampaignDoneActions } from "./campaign-done"
import { DispositionScreen, type DispositionAnswer, type DispositionAnswers, type SaveReceipt } from "./disposition-screen"
import { createMessageSync } from "./message-sync"
import { QueueDrawer, type QueueHold } from "./queue-drawer"
import { backInQueue, callDay, contactCount, outOfQueue, queueProgress, startingAnswers } from "./queue-words"
import { MessageSentLine, WhatsAppButton, type ContactMessage } from "./whatsapp-send"
import type {
  CallAgainResult,
  CallerQueueEntry,
  CallerQueuePayload,
  CallerQueueRosterItem,
  CallerSurveyQuestion,
} from "./caller-types"

const LOCK_KEY = "dialer:session-lock"
const OFFLINE_KEY = "dialer:offline-queue"
const DRAFT_PREFIX = "dialer:disposition:"
const TAB_CHANNEL = "dialer-session"
const LOCK_TTL_MS = 12_000
const HEARTBEAT_MS = 4_000

type Phase = "card" | "disposition"

/** The last change to who is waiting, for as long as it can be taken back. */
interface QueueChange {
  kind: "back" | "out"
  assignmentIds: string[]
  text: string
}

interface Draft {
  assignmentId: string
  attempt: number
  status: string | null
  notes: string
  answers: DispositionAnswers
  savedAt: number
}

interface OfflinePayload {
  assignmentId: string
  attempt: number
  dispositionStatus: string
  followUpNotes: string | null
  responses: Array<{ questionId: string; answer: string | null; answerValues: string[] | null }>
}

interface OfflineEntry {
  id: string
  payload: OfflinePayload
  savedAt: number
}

function draftKey(assignmentId: string, attempt: number): string {
  return `${DRAFT_PREFIX}${assignmentId}:${attempt}`
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback
  }

  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === "undefined") {
    return
  }

  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // A full or blocked localStorage is not a reason to lose the session; the
    // next action surfaces the failure through the receipt instead.
  }
}

function readDraft(assignmentId: string, attempt: number): Draft | null {
  const draft = readJson<Draft | null>(draftKey(assignmentId, attempt), null)
  if (!draft || draft.assignmentId !== assignmentId || draft.attempt !== attempt) {
    return null
  }

  return draft
}

function removeDraft(assignmentId: string, attempt: number): void {
  if (typeof window === "undefined") {
    return
  }

  try {
    window.localStorage.removeItem(draftKey(assignmentId, attempt))
  } catch {
    // Nothing can be done; the mismatch check keeps a stale draft from replaying.
  }
}

function readOffline(): OfflineEntry[] {
  const entries = readJson<OfflineEntry[]>(OFFLINE_KEY, [])
  return Array.isArray(entries) ? entries.filter((entry) => entry && entry.payload) : []
}

function writeOffline(entries: OfflineEntry[]): void {
  writeJson(OFFLINE_KEY, entries)
}

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(date)
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name
}

function payloadFor(
  entry: CallerQueueEntry,
  status: DispositionStatus,
  notes: string,
  answers: DispositionAnswers,
  survey: CallerSurveyQuestion[],
): OfflinePayload {
  const group = dispositionGroupFor(status)
  const responses: OfflinePayload["responses"] = []

  if (isReachedGroup(group)) {
    for (const question of survey) {
      const answer = answers[question.id]
      if (!answer) {
        continue
      }

      if (question.questionType === "MULTI_SELECT") {
        if (answer.answerValues.length > 0) {
          responses.push({ questionId: question.id, answer: null, answerValues: answer.answerValues })
        }
        continue
      }

      const text = answer.answer.trim()
      if (text.length > 0) {
        responses.push({ questionId: question.id, answer: text, answerValues: null })
      }
    }
  }

  return {
    assignmentId: entry.assignmentId,
    attempt: entry.attempt,
    dispositionStatus: status,
    followUpNotes: notes.trim().length > 0 ? notes.trim() : null,
    responses,
  }
}

function namedSaveFailure(code: string | undefined, fallback: string): string {
  switch (code) {
    case "caller_deactivated":
      return "Caller deactivated — the call was not saved"
    case "assignment_reassigned":
      return "Assignment reassigned — the call was not saved"
    case "campaign_not_active":
      return "This campaign is no longer active — the call was not saved"
    case "assignment_not_pending":
      return "This assignment has already been completed"
    case "disposition_conflict":
      return "A different answer was already saved for this attempt"
    case "attempt_conflict":
      return "This attempt was already saved"
    case "disposition_validation_failed":
      return "Check the required survey answers"
    case "phone_missing":
      return "This contact has no phone number"
    default:
      return fallback
  }
}

/** The campaign the page opens on: the one asked for, or else the first with a call left. */
function resolveInitialCampaignId(
  queue: CallerQueuePayload,
  initialAssignmentId: string | null,
  initialCampaignId: string | null,
): string | null {
  const asked = queue.entries.find((entry) => entry.assignmentId === initialAssignmentId)?.campaignId ?? initialCampaignId

  return (
    queue.campaigns.find((campaign) => campaign.id === asked)?.id ??
    queue.entries[0]?.campaignId ??
    queue.campaigns[0]?.id ??
    null
  )
}

function readUnsentIds(): string[] {
  return readOffline().map((entry) => entry.payload.assignmentId)
}

/**
 * The caller session.
 *
 * One component owns the queue position, the pacing target, the single-tab
 * lock, the in-flight disposition and the receipt. The URL carries the
 * campaign and assignment so a reload refetches the same contact; the draft is
 * localStorage, keyed by assignment and attempt, so it can never replay against
 * the wrong row.
 */
export function CallerSession({
  initialQueue,
  role,
  initialCampaignId,
  initialAssignmentId,
  initialPhase,
}: {
  initialQueue: CallerQueuePayload
  role: StaffRole
  initialCampaignId: string | null
  initialAssignmentId: string | null
  initialPhase: string | null
}) {
  const pathname = usePathname()
  const [entries, setEntries] = useState<CallerQueueEntry[]>(initialQueue.entries)
  const [roster, setRoster] = useState<CallerQueueRosterItem[]>(initialQueue.roster)
  const [campaigns, setCampaigns] = useState(initialQueue.campaigns)
  const [surveysByCampaign, setSurveysByCampaign] = useState(initialQueue.surveysByCampaign)
  const [campaignId, setCampaignId] = useState(() =>
    resolveInitialCampaignId(initialQueue, initialAssignmentId, initialCampaignId),
  )
  const [chosenId, setChosenId] = useState<string | null>(initialAssignmentId)
  const [phase, setPhase] = useState<Phase>(() =>
    initialPhase === "disposition" && initialQueue.entries.some((entry) => entry.assignmentId === initialAssignmentId)
      ? "disposition"
      : "card",
  )
  const [callStarted, setCallStarted] = useState(false)
  const [queueOpen, setQueueOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [tabConflict, setTabConflict] = useState(false)
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle")
  const [status, setStatus] = useState<DispositionStatus | null>(null)
  const [notes, setNotes] = useState("")
  const [answers, setAnswers] = useState<DispositionAnswers>({})
  const [receipt, setReceipt] = useState<SaveReceipt | null>(null)
  const [sessionReceipt, setSessionReceipt] = useState<SaveReceipt | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [callError, setCallError] = useState<string | null>(null)
  const [draftNotice, setDraftNotice] = useState(false)
  const [unsentIds, setUnsentIds] = useState<string[]>([])
  const [queueChange, setQueueChange] = useState<QueueChange | null>(null)
  const [isMoving, setIsMoving] = useState(false)
  const [moveFailure, setMoveFailure] = useState<string | null>(null)
  const [messageSync] = useState(() => createMessageSync())

  const tabIdRef = useRef("")
  const callStartedAtRef = useRef(0)
  const leftAppRef = useRef(false)
  // Counts the changes made here, so a slower read of the queue cannot undo one.
  const changesRef = useRef(0)
  const copyTimerRef = useRef<number | null>(null)

  const campaignEntries = entries.filter((entry) => entry.campaignId === campaignId)
  const current = campaignEntries.find((entry) => entry.assignmentId === chosenId) ?? campaignEntries[0] ?? null
  const currentCampaign = campaigns.find((campaign) => campaign.id === campaignId) ?? null
  const campaignRows = roster.filter((row) => row.campaignId === campaignId)
  const survey = useMemo(
    () => (current ? (surveysByCampaign[current.campaignId] ?? []) : []),
    [current, surveysByCampaign],
  )
  const filledIn = useMemo(() => startingAnswers(current, survey), [current, survey])
  const isFilledIn = Object.keys(filledIn).length > 0

  const hold: QueueHold | null =
    current && (callStarted || (draftNotice && !unsentIds.includes(current.assignmentId)))
      ? { kind: "unsaved", contactName: current.contactName }
      : unsentIds.length > 0
        ? { kind: "unsent" }
        : null

  useEffect(() => {
    document.body.dataset.callerSession = "ready"

    return () => {
      delete document.body.dataset.callerSession
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }

    const tabId = createBrowserId()
    tabIdRef.current = tabId
    let conflicted = false
    let channel: BroadcastChannel | null = null

    const readLock = (): { id: string; ts: number } | null => {
      try {
        const raw = window.localStorage.getItem(LOCK_KEY)
        if (!raw) {
          return null
        }
        const parsed = JSON.parse(raw) as { id?: unknown; ts?: unknown }
        return typeof parsed.id === "string" && typeof parsed.ts === "number"
          ? { id: parsed.id, ts: parsed.ts }
          : null
      } catch {
        return null
      }
    }

    const writeLock = () => {
      try {
        window.localStorage.setItem(LOCK_KEY, JSON.stringify({ id: tabId, ts: Date.now() }))
      } catch {
        // The BroadcastChannel below is the fallback when storage is blocked.
      }
    }

    const setConflict = () => {
      conflicted = true
      setTabConflict(true)
    }

    const existing = readLock()
    if (existing && existing.id !== tabId && Date.now() - existing.ts < LOCK_TTL_MS) {
      setConflict()
    } else {
      writeLock()
    }

    if ("BroadcastChannel" in window) {
      channel = new BroadcastChannel(TAB_CHANNEL)
      channel.onmessage = (event: MessageEvent<{ type?: string; id?: string }>) => {
        const data = event.data
        if (!data || typeof data.id !== "string" || data.id === tabId) {
          return
        }

        if (data.type === "hello") {
          channel?.postMessage({ type: "occupied", id: tabId })
        } else if (data.type === "occupied") {
          setConflict()
        }
      }
      channel.postMessage({ type: "hello", id: tabId })
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== LOCK_KEY || !event.newValue) {
        return
      }

      try {
        const parsed = JSON.parse(event.newValue) as { id?: unknown; ts?: unknown }
        if (
          typeof parsed.id === "string" &&
          parsed.id !== tabId &&
          typeof parsed.ts === "number" &&
          Date.now() - parsed.ts < LOCK_TTL_MS
        ) {
          setConflict()
        }
      } catch {
        // A malformed lock is not evidence of another tab.
      }
    }

    window.addEventListener("storage", onStorage)

    const heartbeat = window.setInterval(() => {
      const lock = readLock()
      if (!lock || lock.id === tabId || Date.now() - lock.ts >= LOCK_TTL_MS) {
        if (!conflicted) {
          writeLock()
        }
      } else {
        setConflict()
      }
    }, HEARTBEAT_MS)

    const release = () => {
      const lock = readLock()
      if (lock?.id === tabId) {
        try {
          window.localStorage.removeItem(LOCK_KEY)
        } catch {
          // Nothing to release.
        }
      }
      channel?.postMessage({ type: "bye", id: tabId })
    }

    window.addEventListener("beforeunload", release)

    return () => {
      window.clearInterval(heartbeat)
      window.removeEventListener("storage", onStorage)
      window.removeEventListener("beforeunload", release)
      release()
      channel?.close()
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }

    const params = new URLSearchParams(window.location.search)
    if (currentCampaign) {
      params.set("campaign", currentCampaign.id)
    } else {
      params.delete("campaign")
    }

    if (current) {
      params.set("assignment", current.assignmentId)
    } else {
      params.delete("assignment")
    }

    if (phase === "disposition") {
      params.set("phase", "disposition")
    } else {
      params.delete("phase")
    }

    const query = params.toString()
    const next = query ? `${pathname}?${query}` : pathname
    if (`${window.location.pathname}${window.location.search}` !== next) {
      window.history.replaceState(null, "", next)
    }
  }, [pathname, currentCampaign, current, phase])

  useEffect(() => {
    if (phase !== "disposition" || !current) {
      return
    }

    const draft = readDraft(current.assignmentId, current.attempt)
    if (!draft) {
      setAnswers((previous) => (Object.keys(previous).length > 0 ? previous : filledIn))
      return
    }

    setStatus(isDispositionStatus(draft.status) ? draft.status : null)
    setNotes(draft.notes)
    setAnswers(draft.answers)
  }, [phase, current, filledIn])

  useEffect(() => {
    if (!current) {
      setDraftNotice(false)
      return
    }

    setDraftNotice(readDraft(current.assignmentId, current.attempt) !== null)
  }, [current])

  useEffect(() => {
    if (phase !== "disposition" || !current) {
      return
    }

    const hasContent =
      status !== null || notes.trim().length > 0 || (answers !== filledIn && Object.keys(answers).length > 0)
    if (!hasContent) {
      return
    }

    writeJson(draftKey(current.assignmentId, current.attempt), {
      assignmentId: current.assignmentId,
      attempt: current.attempt,
      status,
      notes,
      answers,
      savedAt: Date.now(),
    } satisfies Draft)
  }, [phase, current, status, notes, answers, filledIn])

  const showQueue = useCallback((queue: CallerQueuePayload) => {
    setEntries(queue.entries)
    setRoster(queue.roster)
    setCampaigns(queue.campaigns)
    setSurveysByCampaign(queue.surveysByCampaign)
  }, [])

  /**
   * Reads the queue again. The people are only replaced when asked to, and not
   * when something changed here meanwhile: that answer is already out of date.
   */
  const refreshQueue = useCallback(
    async ({ withPeople }: { withPeople: boolean }) => {
      const changes = changesRef.current

      try {
        const response = await fetch("/api/dialer/caller/queue", { cache: "no-store" })
        if (!response.ok) {
          return
        }

        const queue = (await response.json()) as CallerQueuePayload

        if (withPeople && changes === changesRef.current) {
          showQueue(queue)
        } else {
          setSurveysByCampaign(queue.surveysByCampaign)
        }
      } catch {
        // What is on screen still stands; the next save or reload reads it again.
      }
    },
    [showQueue],
  )

  const drainOffline = useCallback(async () => {
    const queued = readOffline()
    if (queued.length === 0) {
      return
    }

    const settled = new Set<string>()

    for (const entry of queued) {
      try {
        const response = await fetch("/api/dialer/caller/disposition", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry.payload),
        })

        if (response.status === 202) {
          // The service worker answered: the phone is still offline, so it is not sent.
          continue
        }

        if (response.ok) {
          removeDraft(entry.payload.assignmentId, entry.payload.attempt)
          settled.add(entry.id)
        } else if (response.status === 409 || response.status === 400) {
          // A permanent refusal or a malformed entry must drain rather than wedge
          // the queue. The draft survives; only a confirmed write removes it.
          settled.add(entry.id)
        }
      } catch {
        // Still offline; it waits for the next try.
      }
    }

    // Read again: a result can have joined the queue while these were being sent.
    writeOffline(readOffline().filter((entry) => !settled.has(entry.id)))
    setUnsentIds(readUnsentIds())
  }, [])

  useEffect(() => {
    const sendWaiting = () => {
      // Each try made offline would only add another copy to the service worker's queue.
      if (navigator.onLine) {
        void drainOffline()
      }
      messageSync.retry()
    }

    setUnsentIds(readUnsentIds())
    sendWaiting()
    window.addEventListener("online", sendWaiting)
    const timer = window.setInterval(sendWaiting, 30_000)

    return () => {
      window.removeEventListener("online", sendWaiting)
      window.clearInterval(timer)
    }
  }, [drainOffline, messageSync])

  /** Clears what belongs to the contact on screen, before another one takes its place. */
  const leaveContact = useCallback(() => {
    setStatus(null)
    setNotes("")
    setAnswers({})
    setReceipt(null)
    setFailure(null)
    setCallStarted(false)
    setCopyState("idle")
    setCallError(null)
    setPickerOpen(false)
    setPhase("card")
    leftAppRef.current = false
  }, [])

  /** Takes a saved result into the lists, and moves on within the campaign. True when it was the last call. */
  const advance = useCallback(
    (from: CallerQueueEntry, call: CallOutcome): boolean => {
      const isRefusal = call.statusGroup === "NOT_INTERESTED"
      const remaining = entries.filter(
        (entry) =>
          entry.assignmentId !== from.assignmentId && !(isRefusal && entry.contactId === from.contactId),
      )
      const ahead = remaining.filter((entry) => entry.campaignId === from.campaignId)
      const place = entries.findIndex((entry) => entry.assignmentId === from.assignmentId)
      const next = ahead.find((entry) => entries.indexOf(entry) > place) ?? ahead[0] ?? null

      changesRef.current += 1
      setEntries(remaining)
      setRoster((previous) =>
        previous.map((row) => {
          if (row.contactId !== from.contactId) {
            return row
          }

          const isThisRow = row.assignmentId === from.assignmentId

          return {
            ...row,
            ...(isThisRow
              ? {
                  ...standingAfter(row, call),
                  status: "COMPLETED" as const,
                  isNumberCorrected: call.statusGroup === "NOT_REACHABLE" && row.isNumberCorrected,
                }
              : null),
            actionable: row.actionable && !isThisRow && !isRefusal,
            // What they said last counts in every campaign.
            refusedIn: !isReachedGroup(call.statusGroup)
              ? row.refusedIn
              : isRefusal
                ? { campaignName: row.campaignId === from.campaignId ? null : from.campaignName }
                : null,
          }
        }),
      )
      setQueueChange(null)
      leaveContact()
      setChosenId(next?.assignmentId ?? null)

      return next === null
    },
    [entries, leaveContact],
  )

  const openDisposition = useCallback(() => {
    if (!current) {
      return
    }

    const draft = readDraft(current.assignmentId, current.attempt)
    if (draft) {
      setStatus(isDispositionStatus(draft.status) ? draft.status : null)
      setNotes(draft.notes)
      setAnswers(draft.answers)
    } else {
      setStatus(null)
      setNotes("")
      setAnswers(filledIn)
    }

    setReceipt(null)
    setFailure(null)
    setCallError(null)
    setQueueOpen(false)
    setPhase("disposition")
  }, [current, filledIn])

  // The phone app takes focus for the duration of a `tel:` call, so the tab
  // leaving and coming back is the return signal. The listeners are only
  // attached while a call is in flight; a scheduled disposition change from
  // anywhere else (a resume-draft tap, a reload) never passes through here.
  useEffect(() => {
    if (!callStarted || phase !== "card") {
      return
    }

    if (document.visibilityState === "hidden") {
      leftAppRef.current = true
    }

    const openIfReturned = () => {
      if (leftAppRef.current) {
        openDisposition()
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        leftAppRef.current = true
        return
      }

      openIfReturned()
    }

    const onBlur = () => {
      if (Date.now() - callStartedAtRef.current < 1_000) {
        return
      }

      leftAppRef.current = true
    }

    const onPageHide = () => {
      leftAppRef.current = true
    }

    document.addEventListener("visibilitychange", onVisibilityChange)
    window.addEventListener("blur", onBlur)
    window.addEventListener("focus", openIfReturned)
    window.addEventListener("pagehide", onPageHide)
    window.addEventListener("pageshow", openIfReturned)

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange)
      window.removeEventListener("blur", onBlur)
      window.removeEventListener("focus", openIfReturned)
      window.removeEventListener("pagehide", onPageHide)
      window.removeEventListener("pageshow", openIfReturned)
    }
  }, [callStarted, phase, openDisposition])

  function markMessage(assignmentId: string, sent: boolean) {
    messageSync.set(assignmentId, sent)

    const messageSentAt = sent ? new Date().toISOString() : null
    // A sent message leaves the link, and React would take it out before the
    // browser follows the tap, opening an empty chat. So only after the tap.
    window.setTimeout(() => {
      setRoster((previous) =>
        previous.map((row) => (row.assignmentId === assignmentId ? { ...row, messageSentAt } : row)),
      )
    }, 0)
  }

  /** `null` when the campaign has no message or the number cannot be on WhatsApp. */
  function messageFor(entry: CallerQueueEntry): ContactMessage | null {
    const template = campaigns.find((campaign) => campaign.id === entry.campaignId)?.whatsAppMessage
    if (!template) {
      return null
    }

    const sentAt = roster.find((row) => row.assignmentId === entry.assignmentId)?.messageSentAt ?? null
    // Once sent, the chat opens empty, so a second tap cannot send it twice.
    const text = sentAt
      ? undefined
      : fillWhatsAppMessage(template, {
          contactName: entry.contactName,
          callerName: initialQueue.caller.displayName,
        })
    const href = whatsAppHref(entry.phone, text)

    return href
      ? {
          firstName: messageFirstName(entry.contactName),
          href,
          sentAt,
          onSent: () => markMessage(entry.assignmentId, true),
          onNotSent: () => markMessage(entry.assignmentId, false),
        }
      : null
  }

  async function copyPhone(phone: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(phone)
      return true
    } catch {
      try {
        const area = document.createElement("textarea")
        area.value = phone
        area.style.position = "fixed"
        area.style.opacity = "0"
        document.body.appendChild(area)
        area.select()
        const copied = document.execCommand("copy")
        document.body.removeChild(area)
        return copied
      } catch {
        return false
      }
    }
  }

  async function handleCall() {
    if (!current || tabConflict || callStarted) {
      return
    }

    if (current.phone.trim().length === 0) {
      setCallError("This contact has no phone number. Ask an Admin or Preacher to correct it.")
      return
    }

    setCallError(null)
    const copied = await copyPhone(current.phone)
    setCopyState(copied ? "copied" : "failed")
    callStartedAtRef.current = Date.now()
    leftAppRef.current = false
    setCallStarted(true)
    setQueueChange(null)

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    copyTimerRef.current = window.setTimeout(() => setCopyState("idle"), 2_500)

    if (!copied) {
      setCallError("The number could not be copied. Dial the number shown above.")
    }

    window.location.href = callHref(current.phone, navigator.userAgent)
  }

  async function handleCopy() {
    if (!current) {
      return
    }

    if (current.phone.trim().length === 0) {
      setCallError("This contact has no phone number. Ask an Admin or Preacher to correct it.")
      return
    }

    const copied = await copyPhone(current.phone)
    setCopyState(copied ? "copied" : "failed")
    if (!copied) {
      setCallError("The number could not be copied. Dial the number shown above.")
    }

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    copyTimerRef.current = window.setTimeout(() => setCopyState("idle"), 2_500)
  }

  async function handleSave() {
    if (!current || !status || saving) {
      return
    }

    setSaving(true)
    setFailure(null)
    setReceipt({ kind: "saving", text: "Saving…" })

    const payload = payloadFor(current, status, notes, answers, survey)
    const group = dispositionGroupFor(status)

    try {
      const response = await fetch("/api/dialer/caller/disposition", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (response.status === 202) {
        keepForLater(current, payload, group)
        return
      }

      if (response.ok) {
        const body = (await response.json().catch(() => null)) as {
          receipt?: { statusGroup?: string; calledAt?: string }
        } | null
        const text = `Saved ${formatTime(new Date())}`
        setSessionReceipt({ kind: "saved", text })
        removeDraft(current.assignmentId, current.attempt)
        setSaving(false)
        const isLastCall = advance(current, {
          dispositionStatus: status,
          statusGroup: body?.receipt?.statusGroup ?? group,
          notes: payload.followUpNotes,
          calledAt: body?.receipt?.calledAt || new Date().toISOString(),
        })
        // People assigned in the meantime join once this campaign has nobody left. An
        // unsent result is still waiting on the server, and would come back as a call.
        void refreshQueue({ withPeople: isLastCall && readUnsentIds().length === 0 })
        return
      }

      const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null
      const message = namedSaveFailure(body?.code, body?.message ?? "Save failed — try again")
      setFailure(message)
      setReceipt({ kind: "failed", text: "Save failed — try again" })
      setSessionReceipt({ kind: "failed", text: "Save failed — try again" })
      setSaving(false)
    } catch {
      keepForLater(current, payload, group)
    }
  }

  /** The phone is offline: the result waits here, and the caller goes on. */
  function keepForLater(entry: CallerQueueEntry, payload: OfflinePayload, statusGroup: string) {
    const queued = readOffline().filter(
      (waiting) =>
        waiting.payload.assignmentId !== payload.assignmentId || waiting.payload.attempt !== payload.attempt,
    )
    queued.push({ id: createBrowserId(), payload, savedAt: Date.now() })
    writeOffline(queued)
    setUnsentIds(readUnsentIds())
    setSessionReceipt({ kind: "queued", text: "Queued — will send" })
    setSaving(false)
    advance(entry, {
      dispositionStatus: payload.dispositionStatus,
      statusGroup,
      notes: payload.followUpNotes,
      calledAt: new Date().toISOString(),
    })
  }

  async function sendUnsent() {
    setIsMoving(true)
    setMoveFailure(null)
    await drainOffline()

    if (readUnsentIds().length > 0) {
      setMoveFailure("It could not be sent yet. Check your connection and try again.")
    } else {
      await refreshQueue({ withPeople: true })
    }

    setIsMoving(false)
  }

  /** Puts people back to be called again, or takes them out; `isUndo` when it takes back the last change. */
  async function movePeople(kind: QueueChange["kind"], assignmentIds: string[], isUndo = false) {
    if (!campaignId || isMoving) {
      return
    }

    setIsMoving(true)
    setMoveFailure(null)

    try {
      const response = await fetch("/api/dialer/caller/session/recall", {
        method: kind === "back" ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, assignmentIds }),
      })

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null
        setMoveFailure(body?.message ?? "Your queue could not be changed. Try again.")
        return
      }

      const result = (await response.json()) as CallAgainResult
      const moved = new Set(result.assignmentIds)
      const people = result.queue.roster.filter((row) => moved.has(row.assignmentId))

      changesRef.current += 1
      showQueue(result.queue)

      if (people.length === 0) {
        setQueueChange(null)
        setMoveFailure("Nobody was moved, because their calls have changed. This list is now up to date.")
        return
      }

      setQueueChange(
        isUndo
          ? null
          : {
              kind,
              assignmentIds: people.map((row) => row.assignmentId),
              text: kind === "back" ? backInQueue(people) : outOfQueue(people),
            },
      )

      if (kind === "back" && !isUndo) {
        leaveContact()
        setSessionReceipt(null)
        setChosenId(result.queue.entries.find((entry) => moved.has(entry.assignmentId))?.assignmentId ?? null)
        setQueueOpen(false)
      }
    } catch {
      setMoveFailure("Your queue could not be changed. Check your connection and try again.")
    } finally {
      setIsMoving(false)
    }
  }

  function undoChange() {
    if (queueChange) {
      void movePeople(queueChange.kind === "back" ? "out" : "back", queueChange.assignmentIds, true)
    }
  }

  /** The Undo inside the queue lasts until the caller does something else there. */
  function moveOn() {
    setMoveFailure(null)
    setQueueChange((change) => (change?.kind === "out" ? null : change))
  }

  function openQueue(open: boolean) {
    moveOn()
    setQueueOpen(open)
  }

  function jumpTo(assignmentId: string) {
    leaveContact()
    setChosenId(assignmentId)
    setSessionReceipt(null)
    openQueue(false)
  }

  function selectCampaign(id: string) {
    setPickerOpen(false)

    if (id !== campaignId) {
      leaveContact()
      moveOn()
      setQueueChange(null)
      setSessionReceipt(null)
      setCampaignId(id)
      setChosenId(null)
    }
  }

  function callsLeft(id: string): number {
    return entries.filter((entry) => entry.campaignId === id).length
  }

  if (tabConflict) {
    return (
      <div className="-m-6 flex min-h-full flex-1 flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <h1 className="font-[family-name:var(--font-poppins)] text-[22px] font-semibold text-[var(--program-text)]">
          Another tab is using this queue
        </h1>
        <p role="alert" className="max-w-sm text-[13px] leading-5 text-[var(--muted-foreground)]">
          Close the other tab, then reload this one. Two tabs would write the same attempt twice; this tab has stopped
          rather than risk losing a call.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="h-11 rounded-xl bg-[var(--program-primary)] px-4 text-[13px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:ring-offset-2"
        >
          Reload this tab
        </button>
      </div>
    )
  }

  if (phase === "disposition" && current) {
    return (
      <div className="fixed inset-0 z-[60] flex flex-col bg-background md:mx-auto md:max-w-[430px] md:border-x md:border-[#E2E8F0] dark:md:border-[var(--border)]">
        <DispositionScreen
          entry={current}
          survey={survey}
          role={role}
          status={status}
          notes={notes}
          answers={answers}
          filledInFrom={
            isFilledIn && current.previousAnswers ? callDay(current.previousAnswers.answeredAt) : null
          }
          receipt={receipt}
          failure={failure}
          saving={saving}
          message={messageFor(current)}
          onStatusChange={setStatus}
          onNotesChange={setNotes}
          onAnswerChange={(questionId: string, next: DispositionAnswer) =>
            setAnswers((previous) => ({ ...previous, [questionId]: next }))
          }
          onSave={() => void handleSave()}
        />
      </div>
    )
  }

  if (!currentCampaign) {
    return (
      <div className="-m-6 flex min-h-full flex-1 flex-col bg-background">
        <div className="hidden px-4 pt-4 md:block">
          <CampaignSubNav role={role} />
        </div>
        <div className="flex flex-1 flex-col gap-4 p-4">
          <CampaignPageHeader title="Assignments" subtitle="Your call queue" />
          <CampaignEmptyState
            title="No calls assigned yet"
            description="An Admin or Preacher assigns contacts to you. Your next call appears here as soon as one is assigned."
          />
        </div>
      </div>
    )
  }

  const message = current ? messageFor(current) : null
  const progress = queueProgress(campaignRows)
  const nextCampaign = campaigns.find((campaign) => campaign.id !== campaignId && callsLeft(campaign.id) > 0)

  return (
    <div className="-m-6 flex min-h-full flex-1 flex-col bg-background md:mx-auto md:my-0 md:max-w-[430px] md:border-x md:border-[#E2E8F0] dark:md:border-[var(--border)]">
      <div className="hidden w-full px-4 pt-4 md:block">
        <CampaignSubNav role={role} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col p-4 pb-5">
        <CampaignPageHeader title="Assignments" subtitle={`${currentCampaign.name} · ${contactCount(campaignRows.length)}`} />

        <div className="relative mt-3">
          <button
            type="button"
            onClick={() => setPickerOpen((open) => !open)}
            disabled={callStarted}
            aria-expanded={pickerOpen}
            className="flex h-[54px] w-full items-center gap-2.5 rounded-[10px] border border-[#E2E8F0] bg-card px-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] dark:border-[var(--border)]"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#EEF1F8] dark:bg-[var(--secondary)]">
              <Megaphone className="size-4 text-[var(--program-text)]" strokeWidth={1.35} aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-[10px] font-semibold text-[var(--muted-foreground)]">Campaign</span>
              <span className="truncate text-[14px] font-semibold text-[var(--program-text)]">
                {currentCampaign.name}
              </span>
            </span>
            <span className="flex-1" />
            <ChevronDown className="size-2.5 text-[var(--muted-foreground)]" strokeWidth={1.5} aria-hidden="true" />
          </button>

          {pickerOpen ? (
            <>
              <button
                type="button"
                aria-label="Close the campaign list"
                className="fixed inset-0 z-10 cursor-default"
                onClick={() => setPickerOpen(false)}
              />
              <div className="absolute inset-x-0 top-[58px] z-20 overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-card shadow-lg dark:border-[var(--border)]">
                {campaigns.map((campaign) => (
                  <button
                    key={campaign.id}
                    type="button"
                    onClick={() => selectCampaign(campaign.id)}
                    className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-[13px] hover:bg-[var(--secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] ${
                      campaign.id === currentCampaign.id
                        ? "font-semibold text-[var(--program-text)]"
                        : "text-[var(--program-text)]"
                    }`}
                  >
                    <span className="truncate">{campaign.name}</span>
                    <span className="shrink-0 text-[11px] text-[var(--muted-foreground)]">
                      {callsLeft(campaign.id) > 0 ? `${callsLeft(campaign.id)} to call` : "All called"}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>

        <div className="mt-3 flex h-8 items-center gap-2">
          <span className="shrink-0 text-[12px] font-semibold text-[var(--muted-foreground)]">
            {progress.text}
          </span>
          {progress.share === null ? (
            <span className="flex-1" />
          ) : (
            <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[var(--border)]">
              <span
                className="block h-full rounded-full bg-[var(--program-primary)]"
                style={{ width: `${Math.round(progress.share * 100)}%` }}
              />
            </span>
          )}
          {current ? (
            <button
              type="button"
              onClick={() => openQueue(true)}
              className="relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-card px-3 text-[12px] font-semibold text-[var(--program-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] after:absolute after:-inset-1.5 dark:border-[var(--border)]"
            >
              <List className="size-3" strokeWidth={1.35} aria-hidden="true" />
              Queue
            </button>
          ) : null}
        </div>

        {queueChange?.kind === "back" ? (
          <div className="mt-3 flex min-h-11 items-center justify-between gap-2 rounded-xl bg-[#EEF1F8] pr-0.5 pl-3 dark:bg-[var(--secondary)]">
            <p role="status" className="text-[13px] leading-[18px] font-medium text-[var(--program-text)]">
              {queueChange.text}
            </p>
            <button
              type="button"
              onClick={undoChange}
              disabled={isMoving}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[14px] font-semibold text-[var(--program-primary)] focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none disabled:opacity-45 dark:text-[#7DB0FF]"
            >
              <Undo2 className="size-[15px]" strokeWidth={2.2} aria-hidden="true" />
              Undo
            </button>
          </div>
        ) : null}

        {moveFailure && !queueOpen ? (
          <p role="alert" className="mt-3 rounded-xl bg-[#FEF2F2] px-3 py-2.5 text-[12px] leading-4 text-[#B91C1C] dark:bg-[#3A1717] dark:text-[#FCA5A5]">
            {moveFailure}
          </p>
        ) : null}

        <div className="mt-3">
          {current ? (
            <CallCard
              entry={current}
              callStarted={callStarted}
              copyState={copyState}
              draftNotice={draftNotice}
              receipt={sessionReceipt}
              onCopy={() => void handleCopy()}
              onResumeDraft={openDisposition}
            />
          ) : (
            <CampaignDone
              campaign={currentCampaign}
              rows={campaignRows}
              receipt={sessionReceipt?.text ?? null}
              next={nextCampaign ? { campaign: nextCampaign, toCall: callsLeft(nextCampaign.id) } : null}
              onNext={selectCampaign}
            />
          )}
        </div>

        {callError ? (
          <p role="alert" className="mt-3 rounded-xl bg-[#FEF2F2] px-3 py-2.5 text-[12px] leading-4 text-[#B91C1C] dark:bg-[#3A1717] dark:text-[#FCA5A5]">
            {callError}
          </p>
        ) : null}

        {current && (current.profile.language || current.profile.level || current.profile.centre) ? (
          <p className="mt-3 text-[11px] text-[var(--muted-foreground)]">
            {[current.profile.language, current.profile.level, current.profile.centre].filter(Boolean).join(" · ")}
          </p>
        ) : null}
      </div>

      <div className="sticky bottom-[var(--mobile-app-nav-inset,0px)] z-20 mt-auto shrink-0 border-t border-[#E2E8F0] bg-card px-4 py-4 dark:border-[var(--border)]">
        {current ? (
          <>
            {message?.sentAt && !callStarted ? (
              <MessageSentLine sentAt={message.sentAt} onNotSent={message.onNotSent} />
            ) : (
              <p className="mb-2.5 text-center text-[11px] leading-4 text-[var(--muted-foreground)]">
                {callStarted ? "Call in progress" : "Ready to call"}
              </p>
            )}
            <div className="flex gap-2.5">
              {message ? <WhatsAppButton message={message} /> : null}
              <button
                type="button"
                onClick={callStarted ? openDisposition : () => void handleCall()}
                className="flex h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--program-primary)] px-3 text-[16px] font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {callStarted ? (
                  <Check className="size-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                ) : (
                  <Phone className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                )}
                <span className="truncate">
                  {callStarted ? "Save result" : `Call ${firstName(current.contactName)}`}
                </span>
              </button>
            </div>
          </>
        ) : (
          <CampaignDoneActions
            campaign={currentCampaign}
            rows={campaignRows}
            isUnsent={unsentIds.length > 0}
            isBusy={isMoving}
            onSend={() => void sendUnsent()}
            onCallAgain={(ids) => void movePeople("back", ids)}
            onOpenQueue={() => openQueue(true)}
          />
        )}
      </div>

      <QueueDrawer
        open={queueOpen}
        onOpenChange={openQueue}
        campaign={currentCampaign}
        rows={campaignRows}
        currentId={current?.assignmentId ?? null}
        isCalling={callStarted}
        hold={hold}
        unsentIds={unsentIds}
        isBusy={isMoving}
        failure={moveFailure}
        removedText={queueChange?.kind === "out" ? queueChange.text : null}
        onJump={jumpTo}
        onCallAgain={(ids) => void movePeople("back", ids)}
        onRemove={(ids) => void movePeople("out", ids)}
        onUndoRemove={undoChange}
        onFinishHold={hold?.kind === "unsaved" ? openDisposition : () => void sendUnsent()}
        onMoveOn={moveOn}
      />
    </div>
  )
}
