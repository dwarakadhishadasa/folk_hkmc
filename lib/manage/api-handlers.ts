import "server-only"

import { isValid, parseISO } from "date-fns"

import { AuthzError, authzErrorResponse, getStaffContext, requireRole, type StaffContext } from "@/lib/authz"
import { MANAGE_CONTACT_WRITE_ROLES } from "@/lib/staff-roles"
import {
  MANAGE_CONTACT_PATCH_KEYS,
  type ManageContactBulkResult,
  type ManageContactPatch,
  type ManageContactPatchKey,
} from "@/components/manage/manage-types"
import {
  MANAGE_PHOTO_CONTENT_TYPES,
  MANAGE_PHOTO_MAX_BYTES,
  createManageContact,
  createManageContactPhotoUrl,
  deleteManageContact,
  updateManageContact,
  uploadManageContactPhoto,
} from "@/lib/supabase/manage"

/**
 * Route-handler factories shared by `apps/folk` and `apps/gita-life`.
 *
 * Both apps resolve the same program through the same server-only data layer,
 * so the validation contract lives here once and each per-app route file stays
 * an import-and-delegate. `never` list: this module never reads env directly —
 * Supabase configuration is resolved by `lib/supabase/env.ts`.
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_TEXT_LENGTH = 2000
const MAX_PHONE_LENGTH = 20
const MAX_NAME_LENGTH = 120
/** `contacts.rounds` is `smallint`; these are the bounds the database enforces. */
const SMALLINT_MIN = -32768
const SMALLINT_MAX = 32767

/**
 * Rows one bulk request may carry.
 *
 * A timeout guard, not a product limit: the batch is processed sequentially so
 * the cap is what bounds the worst-case request duration. The client surfaces
 * the number, so an operator who selects more sees the ceiling rather than a
 * silent truncation.
 */
export const MANAGE_BULK_MAX_ITEMS = 200

const ALLOWED_PATCH_KEYS = new Set<string>(MANAGE_CONTACT_PATCH_KEYS)
const ALLOWED_PHOTO_CONTENT_TYPES = new Set<string>(MANAGE_PHOTO_CONTENT_TYPES)

/** Local 400 so validation short-circuits before any Supabase call. */
class AuthzBadRequest extends Error {
  status = 400

  constructor(message: string) {
    super(message)
    this.name = "AuthzBadRequest"
  }
}

function badRequestResponse(error: unknown): Response | null {
  if (error instanceof AuthzBadRequest) {
    return Response.json({ error: error.message }, { status: error.status })
  }

  return null
}

function normalizeContactId(value: unknown): string | null {
  const candidate = typeof value === "string" ? value.trim().toLowerCase() : ""
  return UUID_PATTERN.test(candidate) ? candidate : null
}

function boundedText(value: unknown, field: string, maxLength: number): string | null {
  if (typeof value !== "string") {
    throw new AuthzBadRequest(`${field} must be a string.`)
  }

  const trimmed = value.trim()
  if (trimmed.length > maxLength) {
    throw new AuthzBadRequest(`${field} must be ${maxLength} characters or fewer.`)
  }

  return trimmed || null
}

function optionalSmallInteger(value: unknown, field: string): number | null {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new AuthzBadRequest(`${field} must be a whole number or null.`)
  }

  if (value < SMALLINT_MIN || value > SMALLINT_MAX) {
    throw new AuthzBadRequest(`${field} must be between ${SMALLINT_MIN} and ${SMALLINT_MAX}.`)
  }

  return value
}

/**
 * `initial_contact` and `date_of_birth` are read as ISO dates, so an
 * unparseable value makes the row disappear from the Contact Generation chart
 * with no error anywhere. Blank is allowed, and anything else must be exactly
 * `YYYY-MM-DD` naming a real calendar day — the same rule the grid date editor
 * enforces (`components/grid/grid-editors.tsx`, `parseISO` + `isValid`) and
 * the same rule the `DATE` cast enforces
 * (`supabase/migrations/20261010000000_contacts_date_columns_to_date.sql`,
 * `pg_input_is_valid(left(col,10),'date')`). Trailing content such as a full
 * ISO timestamp is rejected here with the handler's own 400, so Postgres never
 * sees a value it would reject with an error this handler did not produce.
 */
function optionalIsoDate(value: unknown, field: string): string | null {
  const date = boundedText(value, field, 40)

  if (date === null) {
    return null
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isValid(parseISO(date))) {
    throw new AuthzBadRequest(`${field} must be blank or a real calendar date as YYYY-MM-DD.`)
  }

  return date
}

/**
 * `file.type` is client-supplied, so it only narrows what we accept. The leading
 * bytes have to agree with it before anything is written to the private bucket,
 * otherwise arbitrary content could later be served through a signed URL.
 */
function matchesImageSignature(contentType: string, bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 12) {
    return false
  }

  const view = new Uint8Array(bytes)

  if (contentType === "image/jpeg") {
    return view[0] === 0xff && view[1] === 0xd8 && view[2] === 0xff
  }

  if (contentType === "image/png") {
    return (
      view[0] === 0x89 && view[1] === 0x50 && view[2] === 0x4e && view[3] === 0x47
    )
  }

  if (contentType === "image/webp") {
    return (
      view[0] === 0x52 &&
      view[1] === 0x49 &&
      view[2] === 0x46 &&
      view[3] === 0x46 &&
      view[8] === 0x57 &&
      view[9] === 0x45 &&
      view[10] === 0x42 &&
      view[11] === 0x50
    )
  }

  return false
}

function parseContactPatch(payload: unknown): ManageContactPatch {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AuthzBadRequest("A JSON object body is required.")
  }

  const record = payload as Record<string, unknown>
  const patch: ManageContactPatch = {}

  for (const [key, value] of Object.entries(record)) {
    if (key === "contactId") {
      continue
    }

    if (!ALLOWED_PATCH_KEYS.has(key)) {
      throw new AuthzBadRequest(`Field "${key}" cannot be edited here.`)
    }

    switch (key as ManageContactPatchKey) {
      case "name": {
        const name = boundedText(value, "Name", MAX_NAME_LENGTH)
        if (!name) {
          throw new AuthzBadRequest("Name is required.")
        }
        patch.name = name
        break
      }
      case "phone": {
        const phone = boundedText(value, "Phone", MAX_PHONE_LENGTH)
        if (!phone) {
          throw new AuthzBadRequest("Phone is required.")
        }
        patch.phone = phone
        break
      }
      case "college":
        patch.college = boundedText(value, "College", MAX_TEXT_LENGTH)
        break
      case "company":
        patch.company = boundedText(value, "Company", MAX_TEXT_LENGTH)
        break
      case "rounds":
        patch.rounds = optionalSmallInteger(value, "Rounds")
        break
      // Bounded like `notes` rather than pattern-matched: `source` is free text
      // in the database, and the grid's `select` editor already refuses to
      // commit a value that is not one of the options it was given.
      case "source":
        patch.source = boundedText(value, "Source", MAX_TEXT_LENGTH)
        break
      case "notes":
        patch.notes = boundedText(value, "Notes", MAX_TEXT_LENGTH)
        break
      case "initialContact":
        patch.initialContact = optionalIsoDate(value, "Initial Contact")
        break
      case "dateOfBirth":
        patch.dateOfBirth = optionalIsoDate(value, "Date of Birth")
        break
      case "isFavorite": {
        if (typeof value !== "boolean") {
          throw new AuthzBadRequest("Favorite must be a boolean.")
        }
        patch.isFavorite = value
        break
      }
      case "booksRead": {
        if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
          throw new AuthzBadRequest("Books Read must be an array of strings.")
        }
        const booksRead = value.map((item) => String(item).trim()).filter(Boolean)
        if (booksRead.length > 20) {
          throw new AuthzBadRequest("Books Read must have 20 entries or fewer.")
        }
        patch.booksRead = booksRead
        break
      }
      case "locationIds": {
        if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
          throw new AuthzBadRequest("Location must be an array of location ids.")
        }
        const locationIds = [...new Set(value.map((item) => String(item).trim()).filter(Boolean))]
        // A contact belongs to at most one location — the DB CHECK is the real
        // guarantee, and this is the clean 4xx a client deserves instead of the
        // constraint violation surfacing as an opaque 500. The code is
        // `invalid_patch` so it reads like every other rejected patch.
        if (locationIds.length > 1) {
          throw new AuthzError(400, "invalid_patch", "A contact can have at most one location.")
        }
        patch.locationIds = locationIds
        break
      }
      // Who may be chosen, and by whom, is the write's to check.
      case "assignedPreacherId":
        patch.assignedPreacherId = boundedText(value, "Assigned Preacher", MAX_NAME_LENGTH)
        break
    }
  }

  if (Object.keys(patch).length === 0) {
    throw new AuthzBadRequest("No editable fields were supplied.")
  }

  return patch
}

export async function handleManageContactUpdate(request: Request): Promise<Response> {
  try {
    const staff = await getStaffContext()
    requireRole(staff, MANAGE_CONTACT_WRITE_ROLES)

    let payload: unknown
    try {
      payload = await request.json()
    } catch {
      throw new AuthzBadRequest("A JSON object body is required.")
    }

    const contactId = normalizeContactId((payload as { contactId?: unknown } | null)?.contactId)
    if (!contactId) {
      throw new AuthzBadRequest("contactId must be a UUID.")
    }

    const patch = parseContactPatch(payload)
    const contact = await updateManageContact({ staff, contactId, patch })

    return Response.json({ contact }, { status: 200 })
  } catch (error) {
    return badRequestResponse(error) ?? authzErrorResponse(error)
  }
}

/**
 * `POST /api/manage/contacts` — create one contact.
 *
 * The body is the same shape the single-row `PATCH` takes, and it goes through
 * the same `parseContactPatch`, so the allow-list, the length bounds and the
 * required-field wording are literally the same code the update route runs. A
 * create with a blank required field is therefore refused with
 * `"Name is required."` / `"Phone is required."` — not a second, drifting set
 * of rules, and not a client-side pre-check that would have to be kept in step.
 *
 * The authorization decision is the update route's, verbatim: `getStaffContext()`
 * then `requireRole(staff, MANAGE_CONTACT_WRITE_ROLES)`. Nothing new.
 */
export async function handleManageContactCreate(request: Request): Promise<Response> {
  try {
    const staff = await getStaffContext()
    requireRole(staff, MANAGE_CONTACT_WRITE_ROLES)

    let payload: unknown
    try {
      payload = await request.json()
    } catch {
      throw new AuthzBadRequest("A JSON object body is required.")
    }

    const patch = parseContactPatch(payload)
    const contact = await createManageContact({ staff, patch })

    // `201`, not `200`: a resource was created, and the status is what tells a
    // client it should replace its placeholder id rather than patch it.
    return Response.json({ contact }, { status: 201 })
  } catch (error) {
    return badRequestResponse(error) ?? authzErrorResponse(error)
  }
}

/**
 * `DELETE /api/manage/contacts` — remove one contact.
 *
 * `contactId` arrives in the body rather than the query string so it travels
 * through the same `normalizeContactId` and the same 400 wording the update
 * route uses for a malformed id. `DELETE` with a JSON body is the boring
 * choice here and it is deliberate: a second id channel would be a second
 * validation path.
 *
 * Single-row, so the per-row failure semantics are the response's own status —
 * there is no batch to be partial about. `handleManageContactBulkUpdate` keeps
 * that concern, and CAP-4's per-row reporting is the client's job.
 */
export async function handleManageContactDelete(request: Request): Promise<Response> {
  try {
    const staff = await getStaffContext()
    requireRole(staff, MANAGE_CONTACT_WRITE_ROLES)

    let payload: unknown
    try {
      payload = await request.json()
    } catch {
      throw new AuthzBadRequest("A JSON object body is required.")
    }

    const record =
      payload && typeof payload === "object" && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : null
    const contactId = normalizeContactId(record?.contactId)

    if (!contactId) {
      throw new AuthzBadRequest("contactId must be a UUID.")
    }

    const deleted = await deleteManageContact({ staff, contactId })

    return Response.json({ deleted }, { status: 200 })
  } catch (error) {
    return badRequestResponse(error) ?? authzErrorResponse(error)
  }
}

/** One human-readable line for a per-row failure. Mirrors `authzErrorResponse`. */
function rowFailureMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message
  }

  return "The update could not be saved."
}

/**
 * One batch item, run through exactly the single-row path.
 *
 * `parseContactPatch` is reused per item — on `item.patch`, not on the item, so
 * the envelope key `patch` is never itself read as a field — which means a bad
 * key is rejected with the same 400 wording the single-row route uses and
 * against the same `MANAGE_CONTACT_PATCH_KEYS` allow-list. `updateManageContact`
 * is reused per item so each row keeps its own scope assertion and its own audit
 * event. No set-based write exists anywhere on this path, and there is no second
 * authorization decision: a row outside the caller's scope surfaces as an
 * `AuthzError` that becomes that row's failure, not a batch rejection.
 */
async function applyContactBulkItem(
  staff: StaffContext,
  item: unknown,
): Promise<ManageContactBulkResult> {
  const record =
    item && typeof item === "object" && !Array.isArray(item)
      ? (item as Record<string, unknown>)
      : null
  const requestedId = typeof record?.contactId === "string" ? record.contactId : null

  try {
    const contactId = normalizeContactId(record?.contactId)
    if (!contactId) {
      throw new AuthzBadRequest("contactId must be a UUID.")
    }

    const patch = parseContactPatch(record?.patch)
    const contact = await updateManageContact({ staff, contactId, patch })

    return { contactId, ok: true, contact }
  } catch (error) {
    return { contactId: requestedId, ok: false, error: rowFailureMessage(error) }
  }
}

/**
 * Bulk contact update: `{ items: [{ contactId, patch }] }`.
 *
 * The semantics here are the ones every `/manage` table copies, so they are
 * stated rather than left to be inferred from the loop:
 *
 * - A `400` means the *envelope* was wrong — not an object, `items` absent, not
 *   an array, empty, or over `MANAGE_BULK_MAX_ITEMS`. Nothing was written.
 * - Any per-row failure, an `AuthzError` included, is a `200` with `ok: false`
 *   on that item. Partial success is reported item by item rather than collapsed.
 * - Items run **sequentially**, which keeps audit events in request order, keeps
 *   each row's scope assertion independent, and avoids a burst of concurrent
 *   writes against PostgREST.
 */
export async function handleManageContactBulkUpdate(request: Request): Promise<Response> {
  try {
    const staff = await getStaffContext()
    requireRole(staff, MANAGE_CONTACT_WRITE_ROLES)

    let payload: unknown
    try {
      payload = await request.json()
    } catch {
      throw new AuthzBadRequest("A JSON object body is required.")
    }

    const record = payload && typeof payload === "object" && !Array.isArray(payload) ? payload : null
    if (!record) {
      throw new AuthzBadRequest("A JSON object body is required.")
    }

    const items = (record as { items?: unknown }).items
    if (!Array.isArray(items)) {
      throw new AuthzBadRequest("items must be an array.")
    }

    if (items.length === 0) {
      throw new AuthzBadRequest("items must contain at least one row.")
    }

    if (items.length > MANAGE_BULK_MAX_ITEMS) {
      throw new AuthzBadRequest(`items must contain ${MANAGE_BULK_MAX_ITEMS} rows or fewer.`)
    }

    const results: ManageContactBulkResult[] = []

    for (const item of items) {
      results.push(await applyContactBulkItem(staff, item))
    }

    return Response.json({ results }, { status: 200 })
  } catch (error) {
    return badRequestResponse(error) ?? authzErrorResponse(error)
  }
}

export async function handleManageContactPhotoUpload(request: Request): Promise<Response> {
  try {
    const staff = await getStaffContext()
    requireRole(staff, MANAGE_CONTACT_WRITE_ROLES)

    let form: FormData
    try {
      form = await request.formData()
    } catch {
      throw new AuthzBadRequest("A multipart form body is required.")
    }

    const contactId = normalizeContactId(form.get("contactId"))
    if (!contactId) {
      throw new AuthzBadRequest("contactId must be a UUID.")
    }

    const file = form.get("file")
    if (!(file instanceof File)) {
      throw new AuthzBadRequest("A photo file is required.")
    }

    if (!ALLOWED_PHOTO_CONTENT_TYPES.has(file.type)) {
      throw new AuthzBadRequest("Photos must be JPEG, PNG or WebP images.")
    }

    if (file.size <= 0) {
      throw new AuthzBadRequest("The photo is empty.")
    }

    if (file.size > MANAGE_PHOTO_MAX_BYTES) {
      throw new AuthzBadRequest("Photos must be 5 MB or smaller.")
    }

    const bytes = await file.arrayBuffer()

    if (!matchesImageSignature(file.type, bytes)) {
      throw new AuthzBadRequest("The uploaded file is not a valid JPEG, PNG or WebP image.")
    }

    const photo = await uploadManageContactPhoto({
      staff,
      contactId,
      contentType: file.type,
      bytes,
    })

    return Response.json({ photoPath: photo.photoPath }, { status: 201 })
  } catch (error) {
    return badRequestResponse(error) ?? authzErrorResponse(error)
  }
}

export async function handleManageContactPhotoUrl(request: Request): Promise<Response> {
  try {
    const staff = await getStaffContext()
    requireRole(staff, MANAGE_CONTACT_WRITE_ROLES)

    const contactId = normalizeContactId(new URL(request.url).searchParams.get("contactId"))
    if (!contactId) {
      throw new AuthzBadRequest("contactId must be a UUID.")
    }

    const photo = await createManageContactPhotoUrl({ staff, contactId })
    return Response.json({ url: photo.url }, { status: 200 })
  } catch (error) {
    return badRequestResponse(error) ?? authzErrorResponse(error)
  }
}
