import "server-only"

import { AuthzError, type StaffContext } from "@/lib/authz"
import {
  NOT_CALLED,
  callAgainStop,
  queueStatus,
  standingAfter,
  type CallOutcome,
  type CallStanding,
} from "@/lib/dialer/call-again"
import type { CampaignStatus } from "@/lib/dialer/campaigns"
import { completeExpiredCampaigns } from "@/lib/dialer/expiry"
import {
  isDispositionStatus,
  isReachedGroup,
} from "@/lib/dialer/disposition"
import {
  CallerAssignmentNotFoundError,
  assertCallerAssignmentInScope,
  requireDialerCaller,
  type DialerCaller,
} from "@/lib/dialer/scope"
import { createSupabaseAdminClient } from "@/lib/supabase/admin"
import { collectPagedRows, type PagingFailures } from "@/lib/supabase/paging"
import type { Database } from "@/lib/supabase/types"
import type { SurveyQuestionType } from "@/lib/dialer/surveys"

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const READ_CHUNK_SIZE = 200
const HISTORY_LIMIT = 3
const NOTES_MAX_LENGTH = 4000
const RESPONSE_LIMIT = 100
const CALL_AGAIN_LIMIT = 2000

const ASSIGNMENT_COLUMNS =
  "id,program_id,campaign_id,contact_id,caller_id,status,sort_order,assigned_at,whatsapp_sent_at"
const CAMPAIGN_COLUMNS =
  "id,name,campaign_date,campaign_time,status,gap_duration,max_attempts,whatsapp_message"
const CONTACT_COLUMNS = "id,name,phone"
const PROFILE_COLUMNS = "contact_id,centre,level,gender,language"
const CALL_LOG_COLUMNS =
  "id,assignment_id,caller_id,dial_phone,attempt,disposition_status,status_group,follow_up_notes,called_at"
const QUESTION_COLUMNS =
  "id,campaign_id,question_title,question_type,sort_order,is_required,retired_at"
const OPTION_COLUMNS = "id,question_id,label,value,sort_order"
const RESPONSE_COLUMNS = "id,call_log_id,question_id,answer,answer_values"

type AssignmentRow = Pick<
  Database["public"]["Tables"]["dialer_assignments"]["Row"],
  | "id"
  | "program_id"
  | "campaign_id"
  | "contact_id"
  | "caller_id"
  | "status"
  | "sort_order"
  | "assigned_at"
  | "whatsapp_sent_at"
>

type CampaignRow = Pick<
  Database["public"]["Tables"]["dialer_campaigns"]["Row"],
  | "id"
  | "name"
  | "campaign_date"
  | "campaign_time"
  | "status"
  | "gap_duration"
  | "max_attempts"
  | "whatsapp_message"
>

type ContactRow = Pick<Database["public"]["Tables"]["contacts"]["Row"], "id" | "name" | "phone">

type ProfileRow = Pick<
  Database["public"]["Tables"]["dialer_contact_profiles"]["Row"],
  "contact_id" | "centre" | "level" | "gender" | "language"
>

type CallLogRow = Pick<
  Database["public"]["Tables"]["dialer_call_logs"]["Row"],
  | "id"
  | "assignment_id"
  | "caller_id"
  | "dial_phone"
  | "attempt"
  | "disposition_status"
  | "status_group"
  | "follow_up_notes"
  | "called_at"
>

type QuestionRow = Pick<
  Database["public"]["Tables"]["dialer_survey_questions"]["Row"],
  | "id"
  | "campaign_id"
  | "question_title"
  | "question_type"
  | "sort_order"
  | "is_required"
  | "retired_at"
>

type OptionRow = Pick<
  Database["public"]["Tables"]["dialer_survey_options"]["Row"],
  "id" | "question_id" | "label" | "value" | "sort_order"
>

type ResponseRow = Pick<
  Database["public"]["Tables"]["dialer_survey_responses"]["Row"],
  "id" | "call_log_id" | "question_id" | "answer" | "answer_values"
>

/**
 * One prior call on the current contact, or an earlier campaign's WhatsApp message
 * marked as sent to them, across every campaign in the program.
 */
export type CallerContactHistoryEntry =
  | {
      kind: "call"
      callLogId: string
      calledAt: string
      dispositionStatus: string
      statusGroup: string
      followUpNotes: string | null
      attempt: number
    }
  | { kind: "message"; assignmentId: string; sentAt: string }

/** One option of a campaign survey question, as the disposition screen needs it. */
export interface CallerSurveyOption {
  label: string
  value: string
}

/** One live campaign survey question; retired questions never reach a caller. */
export interface CallerSurveyQuestion {
  id: string
  questionTitle: string
  questionType: SurveyQuestionType
  isRequired: boolean
  sortOrder: number
  options: CallerSurveyOption[]
}

/** The optional calling profile fields; all null when the contact has no row. */
export interface CallerContactProfile {
  centre: string | null
  level: string | null
  gender: string | null
  language: string | null
}

/** One card in the caller's own queue. */
export interface CallerQueueEntry {
  assignmentId: string
  campaignId: string
  campaignName: string
  campaignDate: string
  campaignStatus: CampaignStatus
  campaignGapDuration: number
  contactId: string
  contactName: string
  phone: string
  sortOrder: number
  attempt: number
  maxAttempts: number
  history: CallerContactHistoryEntry[]
  profile: CallerContactProfile
  campaignProgress: { called: number; total: number }
  /** What they answered to this campaign's questions last time, to start the form with. */
  previousAnswers: { answeredAt: string; responses: DispositionResponseInput[] } | null
}

/**
 * One row of the caller's session list.
 *
 * The session list is the stable set of assignments the caller holds on the
 * active campaigns: a completed or skipped contact stays on it so the queue
 * reads as a call list rather than a shrinking to-do list. `actionable` marks
 * the rows that are still in `entries` and can be jumped to.
 */
export interface CallerQueueRosterItem extends CallStanding {
  assignmentId: string
  campaignId: string
  campaignName: string
  campaignDate: string
  contactId: string
  contactName: string
  sortOrder: number
  status: "PENDING" | "COMPLETED" | "SKIPPED"
  /** When this campaign's WhatsApp message was marked as sent to them, in this round of calls. */
  messageSentAt: string | null
  /** The number has been changed since it was marked as wrong. */
  isNumberCorrected: boolean
  /** Their latest answer in any campaign is "do not call again"; the name is null for this campaign. */
  refusedIn: { campaignName: string | null } | null
  actionable: boolean
}

/** Drawn by tabs opened before the queue had status buttons; they still refresh from this payload. */
export interface CallerQueueCounts {
  called: number
  reached: number
  noAnswer: number
  pending: number
}

export interface CallerQueueCampaign {
  id: string
  name: string
  campaignDate: string
  gapDuration: number
  maxAttempts: number
  /** As it was written, with its names still to fill in; null when there is none. */
  whatsAppMessage: string | null
  total: number
  called: number
}

/** The whole caller queue payload: entries, tiles, campaign progress and the surveys they lead to. */
export interface CallerQueuePayload {
  caller: { id: string; displayName: string }
  entries: CallerQueueEntry[]
  roster: CallerQueueRosterItem[]
  counts: CallerQueueCounts
  campaigns: CallerQueueCampaign[]
  surveysByCampaign: Record<string, CallerSurveyQuestion[]>
}

/** One assignment plus the survey the disposition screen renders. */
export interface CallerAssignmentCard {
  assignment: CallerQueueEntry
  survey: CallerSurveyQuestion[]
}

export interface CallAgainResult {
  /** The people whose place in the queue changed; fewer than asked for when some could not be. */
  assignmentIds: string[]
  queue: CallerQueuePayload
}

/** One validated survey answer, shaped exactly as `record_call_disposition` expects it. */
export interface DispositionResponseInput {
  questionId: string
  answer: string | null
  answerValues: string[] | null
}

export interface RecordDispositionInput {
  assignmentId: string
  attempt: number
  dispositionStatus: string
  followUpNotes?: string | null
  responses?: DispositionResponseInput[]
}

/** The stored row the RPC returns; the client uses it for the receipt, never for a re-count. */
export interface DispositionReceipt {
  callLogId: string
  assignmentId: string
  attempt: number
  calledAt: string
  dispositionStatus: string
  statusGroup: string
  followUpNotes: string | null
  replay: boolean
}

const ASSIGNMENT_READ_FAILURES: PagingFailures = {
  read: () => new AuthzError(500, "caller_queue_read_failed", "Unable to read the caller queue."),
  truncated: () => new AuthzError(500, "caller_queue_truncated", "The caller queue read was truncated."),
}

const CAMPAIGN_READ_FAILURES: PagingFailures = {
  read: () => new AuthzError(500, "caller_queue_read_failed", "Unable to read the caller campaign."),
  truncated: () => new AuthzError(500, "caller_queue_truncated", "The caller campaign read was truncated."),
}

const CONTACT_READ_FAILURES: PagingFailures = {
  read: () => new AuthzError(500, "caller_queue_read_failed", "Unable to read the caller contacts."),
  truncated: () => new AuthzError(500, "caller_queue_truncated", "The caller contact read was truncated."),
}

const PROFILE_READ_FAILURES: PagingFailures = {
  read: () => new AuthzError(500, "caller_queue_read_failed", "Unable to read the contact profiles."),
  truncated: () => new AuthzError(500, "caller_queue_truncated", "The contact profile read was truncated."),
}

const LOG_READ_FAILURES: PagingFailures = {
  read: () => new AuthzError(500, "caller_history_read_failed", "Unable to read the contact history."),
  truncated: () => new AuthzError(500, "caller_history_truncated", "The contact history read was truncated."),
}

const SURVEY_READ_FAILURES: PagingFailures = {
  read: () => new AuthzError(500, "caller_survey_read_failed", "Unable to read the campaign survey."),
  truncated: () => new AuthzError(500, "caller_survey_truncated", "The campaign survey read was truncated."),
}

function assertCampaignIdShape(campaignId: string): void {
  if (!UUID_PATTERN.test(campaignId)) {
    throw new CallerAssignmentNotFoundError()
  }
}

function assertAssignmentIdShape(assignmentId: string): void {
  if (!UUID_PATTERN.test(assignmentId)) {
    throw new CallerAssignmentNotFoundError()
  }
}

function chunksOf<T>(values: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let offset = 0; offset < values.length; offset += size) {
    chunks.push(values.slice(offset, offset + size))
  }
  return chunks
}

async function readCampaigns(
  programId: StaffContext["programId"],
  campaignIds: string[],
): Promise<Map<string, CampaignRow>> {
  const campaigns = new Map<string, CampaignRow>()
  const uniqueIds = [...new Set(campaignIds.filter(Boolean))]
  const supabaseAdmin = createSupabaseAdminClient()

  // A campaign past its end date must stop being callable, whether or not the
  // midnight sweep ran, so every caller read closes expired campaigns first.
  await completeExpiredCampaigns(supabaseAdmin)

  for (const chunk of chunksOf(uniqueIds, READ_CHUNK_SIZE)) {
    const rows = await collectPagedRows<CampaignRow>(async (from, to) => {
      const response = await supabaseAdmin
        .from("dialer_campaigns")
        .select(CAMPAIGN_COLUMNS)
        .eq("program_id", programId)
        .in("id", chunk)
        .order("id", { ascending: true })
        .range(from, to)

      return { data: response.data, error: response.error }
    }, CAMPAIGN_READ_FAILURES)

    for (const row of rows) {
      campaigns.set(row.id, row)
    }
  }

  return campaigns
}

async function readContacts(
  programId: StaffContext["programId"],
  contactIds: string[],
): Promise<Map<string, ContactRow>> {
  const contacts = new Map<string, ContactRow>()
  const uniqueIds = [...new Set(contactIds.filter(Boolean))]
  const supabaseAdmin = createSupabaseAdminClient()

  for (const chunk of chunksOf(uniqueIds, READ_CHUNK_SIZE)) {
    const rows = await collectPagedRows<ContactRow>(async (from, to) => {
      const response = await supabaseAdmin
        .from("contacts")
        .select(CONTACT_COLUMNS)
        .eq("program_id", programId)
        .in("id", chunk)
        .order("id", { ascending: true })
        .range(from, to)

      return { data: response.data, error: response.error }
    }, CONTACT_READ_FAILURES)

    for (const row of rows) {
      contacts.set(row.id, row)
    }
  }

  return contacts
}

async function readProfiles(
  programId: StaffContext["programId"],
  contactIds: string[],
): Promise<Map<string, ProfileRow>> {
  const profiles = new Map<string, ProfileRow>()
  const uniqueIds = [...new Set(contactIds.filter(Boolean))]
  const supabaseAdmin = createSupabaseAdminClient()

  for (const chunk of chunksOf(uniqueIds, READ_CHUNK_SIZE)) {
    const rows = await collectPagedRows<ProfileRow>(async (from, to) => {
      const response = await supabaseAdmin
        .from("dialer_contact_profiles")
        .select(PROFILE_COLUMNS)
        .eq("program_id", programId)
        .in("contact_id", chunk)
        .order("contact_id", { ascending: true })
        .range(from, to)

      return { data: response.data, error: response.error }
    }, PROFILE_READ_FAILURES)

    for (const row of rows) {
      profiles.set(row.contact_id, row)
    }
  }

  return profiles
}

async function readAssignments(
  programId: StaffContext["programId"],
  callerId: string,
  campaignId?: string,
): Promise<AssignmentRow[]> {
  const supabaseAdmin = createSupabaseAdminClient()

  return collectPagedRows<AssignmentRow>(async (from, to) => {
    let query = supabaseAdmin
      .from("dialer_assignments")
      .select(ASSIGNMENT_COLUMNS)
      .eq("program_id", programId)
      .eq("caller_id", callerId)

    if (campaignId) {
      query = query.eq("campaign_id", campaignId)
    }

    const response = await query.order("id", { ascending: true }).range(from, to)
    return { data: response.data, error: response.error }
  }, ASSIGNMENT_READ_FAILURES)
}

async function readAssignmentsForContacts(
  programId: StaffContext["programId"],
  contactIds: string[],
): Promise<AssignmentRow[]> {
  const uniqueIds = [...new Set(contactIds.filter(Boolean))]
  const supabaseAdmin = createSupabaseAdminClient()
  const rows: AssignmentRow[] = []

  for (const chunk of chunksOf(uniqueIds, READ_CHUNK_SIZE)) {
    const chunkRows = await collectPagedRows<AssignmentRow>(async (from, to) => {
      const response = await supabaseAdmin
        .from("dialer_assignments")
        .select(ASSIGNMENT_COLUMNS)
        .eq("program_id", programId)
        .in("contact_id", chunk)
        .order("id", { ascending: true })
        .range(from, to)

      return { data: response.data, error: response.error }
    }, ASSIGNMENT_READ_FAILURES)

    rows.push(...chunkRows)
  }

  return rows
}

async function readCallLogs(
  programId: StaffContext["programId"],
  assignmentIds: string[],
): Promise<CallLogRow[]> {
  const uniqueIds = [...new Set(assignmentIds.filter(Boolean))]
  const supabaseAdmin = createSupabaseAdminClient()
  const rows: CallLogRow[] = []

  for (const chunk of chunksOf(uniqueIds, READ_CHUNK_SIZE)) {
    const chunkRows = await collectPagedRows<CallLogRow>(async (from, to) => {
      const response = await supabaseAdmin
        .from("dialer_call_logs")
        .select(CALL_LOG_COLUMNS)
        .eq("program_id", programId)
        .in("assignment_id", chunk)
        .order("called_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to)

      return { data: response.data, error: response.error }
    }, LOG_READ_FAILURES)

    rows.push(...chunkRows)
  }

  return rows
}

async function readSurveys(
  programId: StaffContext["programId"],
  campaignIds: string[],
): Promise<Record<string, CallerSurveyQuestion[]>> {
  const uniqueIds = [...new Set(campaignIds.filter(Boolean))]
  const result: Record<string, CallerSurveyQuestion[]> = {}

  if (uniqueIds.length === 0) {
    return result
  }

  const supabaseAdmin = createSupabaseAdminClient()
  const questions: QuestionRow[] = []

  for (const chunk of chunksOf(uniqueIds, READ_CHUNK_SIZE)) {
    const rows = await collectPagedRows<QuestionRow>(async (from, to) => {
      const response = await supabaseAdmin
        .from("dialer_survey_questions")
        .select(QUESTION_COLUMNS)
        .eq("program_id", programId)
        .in("campaign_id", chunk)
        .is("retired_at", null)
        .order("campaign_id", { ascending: true })
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)

      return { data: response.data, error: response.error }
    }, SURVEY_READ_FAILURES)

    questions.push(...rows)
  }

  if (questions.length === 0) {
    for (const campaignId of uniqueIds) {
      result[campaignId] = []
    }
    return result
  }

  const questionIds = questions.map((question) => question.id)
  const options: OptionRow[] = []

  for (const chunk of chunksOf(questionIds, READ_CHUNK_SIZE)) {
    const rows = await collectPagedRows<OptionRow>(async (from, to) => {
      const response = await supabaseAdmin
        .from("dialer_survey_options")
        .select(OPTION_COLUMNS)
        .eq("program_id", programId)
        .in("question_id", chunk)
        .order("question_id", { ascending: true })
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)

      return { data: response.data, error: response.error }
    }, SURVEY_READ_FAILURES)

    options.push(...rows)
  }

  const optionsByQuestion = new Map<string, CallerSurveyOption[]>()
  for (const option of options) {
    const list = optionsByQuestion.get(option.question_id) ?? []
    list.push({ label: option.label, value: option.value })
    optionsByQuestion.set(option.question_id, list)
  }

  for (const question of questions) {
    const campaignQuestions = result[question.campaign_id] ?? []
    campaignQuestions.push({
      id: question.id,
      questionTitle: question.question_title,
      questionType: question.question_type as SurveyQuestionType,
      isRequired: question.is_required,
      sortOrder: question.sort_order,
      options: optionsByQuestion.get(question.id) ?? [],
    })
    result[question.campaign_id] = campaignQuestions
  }

  for (const campaignId of uniqueIds) {
    result[campaignId] ??= []
  }

  return result
}

/** What was answered on each of these calls, by call. */
async function readResponses(
  programId: StaffContext["programId"],
  callLogIds: string[],
): Promise<Map<string, DispositionResponseInput[]>> {
  const supabaseAdmin = createSupabaseAdminClient()
  const responses = new Map<string, DispositionResponseInput[]>()

  for (const chunk of chunksOf(callLogIds, READ_CHUNK_SIZE)) {
    const rows = await collectPagedRows<ResponseRow>(async (from, to) => {
      const response = await supabaseAdmin
        .from("dialer_survey_responses")
        .select(RESPONSE_COLUMNS)
        .eq("program_id", programId)
        .in("call_log_id", chunk)
        .order("id", { ascending: true })
        .range(from, to)

      return { data: response.data, error: response.error }
    }, SURVEY_READ_FAILURES)

    for (const row of rows) {
      const list = responses.get(row.call_log_id) ?? []
      list.push({ questionId: row.question_id, answer: row.answer, answerValues: row.answer_values })
      responses.set(row.call_log_id, list)
    }
  }

  return responses
}

function normalizeProfile(row: ProfileRow | undefined): CallerContactProfile {
  const clean = (value: string | null | undefined): string | null => {
    if (typeof value !== "string") {
      return null
    }
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  }

  return {
    centre: clean(row?.centre),
    level: clean(row?.level),
    gender: clean(row?.gender),
    language: clean(row?.language),
  }
}

function compareLogsDescending(left: CallLogRow, right: CallLogRow): number {
  return (
    right.called_at.localeCompare(left.called_at) ||
    right.attempt - left.attempt ||
    left.id.localeCompare(right.id)
  )
}

function outcomeOf(log: CallLogRow): CallOutcome {
  return {
    dispositionStatus: log.disposition_status,
    statusGroup: log.status_group,
    notes: log.follow_up_notes,
    calledAt: log.called_at,
  }
}

/** The caller's assignments with every call their people have had, in any campaign. */
interface CallerCalls {
  contactAssignmentById: Map<string, AssignmentRow>
  /** Newest first, for each assignment. */
  logsByAssignment: Map<string, CallLogRow[]>
  /** The latest thing each person said, in any campaign, when that was "do not call again". */
  refusalByContact: Map<string, { campaignId: string; saidAt: string }>
}

async function readCallerCalls(
  programId: StaffContext["programId"],
  assignments: AssignmentRow[],
): Promise<CallerCalls> {
  const contactAssignments = await readAssignmentsForContacts(
    programId,
    assignments.map((assignment) => assignment.contact_id),
  )
  const contactAssignmentById = new Map(contactAssignments.map((row) => [row.id, row] as const))
  const logs = await readCallLogs(programId, [...contactAssignmentById.keys()])
  const logsByAssignment = new Map<string, CallLogRow[]>()
  const refusalByContact: CallerCalls["refusalByContact"] = new Map()
  const answered = new Set<string>()

  for (const log of logs.sort(compareLogsDescending)) {
    logsByAssignment.set(log.assignment_id, [...(logsByAssignment.get(log.assignment_id) ?? []), log])

    const assignment = contactAssignmentById.get(log.assignment_id)

    if (!assignment || answered.has(assignment.contact_id) || !isReachedGroup(log.status_group)) {
      continue
    }

    answered.add(assignment.contact_id)

    if (log.status_group === "NOT_INTERESTED") {
      refusalByContact.set(assignment.contact_id, { campaignId: assignment.campaign_id, saidAt: log.called_at })
    }
  }

  return { contactAssignmentById, logsByAssignment, refusalByContact }
}

/** Where an assignment stands: the calls it has had, and what they add up to. */
function standingFor(assignment: AssignmentRow, calls: CallerCalls, phone: string | null) {
  const logs = calls.logsByAssignment.get(assignment.id) ?? []
  const lastAnswer = logs.find((log) => log.status_group !== "NOT_REACHABLE")

  return {
    ...logs.reduceRight((standing, log) => standingAfter(standing, outcomeOf(log)), NOT_CALLED),
    isNumberCorrected:
      lastAnswer?.status_group === "WRONG_NUMBER" && phone !== null && lastAnswer.dial_phone.trim() !== phone.trim(),
  }
}

/**
 * Whether a caller is still offered this person.
 *
 * The limit counts calls missed since they last answered. Someone who has asked
 * not to be called is not called again; a person nobody has rung here yet stays
 * only if they were assigned after saying so, which an admin did knowing it.
 */
function isOffered(assignment: AssignmentRow, campaign: CampaignRow | undefined, calls: CallerCalls): boolean {
  if (!campaign || campaign.status !== "ACTIVE" || assignment.status !== "PENDING") {
    return false
  }

  const standing = standingFor(assignment, calls, null)
  const refusal = calls.refusalByContact.get(assignment.contact_id)
  const isRefused =
    refusal !== undefined &&
    (standing.calls > 0 || Date.parse(refusal.saidAt) > Date.parse(assignment.assigned_at ?? ""))

  return !isRefused && standing.missedInARow < campaign.max_attempts
}

/**
 * This round's WhatsApp mark. One from before their latest call belongs to an
 * earlier round, so a person being called again can be sent the message again.
 */
function messageSentAt(assignment: AssignmentRow, logs: CallLogRow[]): string | null {
  const sentAt = assignment.whatsapp_sent_at
  const isEarlierRound =
    sentAt !== null &&
    assignment.status === "PENDING" &&
    logs.some((log) => Date.parse(log.called_at) > Date.parse(sentAt))

  return isEarlierRound ? null : sentAt
}

function historyTime(entry: CallerContactHistoryEntry): string {
  return entry.kind === "call" ? entry.calledAt : entry.sentAt
}

function historyForContact(calls: CallerCalls, current: AssignmentRow): CallerContactHistoryEntry[] {
  const history: CallerContactHistoryEntry[] = []

  for (const row of calls.contactAssignmentById.values()) {
    if (row.contact_id !== current.contact_id) {
      continue
    }

    const logs = calls.logsByAssignment.get(row.id) ?? []

    history.push(
      ...logs.map(
        (log): CallerContactHistoryEntry => ({
          kind: "call",
          callLogId: log.id,
          calledAt: log.called_at,
          dispositionStatus: log.disposition_status,
          statusGroup: log.status_group,
          followUpNotes: log.follow_up_notes,
          attempt: log.attempt,
        }),
      ),
    )

    // This round's own mark shows beside its WhatsApp button, so only another
    // campaign's message, or an earlier round's, is there to list.
    if (row.whatsapp_sent_at && (row.id !== current.id || !messageSentAt(row, logs))) {
      history.push({ kind: "message", assignmentId: row.id, sentAt: row.whatsapp_sent_at })
    }
  }

  history.sort((left, right) => historyTime(right).localeCompare(historyTime(left)))

  // What they last said stays in view, however many calls they have missed since.
  const spoken = history.findIndex((entry) => entry.kind === "call" && isReachedGroup(entry.statusGroup))

  return spoken < HISTORY_LIMIT
    ? history.slice(0, HISTORY_LIMIT)
    : [...history.slice(0, HISTORY_LIMIT - 1), history[spoken]]
}

interface EntryContext {
  campaign: CampaignRow
  contact: ContactRow
  profile: ProfileRow | undefined
  callerAssignments: AssignmentRow[]
  calls: CallerCalls
  responsesByLog: Map<string, DispositionResponseInput[]>
}

/** The call whose survey answers the next result starts from. */
function lastSpokenLog(assignment: AssignmentRow, calls: CallerCalls): CallLogRow | undefined {
  return calls.logsByAssignment.get(assignment.id)?.find((log) => isReachedGroup(log.status_group))
}

function buildEntry(assignment: AssignmentRow, context: EntryContext): CallerQueueEntry {
  const attempts = context.calls.logsByAssignment.get(assignment.id)?.length ?? 0
  const lastSpoken = lastSpokenLog(assignment, context.calls)
  const responses = lastSpoken ? context.responsesByLog.get(lastSpoken.id) : undefined

  return {
    assignmentId: assignment.id,
    campaignId: context.campaign.id,
    campaignName: context.campaign.name,
    campaignDate: context.campaign.campaign_date,
    campaignStatus: context.campaign.status as CampaignStatus,
    campaignGapDuration: context.campaign.gap_duration,
    contactId: context.contact.id,
    contactName: context.contact.name,
    phone: context.contact.phone,
    sortOrder: assignment.sort_order,
    attempt: attempts + 1,
    maxAttempts: context.campaign.max_attempts,
    history: historyForContact(context.calls, assignment),
    profile: normalizeProfile(context.profile),
    campaignProgress: campaignProgressFor(context.callerAssignments, context.calls.logsByAssignment, context.campaign.id),
    previousAnswers: lastSpoken && responses ? { answeredAt: lastSpoken.called_at, responses } : null,
  }
}

function campaignProgressFor(
  callerAssignments: AssignmentRow[],
  logsByAssignment: Map<string, CallLogRow[]>,
  campaignId: string,
): { called: number; total: number } {
  const assignments = callerAssignments.filter((assignment) => assignment.campaign_id === campaignId)
  return {
    called: assignments.filter((assignment) => (logsByAssignment.get(assignment.id)?.length ?? 0) > 0).length,
    total: assignments.length,
  }
}

function compareQueueOrder(
  left: { campaignDate: string; campaignName: string; sortOrder: number; assignmentId: string },
  right: { campaignDate: string; campaignName: string; sortOrder: number; assignmentId: string },
): number {
  return (
    left.campaignDate.localeCompare(right.campaignDate) ||
    left.campaignName.localeCompare(right.campaignName) ||
    left.sortOrder - right.sortOrder ||
    left.assignmentId.localeCompare(right.assignmentId)
  )
}

/** In each campaign, the people being called again come before those nobody has called yet. */
function compareQueueEntries(left: CallerQueueEntry, right: CallerQueueEntry): number {
  return (
    left.campaignDate.localeCompare(right.campaignDate) ||
    left.campaignName.localeCompare(right.campaignName) ||
    Number(right.attempt > 1) - Number(left.attempt > 1) ||
    compareQueueOrder(left, right)
  )
}

/**
 * The caller's own queue and session roster.
 *
 * Every read is keyed by `caller.id` from `requireDialerCaller` and
 * `staff.programId`; the payload carries no other caller's assignment. A
 * PENDING assignment that `isOffered` refuses is left out of `entries` but stays
 * on `roster`, so the queue remains a stable call list.
 */
export async function listCallerQueue(staff: StaffContext): Promise<CallerQueuePayload> {
  const caller = await requireDialerCaller(staff)
  const assignments = await readAssignments(staff.programId, caller.id)
  const campaignsById = await readCampaigns(
    staff.programId,
    assignments.map((assignment) => assignment.campaign_id),
  )

  const contactIds = [...new Set(assignments.map((assignment) => assignment.contact_id))]
  const [contactsById, profilesById, calls] = await Promise.all([
    readContacts(staff.programId, contactIds),
    readProfiles(staff.programId, contactIds),
    readCallerCalls(staff.programId, assignments),
  ])
  const { logsByAssignment } = calls

  const offered = assignments.filter((assignment) =>
    isOffered(assignment, campaignsById.get(assignment.campaign_id), calls),
  )
  const [responsesByLog, refusalCampaigns] = await Promise.all([
    readResponses(
      staff.programId,
      offered.flatMap((assignment) => lastSpokenLog(assignment, calls)?.id ?? []),
    ),
    readCampaigns(
      staff.programId,
      [...calls.refusalByContact.values()]
        .map((refusal) => refusal.campaignId)
        .filter((campaignId) => !campaignsById.has(campaignId)),
    ),
  ])

  const entries: CallerQueueEntry[] = []

  for (const assignment of offered) {
    const campaign = campaignsById.get(assignment.campaign_id)
    const contact = contactsById.get(assignment.contact_id)

    if (!campaign || !contact) {
      continue
    }

    entries.push(
      buildEntry(assignment, {
        campaign,
        contact,
        profile: profilesById.get(assignment.contact_id),
        callerAssignments: assignments,
        calls,
        responsesByLog,
      }),
    )
  }

  entries.sort(compareQueueEntries)

  const activeAssignments = assignments.filter(
    (assignment) => campaignsById.get(assignment.campaign_id)?.status === "ACTIVE",
  )

  const actionableIds = new Set(entries.map((entry) => entry.assignmentId))
  const roster: CallerQueueRosterItem[] = []

  for (const assignment of activeAssignments) {
    const campaign = campaignsById.get(assignment.campaign_id)
    const contact = contactsById.get(assignment.contact_id)

    if (!campaign || !contact) {
      continue
    }

    const refusal = calls.refusalByContact.get(contact.id)
    const refusalCampaign =
      refusal && refusal.campaignId !== campaign.id
        ? (campaignsById.get(refusal.campaignId) ?? refusalCampaigns.get(refusal.campaignId))
        : undefined

    roster.push({
      ...standingFor(assignment, calls, contact.phone),
      assignmentId: assignment.id,
      campaignId: campaign.id,
      campaignName: campaign.name,
      campaignDate: campaign.campaign_date,
      contactId: contact.id,
      contactName: contact.name,
      sortOrder: assignment.sort_order,
      status: assignment.status as CallerQueueRosterItem["status"],
      messageSentAt: messageSentAt(assignment, logsByAssignment.get(assignment.id) ?? []),
      refusedIn: refusal ? { campaignName: refusalCampaign?.name ?? null } : null,
      actionable: actionableIds.has(assignment.id),
    })
  }

  roster.sort(compareQueueOrder)

  let called = 0
  let reached = 0
  let noAnswer = 0

  for (const assignment of activeAssignments) {
    const logs = logsByAssignment.get(assignment.id) ?? []
    if (logs.length === 0) {
      continue
    }

    called += 1
    if (logs.some((log) => isReachedGroup(log.status_group))) {
      reached += 1
    }

    if (logs[0].status_group === "NOT_REACHABLE") {
      noAnswer += 1
    }
  }

  // Every live campaign, not only those with a call left: one that is done is
  // where its people are called again from.
  const campaignIds = [...new Set(roster.map((row) => row.campaignId))]
  const campaigns: CallerQueueCampaign[] = campaignIds
    .map((campaignId) => {
      const campaign = campaignsById.get(campaignId)
      if (!campaign) {
        return null
      }

      const progress = campaignProgressFor(assignments, logsByAssignment, campaignId)

      return {
        id: campaign.id,
        name: campaign.name,
        campaignDate: campaign.campaign_date,
        gapDuration: campaign.gap_duration,
        maxAttempts: campaign.max_attempts,
        whatsAppMessage: campaign.whatsapp_message,
        total: progress.total,
        called: progress.called,
      }
    })
    .filter((campaign): campaign is CallerQueueCampaign => campaign !== null)
    .sort(
      (left, right) =>
        left.campaignDate.localeCompare(right.campaignDate) || left.name.localeCompare(right.name),
    )

  const surveysByCampaign = await readSurveys(staff.programId, campaignIds)

  return {
    caller: { id: caller.id, displayName: caller.displayName },
    entries,
    roster,
    counts: { called, reached, noAnswer, pending: entries.length },
    campaigns,
    surveysByCampaign,
  }
}

/**
 * The number of calls still actionable in the caller's queue.
 *
 * This is the same `isOffered` that `listCallerQueue` builds `entries` with, and
 * none of the contact, profile or survey reads the badge does not
 * need. It exists for the phone menu's Assignments badge, which is fetched on
 * campaign pages that never load the queue itself.
 */
export async function countCallerPendingCalls(staff: StaffContext): Promise<number> {
  const caller = await requireDialerCaller(staff)
  const assignments = await readAssignments(staff.programId, caller.id)
  const campaignsById = await readCampaigns(
    staff.programId,
    assignments.map((assignment) => assignment.campaign_id),
  )
  const calls = await readCallerCalls(
    staff.programId,
    assignments.filter((assignment) => campaignsById.get(assignment.campaign_id)?.status === "ACTIVE"),
  )

  return assignments.filter((assignment) =>
    isOffered(assignment, campaignsById.get(assignment.campaign_id), calls),
  ).length
}

/**
 * One card by assignment id, for a direct load or a reload after tab loss.
 * The assignment's own owner check is `assertCallerAssignmentInScope`; the
 * campaign, contact and history reads are all keyed by that result.
 */
export async function getCallerAssignment(
  staff: StaffContext,
  assignmentId: string,
): Promise<CallerAssignmentCard> {
  assertAssignmentIdShape(assignmentId)
  const { assignment, caller } = await assertCallerAssignmentInScope(staff, assignmentId)
  const campaignsById = await readCampaigns(staff.programId, [assignment.campaign_id])
  const campaign = campaignsById.get(assignment.campaign_id)

  if (!campaign) {
    throw new CallerAssignmentNotFoundError()
  }

  if (campaign.status !== "ACTIVE") {
    throw new AuthzError(
      409,
      "campaign_not_active",
      `This campaign is ${campaign.status} and no longer accepts calls.`,
    )
  }

  const [contactsById, profilesById, callerAssignments, ownCalls] = await Promise.all([
    readContacts(staff.programId, [assignment.contact_id]),
    readProfiles(staff.programId, [assignment.contact_id]),
    readAssignments(staff.programId, caller.id, campaign.id),
    readCallerCalls(staff.programId, [assignment]),
  ])

  const contact = contactsById.get(assignment.contact_id)
  if (!contact) {
    throw new CallerAssignmentNotFoundError()
  }

  if (standingFor(assignment, ownCalls, contact.phone).missedInARow >= campaign.max_attempts) {
    throw new AuthzError(
      409,
      "assignment_attempt_cap",
      `This contact has missed ${campaign.max_attempts} calls in a row, the campaign's limit.`,
    )
  }

  const lastSpoken = lastSpokenLog(assignment, ownCalls)
  const responsesByLog = await readResponses(staff.programId, lastSpoken ? [lastSpoken.id] : [])
  const surveys = await readSurveys(staff.programId, [campaign.id])

  return {
    assignment: buildEntry(assignment, {
      campaign,
      contact,
      profile: profilesById.get(assignment.contact_id),
      callerAssignments,
      calls: ownCalls,
      responsesByLog,
    }),
    survey: surveys[campaign.id] ?? [],
  }
}

/**
 * One of the caller's own assignments, while it is still theirs to call. One
 * that is done with, or in a campaign that is over, permits nothing any more.
 */
export async function requireOpenAssignment(staff: StaffContext, assignmentId: string): Promise<AssignmentRow> {
  const { assignment } = await assertCallerAssignmentInScope(staff, assignmentId)
  const campaign = (await readCampaigns(staff.programId, [assignment.campaign_id])).get(assignment.campaign_id)

  if (assignment.status !== "PENDING" || campaign?.status !== "ACTIVE") {
    throw new CallerAssignmentNotFoundError()
  }

  return assignment
}

/**
 * Skip writes a real state. A non-PENDING assignment, or a campaign that is no
 * longer ACTIVE, is a terminal 409; the caller is never dropped silently.
 */
export async function skipCallerAssignment(
  staff: StaffContext,
  assignmentId: string,
): Promise<{ assignmentId: string; status: "SKIPPED" }> {
  assertAssignmentIdShape(assignmentId)
  const { assignment } = await assertCallerAssignmentInScope(staff, assignmentId)
  const campaignsById = await readCampaigns(staff.programId, [assignment.campaign_id])
  const campaign = campaignsById.get(assignment.campaign_id)

  if (!campaign) {
    throw new CallerAssignmentNotFoundError()
  }

  if (campaign.status !== "ACTIVE") {
    throw new AuthzError(
      409,
      "campaign_not_active",
      `This campaign is ${campaign.status} and no longer accepts calls.`,
    )
  }

  const supabaseAdmin = createSupabaseAdminClient()
  const { data, error } = await supabaseAdmin
    .from("dialer_assignments")
    .update({ status: "SKIPPED" })
    .eq("id", assignmentId)
    .eq("program_id", staff.programId)
    .eq("caller_id", assignment.caller_id)
    .eq("status", "PENDING")
    .select("id,status")
    .maybeSingle()

  if (error) {
    throw new AuthzError(500, "assignment_skip_failed", "Unable to skip this assignment.")
  }

  if (!data) {
    throw new AuthzError(
      409,
      "assignment_not_pending",
      "This assignment is no longer pending; the queue has moved on.",
    )
  }

  return { assignmentId: data.id, status: "SKIPPED" }
}

/**
 * Marks the campaign's WhatsApp message as sent to this contact, or takes the
 * mark back.
 *
 * FOLK cannot see WhatsApp, so this stores the caller's tap and nothing else:
 * no status, attempt or call log moves. It asks for neither a PENDING
 * assignment nor an ACTIVE campaign, because the message has already left the
 * phone, and on a slow connection the mark can arrive after the outcome.
 */
export async function setCallerMessageSent(
  staff: StaffContext,
  assignmentId: string,
  sent: boolean,
): Promise<{ assignmentId: string; messageSentAt: string | null }> {
  assertAssignmentIdShape(assignmentId)
  const { assignment } = await assertCallerAssignmentInScope(staff, assignmentId)

  const supabaseAdmin = createSupabaseAdminClient()
  const { data, error } = await supabaseAdmin
    .from("dialer_assignments")
    .update({ whatsapp_sent_at: sent ? new Date().toISOString() : null })
    .eq("id", assignmentId)
    .eq("program_id", staff.programId)
    .eq("caller_id", assignment.caller_id)
    .select("id,whatsapp_sent_at")
    .maybeSingle()

  if (error) {
    throw new AuthzError(500, "message_mark_failed", "Unable to store whether the message was sent.")
  }

  // Moved to another caller since it was read: no longer this caller's to mark.
  if (!data) {
    throw new CallerAssignmentNotFoundError()
  }

  return { assignmentId: data.id, messageSentAt: data.whatsapp_sent_at }
}

function normalizeNotes(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value !== "string") {
    throw new AuthzError(400, "invalid_notes", "Notes must be text or null.")
  }

  const notes = value.trim()
  if (notes.length > NOTES_MAX_LENGTH) {
    throw new AuthzError(400, "invalid_notes", `Notes must be at most ${NOTES_MAX_LENGTH} characters.`)
  }

  return notes.length > 0 ? notes : null
}

function normalizeResponses(value: unknown): DispositionResponseInput[] {
  if (value === undefined || value === null) {
    return []
  }

  if (!Array.isArray(value) || value.length > RESPONSE_LIMIT) {
    throw new AuthzError(400, "invalid_responses", "Survey responses must be a bounded list.")
  }

  const seen = new Set<string>()
  const responses: DispositionResponseInput[] = []

  for (const entry of value) {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      throw new AuthzError(400, "invalid_responses", "Each survey response must be an object.")
    }

    const record = entry as { [key: string]: unknown }
    const questionId = record.questionId
    const answer = record.answer
    const answerValues = record.answerValues

    if (typeof questionId !== "string" || !UUID_PATTERN.test(questionId)) {
      throw new AuthzError(400, "invalid_responses", "Each survey response needs a question id.")
    }

    if (seen.has(questionId)) {
      throw new AuthzError(400, "duplicate_question", "A survey question was answered twice.")
    }
    seen.add(questionId)

    if (answer !== null && answer !== undefined && typeof answer !== "string") {
      throw new AuthzError(400, "invalid_responses", "A survey answer must be text or null.")
    }

    if (
      answerValues !== null &&
      answerValues !== undefined &&
      (!Array.isArray(answerValues) || answerValues.some((item) => typeof item !== "string"))
    ) {
      throw new AuthzError(400, "invalid_responses", "Multi-select answers must be a list of strings.")
    }

    responses.push({
      questionId,
      answer: typeof answer === "string" ? answer : null,
      answerValues: Array.isArray(answerValues) ? (answerValues as string[]) : null,
    })
  }

  return responses
}

function readRpcError(error: { message?: string; details?: string; code?: string } | null): string {
  return [error?.message, error?.details, error?.code].filter(Boolean).join(" ")
}

function rpcError(error: { message?: string; details?: string; code?: string } | null): AuthzError {
  const text = readRpcError(error)

  if (/assignment_not_found|assignment.*P0002/.test(text)) {
    return new CallerAssignmentNotFoundError()
  }

  if (/caller_not_found/.test(text)) {
    return new AuthzError(403, "caller_not_found", "No dialer caller profile is linked to this staff user.")
  }

  if (/caller_inactive/.test(text)) {
    return new AuthzError(409, "caller_deactivated", "This caller profile is deactivated.")
  }

  if (/assignment_reassigned/.test(text)) {
    return new AuthzError(409, "assignment_reassigned", "This assignment was reassigned to another caller.")
  }

  if (/campaign_not_active/.test(text)) {
    return new AuthzError(409, "campaign_not_active", "This campaign is no longer active.")
  }

  if (/campaign_not_found/.test(text)) {
    return new CallerAssignmentNotFoundError()
  }

  if (/assignment_not_pending/.test(text)) {
    return new AuthzError(409, "assignment_not_pending", "This assignment is no longer pending.")
  }

  if (/attempt_conflict/.test(text)) {
    return new AuthzError(409, "attempt_conflict", "This attempt conflicts with a stored call.")
  }

  if (/disposition_conflict/.test(text)) {
    return new AuthzError(
      409,
      "disposition_conflict",
      "A different outcome was already stored for this attempt.",
    )
  }

  if (/phone_missing/.test(text)) {
    return new AuthzError(400, "phone_missing", "This contact has no phone number to call.")
  }

  if (
    /survey_answer_required|survey_option_required|survey_question_invalid|survey_answer_invalid|survey_not_applicable|invalid_disposition_status|invalid_attempt|invalid_responses|invalid_question_id|duplicate_question/.test(
      text,
    )
  ) {
    return new AuthzError(400, "disposition_validation_failed", `The disposition was rejected: ${text}.`)
  }

  return new AuthzError(
    500,
    "disposition_write_failed",
    "The disposition could not be stored; nothing was written.",
  )
}

/**
 * The one-transaction save. The caller id, program and attempt are resolved or
 * validated here; `record_call_disposition` re-reads the assignment, caller,
 * campaign and contact inside the transaction and writes all three rows or none.
 */
export async function recordCallDisposition(
  staff: StaffContext,
  input: RecordDispositionInput,
): Promise<DispositionReceipt> {
  assertAssignmentIdShape(input.assignmentId)

  if (!isDispositionStatus(input.dispositionStatus)) {
    throw new AuthzError(400, "invalid_disposition_status", "Choose one of the thirteen statuses.")
  }

  if (!Number.isInteger(input.attempt) || input.attempt < 1) {
    throw new AuthzError(400, "invalid_attempt", "Attempt must be a whole number of 1 or more.")
  }

  const caller = await requireDialerCaller(staff)
  const followUpNotes = normalizeNotes(input.followUpNotes)
  const responses = normalizeResponses(input.responses)

  const supabaseAdmin = createSupabaseAdminClient()
  const { data, error } = await supabaseAdmin.rpc("record_call_disposition", {
    p_assignment_id: input.assignmentId,
    p_program_id: staff.programId,
    p_caller_id: caller.id,
    p_attempt: input.attempt,
    p_disposition_status: input.dispositionStatus,
    p_follow_up_notes: followUpNotes,
    p_responses: responses,
  })

  if (error) {
    throw rpcError(error)
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new AuthzError(
      500,
      "disposition_write_unverified",
      "The disposition write returned an unreadable result; the call may have been written.",
    )
  }

  const receipt = data as { [key: string]: unknown }

  return {
    callLogId: String(receipt.callLogId ?? ""),
    assignmentId: String(receipt.assignmentId ?? ""),
    attempt: Number(receipt.attempt ?? 0),
    calledAt: String(receipt.calledAt ?? ""),
    dispositionStatus: String(receipt.dispositionStatus ?? ""),
    statusGroup: String(receipt.statusGroup ?? ""),
    followUpNotes: typeof receipt.followUpNotes === "string" ? receipt.followUpNotes : null,
    replay: receipt.replay === true,
  }
}

async function readCallerCampaign(
  staff: StaffContext,
  caller: DialerCaller,
  campaignId: string,
): Promise<CampaignRow> {
  const campaignsById = await readCampaigns(staff.programId, [campaignId])
  const campaign = campaignsById.get(campaignId)

  if (!campaign) {
    throw new CallerAssignmentNotFoundError()
  }

  // The campaign is in this caller's payload only when the caller holds at
  // least one assignment in it. A campaign the caller has never been assigned
  // in is indistinguishable from a missing one.
  const assignments = await readAssignments(staff.programId, caller.id, campaignId)
  if (assignments.length === 0) {
    throw new CallerAssignmentNotFoundError()
  }

  return campaign
}

function assertCallAgainIds(assignmentIds: unknown): string[] {
  if (
    !Array.isArray(assignmentIds) ||
    assignmentIds.length > CALL_AGAIN_LIMIT ||
    assignmentIds.some((id) => typeof id !== "string" || !UUID_PATTERN.test(id))
  ) {
    throw new AuthzError(400, "invalid_assignment_ids", "Choose the people by a list of assignment ids.")
  }

  return assignmentIds as string[]
}

/** The live campaign, and the caller's own people in it. */
async function readCallAgainRound(staff: StaffContext, campaignId: string) {
  assertCampaignIdShape(campaignId)
  const caller = await requireDialerCaller(staff)
  const campaign = await readCallerCampaign(staff, caller, campaignId)

  if (campaign.status !== "ACTIVE") {
    throw new AuthzError(
      409,
      "campaign_not_active",
      "This campaign is no longer active, so nobody can be called again.",
    )
  }

  return { caller, campaign, assignments: await readAssignments(staff.programId, caller.id, campaignId) }
}

/** Moves the caller's own assignments, and only those still in the state they were read in. */
async function moveAssignments(
  staff: StaffContext,
  caller: DialerCaller,
  assignmentIds: string[],
  from: Array<AssignmentRow["status"]>,
  to: "PENDING" | "COMPLETED",
): Promise<CallAgainResult> {
  const supabaseAdmin = createSupabaseAdminClient()
  const moved: string[] = []

  for (const chunk of chunksOf(assignmentIds, READ_CHUNK_SIZE)) {
    const { data, error } = await supabaseAdmin
      .from("dialer_assignments")
      .update({ status: to })
      .eq("program_id", staff.programId)
      .eq("caller_id", caller.id)
      .in("status", from)
      .in("id", chunk)
      .select("id")

    if (error) {
      throw new AuthzError(500, "recall_write_failed", "The queue could not be changed.")
    }

    moved.push(...(data ?? []).map((row) => row.id))
  }

  return { assignmentIds: moved, queue: await listCallerQueue(staff) }
}

/**
 * Puts people the caller has finished with back in their queue.
 *
 * Only a status moves: every earlier call, note and answer stays, and `attempt`
 * runs on, so the next call log is the next attempt. `callAgainStop` decides who
 * may return, here as on the screen. Without a list it takes everyone whose
 * latest call was missed, which is what a tab opened before the list sends.
 */
export async function callPeopleAgain(
  staff: StaffContext,
  campaignId: string,
  assignmentIds?: unknown,
): Promise<CallAgainResult> {
  const chosen = assignmentIds === undefined ? null : new Set(assertCallAgainIds(assignmentIds))
  const { caller, campaign, assignments } = await readCallAgainRound(staff, campaignId)
  const finished = assignments.filter(
    (assignment) => assignment.status !== "PENDING" && (!chosen || chosen.has(assignment.id)),
  )
  const [calls, contactsById] = await Promise.all([
    readCallerCalls(staff.programId, finished),
    readContacts(
      staff.programId,
      finished.map((assignment) => assignment.contact_id),
    ),
  ])

  const eligible = finished.filter((assignment) => {
    const standing = standingFor(assignment, calls, contactsById.get(assignment.contact_id)?.phone ?? null)
    const refusedIn = calls.refusalByContact.has(assignment.contact_id) ? { campaignName: null } : null

    return (
      queueStatus(standing) !== null &&
      (chosen !== null || standing.missedInARow > 0) &&
      !callAgainStop({ ...standing, refusedIn }, campaign.max_attempts)
    )
  })

  return moveAssignments(
    staff,
    caller,
    eligible.map((assignment) => assignment.id),
    ["COMPLETED", "SKIPPED"],
    "PENDING",
  )
}

/**
 * Takes people who were to be called again back out, as they were before.
 * Someone nobody has called yet still needs their first call, so they stay.
 */
export async function undoCallAgain(
  staff: StaffContext,
  campaignId: string,
  assignmentIds: unknown,
): Promise<CallAgainResult> {
  const chosen = new Set(assertCallAgainIds(assignmentIds))
  const { caller, assignments } = await readCallAgainRound(staff, campaignId)
  const waiting = assignments.filter((assignment) => assignment.status === "PENDING" && chosen.has(assignment.id))
  const called = new Set(
    (
      await readCallLogs(
        staff.programId,
        waiting.map((assignment) => assignment.id),
      )
    ).map((log) => log.assignment_id),
  )

  return moveAssignments(
    staff,
    caller,
    waiting.map((assignment) => assignment.id).filter((id) => called.has(id)),
    ["PENDING"],
    "COMPLETED",
  )
}
