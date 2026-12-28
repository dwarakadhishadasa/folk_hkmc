import "server-only"

import type { ContactRecordPayload } from "@/components/contacts/contact-record-types"
import type { StaffContext } from "@/lib/authz"
import { requireOpenAssignment } from "@/lib/dialer/caller"
import { CallerAssignmentNotFoundError } from "@/lib/dialer/scope"
import { createSupabaseAdminClient } from "@/lib/supabase/admin"
import {
  loadManageContactCounts,
  loadManageContactHistory,
  loadProgramLocations,
  loadStaffDisplayNames,
  readManageContactRow,
  signManageContactPhotoUrl,
} from "@/lib/supabase/manage"

/**
 * A contact's details for the caller who is about to ring them.
 *
 * Any staff role can be a caller, and a volunteer's own access reaches no
 * contacts at all. So the open assignment is what permits this read, and the
 * service role does it: nothing is read before `requireOpenAssignment` answers.
 *
 * It is for looking at. What staff write to each other about the contact, the
 * files kept with them, payment screenshots among them, and what they answered
 * in other callers' surveys are left out here rather than hidden on the screen.
 */
export async function loadCallerContactRecord(
  staff: StaffContext,
  assignmentId: string,
): Promise<ContactRecordPayload> {
  const { contact_id: contactId } = await requireOpenAssignment(staff, assignmentId)
  const client = createSupabaseAdminClient()

  const [row, counts, activity, locations] = await Promise.all([
    readManageContactRow({ client, programId: staff.programId, contactId }),
    loadManageContactCounts(contactId, client),
    loadManageContactHistory({ staff, contactId, client, withSurveyAnswers: false }),
    loadProgramLocations(staff.programId),
  ])

  if (!row) {
    throw new CallerAssignmentNotFoundError()
  }

  const [staffNames, photoUrl] = await Promise.all([
    loadStaffDisplayNames(
      staff.programId,
      [row.assignedPreacherId, row.collectedById].filter((userId): userId is string => Boolean(userId)),
    ),
    // A photo that cannot be signed costs the photo, never the details.
    signManageContactPhotoUrl(row.photoPath).catch(() => null),
  ])

  return {
    contact: { ...row, ...counts, commentCount: 0, attachments: [] },
    // Only what names this contact's own locations.
    locations: locations.filter((location) => row.locationIds.includes(location.id)),
    locationOptions: [],
    preacherOptions: [],
    staffNames,
    sourceOptions: [],
    booksReadOptions: [],
    history: { ...activity, photoUrl },
    comments: null,
    capabilities: { canEdit: false, canComment: false },
  }
}
