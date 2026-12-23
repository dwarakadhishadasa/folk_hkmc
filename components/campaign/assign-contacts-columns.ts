/**
 * What each column of the campaign contact list is, and what a contact holds in it.
 *
 * The desktop grid and the phone steps both read this, because a saved view is
 * made in one and opened in the other: the view stores column ids and values, so
 * the two have to agree on what `recentStatus` contains and on what an unknown
 * location reads as.
 *
 * Pure and React-free.
 */

import type { AssignableContactView, LocationOption } from "@/components/campaign/assign-contacts-types"
import type { GridFieldType } from "@/components/grid/grid-types"

export const SELECT_COLUMN_ID = "select"
export const NAME_COLUMN_ID = "name"
export const PHONE_COLUMN_ID = "phone"
export const INITIAL_CONTACT_COLUMN_ID = "initialContact"
export const LOCATION_COLUMN_ID = "location"
export const ASSIGNED_TO_COLUMN_ID = "assignedTo"
export const RECENT_STATUS_COLUMN_ID = "recentStatus"
export const COLLECTED_BY_COLUMN_ID = "collectedBy"
export const NOTES_COLUMN_ID = "notes"
export const CENTRE_COLUMN_ID = "centre"
export const LEVEL_COLUMN_ID = "level"
export const GENDER_COLUMN_ID = "gender"
export const LANGUAGE_COLUMN_ID = "language"

/** The columns that hold something about the contact, in the order the grid draws them. */
export const ASSIGN_DATA_COLUMN_IDS = [
  NAME_COLUMN_ID,
  PHONE_COLUMN_ID,
  INITIAL_CONTACT_COLUMN_ID,
  LOCATION_COLUMN_ID,
  ASSIGNED_TO_COLUMN_ID,
  RECENT_STATUS_COLUMN_ID,
  COLLECTED_BY_COLUMN_ID,
  NOTES_COLUMN_ID,
  CENTRE_COLUMN_ID,
  LEVEL_COLUMN_ID,
  GENDER_COLUMN_ID,
  LANGUAGE_COLUMN_ID,
] as const

export type AssignDataColumnId = (typeof ASSIGN_DATA_COLUMN_IDS)[number]

/**
 * Frame 324's grid: the five columns the frame draws, the contact's latest
 * call status across the programme, then the four calling facets the
 * assignment rules actually filter on.
 *
 * The facet columns ship hidden. The frame's own toolbar reports hidden fields,
 * and these are the fields this screen has that the frame's five do not: an
 * operator who wants "everyone in Adyar who speaks Tamil" unhides them and
 * filters without leaving the screen.
 */
export const ASSIGN_COLUMN_IDS = [SELECT_COLUMN_ID, ...ASSIGN_DATA_COLUMN_IDS] as const

export const ASSIGN_HIDDEN_COLUMN_IDS: readonly string[] = [
  CENTRE_COLUMN_ID,
  LEVEL_COLUMN_ID,
  GENDER_COLUMN_ID,
  LANGUAGE_COLUMN_ID,
]

export const ASSIGN_FIELD_TYPES: Record<AssignDataColumnId, GridFieldType> = {
  [NAME_COLUMN_ID]: "text",
  [PHONE_COLUMN_ID]: "text",
  [INITIAL_CONTACT_COLUMN_ID]: "date",
  [LOCATION_COLUMN_ID]: "linked",
  [ASSIGNED_TO_COLUMN_ID]: "text",
  [RECENT_STATUS_COLUMN_ID]: "text",
  [COLLECTED_BY_COLUMN_ID]: "text",
  [NOTES_COLUMN_ID]: "longtext",
  [CENTRE_COLUMN_ID]: "text",
  [LEVEL_COLUMN_ID]: "text",
  [GENDER_COLUMN_ID]: "text",
  [LANGUAGE_COLUMN_ID]: "text",
}

export const UNRESOLVED_LOCATION = "Unknown location"

export type LocationNames = ReadonlyMap<string, string>

export function locationNamesById(locations: readonly LocationOption[]): LocationNames {
  return new Map(locations.map((location) => [location.id, location.name]))
}

/**
 * The contact's locations by name; empty when none is recorded.
 *
 * A contact whose stored id has no row in this programme's lexicon is surfaced
 * as unknown, never silently rendered as "no location".
 */
export function contactLocationNames(
  contact: Pick<AssignableContactView, "locationIds">,
  locationNames: LocationNames,
): string[] {
  const names = contact.locationIds
    .map((id) => locationNames.get(id))
    .filter((name): name is string => typeof name === "string" && name.length > 0)

  return names.length === 0 && contact.locationIds.length > 0 ? [UNRESOLVED_LOCATION] : names
}

/** The text a contact holds in a column; an absent value is the empty string. */
export function assignColumnText(
  contact: AssignableContactView,
  columnId: AssignDataColumnId,
  locationNames: LocationNames,
): string {
  switch (columnId) {
    case NAME_COLUMN_ID:
      return contact.name
    case PHONE_COLUMN_ID:
      return contact.phone
    case INITIAL_CONTACT_COLUMN_ID:
      return contact.initialContact ?? ""
    case LOCATION_COLUMN_ID:
      return contactLocationNames(contact, locationNames).join(", ")
    case ASSIGNED_TO_COLUMN_ID:
      return contact.assignedCallerName ?? ""
    case RECENT_STATUS_COLUMN_ID:
      return contact.recentStatus?.label ?? ""
    case COLLECTED_BY_COLUMN_ID:
      return contact.collectedByName ?? ""
    case NOTES_COLUMN_ID:
      return contact.notes ?? ""
    default:
      return contact.profile[columnId] ?? ""
  }
}
