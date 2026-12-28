import {
  isContactRecordReady,
  type ContactRecordLoad,
  type ContactRecordPayload,
  type ContactRecordSeed,
  type ContactRecordState,
  type ContactRecordViewState,
} from "@/components/contacts/contact-record-types"
import type { ManageContactCommentList } from "@/components/manage/manage-comment-types"
import { KNOWN_SOURCE_VALUES } from "@/components/manage/manage-contact-fields"
import type {
  ManageContact,
  ManageContactsPayload,
  ManageContactWriteResult,
} from "@/components/manage/manage-types"
import { contactInPatch } from "@/lib/patch-scope"

/**
 * How a record's view state is built, and how the server's answer joins it.
 *
 * A host that already holds the contact's row opens the record on it and lets
 * the gateway's read complete it. The record is then readable, and editable,
 * before that answer lands, so the answer has to be merged rather than simply
 * shown. These functions are the only place the two meet, and they are pure so
 * the rules can be tested without a browser.
 */

/** A record built from one row of the Contacts payload the page already has. */
export function contactRecordSeed(
  payload: ManageContactsPayload,
  contact: ManageContact,
): ContactRecordSeed {
  return {
    contact,
    locations: payload.locations,
    locationOptions: payload.locationOptions ?? payload.locations,
    preacherOptions: payload.preacherOptions ?? [],
    staffNames: payload.staffNames,
    sourceOptions: [
      ...new Set([...KNOWN_SOURCE_VALUES, ...(contact.source ? [contact.source] : [])]),
    ],
    booksReadOptions: payload.booksReadOptions,
    // The gateway's own two rules, applied to the scope the server sent with
    // these rows. Its answer replaces them, and every write is still checked.
    capabilities: {
      canEdit: true,
      canComment: contactInPatch(contact.assignedPreacherId, payload.scope.patchOwnerId),
    },
  }
}

function recordView(
  source: ContactRecordSeed,
  history: ContactRecordViewState["history"],
): ContactRecordViewState {
  return {
    contact: source.contact,
    locations: source.locations,
    locationOptions: source.locationOptions,
    preacherOptions: source.preacherOptions,
    resolvers: {
      locationNameById: new Map(source.locations.map((location) => [location.id, location.name])),
      staffNameById: new Map(Object.entries(source.staffNames)),
    },
    sourceOptions: source.sourceOptions,
    booksReadOptions: source.booksReadOptions,
    history,
    comments: source.capabilities.canComment ? { status: "loading" } : null,
    capabilities: source.capabilities,
  }
}

/** The record as the host's row shows it, while the gateway's read runs. */
export function seededRecordView(seed: ContactRecordSeed): ContactRecordViewState {
  return recordView(seed, { status: "loading" })
}

/**
 * The record as the gateway read it.
 *
 * `written` is a write the server accepted after this read began. The read may
 * have been answered before that write, so the write's values are the newer.
 */
export function loadedRecordView(
  payload: ContactRecordPayload,
  written: ManageContactWriteResult | null,
): ContactRecordViewState {
  return recordView(
    written ? { ...payload, contact: { ...payload.contact, ...written } } : payload,
    { status: "ready", value: payload.history },
  )
}

/**
 * Carries a comment list that landed before the record over to it.
 *
 * The comment read is separate and usually answers first. A list already on
 * screen wins over the parked one, because the operator may have added to it.
 */
export function withLandedComments(
  next: ContactRecordViewState,
  current: ContactRecordState | null,
  parked: ContactRecordLoad<ManageContactCommentList> | null,
): ContactRecordViewState {
  if (!next.capabilities.canComment) {
    return next
  }

  const onScreen =
    current && isContactRecordReady(current) && current.contact.id === next.contact.id
      ? current.comments
      : null

  return { ...next, comments: onScreen ?? parked ?? next.comments }
}

export interface ContactRecordFailure {
  message: string
  /** The server answered, and the answer was no: signed out, out of scope, gone. */
  refused: boolean
}

/**
 * What a failed read leaves on screen.
 *
 * - A record the gateway already delivered stays: this was the re-read after a
 *   rejected write, and that write's message is the one the operator needs.
 * - A refusal takes a seeded record away. The row was in scope when the page
 *   loaded, and it no longer is.
 * - Any other failure keeps the row and says what is missing, so an outage
 *   never reads as "no attendance recorded".
 */
export function failedRecordView(
  current: ContactRecordState | null,
  failure: ContactRecordFailure,
): ContactRecordState | null {
  if (current && isContactRecordReady(current)) {
    if (current.history.status === "ready") {
      return current
    }

    if (!failure.refused) {
      return {
        ...current,
        history: {
          status: "error",
          message:
            "Unable to load attendance and campaign history. Close the record and open it again to retry.",
        },
      }
    }
  }

  return { status: "error", message: failure.message }
}
