import "server-only"

import {
  findActivePreacherForLocation,
  findLongestServingAdmin,
  listActivePreachers,
  listLocations,
  type StaffUser,
} from "@/lib/supabase/data"

/** One choice in the public Register page's "Closest Center" list. */
export interface RegistrationCenter {
  id: string
  name: string
}

export interface RegistrationRoute {
  /** The center the person chose, while the program still runs it. */
  locationId?: string
  assignedPreacherUserId?: string
}

async function listCenters(): Promise<RegistrationCenter[]> {
  const locations = await listLocations()

  return locations
    .filter((location) => location.status !== "Inactive")
    .map(({ id, name }) => ({ id, name }))
}

/**
 * The choices for the page. A list that cannot be read is an empty one, which
 * leaves the field out: a person can always register.
 */
export async function loadRegistrationCenters(): Promise<RegistrationCenter[]> {
  try {
    return await listCenters()
  } catch (error) {
    console.error("[register] the center list could not be read", error)
    return []
  }
}

/** Who takes a person whose center has no active Preacher, or who named no center. */
async function findStandIn(): Promise<StaffUser | null> {
  const preachers = await listActivePreachers()

  return preachers.length === 1 ? preachers[0] : findLongestServingAdmin()
}

/**
 * The center and the preacher of somebody who registers without a session link.
 *
 * A contact without a preacher is in nobody's Contacts, so the search goes on
 * while anybody is left: the center's Preacher, the program's only Preacher, the
 * Admin. A center that closed since the page was opened counts as none chosen,
 * because a registration sent offline can arrive days later.
 */
export async function routePublicRegistration(chosenCenterId: string | undefined): Promise<RegistrationRoute> {
  const center = (await listCenters()).find(({ id }) => id === chosenCenterId)
  const preacher = (center && (await findActivePreacherForLocation(center.id))) || (await findStandIn())

  return { locationId: center?.id, assignedPreacherUserId: preacher?.id }
}
