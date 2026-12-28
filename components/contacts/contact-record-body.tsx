"use client"

import { useId } from "react"
import {
  AlignLeft,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  Clock,
  ExternalLink,
  GraduationCap,
  Hash,
  Image,
  Link2,
  MapPin,
  Megaphone,
  Paperclip,
  Repeat,
  Star,
  Tag,
  Type,
  UserCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react"

import { CampaignStatusPill } from "@/components/campaign/campaign-status-pill"
import { formatCampaignDate, formatCampaignTimestamp } from "@/components/campaign/campaign-format"
import { ContactCampaignCalls } from "@/components/contacts/contact-campaign-calls"
import { ContactCommentsPane } from "@/components/manage/contact-comments-pane"
import { ManageContactFieldEditor } from "@/components/manage/manage-contact-field-editor"
import { ContactRecordSheen } from "@/components/manage/contact-record-shimmer"
import { CONTACT_FIELD_SHADOW } from "@/components/manage/contact-record-styles"
import {
  CONTACT_FIELD_IDS,
  CONTACT_FIELD_LABEL,
  CONTACT_FIELD_ORDER,
  contactFieldText,
  isContactFieldEditable,
  type ContactFieldId,
} from "@/components/manage/manage-contact-fields"
import type { ContactRecordViewState, CommentActions } from "@/components/contacts/contact-record-types"
import type { ManageContactHistory, ManageContactAttachment } from "@/components/manage/manage-types"
import { cn } from "@/lib/utils"

/**
 * The record's content.
 *
 * One component for both frames: the desktop dialog and the phone sheet render
 * the same fields, the same attendance and campaign sections and the same
 * comments pane. It **never fetches** and never derives a capability — the host
 * hands it one view state and one commit callback, and the server's
 * `capabilities` decide what is editable and what the comments pane may show.
 *
 * Sections start at `h2`; the frame owns the record's title.
 */
export interface ContactRecordBodyProps {
  state: ContactRecordViewState
  onCommit?: (fieldId: ContactFieldId, value: unknown) => void | Promise<void>
  commentActions?: CommentActions | null
  showComments?: boolean
  layout?: "desktop" | "phone"
}

/** The glyph the source product draws beside each field's label. */
const FIELD_ICON: Record<ContactFieldId, LucideIcon> = {
  [CONTACT_FIELD_IDS.name]: Type,
  [CONTACT_FIELD_IDS.phone]: Type,
  [CONTACT_FIELD_IDS.age]: Hash,
  [CONTACT_FIELD_IDS.college]: GraduationCap,
  [CONTACT_FIELD_IDS.company]: Building2,
  [CONTACT_FIELD_IDS.designation]: Briefcase,
  [CONTACT_FIELD_IDS.year]: CalendarDays,
  [CONTACT_FIELD_IDS.address]: MapPin,
  [CONTACT_FIELD_IDS.location]: Link2,
  [CONTACT_FIELD_IDS.source]: Tag,
  [CONTACT_FIELD_IDS.rounds]: Repeat,
  [CONTACT_FIELD_IDS.booksRead]: BookOpen,
  [CONTACT_FIELD_IDS.initialContact]: CalendarDays,
  [CONTACT_FIELD_IDS.dateOfBirth]: CalendarDays,
  [CONTACT_FIELD_IDS.totalAttendance]: Hash,
  [CONTACT_FIELD_IDS.past60DayAttendance]: Hash,
  [CONTACT_FIELD_IDS.lastContactedOn]: Clock,
  [CONTACT_FIELD_IDS.notes]: AlignLeft,
  [CONTACT_FIELD_IDS.collectedBy]: UserRound,
  [CONTACT_FIELD_IDS.assignedPreacher]: UserCheck,
  [CONTACT_FIELD_IDS.favorite]: Star,
  [CONTACT_FIELD_IDS.photo]: Image,
}

function ReadOnlyValue({ text }: { text: string }) {
  return (
    <div
      className={cn(
        "flex min-h-8 items-center rounded-[6px] bg-field px-2 text-[13px] leading-[19.5px] text-foreground",
        CONTACT_FIELD_SHADOW,
      )}
    >
      <span className="truncate">{text || "—"}</span>
    </div>
  )
}

/**
 * The contact's photo.
 *
 * The row says whether there is one; its link is signed by the gateway. So a
 * photo that is still on its way holds its place, and one whose link never came
 * is not reported as a contact without a photo.
 */
function PhotoValue({ state }: { state: ContactRecordViewState }) {
  const { contact, history } = state
  const photoUrl = history.status === "ready" ? history.value.photoUrl : null

  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a signed URL, not an optimizable local asset
      <img
        src={photoUrl}
        alt={`${contact.name}'s photo`}
        className="h-16 w-16 rounded-[6px] object-cover ring-1 ring-border"
      />
    )
  }

  if (contact.photoPath && history.status === "loading") {
    return (
      <div
        role="status"
        className="relative h-16 w-16 overflow-hidden rounded-[6px] bg-foreground/10 ring-1 ring-border"
      >
        <span className="sr-only">Loading photo</span>
        <ContactRecordSheen />
      </div>
    )
  }

  return (
    <div
      className={cn(
        "flex h-8 items-center rounded-[6px] bg-field px-2 text-[13px] leading-[19.5px] text-muted-foreground",
        CONTACT_FIELD_SHADOW,
      )}
    >
      {contact.photoPath ? "Photo unavailable" : "No photo"}
    </div>
  )
}

/** Only an Admin is sent preachers to choose from; everybody else reads the name. */
function canEditField(state: ContactRecordViewState, fieldId: ContactFieldId): boolean {
  return (
    state.capabilities.canEdit &&
    isContactFieldEditable(fieldId) &&
    (fieldId !== CONTACT_FIELD_IDS.assignedPreacher || state.preacherOptions.length > 0)
  )
}

/** One field in the desktop frame: a 160px label column beside its value. */
function DesktopFieldRow({
  state,
  fieldId,
  onCommit,
}: {
  state: ContactRecordViewState
  fieldId: ContactFieldId
  onCommit?: ContactRecordBodyProps["onCommit"]
}) {
  const inputId = useId()
  const Icon = FIELD_ICON[fieldId]
  const editable = canEditField(state, fieldId)

  return (
    <div className="flex gap-4" data-contact-field={fieldId}>
      <div className="flex w-40 shrink-0 items-start pt-1">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        {editable ? (
          <label htmlFor={inputId} className="text-[13px] leading-5 text-foreground/75">
            {CONTACT_FIELD_LABEL[fieldId]}
          </label>
        ) : (
          <span className="text-[13px] leading-5 text-foreground/75">
            {CONTACT_FIELD_LABEL[fieldId]}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        {fieldId === CONTACT_FIELD_IDS.photo ? (
          <PhotoValue state={state} />
        ) : editable && onCommit ? (
          <ManageContactFieldEditor
            contact={state.contact}
            fieldId={fieldId}
            locations={state.locations}
            locationOptions={state.locationOptions}
            sourceOptions={state.sourceOptions}
            booksReadOptions={state.booksReadOptions}
            preacherOptions={state.preacherOptions}
            resolvers={state.resolvers}
            onCommit={onCommit}
            inputId={inputId}
            appearance="record"
          />
        ) : (
          <ReadOnlyValue text={contactFieldText(state.contact, fieldId, state.resolvers)} />
        )}
      </div>
    </div>
  )
}

/** One field in the phone frame: a label above its value. */
function PhoneFieldRow({
  state,
  fieldId,
  onCommit,
}: {
  state: ContactRecordViewState
  fieldId: ContactFieldId
  onCommit?: ContactRecordBodyProps["onCommit"]
}) {
  const inputId = useId()
  const editable = canEditField(state, fieldId)
  const Icon = FIELD_ICON[fieldId]

  return (
    <div className="flex flex-col gap-1.5" data-contact-field={fieldId}>
      <div className="flex items-center gap-1.5">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        {editable ? (
          <label htmlFor={inputId} className="text-[13px] font-medium text-[var(--program-text)]">
            {CONTACT_FIELD_LABEL[fieldId]}
          </label>
        ) : (
          <span className="text-[13px] font-medium text-[var(--program-text)]">
            {CONTACT_FIELD_LABEL[fieldId]}
          </span>
        )}
      </div>
      <div className="min-w-0">
        {fieldId === CONTACT_FIELD_IDS.photo ? (
          <PhotoValue state={state} />
        ) : editable && onCommit ? (
          <ManageContactFieldEditor
            contact={state.contact}
            fieldId={fieldId}
            locations={state.locations}
            locationOptions={state.locationOptions}
            sourceOptions={state.sourceOptions}
            booksReadOptions={state.booksReadOptions}
            preacherOptions={state.preacherOptions}
            resolvers={state.resolvers}
            onCommit={onCommit}
            inputId={inputId}
            appearance="field"
          />
        ) : (
          <span className="text-[13px] text-[var(--program-text)]">
            {contactFieldText(state.contact, fieldId, state.resolvers) || "—"}
          </span>
        )}
      </div>
    </div>
  )
}

/** A titled block under the fields. Its heading is an `h2`: the frame owns `h1`. */
function RecordSection({
  id,
  title,
  icon: Icon,
  count,
  children,
}: {
  id: string
  title: string
  icon: LucideIcon
  /** `null` while the list is not known. An unread list is not an empty one. */
  count: number | null
  children: React.ReactNode
}) {
  return (
    <section className="mt-8" data-contact-section={id}>
      <h2 className="mb-3 flex items-center gap-2 text-[13px] font-medium leading-5 text-foreground">
        <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
        {title}
        {count === null ? null : (
          <span className="text-[11px] font-normal text-muted-foreground">{count}</span>
        )}
      </h2>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  )
}

/** One card in an activity list, on the same surface as a field value. */
function HistoryCard({ children }: { children: React.ReactNode }) {
  return (
    <div className={cn("rounded-[6px] bg-field px-3 py-2", CONTACT_FIELD_SHADOW)}>{children}</div>
  )
}

/**
 * A card that has not arrived yet, on the surface and at about the height of
 * the one that replaces it. `lines` are the widths of its lines of text.
 */
function HistoryCardLoading({ label, lines }: { label: string; lines: readonly string[] }) {
  return (
    <div
      role="status"
      className={cn(
        "relative overflow-hidden rounded-[6px] bg-field px-3 py-3.5",
        CONTACT_FIELD_SHADOW,
      )}
    >
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="flex flex-col gap-2.5">
        {lines.map((width) => (
          <span key={width} className={cn("h-2 rounded-full bg-foreground/10", width)} />
        ))}
      </span>
      <ContactRecordSheen />
    </div>
  )
}

function attachmentLabel(attachment: ManageContactAttachment): string {
  if (attachment.kind === "payment_screenshot") {
    return "Payment screenshot"
  }

  const words = attachment.kind.replace(/[_-]+/g, " ").trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Attachment"
}

function attachmentMeta(attachment: ManageContactAttachment): string | null {
  const parts: string[] = []
  if (attachment.uploadedAt) {
    parts.push(formatCampaignTimestamp(attachment.uploadedAt))
  }
  if (typeof attachment.size === "number" && attachment.size > 0) {
    parts.push(`${Math.max(1, Math.round(attachment.size / 1024))} KB`)
  }

  const method = attachment.metadata?.paymentMethod
  if (method) {
    parts.push(method === "gpay" ? "GPay / UPI" : method === "neft" ? "NEFT / IMPS" : method)
  }

  return parts.length > 0 ? parts.join(" · ") : null
}

/** Files attached to the contact, with a short-lived link when one was signed. */
function AttachmentsSection({
  attachments,
  linksLoading,
}: {
  attachments?: ManageContactAttachment[]
  /** The links are signed by the gateway, so a seeded record lists files without them. */
  linksLoading: boolean
}) {
  const items = attachments ?? []
  if (items.length === 0) {
    return null
  }

  return (
    <RecordSection id="attachments" title="Attachments" icon={Paperclip} count={items.length}>
      {items.map((attachment) => {
        const meta = attachmentMeta(attachment)
        return (
          <HistoryCard key={attachment.path}>
            <div
              className="flex items-center justify-between gap-3"
              data-contact-attachment={attachment.kind}
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] leading-5 text-foreground">
                  {attachmentLabel(attachment)}
                </p>
                {meta ? (
                  <p className="mt-0.5 text-[11px] leading-[16.5px] text-muted-foreground">{meta}</p>
                ) : null}
              </div>
              {attachment.url ? (
                <a
                  href={attachment.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--program-primary)] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  View
                  <ExternalLink aria-hidden="true" className="size-3" />
                </a>
              ) : linksLoading ? (
                <span role="status" className="shrink-0">
                  <span className="sr-only">Loading link</span>
                  <span aria-hidden="true" className="block h-2 w-8 rounded-full bg-foreground/10" />
                </span>
              ) : (
                <span className="shrink-0 text-[11px] text-muted-foreground">Unavailable</span>
              )}
            </div>
          </HistoryCard>
        )
      })}
    </RecordSection>
  )
}

/** One attendance record: session, day, location. */
function AttendanceCard({ entry }: { entry: ManageContactHistory["attendance"][number] }) {
  return (
    <HistoryCard>
      <div data-contact-attendance={entry.sessionName ?? ""}>
        <p className="text-[13px] leading-5 text-foreground">{entry.sessionName ?? "Session"}</p>
        <p className="mt-0.5 text-[11px] leading-[16.5px] text-muted-foreground">
          {entry.sessionDate ? formatCampaignDate(entry.sessionDate) : "No date"}
          {entry.locationName ? ` · ${entry.locationName}` : ""}
        </p>
      </div>
    </HistoryCard>
  )
}

/** One campaign record: campaign, status, start date, caller, and every call made in it. */
function CampaignCard({ entry }: { entry: ManageContactHistory["campaigns"][number] }) {
  const assignmentStatus =
    entry.assignmentStatus.charAt(0) + entry.assignmentStatus.slice(1).toLowerCase()

  return (
    <HistoryCard>
      <div data-contact-campaign={entry.campaignName}>
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-[13px] leading-5 text-foreground">
            {entry.campaignName}
          </p>
          <CampaignStatusPill status={entry.campaignStatus} />
        </div>
        <dl className="mt-1 flex flex-col gap-0.5 text-[11px] leading-[16.5px]">
          <div className="flex gap-1">
            <dt className="shrink-0 text-muted-foreground">Status</dt>
            <dd className="min-w-0 text-foreground">{assignmentStatus}</dd>
          </div>
          <div className="flex gap-1">
            <dt className="shrink-0 text-muted-foreground">Start date</dt>
            <dd className="min-w-0 text-foreground">
              {entry.startDate ? formatCampaignTimestamp(entry.startDate) : "—"}
            </dd>
          </div>
          <div className="flex gap-1">
            <dt className="shrink-0 text-muted-foreground">Caller</dt>
            <dd className="min-w-0 text-foreground">{entry.callerName ?? "Unassigned"}</dd>
          </div>
          <div className="flex gap-1">
            <dt className="shrink-0 text-muted-foreground">Calls</dt>
            <dd className="min-w-0 text-foreground">
              {entry.events.filter((event) => event.kind === "call").length}
            </dd>
          </div>
        </dl>
        {entry.events.length > 0 ? <ContactCampaignCalls events={entry.events} /> : null}
      </div>
    </HistoryCard>
  )
}

function ActivitySections({ state }: { state: ContactRecordViewState }) {
  const history = state.history
  const attendance = history.status === "ready" ? history.value.attendance : null
  const campaigns = history.status === "ready" ? history.value.campaigns : null

  return (
    <>
      {history.status === "error" ? (
        <p role="alert" className="mt-8 text-[12px] text-destructive">
          {history.message}
        </p>
      ) : null}

      <RecordSection
        id="attendance"
        title="Attendance"
        icon={CalendarDays}
        count={attendance?.length ?? null}
      >
        {history.status === "loading" ? (
          <HistoryCardLoading label="Loading attendance" lines={["w-40", "w-28"]} />
        ) : null}
        {attendance?.length === 0 ? (
          <p className="text-[12px] text-muted-foreground">No attendance recorded.</p>
        ) : null}
        {attendance?.map((entry) => (
          <AttendanceCard key={entry.id} entry={entry} />
        ))}
      </RecordSection>

      <RecordSection
        id="campaigns"
        title="Campaign history"
        icon={Megaphone}
        count={campaigns?.length ?? null}
      >
        {history.status === "loading" ? (
          <HistoryCardLoading
            label="Loading campaign history"
            lines={["w-40", "w-24", "w-36", "w-28", "w-16", "w-48"]}
          />
        ) : null}
        {campaigns?.length === 0 ? (
          <p className="text-[12px] text-muted-foreground">
            This contact has not been in a campaign yet.
          </p>
        ) : null}
        {campaigns?.map((entry) => (
          <CampaignCard key={entry.id} entry={entry} />
        ))}
      </RecordSection>
    </>
  )
}

export function ContactRecordBody({
  state,
  onCommit,
  commentActions = null,
  showComments = true,
  layout = "desktop",
}: ContactRecordBodyProps) {
  const nameId = useId()
  const orderedFields = CONTACT_FIELD_ORDER.filter((fieldId) => fieldId !== CONTACT_FIELD_IDS.name)
  const editableName = state.capabilities.canEdit && onCommit

  const fields =
    layout === "desktop" ? (
      <div className="mx-auto w-full max-w-[640px]">
        {/*
          The primary field is the title. Its label sits above the control, and
          the control bleeds 8px past the column on each side so its text starts
          on the same x as the label.
        */}
        <div className="mt-2" data-contact-field={CONTACT_FIELD_IDS.name}>
          <div className="mb-1 flex items-center">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground">
              <Type aria-hidden="true" className="size-4" />
            </span>
            <label htmlFor={nameId} className="text-[13px] leading-5 text-foreground/75">
              {CONTACT_FIELD_LABEL.name}
            </label>
          </div>
          <div className="-mx-2">
            {editableName ? (
              <ManageContactFieldEditor
                contact={state.contact}
                fieldId={CONTACT_FIELD_IDS.name}
                locations={state.locationOptions}
                resolvers={state.resolvers}
                onCommit={onCommit}
                inputId={nameId}
                appearance="record-title"
              />
            ) : (
              <ReadOnlyValue text={state.contact.name} />
            )}
          </div>
        </div>

        <div className="mb-8 mt-4 h-px bg-border" />

        <div className="flex flex-col gap-6">
          {orderedFields.map((fieldId) => (
            <DesktopFieldRow key={fieldId} state={state} fieldId={fieldId} onCommit={onCommit} />
          ))}
        </div>

        <AttachmentsSection
          attachments={state.contact.attachments}
          linksLoading={state.history.status === "loading"}
        />

        <div className="mb-8 mt-8 h-px bg-border" />
        <ActivitySections state={state} />
      </div>
    ) : (
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6">
        <div data-contact-field={CONTACT_FIELD_IDS.name}>
          {editableName ? (
            <label htmlFor={nameId} className="sr-only">
              {CONTACT_FIELD_LABEL.name}
            </label>
          ) : (
            <span className="sr-only">{CONTACT_FIELD_LABEL.name}</span>
          )}
          {editableName ? (
            <ManageContactFieldEditor
              contact={state.contact}
              fieldId={CONTACT_FIELD_IDS.name}
              locations={state.locations}
              resolvers={state.resolvers}
              onCommit={onCommit}
              inputId={nameId}
              appearance="title"
            />
          ) : (
            <p className="text-[22px] font-bold text-[var(--program-text)]">{state.contact.name}</p>
          )}
        </div>

        <div className="flex flex-col gap-6">
          {orderedFields.map((fieldId) => (
            <PhoneFieldRow key={fieldId} state={state} fieldId={fieldId} onCommit={onCommit} />
          ))}
        </div>

        <AttachmentsSection
          attachments={state.contact.attachments}
          linksLoading={state.history.status === "loading"}
        />

        <ActivitySections state={state} />
      </div>
    )

  if (layout === "phone") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4" data-contact-record-fields="">
          {fields}
        </div>
        {showComments ? (
          <div className="min-h-[280px] shrink-0 border-t border-border" data-contact-record-comments="">
            <ContactCommentsPane
              contactName={state.contact.name}
              comments={state.comments}
              canComment={state.capabilities.canComment}
              actions={commentActions}
            />
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1">
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-10 pb-10 pt-8" data-contact-record-fields="">
        {fields}
      </div>
      {showComments ? (
        <div className="flex w-[304px] shrink-0" data-contact-record-comments="">
          <ContactCommentsPane
            contactName={state.contact.name}
            comments={state.comments}
            canComment={state.capabilities.canComment}
            actions={commentActions}
          />
        </div>
      ) : null}
    </div>
  )
}
