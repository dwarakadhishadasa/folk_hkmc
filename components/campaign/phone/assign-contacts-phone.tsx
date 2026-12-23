"use client"

import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, ChevronDown, ListFilter, Pencil, Search, X } from "lucide-react"

import { CampaignsOverviewSkeleton } from "@/apps/folk/app/_components/loading/campaign-skeletons"
import { locationNamesById } from "@/components/campaign/assign-contacts-columns"
import type {
  AssignableCallerView,
  AssignableContactView,
  AssigningCampaignView,
  AssignmentConflictView,
  AssignmentWriteModeView,
  LocationOption,
} from "@/components/campaign/assign-contacts-types"
import {
  CONFLICTS_NEED_A_DECISION,
  isAlreadyRunning,
  precheckAssignmentsRequest,
  startCampaignRequest,
  updateCampaignRequest,
  writeAssignmentsRequest,
} from "@/components/campaign/campaign-requests"
import { CallerList } from "@/components/campaign/phone/caller-list"
import { CampaignDetailsSheet } from "@/components/campaign/phone/campaign-details-sheet"
import { leaveCampaignResult } from "@/components/campaign/phone/campaign-result"
import { ConflictSheet } from "@/components/campaign/phone/conflict-sheet"
import {
  activeFilters,
  clearFilter,
  contactFilterTest,
  contactSearchTest,
  filterChipText,
  filterFieldsFor,
  NO_FILTERS,
  searchedDigits,
  settleFilters,
  WITHOUT_A_CALLER,
  type ContactFilterField,
} from "@/components/campaign/phone/contact-filters"
import { ContactList } from "@/components/campaign/phone/contact-list"
import { FilterSheet } from "@/components/campaign/phone/filter-sheet"
import {
  DEFAULT_SHARE,
  forgetOldPicks,
  keepPicks,
  NO_PICKS,
  picksKey,
  readPicks,
  usablePicks,
  type CampaignPicks,
} from "@/components/campaign/phone/kept-picks"
import { readSavedView, savedViewContacts } from "@/components/campaign/phone/saved-view-list"
import { SavedViewSheet } from "@/components/campaign/phone/saved-view-sheet"
import {
  CampaignLine,
  CONTROL_EDGE,
  DOUBLE_TAP_MS,
  FOCUS_RING,
  HIDDEN_WHILE_TYPING,
  LINK_INK,
  POPPINS,
  STEP_FIELD,
  StepButton,
  StepFooter,
  StepHeader,
  StepIconButton,
  StepOutlineButton,
  StepProblem,
  StepScreen,
  StepTextButton,
} from "@/components/campaign/phone/step-ui"
import {
  contactsStep,
  failureText,
  isDoNotCall,
  listCountText,
  resultText,
  sayCallers,
  sayContacts,
  sayCount,
  sayEndDay,
  startedText,
} from "@/components/campaign/phone/step-words"
import { useCampaignStep } from "@/components/campaign/phone/use-campaign-step"
import { useContactRecordContext } from "@/components/contacts/contact-record-provider"
import { DestinationLoading } from "@/components/destination-loading"
import type { SavedGridView } from "@/components/grid/saved-view-types"
import { Input } from "@/components/ui/input"
import { formatCount } from "@/lib/dashboard/format"
import { splitAssignments } from "@/lib/dialer/assignment-split"
import { programDay } from "@/lib/program-day"
import { cn } from "@/lib/utils"

const OFFLINE = "Could not reach the server. Check your connection and try again."

/** Contacts that are with their callers, whether or not the campaign is running yet. */
interface SharedOut {
  shared: number
  callers: number
  moved: number
}

/**
 * Choosing contacts and callers for a campaign, on a phone.
 *
 * One question to a screen: who to call, then who will call. The first step, the
 * campaign's name and end date, is the sheet that `NewCampaignPopover` opens.
 * It writes through the same requests as the desktop grid, and reads the same
 * contacts, saved views included; only the way of choosing is its own.
 *
 * What is ticked is kept on the phone until it has been shared out, so an
 * interrupted campaign carries on where it was left.
 */
export function AssignContactsPhone({
  campaign,
  contacts,
  callers,
  locations,
  views,
  currentUserId,
  yourName,
  onSharedOut,
}: {
  campaign: AssigningCampaignView
  contacts: AssignableContactView[]
  callers: AssignableCallerView[]
  locations: LocationOption[]
  views: SavedGridView[]
  currentUserId: string
  yourName: string
  /** The campaign has changed on the server, so what was read for this page no longer holds. */
  onSharedOut: () => void
}) {
  const router = useRouter()
  const [isLeaving, startLeaving] = useTransition()
  const contactRecord = useContactRecordContext()
  // Asked again each time: a phone can keep this page open overnight.
  const today = programDay()
  const running = campaign.status === "ACTIVE"

  const [name, setName] = useState(campaign.name)
  const [endDay, setEndDay] = useState(campaign.campaignDate)
  const [message, setMessage] = useState(campaign.whatsAppMessage ?? "")
  // A campaign closes itself after its last day, so a draft left that long needs a new one to start.
  const isOver = !running && endDay < today

  const [kept, setPicks] = useState<CampaignPicks>(
    () => readPicks(picksKey(currentUserId, campaign.id)) ?? NO_PICKS,
  )
  const picks = useMemo(
    () =>
      usablePicks(
        kept,
        new Set(contacts.map((contact) => contact.contactId)),
        new Set(callers.map((caller) => caller.userId)),
      ),
    [kept, contacts, callers],
  )
  const [reviewIds, setReviewIds] = useState<string[] | null>(null)

  const [work, setWork] = useState<"checking" | "saving" | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [conflicts, setConflicts] = useState<AssignmentConflictView[]>([])
  const [unstarted, setUnstarted] = useState<SharedOut | null>(null)
  const isAway = isLeaving || work === "saving"
  const isChecking = work === "checking"

  const { step, direction, openStep, backToContacts } = useCampaignStep({
    hasPicks: picks.contactIds.length > 0 || reviewIds !== null || unstarted !== null,
    isLeaving: isAway,
  })

  // The list being looked over holds still: a contact unticked by mistake stays where it was.
  if (step === "selected" && reviewIds === null) {
    setReviewIds(picks.contactIds)
  } else if (step !== "selected" && reviewIds !== null) {
    setReviewIds(null)
  }

  const [viewId, setViewId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState(running ? WITHOUT_A_CALLER : NO_FILTERS)
  const [listOffset, setListOffset] = useState(0)

  const [sheet, setSheet] = useState<"filters" | "views" | "details" | "conflicts" | null>(null)
  const [filterField, setFilterField] = useState<ContactFilterField | null>(null)
  const [typedName, setTypedName] = useState(name)
  const [typedEndDay, setTypedEndDay] = useState(endDay)
  const [typedMessage, setTypedMessage] = useState(message)
  const [detailsProblem, setDetailsProblem] = useState<string | null>(null)
  const [isSavingDetails, setIsSavingDetails] = useState(false)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const shownStep = useRef(step)
  /** Moves on when the step does, so that an answer that took too long is not acted on. */
  const visit = useRef(0)
  const isHere = useRef(true)
  /** When something else last came up under the thumb. */
  const changedAt = useRef(0)

  useEffect(() => forgetOldPicks(), [])

  useEffect(() => {
    isHere.current = true

    return () => {
      isHere.current = false
    }
  }, [])

  useEffect(() => {
    keepPicks(picksKey(currentUserId, campaign.id), picks)
  }, [currentUserId, campaign.id, picks])

  useLayoutEffect(() => {
    changedAt.current = performance.now()
  }, [step])

  useEffect(() => {
    if (shownStep.current !== step) {
      shownStep.current = step
      visit.current += 1
      setProblem(null)
      setSheet(null)
      headingRef.current?.focus({ preventScroll: true })
    }
  }, [step])

  const locationNames = useMemo(() => locationNamesById(locations), [locations])
  const picked = useMemo(() => new Set(picks.contactIds), [picks.contactIds])
  const pickedContacts = useMemo(
    () => contacts.filter((contact) => picked.has(contact.contactId)),
    [contacts, picked],
  )

  const view = views.find((entry) => entry.id === viewId) ?? null
  const inView = useMemo(
    () => (view ? savedViewContacts(contacts, readSavedView(view.config, locationNames)) : contacts),
    [contacts, view, locationNames],
  )

  // Typing stays smooth on a slow phone: the list catches up a moment later.
  const listedSearch = useDeferredValue(search)
  const listedFilters = useDeferredValue(filters)
  const matching = useMemo(() => {
    const isWho = contactSearchTest(listedSearch)
    const matches = contactFilterTest(listedFilters, locationNames)

    return inView.filter((contact) => isWho(contact) && matches(contact))
  }, [inView, listedSearch, listedFilters, locationNames])

  const reviewed = useMemo(() => {
    const ids = new Set(reviewIds)

    return contacts.filter((contact) => ids.has(contact.contactId))
  }, [contacts, reviewIds])

  const isReview = step === "selected"
  const shown = isReview ? reviewed : matching
  // "Select all" passes over people who asked not to be called; each can still be ticked.
  const selectable = shown.filter((contact) => !isDoNotCall(contact))
  const isAllPicked = selectable.length > 0 && selectable.every((contact) => picked.has(contact.contactId))

  const { always, joined } = activeFilters(filters)
  const filtersOn = [...always, ...joined]

  const team = useMemo(
    () => [
      ...callers.filter((caller) => caller.userId === currentUserId),
      ...callers.filter((caller) => caller.userId !== currentUserId),
    ],
    [callers, currentUserId],
  )
  const choices = team.flatMap((caller) => picks.callers.find((choice) => choice.userId === caller.userId) ?? [])
  const countByCaller = new Map(
    splitAssignments(
      picked.size,
      choices.map((choice) => ({ callerId: choice.userId, weight: picks.uneven ? choice.share : 1 })),
    ).map((part) => [part.callerId, part.count]),
  )

  /** Contacts in a draft that were given a caller earlier, on a computer or in a try that stopped halfway. */
  const alreadyShared = running ? 0 : contacts.filter((contact) => contact.assignedCallerName !== null).length

  const toggleContact = (contactId: string) =>
    setPicks((now) => ({
      ...now,
      contactIds: now.contactIds.includes(contactId)
        ? now.contactIds.filter((id) => id !== contactId)
        : [...now.contactIds, contactId],
    }))

  const openContact = (contactId: string, trigger: HTMLElement) =>
    contactRecord?.openContactRecord({
      contactId,
      sequence: shown.map((contact) => contact.contactId),
      trigger,
      // The list was read before the change, and shows the same name and number.
      onSaved: () => router.refresh(),
    })

  const toggleAll = () => {
    const ids = new Set((isAllPicked ? shown : selectable).map((contact) => contact.contactId))

    setPicks((now) => ({
      ...now,
      contactIds: isAllPicked
        ? now.contactIds.filter((id) => !ids.has(id))
        : [...new Set([...now.contactIds, ...ids])],
    }))
  }

  const toggleCaller = (userId: string) => {
    // Whoever has chosen someone is not in the middle of a double tap.
    changedAt.current = 0
    setProblem(null)
    setPicks((now) => ({
      ...now,
      callers: now.callers.some((choice) => choice.userId === userId)
        ? now.callers.filter((choice) => choice.userId !== userId)
        : [...now.callers, { userId, share: DEFAULT_SHARE }],
    }))
  }

  const toggleUneven = () =>
    setPicks((now) => ({
      ...now,
      callers: now.callers.map((choice) => ({ ...choice, share: DEFAULT_SHARE })),
      uneven: !now.uneven,
    }))

  const leave = (result?: string) => {
    if (result) {
      leaveCampaignResult(result)
    }

    // Whoever opened another page while this was saving stays on that one.
    if (isHere.current) {
      startLeaving(() => router.push("/campaigns"))
    }
  }

  const closeFilters = () => {
    setFilters(settleFilters)
    setSheet(null)
  }

  const showEverything = () => {
    setFilters(NO_FILTERS)
    setSearch("")
    setViewId(null)
  }

  const openDetails = () => {
    setTypedName(name)
    setTypedEndDay(endDay)
    setTypedMessage(message)
    setDetailsProblem(null)
    setSheet("details")
  }

  const saveDetails = async () => {
    const nextName = typedName.trim()
    const nextMessage = typedMessage.trim()
    const isRenamed = nextName !== name || typedEndDay !== endDay
    const isReworded = nextMessage !== message

    if (!isRenamed && !isReworded) {
      setSheet(null)
      return
    }

    setDetailsProblem(null)
    setIsSavingDetails(true)

    const result = await updateCampaignRequest(campaign.id, {
      ...(isRenamed ? { name: nextName, description: campaign.description, campaignDate: typedEndDay } : {}),
      ...(isReworded ? { whatsAppMessage: nextMessage } : {}),
    })

    setIsSavingDetails(false)

    if (!result.ok) {
      setDetailsProblem(failureText(result, OFFLINE))
      setSheet("details")
      return
    }

    setName(nextName)
    setEndDay(typedEndDay)
    setMessage(nextMessage)
    setProblem(null)
    setSheet((now) => (now === "details" ? null : now))
    router.refresh()
  }

  /** `sharedOut` is `null` when the contacts were given their callers on an earlier visit. */
  const start = async (sharedOut: SharedOut | null) => {
    setProblem(null)
    setWork("saving")

    const result = await startCampaignRequest(campaign.id)

    if (result.ok || isAlreadyRunning(result)) {
      onSharedOut()
      leave(
        sharedOut
          ? resultText({ ...sharedOut, campaignName: name, started: true })
          : startedText(name, alreadyShared),
      )
    } else {
      setUnstarted(sharedOut)
      setProblem(failureText(result, "The connection was lost before the campaign could start. Try again."))
    }

    setWork(null)
  }

  /** A double tap on one button must not press what comes up in its place, least of all to start the campaign. */
  const isSecondTap = () => performance.now() - changedAt.current < DOUBLE_TAP_MS

  /** Puts the question about contacts that have a caller. `false` when there is nothing to ask. */
  const askAbout = (check: Awaited<ReturnType<typeof precheckAssignmentsRequest>>): boolean => {
    if (!check.ok) {
      setProblem(failureText(check, OFFLINE))
      return true
    }

    if (check.data.conflicts.length === 0) {
      return false
    }

    changedAt.current = performance.now()
    setConflicts(check.data.conflicts)
    setSheet("conflicts")

    return true
  }

  const shareOut = async (mode?: AssignmentWriteModeView) => {
    setSheet(null)
    setProblem(null)
    setWork("saving")

    const result = await writeAssignmentsRequest(campaign.id, {
      // In the order of the list, which is the order they are dealt out in.
      contactIds: pickedContacts.map((contact) => contact.contactId),
      callers: choices.map((choice) => ({ userId: choice.userId, weight: picks.uneven ? choice.share : 1 })),
      ...(mode ? { mode } : {}),
    })

    if (!result.ok) {
      // Someone was given a caller after this page was read. Nothing was saved.
      const isUndecided = !result.unreachable && result.code === CONFLICTS_NEED_A_DECISION

      if (!isUndecided || !askAbout(await precheckAssignmentsRequest(campaign.id, picks.contactIds))) {
        setProblem(
          failureText(
            result,
            "The connection was lost, so these contacts may or may not have been shared out. Try again: anyone who already has a caller will be shown to you first.",
          ),
        )
      }

      setWork(null)
      return
    }

    const sharedOut: SharedOut = {
      shared: result.data.written,
      callers: result.data.split.filter((part) => part.count > 0).length,
      moved: mode === "move" ? conflicts.length : 0,
    }

    onSharedOut()
    setPicks(NO_PICKS)
    // At once as well, in case this page is gone before the change above is drawn.
    keepPicks(picksKey(currentUserId, campaign.id), NO_PICKS)

    if (running) {
      leave(resultText({ ...sharedOut, campaignName: name, started: false }))
      setWork(null)
    } else {
      setUnstarted(sharedOut)
      await start(sharedOut)
    }
  }

  const finish = async () => {
    if (isSecondTap()) {
      return
    }

    if (pickedContacts.some((contact) => contact.assignedCallerName !== null)) {
      const asked = visit.current

      setProblem(null)
      setWork("checking")

      const check = await precheckAssignmentsRequest(campaign.id, picks.contactIds)

      setWork(null)

      if (visit.current !== asked || !isHere.current || askAbout(check)) {
        return
      }
    }

    await shareOut()
  }

  // The Overview's own frame from the tap on, while this screen's choices are
  // still held here: if saving fails, they come back with the reason.
  if (isAway) {
    return (
      <DestinationLoading>
        <CampaignsOverviewSkeleton />
      </DestinationLoading>
    )
  }

  const first = contactsStep(running)
  const title = unstarted
    ? "Start the campaign"
    : step === "callers"
      ? "Who will call"
      : isReview
        ? "Selected contacts"
        : first.title
  const enter =
    direction === "forward"
      ? "motion-safe:slide-in-from-right-4"
      : direction === "back"
        ? "motion-safe:slide-in-from-left-4"
        : undefined
  // Once the contacts are shared out there is no going back to choosing them.
  const goBack = () => {
    if (isSecondTap()) {
      return
    }

    if (step === "contacts" || unstarted) {
      leave()
    } else {
      backToContacts()
    }
  }

  return (
    <StepScreen>
      <StepHeader
        title={title}
        detail={<CampaignLine name={name} endText={sayEndDay(endDay, today)} />}
        step={step === "callers" || unstarted ? first.steps : first.step}
        steps={first.steps}
        headingRef={headingRef}
        back={
          <StepIconButton aria-label="Back" onClick={goBack}>
            <ArrowLeft aria-hidden="true" />
          </StepIconButton>
        }
        edit={
          <StepIconButton
            aria-label="Change name, end date or message"
            disabled={isChecking}
            onClick={openDetails}
            className="text-muted-foreground"
          >
            <Pencil aria-hidden="true" className="size-5" />
          </StepIconButton>
        }
      />

      {unstarted ? (
        <>
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-8 text-center">
            <p className={cn("text-xl leading-7 font-semibold", POPPINS)}>
              {sayCount(unstarted.shared, "contact is with its caller", "contacts are with their callers")}
            </p>
            <p className="text-[15px] leading-[22px] text-muted-foreground">
              The campaign has not started yet, so nobody can call them.
            </p>
          </div>
          <StepFooter className="flex flex-col gap-2.5">
            <StepProblem>{problem}</StepProblem>
            <StepButton onClick={isOver ? openDetails : () => void start(unstarted)}>
              {isOver ? "Choose a new end date" : "Start campaign"}
            </StepButton>
          </StepFooter>
        </>
      ) : step === "callers" ? (
        <>
          <CallerList
            callers={team}
            currentUserId={currentUserId}
            choices={choices}
            countByCaller={countByCaller}
            sharesOpen={picks.uneven && choices.length > 1}
            busy={isChecking}
            className={enter}
            onToggle={toggleCaller}
            onShareChange={(userId, share) =>
              setPicks((now) => ({
                ...now,
                callers: now.callers.map((choice) => (choice.userId === userId ? { ...choice, share } : choice)),
              }))
            }
          />
          <StepFooter className="flex flex-col gap-2.5 pt-2">
            {choices.length > 1 ? (
              <StepTextButton className="self-center px-3" disabled={isChecking} onClick={toggleUneven}>
                {picks.uneven ? "Share evenly" : "Give someone more"}
              </StepTextButton>
            ) : null}
            <StepProblem>{problem}</StepProblem>
            <StepButton
              disabled={choices.length === 0 || isChecking}
              onClick={isOver ? openDetails : () => void finish()}
            >
              {isChecking
                ? "One moment…"
                : choices.length === 0
                  ? "Choose at least one caller"
                  : isOver
                    ? "Choose a new end date"
                    : running
                      ? `Add ${sayContacts(picked.size)}`
                      : "Start campaign"}
            </StepButton>
            <p className="text-center text-[13px] leading-[18px] text-muted-foreground">
              {choices.length === 0
                ? `${sayContacts(picked.size)} ready to share out.`
                : isOver
                  ? "The end date has passed, so nobody could call yet."
                  : `${sayContacts(picked.size)}, ${sayCallers(choices.length)}. They can call right away.`}
            </p>
          </StepFooter>
        </>
      ) : (
        <>
          {isReview ? null : (
            <>
              <div className="flex shrink-0 gap-2 px-4 pb-2.5">
                <div className="relative min-w-0 flex-1">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-muted-foreground"
                  />
                  <Input
                    data-step-search=""
                    aria-label="Search contacts by name or phone"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.currentTarget.blur()
                      }
                    }}
                    placeholder="Name or phone"
                    autoComplete="off"
                    enterKeyHint="search"
                    className={cn(STEP_FIELD, "pl-11", search ? "pr-12" : "pr-3")}
                  />
                  {search ? (
                    <button
                      type="button"
                      aria-label="Clear the search"
                      onClick={() => setSearch("")}
                      className={cn(
                        "absolute top-0.5 right-0.5 flex size-11 items-center justify-center rounded-[10px] text-muted-foreground",
                        FOCUS_RING,
                      )}
                    >
                      <X aria-hidden="true" className="size-[18px]" />
                    </button>
                  ) : null}
                </div>
                <StepOutlineButton
                  aria-haspopup="dialog"
                  onClick={() => {
                    setFilters(settleFilters)
                    setFilterField(null)
                    setSheet("filters")
                  }}
                  className={cn("shrink-0 bg-field px-3.5", CONTROL_EDGE)}
                >
                  <ListFilter aria-hidden="true" className="size-5" />
                  Filters
                  {filtersOn.length > 0 ? (
                    <span className="min-w-[22px] rounded-full bg-primary px-1.5 text-[13px] leading-[22px] text-primary-foreground">
                      {filtersOn.length}
                      <span className="sr-only"> on</span>
                    </span>
                  ) : null}
                </StepOutlineButton>
              </div>

              {filtersOn.length > 0 ? (
                <div
                  className={cn(
                    "flex shrink-0 [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-1.5 [&::-webkit-scrollbar]:hidden",
                    HIDDEN_WHILE_TYPING,
                  )}
                >
                  {filtersOn.map((field) => {
                    const text = filterChipText(filters, field, today)

                    return [
                      filters.match === "any" && joined.indexOf(field) > 0 ? (
                        <span key={`${field.id}-or`} className="shrink-0 self-center text-sm leading-5 font-semibold">
                          or
                        </span>
                      ) : null,
                      <button
                        key={field.id}
                        type="button"
                        aria-label={`Remove filter: ${text}`}
                        onClick={() => setFilters((now) => settleFilters(clearFilter(now, field.id)))}
                        className={cn(
                          "flex h-11 max-w-[270px] shrink-0 items-center gap-2 rounded-full bg-[var(--program-primary)] pr-3 pl-3.5 text-sm font-medium text-white",
                          FOCUS_RING,
                          "focus-visible:ring-white",
                        )}
                      >
                        <span className="truncate">{text}</span>
                        <X aria-hidden="true" className="size-4 shrink-0" />
                      </button>,
                    ]
                  })}
                </div>
              ) : null}
            </>
          )}

          <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-border pr-2 pl-4">
            {isReview ? (
              <p className="text-[15px] leading-[22px] font-semibold">{formatCount(picked.size)} selected</p>
            ) : views.length > 0 ? (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setSheet("views")}
                className={cn("flex h-14 min-w-0 flex-1 flex-col justify-center rounded-md text-left", FOCUS_RING)}
              >
                <span className="flex max-w-full items-center gap-1 text-[15px] leading-[22px] font-semibold">
                  <span className="truncate">{view?.name ?? "All contacts"}</span>
                  <ChevronDown aria-hidden="true" className="size-[18px] shrink-0" />
                </span>
                <span className="max-w-full truncate text-[13px] leading-[18px] text-muted-foreground">
                  {listCountText(shown.length, shown.length - selectable.length)}
                </span>
              </button>
            ) : (
              <p className="min-w-0 truncate text-[15px] leading-[22px] font-semibold">
                {listCountText(shown.length, shown.length - selectable.length)}
              </p>
            )}
            {selectable.length > 0 ? (
              <StepTextButton className="shrink-0" onClick={toggleAll}>
                {isAllPicked ? "Unselect all" : `Select all ${formatCount(selectable.length)}`}
              </StepTextButton>
            ) : null}
          </div>

          {shown.length > 0 ? (
            <ContactList
              key={step}
              className={enter}
              contacts={shown}
              picked={picked}
              onToggle={toggleContact}
              onOpen={openContact}
              filterFields={filtersOn}
              locationNames={locationNames}
              today={today}
              showsPhone={!isReview && searchedDigits(listedSearch) !== null}
              listKey={JSON.stringify([viewId, listedSearch, listedFilters])}
              {...(isReview ? {} : { initialOffset: listOffset, onLeave: setListOffset })}
            />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto px-8 py-14 text-center">
              {contacts.length === 0 ? (
                <p className="text-base leading-6">There are no contacts to call yet.</p>
              ) : filtersOn.length === 0 && view === null ? (
                <>
                  <p className="text-base leading-6">Nobody by that name or number.</p>
                  <StepOutlineButton onClick={showEverything}>Clear the search</StepOutlineButton>
                </>
              ) : (
                <>
                  <p className="text-base leading-6">No contacts match these filters.</p>
                  <StepOutlineButton onClick={showEverything}>Clear filters</StepOutlineButton>
                </>
              )}
            </div>
          )}

          <StepFooter className={cn("flex flex-col gap-2.5", HIDDEN_WHILE_TYPING)}>
            <StepProblem>{problem}</StepProblem>
            <div className="flex items-center gap-3">
              {picked.size > 0 ? (
                <button
                  type="button"
                  onClick={isReview ? goBack : () => openStep("selected")}
                  className={cn(
                    "flex h-14 min-w-28 shrink-0 flex-col items-start justify-center rounded-md pr-2 text-left",
                    FOCUS_RING,
                  )}
                >
                  <span className="text-base leading-[22px] font-semibold">{formatCount(picked.size)} selected</span>
                  <span className={cn("text-sm leading-[18px] font-medium", LINK_INK)}>
                    {isReview ? "Show all" : "Review"}
                  </span>
                </button>
              ) : alreadyShared > 0 ? (
                <p className="w-28 shrink-0 text-[13px] leading-[18px] text-muted-foreground">
                  {sayCount(alreadyShared, "contact has a caller", "contacts have a caller")}
                </p>
              ) : null}

              {picked.size === 0 && alreadyShared > 0 ? (
                <StepButton className="min-w-0 flex-1" onClick={isOver ? openDetails : () => void start(null)}>
                  {isOver ? "Choose a new end date" : "Start campaign"}
                </StepButton>
              ) : (
                <StepButton
                  className="min-w-0 flex-1"
                  disabled={picked.size === 0}
                  onClick={() => {
                    setProblem(null)
                    openStep("callers")
                  }}
                >
                  {picked.size > 0 ? "Choose callers" : "Tick who to call"}
                </StepButton>
              )}
            </div>
          </StepFooter>
        </>
      )}

      <FilterSheet
        open={sheet === "filters"}
        onClose={closeFilters}
        fields={filterFieldsFor(running)}
        field={filterField}
        onFieldChange={setFilterField}
        filters={filters}
        onFiltersChange={setFilters}
        contacts={contacts}
        locationNames={locationNames}
        yourName={yourName}
        today={today}
        shownCount={matching.length}
      />
      <SavedViewSheet
        open={sheet === "views"}
        onClose={() => setSheet(null)}
        views={views}
        viewId={viewId}
        onChoose={(next) => {
          setViewId(next)
          setSheet(null)
        }}
        contacts={contacts}
        locationNames={locationNames}
      />
      <CampaignDetailsSheet
        open={sheet === "details"}
        onClose={() => setSheet(null)}
        title="Campaign details"
        name={typedName}
        onNameChange={setTypedName}
        endDay={typedEndDay}
        onEndDayChange={setTypedEndDay}
        today={today}
        message={typedMessage}
        onMessageChange={setTypedMessage}
        messageHelp={
          running
            ? "Callers get the new wording with their next contact."
            : "Opens in each caller's own WhatsApp, ready to send."
        }
        callerName={yourName}
        submitLabel={isSavingDetails ? "Saving…" : "Save"}
        busy={isSavingDetails}
        problem={detailsProblem}
        onSubmit={() => void saveDetails()}
      />
      <ConflictSheet
        open={sheet === "conflicts"}
        onClose={() => setSheet(null)}
        conflicts={conflicts}
        others={picked.size - conflicts.length}
        onDecide={(mode) => {
          if (!isSecondTap()) {
            void shareOut(mode)
          }
        }}
      />
    </StepScreen>
  )
}
