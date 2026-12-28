import "server-only"

import type { ContactRecordPayload } from "@/components/contacts/contact-record-types"
import { KNOWN_SOURCE_VALUES } from "@/components/manage/manage-contact-fields"
import { createSupabaseAdminClient } from "@/lib/supabase/admin"
import { contactInPatch, locationInPatch } from "@/lib/patch-scope"
import type { StaffContext } from "@/lib/authz"
import type { ManageContactAttachment } from "@/components/manage/manage-types"
import {
  loadManageContactCounts,
  loadManageContactHistory,
  loadManageContactRecordRow,
  loadPreacherOptions,
  loadProgramLocations,
  loadStaffDisplayNames,
  signManageContactPhotoUrl,
} from "@/lib/supabase/manage"
import { createSupabaseServerClient } from "@/lib/supabase/server"

/**
 * The one full-record read model.
 *
 * A record is one contact, its rollups, its history, and the reference data its
 * pickers need. Comments are **not** part of this read: they are the slowest
 * section and are fetched by the record pane after the fields have rendered.
 * It deliberately does **not** call `loadContactsSectionData` or
 * `loadManagePortalData`, and it never reads the full contact set.
 *
 * `loadManageContactRecordRow` is the authorization: it reads the full row
 * through the RLS client, so the contact scope is the boundary rather than a
 * page-built filter. The reads that need nothing from that row start with it
 * instead of after it, but it is awaited first, so a refused contact is still
 * the `403`/`404` and whatever else was read is thrown away.
 *
 * Every wait here is a round trip to the database, and the record is as slow as
 * the number of them in a row. That number is two; `record.test.ts` holds it.
 */
export async function loadContactRecord(params: {
  staff: StaffContext
  contactId: string
}): Promise<ContactRecordPayload> {
  const { staff, contactId } = params

  const alongside = Promise.all([
    loadProgramLocations(staff.programId),
    loadScopedBooksReadOptions(staff),
    loadManageContactHistory({ staff, contactId, withSurveyAnswers: true }),
    loadPreacherOptions(staff),
  ])
  // A refused contact leaves this unawaited, and its own failure must not
  // surface as an unhandled rejection. An accepted one awaits it below.
  alongside.catch(() => undefined)

  const row = await loadManageContactRecordRow({ staff, contactId })

  const owner = staff.patchOwner
  const ownerId = owner?.userId ?? null
  const ownerLocationIds = owner?.locationIds ?? []
  const canComment = contactInPatch(row.assignedPreacherId, ownerId)

  const referencedStaffIds = [row.assignedPreacherId, row.collectedById].filter(
    (userId): userId is string => Boolean(userId),
  )

  const [[locations, scopedBooks, activity, preacherOptions], counts, staffNames, attachments, photoUrl] =
    await Promise.all([
      alongside,
      loadManageContactCounts(row.id),
      loadStaffDisplayNames(staff.programId, referencedStaffIds),
      signAttachmentUrls(row.attachments ?? []),
      // A photo that cannot be signed costs the photo, never the record.
      signManageContactPhotoUrl(row.photoPath).catch(() => null),
    ])

  const contact = { ...row, ...counts, attachments }

  const sourceOptions = [
    ...new Set([...KNOWN_SOURCE_VALUES, ...(contact.source ? [contact.source] : [])]),
  ]

  // The record's own values are always options, even if the scoped distinct read
  // somehow missed one; the union is the picker's contract.
  const booksReadOptions = [...new Set([...scopedBooks, ...contact.booksRead])].sort((left, right) =>
    left.localeCompare(right),
  )

  return {
    contact,
    locations,
    locationOptions: locations.filter((location) => locationInPatch(location.id, ownerLocationIds)),
    preacherOptions,
    staffNames,
    sourceOptions,
    booksReadOptions,
    history: { ...activity, photoUrl },
    // The record frame fetches the comment list after these fields render; a
    // reader who cannot comment never asks for it.
    comments: null,
    capabilities: {
      // Every record the gateway produces is a manage-context record. The
      // out-of-scope session summary is a different, read-only component.
      canEdit: true,
      canComment,
    },
  }
}

const AVAILABILITY_CHUNK_SIZE = 200

/**
 * The books the record's picker offers: every value present in the reader's
 * scoped contacts.
 *
 * One query, not a paged table read: `contact_books_read_options` aggregates
 * the distinct values in Postgres under the caller's contacts RLS, so opening a
 * record costs one round trip rather than one per thousand contacts. The
 * record's own books are necessarily in the set because the record row itself
 * came through the same client.
 */
async function loadScopedBooksReadOptions(staff: StaffContext): Promise<string[]> {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.rpc("contact_books_read_options", {
    p_program_id: staff.programId,
  })

  if (error) {
    throw error
  }

  return ((data ?? []) as string[]).slice().sort((left, right) => left.localeCompare(right))
}

/**
 * The contacts among `contactIds` the caller may read, for deciding whether a
 * surface should render an inline record trigger.
 *
 * This is the **only** availability read. It uses the RLS client, never the
 * service role: the question is exactly "would the record gateway authorize
 * this contact", and answering it through the same client is what keeps the
 * trigger and the gateway from disagreeing. A contact outside the returned set
 * keeps the surface's existing fallback — the session summary, or plain text.
 */
export async function loadContactRecordAvailability(params: {
  staff: StaffContext
  contactIds: readonly string[]
}): Promise<Set<string>> {
  const { staff } = params
  const unique = [...new Set(params.contactIds.filter(Boolean))]

  if (unique.length === 0) {
    return new Set()
  }

  const supabase = await createSupabaseServerClient()
  const available = new Set<string>()

  for (let offset = 0; offset < unique.length; offset += AVAILABILITY_CHUNK_SIZE) {
    const chunk = unique.slice(offset, offset + AVAILABILITY_CHUNK_SIZE)
    const { data, error } = await supabase
      .from("contacts")
      .select("id")
      .eq("program_id", staff.programId)
      .in("id", chunk)

    if (error) {
      throw error
    }

    for (const row of (data ?? []) as Array<{ id: string }>) {
      available.add(row.id)
    }
  }

  return available
}

const ATTACHMENT_BUCKET = "gita-life-payment-screenshots"
const ATTACHMENT_URL_TTL_SECONDS = 60 * 60

/**
 * Mint a short-lived URL for each contact attachment.
 *
 * The bucket is private, so the record's reader cannot build a URL itself. The
 * contact row has already been read through the RLS client by the caller, so
 * signing here cannot widen the record's scope; a signing failure degrades to
 * "Unavailable" on that row rather than failing the whole record.
 */
async function signAttachmentUrls(
  attachments: ManageContactAttachment[],
): Promise<ManageContactAttachment[]> {
  if (attachments.length === 0) {
    return attachments
  }

  const supabaseAdmin = createSupabaseAdminClient()
  const { data, error } = await supabaseAdmin.storage
    .from(ATTACHMENT_BUCKET)
    .createSignedUrls(
      attachments.map((attachment) => attachment.path),
      ATTACHMENT_URL_TTL_SECONDS,
    )

  if (error) {
    console.error("[contacts] unable to sign attachment urls", error)
    return attachments
  }

  const signedByPath = new Map(
    (data ?? []).map((entry) => [entry.path, entry.signedUrl] as const),
  )

  return attachments.map((attachment) => ({
    ...attachment,
    url: signedByPath.get(attachment.path) ?? null,
  }))
}
