import "server-only"

import { AuthzError, type StaffContext } from "@/lib/authz"
import { completeExpiredCampaigns } from "@/lib/dialer/expiry"
import { campaignPatchVector, requireCampaignAdmin, requireCampaignScopeOwner } from "@/lib/dialer/scope"
import {
  CALLER_NAME_TOKEN,
  CONTACT_NAME_TOKEN,
  WHATSAPP_MESSAGE_MAX_LENGTH,
  unknownMessageName,
} from "@/lib/dialer/whatsapp-message"
import { campaignInPatch } from "@/lib/patch-scope"
import { createSupabaseAdminClient } from "@/lib/supabase/admin"
import { collectPagedRows, type PagingFailures } from "@/lib/supabase/paging"
import type { Database } from "@/lib/supabase/types"

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CAMPAIGN_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const CAMPAIGN_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

const CAMPAIGN_NAME_MAX_LENGTH = 120
const GAP_DURATION_MIN = 5
const GAP_DURATION_MAX = 300
const GAP_DURATION_DEFAULT = 20
const MAX_ATTEMPTS_MIN = 1
const MAX_ATTEMPTS_MAX = 10
const MAX_ATTEMPTS_DEFAULT = 3

const CAMPAIGN_COLUMNS =
  "id,program_id,name,description,campaign_date,campaign_time,status,max_attempts,gap_duration,whatsapp_message,created_by,owner_preacher_id,created_at,updated_at"

export type CampaignRow = Database["public"]["Tables"]["dialer_campaigns"]["Row"]

export type CampaignStatus = "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED"

export type CampaignTransitionAction = "start" | "complete" | "cancel"

export interface CreateCampaignInput {
  name: string
  description?: string | null
  campaignDate: string
  campaignTime?: string | null
  gapDuration?: number
  maxAttempts?: number
  whatsAppMessage?: string | null
}

const CAMPAIGN_TRANSITIONS = {
  start: { from: ["DRAFT"], to: "ACTIVE" },
  complete: { from: ["ACTIVE"], to: "COMPLETED" },
  cancel: { from: ["DRAFT", "ACTIVE"], to: "CANCELLED" },
} as const satisfies Record<
  CampaignTransitionAction,
  { from: readonly CampaignStatus[]; to: CampaignStatus }
>

const TRANSITION_VERBS: Record<CampaignTransitionAction, string> = {
  start: "started",
  complete: "completed",
  cancel: "cancelled",
}

/**
 * A runtime string is not a `CampaignTransitionAction` just because it reached a
 * typed parameter: a JSON body carrying `"constructor"` would index
 * `Object.prototype` and then throw on `.from.length`, turning a bad request
 * into a 500. The own-key test is the boundary.
 */
function isCampaignTransitionAction(value: string): value is CampaignTransitionAction {
  return Object.prototype.hasOwnProperty.call(CAMPAIGN_TRANSITIONS, value)
}

const CAMPAIGN_LIST_PAGING_FAILURES: PagingFailures = {
  read: () => new AuthzError(500, "campaign_read_failed", "Unable to read campaigns."),
  truncated: () => new AuthzError(500, "campaign_list_truncated", "The campaign list read was truncated."),
}

function campaignNotFound(): AuthzError {
  return new AuthzError(404, "campaign_not_found", "Campaign not found in this program.")
}

function assertCampaignIdShape(campaignId: string): void {
  if (!UUID_PATTERN.test(campaignId)) {
    throw campaignNotFound()
  }
}

async function readCampaignRow(staff: StaffContext, campaignId: string): Promise<CampaignRow> {
  const vector = await campaignPatchVector(staff)
  const supabaseAdmin = createSupabaseAdminClient()
  const { data, error } = await supabaseAdmin
    .from("dialer_campaigns")
    .select(CAMPAIGN_COLUMNS)
    .eq("id", campaignId)
    .eq("program_id", staff.programId)
    .maybeSingle()

  if (error) {
    throw new AuthzError(500, "campaign_read_failed", "Unable to read the campaign.")
  }

  if (
    !data ||
    !campaignInPatch(
      { ownerPreacherId: data.owner_preacher_id, createdById: data.created_by },
      vector,
      vector.assignedStaffIds,
    )
  ) {
    throw campaignNotFound()
  }

  return data as CampaignRow
}

function requireCampaignName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : ""

  if (name.length < 1 || name.length > CAMPAIGN_NAME_MAX_LENGTH) {
    throw new AuthzError(400, "invalid_name", "Name must be between 1 and 120 characters.")
  }

  return name
}

function optionalCampaignDescription(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value !== "string") {
    throw new AuthzError(400, "invalid_description", "Description must be text or null.")
  }

  const description = value.trim()
  return description.length > 0 ? description : null
}

function requireCampaignDate(value: unknown): string {
  if (typeof value !== "string" || !CAMPAIGN_DATE_PATTERN.test(value)) {
    throw new AuthzError(400, "invalid_campaign_date", "Campaign date must be a real date in YYYY-MM-DD format.")
  }

  const parsed = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new AuthzError(400, "invalid_campaign_date", "Campaign date must be a real date in YYYY-MM-DD format.")
  }

  return value
}

function optionalCampaignTime(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value !== "string") {
    throw new AuthzError(400, "invalid_campaign_time", "Campaign time must be a 24-hour HH:MM time or null.")
  }

  const campaignTime = value.trim()
  if (campaignTime.length === 0) {
    return null
  }

  if (!CAMPAIGN_TIME_PATTERN.test(campaignTime)) {
    throw new AuthzError(400, "invalid_campaign_time", "Campaign time must be a 24-hour HH:MM time or null.")
  }

  return campaignTime
}

function requireGapDuration(value: unknown): number {
  if (value === undefined) {
    return GAP_DURATION_DEFAULT
  }

  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < GAP_DURATION_MIN ||
    value > GAP_DURATION_MAX
  ) {
    throw new AuthzError(400, "invalid_gap_duration", "Gap duration must be a whole number between 5 and 300 seconds.")
  }

  return value
}

function requireMaxAttempts(value: unknown): number {
  if (value === undefined) {
    return MAX_ATTEMPTS_DEFAULT
  }

  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < MAX_ATTEMPTS_MIN ||
    value > MAX_ATTEMPTS_MAX
  ) {
    throw new AuthzError(400, "invalid_max_attempts", "Max attempts must be a whole number between 1 and 10.")
  }

  return value
}

/**
 * The message callers send from their own WhatsApp, or `null` for none.
 *
 * A name FOLK cannot fill in is refused here as well as in the form: a caller
 * working through a queue would send `{date}` before anyone noticed it.
 */
function optionalWhatsAppMessage(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value !== "string") {
    throw new AuthzError(400, "invalid_whatsapp_message", "The WhatsApp message must be text or null.")
  }

  const message = value.trim()
  if (message.length > WHATSAPP_MESSAGE_MAX_LENGTH) {
    throw new AuthzError(
      400,
      "invalid_whatsapp_message",
      `The WhatsApp message must be at most ${WHATSAPP_MESSAGE_MAX_LENGTH} characters.`,
    )
  }

  const unknown = unknownMessageName(message)
  if (unknown) {
    throw new AuthzError(
      400,
      "invalid_whatsapp_message",
      `${unknown} is not a name the app can fill in. Use ${CONTACT_NAME_TOKEN} or ${CALLER_NAME_TOKEN}.`,
    )
  }

  return message.length > 0 ? message : null
}

/**
 * Campaigns read exactly like sessions. An Admin works the campaigns they
 * started; a Preacher reads the patch's campaigns, their own creations and
 * those created by active staff assigned to them; an Assistant reads the
 * assigned preacher's campaigns plus their own creations.
 */
export async function listCampaigns(staff: StaffContext): Promise<CampaignRow[]> {
  requireCampaignAdmin(staff)
  const vector = await campaignPatchVector(staff)

  const supabaseAdmin = createSupabaseAdminClient()

  // Closes campaigns whose end date has arrived before the list is read, so a
  // project without pg_cron still shows the status the date implies.
  await completeExpiredCampaigns(supabaseAdmin)

  const rows = await collectPagedRows<CampaignRow>(async (from, to) => {
    const response = await supabaseAdmin
      .from("dialer_campaigns")
      .select(CAMPAIGN_COLUMNS)
      .eq("program_id", staff.programId)
      .order("campaign_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to)

    return { data: response.data, error: response.error }
  }, CAMPAIGN_LIST_PAGING_FAILURES)

  return rows.filter((row) =>
    campaignInPatch(
      { ownerPreacherId: row.owner_preacher_id, createdById: row.created_by },
      vector,
      vector.assignedStaffIds,
    ),
  )
}

export async function getCampaign(staff: StaffContext, campaignId: string): Promise<CampaignRow> {
  requireCampaignAdmin(staff)
  assertCampaignIdShape(campaignId)
  return readCampaignRow(staff, campaignId)
}

export async function createCampaign(staff: StaffContext, input: CreateCampaignInput): Promise<CampaignRow> {
  requireCampaignAdmin(staff)
  requireCampaignScopeOwner(staff)

  const name = requireCampaignName(input.name)
  const description = optionalCampaignDescription(input.description)
  const campaignDate = requireCampaignDate(input.campaignDate)
  const campaignTime = optionalCampaignTime(input.campaignTime)
  const gapDuration = requireGapDuration(input.gapDuration)
  const maxAttempts = requireMaxAttempts(input.maxAttempts)
  const whatsAppMessage = optionalWhatsAppMessage(input.whatsAppMessage)
  const ownerPreacherId = staff.role === "Assistant" ? (staff.patchOwner?.userId ?? null) : staff.userId

  const supabaseAdmin = createSupabaseAdminClient()
  const { data, error } = await supabaseAdmin
    .from("dialer_campaigns")
    .insert({
      program_id: staff.programId,
      name,
      description,
      campaign_date: campaignDate,
      campaign_time: campaignTime,
      status: "DRAFT",
      gap_duration: gapDuration,
      max_attempts: maxAttempts,
      whatsapp_message: whatsAppMessage,
      created_by: staff.userId,
      owner_preacher_id: ownerPreacherId,
    })
    .select(CAMPAIGN_COLUMNS)
    .single()

  if (error) {
    throw new AuthzError(500, "campaign_write_failed", "Unable to create the campaign.")
  }

  return data as CampaignRow
}

export interface UpdateCampaignInput {
  name?: unknown
  description?: unknown
  campaignDate?: unknown
  whatsAppMessage?: unknown
}

/**
 * The columns one save writes. The campaign page saves its message apart from
 * the name and end date, so a message on its own is a whole save: asking for the
 * other two would write back whatever name that page was opened with.
 */
function campaignChanges(input: UpdateCampaignInput) {
  const message =
    input.whatsAppMessage === undefined
      ? {}
      : { whatsapp_message: optionalWhatsAppMessage(input.whatsAppMessage) }

  if (
    input.whatsAppMessage !== undefined &&
    input.name === undefined &&
    input.description === undefined &&
    input.campaignDate === undefined
  ) {
    return message
  }

  return {
    name: requireCampaignName(input.name),
    description: optionalCampaignDescription(input.description),
    campaign_date: requireCampaignDate(input.campaignDate),
    ...message,
  }
}

/**
 * The editable half of a campaign: its name, description, end date and message.
 *
 * Status is deliberately not here. A transition is a lifecycle action with its
 * own matrix and its own race guard (`transitionCampaign`); letting a metadata
 * save write `status` as a side effect would give the campaign two ways to
 * become active and only one of them would be checked.
 */
export async function updateCampaign(
  staff: StaffContext,
  campaignId: string,
  input: UpdateCampaignInput,
): Promise<CampaignRow> {
  requireCampaignAdmin(staff)
  assertCampaignIdShape(campaignId)
  await readCampaignRow(staff, campaignId)

  const changes = campaignChanges(input)

  const supabaseAdmin = createSupabaseAdminClient()
  const { data, error } = await supabaseAdmin
    .from("dialer_campaigns")
    .update(changes)
    .eq("id", campaignId)
    .eq("program_id", staff.programId)
    .select(CAMPAIGN_COLUMNS)
    .maybeSingle()

  if (error) {
    throw new AuthzError(500, "campaign_write_failed", "Unable to save the campaign.")
  }

  if (!data) {
    throw campaignNotFound()
  }

  return data as CampaignRow
}

export async function transitionCampaign(
  staff: StaffContext,
  campaignId: string,
  action: CampaignTransitionAction,
): Promise<CampaignRow> {
  requireCampaignAdmin(staff)
  assertCampaignIdShape(campaignId)
  await readCampaignRow(staff, campaignId)

  if (!isCampaignTransitionAction(action)) {
    throw new AuthzError(400, "invalid_campaign_action", "Unknown campaign action.")
  }

  const transition = CAMPAIGN_TRANSITIONS[action]

  const supabaseAdmin = createSupabaseAdminClient()
  const update = supabaseAdmin
    .from("dialer_campaigns")
    .update({ status: transition.to })
    .eq("id", campaignId)
    .eq("program_id", staff.programId)

  // The status predicate is the race guard: a row that moved since the caller
  // read it matches nothing, so a lost race never applies a second transition.
  const { data, error } =
    transition.from.length === 1
      ? await update.eq("status", transition.from[0]).select(CAMPAIGN_COLUMNS).maybeSingle()
      : await update.in("status", [...transition.from]).select(CAMPAIGN_COLUMNS).maybeSingle()

  if (error) {
    throw new AuthzError(500, "campaign_write_failed", "Unable to update the campaign.")
  }

  if (data) {
    return data as CampaignRow
  }

  const current = await readCampaignRow(staff, campaignId)

  throw new AuthzError(
    409,
    "campaign_status_conflict",
    `The campaign is ${current.status} and cannot be ${TRANSITION_VERBS[action]}.`,
  )
}
