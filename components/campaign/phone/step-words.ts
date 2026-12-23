/**
 * What the phone's campaign steps say: counts, contact lines, results and refusals.
 *
 * Kept apart from the screens because the sentences carry the numbers people act
 * on, and a wrong plural or a wrong count is easier to see in a test than on a
 * phone.
 *
 * Pure and React-free.
 */

import {
  assignColumnText,
  COLLECTED_BY_COLUMN_ID,
  contactLocationNames,
  INITIAL_CONTACT_COLUMN_ID,
  NOTES_COLUMN_ID,
  type LocationNames,
} from "@/components/campaign/assign-contacts-columns"
import type { AssignableContactView, AssignmentConflictView } from "@/components/campaign/assign-contacts-types"
import type { CampaignRequestResult } from "@/components/campaign/campaign-requests"
import type { ContactFilterField } from "@/components/campaign/phone/contact-filters"
import { dayOfInstant, sayDay, sayPastDay } from "@/components/campaign/phone/step-dates"
import { formatCount } from "@/lib/dashboard/format"

export function sayCount(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`
}

export const sayContacts = (count: number) => sayCount(count, "contact")
export const sayCallers = (count: number) => sayCount(count, "caller")

/** Someone who asked not to be called again. They can be picked, but only one by one. */
export function isDoNotCall(contact: Pick<AssignableContactView, "recentStatus">): boolean {
  return contact.recentStatus?.group === "NOT_INTERESTED"
}

/**
 * Choosing contacts: its title, and which step it is.
 *
 * A running campaign has its name and end date already, so that step is not counted.
 */
export function contactsStep(running: boolean): { title: string; step: number; steps: number } {
  return running ? { title: "Add contacts", step: 1, steps: 2 } : { title: "Who to call", step: 2, steps: 3 }
}

/** What the Overview offers to do next with a campaign that is not finished. */
export function nextStepText({
  running,
  kept,
  assigned,
}: {
  running: boolean
  /** Contacts chosen on this phone and not shared out yet. */
  kept: number
  /** Contacts that have a caller. */
  assigned: number
}): string {
  if (kept > 0) {
    return `Continue with ${sayContacts(kept)}`
  }

  if (running) {
    return "Add contacts"
  }

  return assigned > 0 ? "Ready to start" : "Choose who to call"
}

/** "ends 15 Jan", or "ended 15 Dec" for a draft that was left too long. */
export function sayEndDay(day: string, today: string): string {
  return `${day < today ? "ended" : "ends"} ${sayDay(day, { year: day.slice(0, 4) < today.slice(0, 4) })}`
}

export function listCountText(shown: number, doNotCall: number): string {
  return doNotCall > 0 ? `${sayContacts(shown)} · ${formatCount(doNotCall)} do not call` : sayContacts(shown)
}

/** Where the contact is, what they last said, and whether they missed a call since. */
export function contactLine(contact: AssignableContactView, locationNames: LocationNames, today: string): string {
  const status = contact.recentStatus
  const parts = [contactLocationNames(contact, locationNames).join(", ")]

  if (status) {
    const day = dayOfInstant(status.calledAt)
    const missedDay = status.missedAt ? dayOfInstant(status.missedAt) : null

    parts.push(
      [isDoNotCall(contact) ? "Do not call again" : status.label, ...(day ? [sayPastDay(day, today)] : [])].join(", "),
      missedDay ? `Didn’t pick up ${sayPastDay(missedDay, today)}` : "",
    )
  } else {
    parts.push("No calls yet")
  }

  return parts.filter(Boolean).join(" · ")
}

/**
 * What the contact holds in the fields being filtered on, so a match explains
 * itself. Location, status and caller are on the row already, and notes have a
 * line of their own.
 */
export function contactFilterLine(
  contact: AssignableContactView,
  fields: readonly ContactFilterField[],
  locationNames: LocationNames,
  today: string,
): string {
  return fields
    .flatMap((field) => {
      if (field.id === INITIAL_CONTACT_COLUMN_ID) {
        return contact.initialContact
          ? [`Initial contact ${sayPastDay(contact.initialContact, today)}`]
          : ["No initial contact date"]
      }

      if (field.id === COLLECTED_BY_COLUMN_ID) {
        return contact.collectedByName ? [`Collected by ${contact.collectedByName}`] : ["Collector not recorded"]
      }

      return field.extra ? [assignColumnText(contact, field.id, locationNames) || `${field.title} not recorded`] : []
    })
    .join(" · ")
}

/** A note on one line, or `null` when there is none. */
export function contactNote(contact: Pick<AssignableContactView, "notes">): string | null {
  return contact.notes?.replace(/\s+/g, " ").trim() || null
}

export function hasNotesFilter(fields: readonly ContactFilterField[]): boolean {
  return fields.some((field) => field.id === NOTES_COLUMN_ID)
}

/** "3 already have a caller". */
export function conflictTitle(count: number): string {
  return sayCount(count, "already has a caller", "already have a caller")
}

const NAMES_SHOWN = 6

/** Who already has whom: one line for each current caller, the first few names on it. */
export function conflictGroups(
  conflicts: readonly AssignmentConflictView[],
): { callerId: string; callerName: string; names: string }[] {
  const groups = new Map<string, { callerId: string; callerName: string; names: string[] }>()

  for (const conflict of conflicts) {
    const group = groups.get(conflict.callerId) ?? {
      callerId: conflict.callerId,
      callerName: conflict.callerName,
      names: [],
    }

    group.names.push(conflict.contactName)
    groups.set(conflict.callerId, group)
  }

  return [...groups.values()].map(({ names, ...group }) => ({
    ...group,
    names:
      names.length > NAMES_SHOWN
        ? `${names.slice(0, NAMES_SHOWN).join(", ")} and ${formatCount(names.length - NAMES_SHOWN)} more`
        : names.join(", "),
  }))
}

/** What the Overview says once the contacts are with their callers. */
export function resultText({
  campaignName,
  started,
  shared,
  callers,
  moved,
}: {
  campaignName: string
  /** Whether this started the campaign rather than added to a running one. */
  started: boolean
  shared: number
  /** The callers who were given someone; with few contacts that can be fewer than were chosen. */
  callers: number
  /** How many of the shared contacts were taken over from another caller. */
  moved: number
}): string {
  const result = `${sayContacts(shared)} shared with ${sayCallers(callers)}${moved > 0 ? `, including ${formatCount(moved)} moved` : ""}.`

  if (started) {
    return `${campaignName} has started. ${result}`
  }

  return moved > 0 ? result : `${sayContacts(shared)} added to ${campaignName}.`
}

/** The same for a draft whose contacts were shared out earlier and that only had to be started. */
export function startedText(campaignName: string, contacts: number): string {
  return `${campaignName} has started. ${sayCount(contacts, "contact is with its caller", "contacts are with their callers")}.`
}

/**
 * Why a request did not go through, in the server's own sentence.
 *
 * `unreachable` is worded by the caller of this, because only it knows whether
 * something may have been saved before the connection was lost.
 */
export function failureText(
  result: Exclude<CampaignRequestResult<unknown>, { ok: true }>,
  unreachable: string,
): string {
  if (result.unreachable) {
    return unreachable
  }

  if (result.status === 401) {
    return "You have been signed out. Sign in again to carry on."
  }

  return result.error ?? "The server could not do this. Try again in a moment."
}
