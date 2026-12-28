/**
 * Client-safe payload and chart-series types for the `/manage` portal.
 *
 * This module intentionally imports nothing: the guardrail's
 * `serverOnlySpecifierPrefixes` cover `@/lib/supabase/manage`,
 * `@/lib/supabase/admin`, `@/lib/supabase/server` and `@/lib/authz`, and a
 * `"use client"` file in `components/manage/` may not reach any of them at
 * runtime. Keeping the shapes here is what lets `lib/supabase/manage.ts` stay
 * the single owner of the `any`-adjacent Supabase surface while the portal
 * components stay plain typed props.
 */

export type ManageView = "dashboard" | "sessions" | "attendance" | "favorites"

export const MANAGE_VIEWS: readonly ManageView[] = [
  "dashboard",
  "sessions",
  "attendance",
  "favorites",
] as const

export type ManageMode = "admin" | "preacher"

export interface ManageScope {
  mode: ManageMode
  /**
   * A view descriptor, not the actor's identity. An Assistant's `/manage`
   * payload is always `mode:"preacher"`, `role:"Preacher"`, even when the
   * assigned Preacher is an Admin.
   */
  role: "Admin" | "Preacher"
  /** `public.users.id` of the signed-in staff member. */
  actorUserId: string
  actorName: string
  /** The patch owner; `null` for an Assistant with no eligible assignment. */
  patchOwnerId: string | null
  patchOwnerName: string | null
  hasPatchScope: boolean
  programId: string
  /** Location ids the patch owner may filter by. */
  locationIds: string[]
}

export interface ManageLocation {
  id: string
  name: string
  status: string | null
}

/** Somebody a contact can be given to. */
export interface ManagePreacherOption {
  id: string
  name: string
  role: "Admin" | "Preacher"
}

export interface ManageContactAttachment {
  kind: string
  path: string
  contentType?: string
  size?: number
  uploadedAt?: string
  metadata?: Record<string, string>
  /** Signed URL minted by the record gateway; null when it could not be created. */
  url?: string | null
}

export interface ManageContact {
  id: string
  name: string
  phone: string
  age: number | null
  college: string | null
  company: string | null
  designation: string | null
  year: string | null
  address: string | null
  rounds: number | null
  /**
   * Where the contact came from. A pre-existing `contacts` column, plumbed
   * through the manage stack so the grid's `select` editor has a real field to
   * write. One key of write-surface growth on an existing column, not a schema
   * change.
   */
  source: string | null
  booksRead: string[]
  notes: string | null
  initialContact: string | null
  lastContactedOn: string | null
  dateOfBirth: string | null
  photoPath: string | null
  isFavorite: boolean
  locationIds: string[]
  assignedPreacherId: string | null
  collectedById: string | null
  /**
   * Rollups resolved from `contact_attendance_counts` keyed to the already
   * RLS-scoped contact ids. A contact with no rollup row reports `0` for both.
   */
  totalAttendanceCount: number
  past60DayAttendanceCount: number
  /**
   * How many comments the record has, replies included. Drives the grid's
   * gutter badge; a record with none carries `0` and shows the plain expand
   * arrow instead.
   */
  commentCount: number
  /**
   * Files attached to the contact. Only the record gateway resolves their
   * signed URLs; list payloads may omit the field entirely.
   */
  attachments?: ManageContactAttachment[]
}

/**
 * One attendance row for a contact, as the record view lists it.
 *
 * The session's own name, date and location are resolved at read time: the
 * `attendance` row stores only ids, and a record view that printed them would
 * be a list of UUIDs.
 */
export interface ManageContactAttendanceEntry {
  id: string
  sessionId: string
  sessionName: string | null
  sessionDate: string | null
  locationName: string | null
  recordedAt: string | null
}

/** One of the campaign's own survey questions and what the person answered, as text to show. */
export interface ManageContactSurveyAnswer {
  questionId: string
  question: string
  answer: string
}

/** Something that happened in a campaign: a call, or its WhatsApp message being marked as sent. */
export type ManageContactCampaignEvent =
  | {
      kind: "call"
      id: string
      at: string
      dispositionStatus: string
      statusGroup: string
      /** What the caller typed after the call. */
      notes: string | null
      /** Always empty in a caller's own copy of the record, where they are not read. */
      answers: ManageContactSurveyAnswer[]
    }
  | { kind: "message"; id: string; at: string }

/**
 * One campaign this contact was assigned to, as the record view lists it.
 *
 * `assignmentStatus` is the contact's own state in the campaign
 * (`PENDING` / `COMPLETED` / `SKIPPED`); `campaignStatus` is the campaign's
 * lifecycle (`DRAFT` / `ACTIVE` / `COMPLETED` / `CANCELLED`). Both are carried
 * because a card that showed only one could not say whether the campaign is
 * still running or whether this contact has been called.
 */
export interface ManageContactCampaignEntry {
  id: string
  campaignId: string
  campaignName: string
  campaignStatus: string
  assignmentStatus: string
  startDate: string | null
  callerName: string | null
  /** Newest first. */
  events: ManageContactCampaignEvent[]
}

/** The record view's two activity lists, plus the contact's photo URL. */
export interface ManageContactHistory {
  attendance: ManageContactAttendanceEntry[]
  campaigns: ManageContactCampaignEntry[]
  photoUrl: string | null
}

export interface ManageAttendee {
  contactId: string
  name: string
  phone: string
}export interface ManageSession {
  id: string
  name: string
  sessionDate: string | null
  locationId: string | null
  locationName: string | null
  preacherId: string | null
  preacherName: string | null
  createdById: string | null
  attendees: ManageAttendee[]
}

export interface ManageAttendanceRecord {
  id: string
  contactId: string
  sessionId: string
  sessionName: string | null
  sessionDate: string | null
  locationId: string | null
  recordedAt: string | null
}

export interface ManageQuarterPoint {
  quarter: string
  contacts: number
}

export interface ManageStatusQuoPoint {
  bucket: string
  sessions: number
}

/** One bar (a preacher) in the two stacked preacher x location charts. */
export interface ManageStackedBarPoint {
  key: string
  label: string
  values: Record<string, number>
  total: number
}

export interface ManageStackedBarSeries {
  /** Location names, in display order — one stacked segment each. */
  seriesKeys: string[]
  points: ManageStackedBarPoint[]
}

/** Pre-computed per calendar month so the dashboard filters without a round-trip. */
export interface ManageMonthlySeries {
  years: number[]
  months: number[]
  /** Keyed by `YYYY-MM`; an unfiltered view reads the `"all"` entry. */
  byPeriod: Record<string, ManageStackedBarSeries>
}

export interface ManageDashboardCharts {
  contactsPerQuarter: ManageQuarterPoint[]
  statusQuo: ManageStatusQuoPoint[]
  sessionsByPreacherLocation: ManageMonthlySeries
  attendanceByPreacherLocation: ManageMonthlySeries
}

export interface ManagePortalPayload extends ManageContactsPayload {
  generatedAt: string
  sessions: ManageSession[]
  attendance: ManageAttendanceRecord[]
  charts: ManageDashboardCharts
}

/**
 * The slice of the portal payload the contacts grid needs.
 *
 * `ManagePortalPayload` extends it, and the Contacts section builds it directly:
 * the section reads contacts and their reference lists, not sessions,
 * attendance or the dashboard charts. Narrowing the grid's prop to this slice is
 * what keeps the section from constructing empty arrays for four fields it never
 * reads.
 */
export interface ManageContactsPayload {
  scope: ManageScope
  locations: ManageLocation[]
  /**
   * The locations the grid's linked picker offers, when that is narrower than
   * the set used to resolve names.
   *
   * The Contacts section resolves every program location (so a contact outside
   * the reader's manage scope is still named, and a metric link can find it)
   * while keeping the picker on the reader's own locations — the behaviour
   * `/manage?mode=preacher` had. Absent means the picker uses `locations`.
   */
  locationOptions?: ManageLocation[]
  /** Who the reader can give a contact to. Empty for everybody but an Admin. */
  preacherOptions?: ManagePreacherOption[]
  /** `public.users.id` -> display name, resolved server-side (picker-list exception). */
  staffNames: Record<string, string>
  contacts: ManageContact[]
  booksReadOptions: string[]
}

/** Fields the contact PATCH route accepts. Keys are camelCase API names. */
export const MANAGE_CONTACT_PATCH_KEYS = [
  "name",
  "phone",
  "college",
  "company",
  "rounds",
  "source",
  "booksRead",
  "notes",
  "initialContact",
  "dateOfBirth",
  "isFavorite",
  "locationIds",
  "assignedPreacherId",
] as const

export type ManageContactPatchKey = (typeof MANAGE_CONTACT_PATCH_KEYS)[number]

export type ManageContactPatch = Partial<Record<ManageContactPatchKey, unknown>>

/**
 * The editable columns as returned by a successful `PATCH /api/manage/contacts`.
 * Attendance rollups are intentionally absent so a client can merge the result
 * into its existing row without clobbering the counts it already resolved.
 */
export interface ManageContactWriteResult {
  id: string
  name: string
  phone: string
  college: string | null
  company: string | null
  rounds: number | null
  source: string | null
  booksRead: string[]
  notes: string | null
  initialContact: string | null
  dateOfBirth: string | null
  isFavorite: boolean
  locationIds: string[]
  /**
   * The staff member the contact belongs to (`assigned_preacher_id`): set by the
   * create, and changed only by an Admin. Every write returns it, so a list of
   * the reader's own contacts can let go of a row that no longer is one.
   */
  assignedPreacherId: string | null
  /**
   * The staff member the create defaulted the row to (`collected_by_id`). Not
   * patchable — it is returned so a promoted draft row can render
   * `Collected By` without a reload, the same reason `locationIds` is here
   * rather than only on the read payload.
   */
  collectedById: string | null
}

/**
 * One item of a bulk request. A per-item patch rather than one shared patch, so
 * a future bulk action whose rows need different values does not need a second
 * endpoint.
 *
 * The `patch` keys are validated per item against `MANAGE_CONTACT_PATCH_KEYS`,
 * so a client cannot widen what the single-row route accepts.
 */
export interface ManageContactBulkItem {
  contactId: string
  patch: ManageContactPatch
}

/**
 * One row's outcome. `ok: false` carries the reason that row failed and is a
 * `200` outcome, not a rejection of the batch.
 *
 * `contactId` echoes the id as supplied — a malformed one is preserved so the
 * response can be matched back to what was requested, and is `null` when the item
 * carried no usable id at all.
 */
export interface ManageContactBulkResult {
  contactId: string | null
  ok: boolean
  contact?: ManageContactWriteResult
  error?: string
}

export function isManageView(value: unknown): value is ManageView {
  return typeof value === "string" && (MANAGE_VIEWS as readonly string[]).includes(value)
}

export function resolveManageMode(value: unknown): ManageMode {
  return value === "preacher" ? "preacher" : "admin"
}