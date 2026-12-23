/**
 * Everyone called in one campaign, one row each, for Reports.
 *
 * No `server-only` import: the card and the file it exports share the row.
 */

/** One call of the campaign, with who was called and who called. */
export interface CampaignCall {
  contactId: string
  contactName: string
  callerName: string
  dispositionStatus: string
  statusGroup: string
  notes: string | null
  calledAt: string
}

export interface CalledPerson {
  contactId: string
  name: string
  /** What they last said, or their latest missed call when nobody has picked up yet. */
  dispositionStatus: string
  statusGroup: string
  /** Their latest call, when they had answered before it but did not pick up that time. */
  missedAt: string | null
  /** The latest note a caller typed, from whichever call that was. */
  notes: string | null
  /** Who made the latest call. */
  callerName: string
  calls: number
  lastCalledAt: string
}

/**
 * The campaign's calls, read newest first, as one row for each person.
 *
 * The status follows Assign contacts' Recent status: a call nobody picked up
 * never replaces what the person said before it.
 */
export function calledPeople(calls: readonly CampaignCall[]): CalledPerson[] {
  const people = new Map<string, CalledPerson>()

  for (const call of calls) {
    const person = people.get(call.contactId)

    if (!person) {
      people.set(call.contactId, {
        contactId: call.contactId,
        name: call.contactName,
        dispositionStatus: call.dispositionStatus,
        statusGroup: call.statusGroup,
        missedAt: null,
        notes: call.notes,
        callerName: call.callerName,
        calls: 1,
        lastCalledAt: call.calledAt,
      })
      continue
    }

    person.calls += 1
    person.notes ??= call.notes

    if (person.statusGroup === "NOT_REACHABLE" && call.statusGroup !== "NOT_REACHABLE") {
      person.dispositionStatus = call.dispositionStatus
      person.statusGroup = call.statusGroup
      person.missedAt = person.lastCalledAt
    }
  }

  return [...people.values()]
}
