import "server-only"

import { cache } from "react"
import { redirect } from "next/navigation"

import type { ContactsSectionPayload } from "@/components/contacts/contacts-types"
import { AuthzError, getStaffContext, isRoleAllowed, type StaffContext } from "@/lib/authz"
import { OPERATIONAL_ROLES } from "@/lib/staff-roles"
import { loadContactsSectionData } from "@/lib/supabase/manage"

/** The staff context, read once for a layout and the page beneath it. */
const getSectionStaff = cache(() => getStaffContext())

/**
 * The staff member a `/contacts*` page opens for, or a redirect.
 *
 * The role refusal is a redirect to the form rather than the generic auth
 * error: a `Volunteer` keeps the form-only path, and landing them on an error
 * page for a section they were never given would be a punishment for following
 * a link. An Assistant opens the section on their patch; an Assistant without
 * a patch still opens it and sees the section's empty explanation. An
 * unauthenticated request still goes to `/login` with the path it asked for.
 *
 * `redirect()` throws a control-flow error, so each one is called outside a
 * `try` that could swallow it. A redirect logged as a data-load failure reads
 * like an outage in the logs.
 */
export async function requireContactsSectionStaff(params: {
  /** The path, including its query string, to return to after sign-in. */
  redirectTo: string
}): Promise<StaffContext> {
  let staff: StaffContext

  try {
    staff = await getSectionStaff()
  } catch (error) {
    if (error instanceof AuthzError && error.status === 401) {
      redirect(`/login?redirect=${encodeURIComponent(params.redirectTo)}`)
    }

    if (error instanceof AuthzError) {
      redirect("/auth/error?code=staff-authorization-failed")
    }

    throw error
  }

  if (!isRoleAllowed(staff.role, OPERATIONAL_ROLES)) {
    redirect("/contact")
  }

  return staff
}

/** The read every `/contacts*` page performs before it renders. */
export async function loadContactsSectionPage(params: {
  redirectTo: string
}): Promise<{ staff: StaffContext; payload: ContactsSectionPayload }> {
  const staff = await requireContactsSectionStaff(params)

  try {
    const payload = await loadContactsSectionData({ staff })

    return { staff, payload }
  } catch (error) {
    if (error instanceof AuthzError && error.status === 401) {
      redirect(`/login?redirect=${encodeURIComponent(params.redirectTo)}`)
    }

    if (error instanceof AuthzError) {
      redirect("/auth/error?code=staff-authorization-failed")
    }

    console.error("[contacts] section data load failed", error)
    throw error
  }
}
