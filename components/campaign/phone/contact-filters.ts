/**
 * The phone's contact filters: what can be chosen, what it matches and how it reads.
 *
 * There are no condition groups to build here. A field holds one choice — a date
 * range, some names, some words — and one switch says whether a contact has to
 * match all of the chosen fields or any of them. Underneath, that choice becomes
 * the desktop grid's own filter tree and is evaluated by the same function, so
 * "contains", "is" and "is empty" cannot mean one thing on a phone and another
 * in a saved view.
 *
 * Pure and React-free.
 */

import {
  ASSIGN_FIELD_TYPES,
  ASSIGNED_TO_COLUMN_ID,
  assignColumnText,
  CENTRE_COLUMN_ID,
  COLLECTED_BY_COLUMN_ID,
  contactLocationNames,
  GENDER_COLUMN_ID,
  INITIAL_CONTACT_COLUMN_ID,
  LANGUAGE_COLUMN_ID,
  LEVEL_COLUMN_ID,
  LOCATION_COLUMN_ID,
  NOTES_COLUMN_ID,
  RECENT_STATUS_COLUMN_ID,
  type AssignDataColumnId,
  type LocationNames,
} from "@/components/campaign/assign-contacts-columns"
import type { AssignableContactView } from "@/components/campaign/assign-contacts-types"
import { matchingQuickRange, sayRange, type DayRange } from "@/components/campaign/phone/step-dates"
import type { GridFilterConnective } from "@/components/grid/grid-filter-operators"
import {
  conditionNode,
  createFilterGroup,
  evaluateFilterGroup,
  groupNode,
  type GridFilterGroup,
  type GridFilterNode,
} from "@/components/grid/grid-filter-tree"
import type { GridFieldType } from "@/components/grid/grid-types"
import { DISPOSITION_OPTIONS } from "@/lib/dialer/disposition"

export type ListFilterId =
  | typeof COLLECTED_BY_COLUMN_ID
  | typeof LOCATION_COLUMN_ID
  | typeof RECENT_STATUS_COLUMN_ID
  | typeof ASSIGNED_TO_COLUMN_ID
  | typeof CENTRE_COLUMN_ID
  | typeof LEVEL_COLUMN_ID
  | typeof GENDER_COLUMN_ID
  | typeof LANGUAGE_COLUMN_ID

export type ContactFilterId =
  | typeof INITIAL_CONTACT_COLUMN_ID
  | typeof NOTES_COLUMN_ID
  | ListFilterId

interface FieldBase {
  title: string
  /** Kept behind "More" until it is used. */
  extra?: boolean
}

export interface DateField extends FieldBase {
  id: typeof INITIAL_CONTACT_COLUMN_ID
  kind: "date"
}

export interface WordsField extends FieldBase {
  id: typeof NOTES_COLUMN_ID
  kind: "words"
}

export interface ListField extends FieldBase {
  id: ListFilterId
  kind: "list"
  /** What a contact with nothing in this field is listed as. */
  blank: string
  /** "3 people", once there are too many values to name. */
  many: string
  /** The values are names, which mean little without the field's title in front. */
  named?: boolean
}

export type ContactFilterField = DateField | WordsField | ListField

/** One entry for each column of the desktop list. Name and phone are the search box. */
export const CONTACT_FILTER_FIELDS: readonly ContactFilterField[] = [
  { id: INITIAL_CONTACT_COLUMN_ID, title: "Initial contact", kind: "date" },
  { id: COLLECTED_BY_COLUMN_ID, title: "Collected by", kind: "list", blank: "Not recorded", many: "people", named: true },
  { id: NOTES_COLUMN_ID, title: "Notes", kind: "words" },
  { id: LOCATION_COLUMN_ID, title: "Location", kind: "list", blank: "Not recorded", many: "locations" },
  { id: RECENT_STATUS_COLUMN_ID, title: "Recent status", kind: "list", blank: "No calls yet", many: "statuses" },
  { id: ASSIGNED_TO_COLUMN_ID, title: "Assigned to", kind: "list", blank: "Without a caller", many: "callers", named: true },
  { id: CENTRE_COLUMN_ID, title: "Centre", kind: "list", blank: "Not recorded", many: "centres", named: true, extra: true },
  { id: LEVEL_COLUMN_ID, title: "Level", kind: "list", blank: "Not recorded", many: "levels", extra: true },
  { id: GENDER_COLUMN_ID, title: "Gender", kind: "list", blank: "Not recorded", many: "chosen", extra: true },
  { id: LANGUAGE_COLUMN_ID, title: "Language", kind: "list", blank: "Not recorded", many: "languages", extra: true },
]

const FIELD_BY_ID = new Map(CONTACT_FILTER_FIELDS.map((field) => [field.id, field] as const))

/** The value a list filter stores for "nothing recorded". */
export const BLANK = ""

export interface ContactFilters {
  initialContact: DayRange | null
  /** One entry for each box on the Notes screen; an empty one is a box not filled in yet. */
  notes: string[]
  /** Whether the notes must contain all of the words or any of them. */
  notesMatch: GridFilterConnective
  lists: Partial<Record<ListFilterId, string[]>>
  /** Whether a contact must match all of the filters or any of them. */
  match: GridFilterConnective
}

export const NO_FILTERS: ContactFilters = {
  initialContact: null,
  notes: [],
  notesMatch: "any",
  lists: {},
  match: "all",
}

/** Adding to a running campaign starts from the contacts nobody is calling yet. */
export const WITHOUT_A_CALLER: ContactFilters = {
  ...NO_FILTERS,
  lists: { [ASSIGNED_TO_COLUMN_ID]: [BLANK] },
}

/** The fields offered: who has a contact is only a question once a campaign is running. */
export function filterFieldsFor(running: boolean): ContactFilterField[] {
  return CONTACT_FILTER_FIELDS.filter((field) => running || field.id !== ASSIGNED_TO_COLUMN_ID)
}

/** The words typed so far, trimmed, without empty boxes or repeats. */
export function noteWords(filters: ContactFilters): string[] {
  const seen = new Set<string>()
  const words: string[] = []

  for (const entry of filters.notes) {
    const word = entry.trim()
    const key = word.toLowerCase()

    if (word.length > 0 && !seen.has(key)) {
      seen.add(key)
      words.push(word)
    }
  }

  return words
}

export function isFilterOn(filters: ContactFilters, id: ContactFilterId): boolean {
  switch (id) {
    case INITIAL_CONTACT_COLUMN_ID:
      return Boolean(filters.initialContact?.from || filters.initialContact?.to)
    case NOTES_COLUMN_ID:
      return noteWords(filters).length > 0
    default:
      return (filters.lists[id]?.length ?? 0) > 0
  }
}

/**
 * The filters in use, in the order they are shown.
 *
 * "Assigned to" comes first and stands apart: it is about the campaign rather
 * than the person, so it always holds and the all/any switch does not cover it.
 */
export function activeFilters(filters: ContactFilters): {
  always: ContactFilterField[]
  joined: ContactFilterField[]
} {
  const active = CONTACT_FILTER_FIELDS.filter((field) => isFilterOn(filters, field.id))

  return {
    always: active.filter((field) => field.id === ASSIGNED_TO_COLUMN_ID),
    joined: active.filter((field) => field.id !== ASSIGNED_TO_COLUMN_ID),
  }
}

export function activeFilterCount(filters: ContactFilters): number {
  const { always, joined } = activeFilters(filters)

  return always.length + joined.length
}

export function clearFilter(filters: ContactFilters, id: ContactFilterId): ContactFilters {
  switch (id) {
    case INITIAL_CONTACT_COLUMN_ID:
      return { ...filters, initialContact: null }
    case NOTES_COLUMN_ID:
      return { ...filters, notes: [] }
    default: {
      const lists = { ...filters.lists }
      delete lists[id]

      return { ...filters, lists }
    }
  }
}

export function toggleListValue(filters: ContactFilters, id: ListFilterId, value: string): ContactFilters {
  const chosen = filters.lists[id] ?? []
  const next = chosen.includes(value) ? chosen.filter((entry) => entry !== value) : [...chosen, value]

  return next.length > 0 ? { ...filters, lists: { ...filters.lists, [id]: next } } : clearFilter(filters, id)
}

/**
 * The filters as they are kept once a sheet is left: boxes nobody filled in are
 * dropped, and "any" goes back to the usual once there is nothing left to join,
 * so it cannot come back unasked with the next filter.
 */
export function settleFilters(filters: ContactFilters): ContactFilters {
  const notes = noteWords(filters)
  const settled = { ...filters, notes }

  return {
    ...settled,
    notesMatch: notes.length > 1 ? filters.notesMatch : NO_FILTERS.notesMatch,
    match: activeFilters(settled).joined.length > 1 ? filters.match : NO_FILTERS.match,
  }
}

function fieldNode(filters: ContactFilters, id: ContactFilterId): GridFilterNode {
  if (id === INITIAL_CONTACT_COLUMN_ID) {
    const { from, to } = filters.initialContact ?? { from: null, to: null }

    return conditionNode(
      from && to
        ? { columnId: id, operator: "within", value: `${from}..${to}` }
        : from
          ? { columnId: id, operator: "onOrAfter", value: from }
          : { columnId: id, operator: "onOrBefore", value: to ?? "" },
    )
  }

  if (id === NOTES_COLUMN_ID) {
    return groupNode(
      createFilterGroup(
        filters.notesMatch,
        noteWords(filters).map((word) => conditionNode({ columnId: id, operator: "contains", value: word })),
      ),
    )
  }

  return groupNode(
    createFilterGroup(
      "any",
      (filters.lists[id] ?? []).map((value) =>
        conditionNode(
          value === BLANK
            ? { columnId: id, operator: "isEmpty", value: "" }
            : { columnId: id, operator: "is", value },
        ),
      ),
    ),
  )
}

/** The choice as the grid's filter tree. */
export function contactFilterTree(filters: ContactFilters): GridFilterGroup {
  const { always, joined } = activeFilters(filters)

  return createFilterGroup("all", [
    ...always.map((field) => fieldNode(filters, field.id)),
    groupNode(
      createFilterGroup(
        filters.match,
        joined.map((field) => fieldNode(filters, field.id)),
      ),
    ),
  ])
}

const FIELD_TYPE_BY_ID: ReadonlyMap<string, GridFieldType> = new Map(Object.entries(ASSIGN_FIELD_TYPES))

/**
 * Whether a contact matches, as a function to run over the whole list.
 *
 * Locations are read one by one rather than as the joined text the grid shows:
 * choosing "Adyar" has to find a contact who is in Adyar and in Velachery too.
 */
export function contactFilterTest(
  filters: ContactFilters,
  locationNames: LocationNames,
): (contact: AssignableContactView) => boolean {
  if (activeFilterCount(filters) === 0) {
    return () => true
  }

  const tree = contactFilterTree(filters)

  return (contact) =>
    evaluateFilterGroup(
      tree,
      (columnId) =>
        columnId === LOCATION_COLUMN_ID
          ? contactLocationNames(contact, locationNames)
          : assignColumnText(contact, columnId as AssignDataColumnId, locationNames),
      FIELD_TYPE_BY_ID,
    )
}

/**
 * Whether a contact is who was typed: part of the name, or part of the number
 * however either of them is spaced.
 */
export function contactSearchTest(search: string): (contact: Pick<AssignableContactView, "name" | "phone">) => boolean {
  const text = search.trim().replace(/\s+/g, " ").toLowerCase()

  if (text.length === 0) {
    return () => true
  }

  const digits = searchedDigits(search)

  return (contact) => {
    if (contact.name.trim().replace(/\s+/g, " ").toLowerCase().includes(text)) {
      return true
    }

    if (digits === null) {
      return false
    }

    const phone = contact.phone.replace(/\D/g, "")

    // A number typed with its country code still finds one stored without it.
    return phone.includes(digits) || (digits.length > 10 && phone.length >= 10 && digits.endsWith(phone))
  }
}

/** The digits of a search that is a phone number, or `null` for a name. */
export function searchedDigits(search: string): string | null {
  const digits = search.replace(/\D/g, "")

  return digits.length > 0 && /^[\d\s+()./-]+$/.test(search.trim()) ? digits : null
}

export interface ListOption {
  value: string
  label: string
}

const STATUS_ORDER = new Map(DISPOSITION_OPTIONS.map((option, index) => [option.label, index] as const))

/**
 * What a list filter offers: the values the contacts actually hold, plus any
 * chosen one that no contact holds any more, so it can still be unticked.
 *
 * Nothing recorded comes first where that is a useful question of its own —
 * nobody has called them, nobody is calling them — and last everywhere else.
 */
export function listOptions(
  contacts: readonly AssignableContactView[],
  field: ListField,
  filters: ContactFilters,
  locationNames: LocationNames,
  yourName: string,
): ListOption[] {
  const labelByKey = new Map<string, string>()

  const add = (value: string) => {
    const text = value.trim()
    const key = text.toLowerCase()

    // Names are compared without regard to case, so "divya" and "Divya" are one option.
    if (!labelByKey.has(key)) {
      labelByKey.set(key, text)
    }
  }

  for (const value of filters.lists[field.id] ?? []) {
    add(value)
  }

  for (const contact of contacts) {
    if (field.id === LOCATION_COLUMN_ID) {
      const names = contactLocationNames(contact, locationNames)
      names.forEach(add)

      if (names.length === 0) {
        add(BLANK)
      }
    } else {
      add(assignColumnText(contact, field.id, locationNames))
    }
  }

  const blankFirst = field.id === RECENT_STATUS_COLUMN_ID || field.id === ASSIGNED_TO_COLUMN_ID
  const you = yourName.trim().toLowerCase()

  const rank = (value: string): number => {
    if (value === BLANK) {
      return blankFirst ? -2 : Number.MAX_SAFE_INTEGER
    }

    if (field.id === COLLECTED_BY_COLUMN_ID && value.toLowerCase() === you) {
      return -1
    }

    return field.id === RECENT_STATUS_COLUMN_ID ? STATUS_ORDER.get(value) ?? STATUS_ORDER.size : 0
  }

  return [...labelByKey.values()]
    .sort((left, right) => rank(left) - rank(right) || left.localeCompare(right, "en", { numeric: true }))
    .map((value) => ({
      value,
      label:
        value === BLANK
          ? field.blank
          : field.id === COLLECTED_BY_COLUMN_ID && value.toLowerCase() === you
            ? `${value} (you)`
            : value,
    }))
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1)
}

/** What is chosen, in as few words as it can be said: "Last 30 days", "Divya S or not recorded". */
export function filterValueText(filters: ContactFilters, field: ContactFilterField, today: string): string {
  if (!isFilterOn(filters, field.id)) {
    return ""
  }

  if (field.kind === "date") {
    return sayRange(filters.initialContact ?? { from: null, to: null }, today)
  }

  if (field.kind === "words") {
    const words = noteWords(filters)
    const all = filters.notesMatch === "all"

    return words.length > 2
      ? `${all ? "all" : "any of"} ${words.length} words`
      : words.join(all ? " and " : " or ")
  }

  const values = filters.lists[field.id] ?? []

  return values.length > 2
    ? `${values.length} ${field.many}`
    : values
        .map((value, index) => (value === BLANK ? (index > 0 ? lowerFirst(field.blank) : field.blank) : value))
        .join(" or ")
}

/** The same thing where the field's title is not beside it, so it has to stand alone. */
export function filterChipText(filters: ContactFilters, field: ContactFilterField, today: string): string {
  const value = filterValueText(filters, field, today)

  if (field.kind === "date") {
    const quick = matchingQuickRange(filters.initialContact ?? { from: null, to: null }, today)
    const text = quick || !filters.initialContact?.from || !filters.initialContact.to ? lowerFirst(value) : value

    return `${field.title}: ${text}`
  }

  if (field.kind === "words") {
    return `${field.title}: ${value}`
  }

  const values = filters.lists[field.id] ?? []

  if (values.length === 1 && values[0] === BLANK) {
    // "No calls yet" and "Without a caller" say what they are about; "Not recorded" does not.
    return field.blank === "Not recorded" ? `${field.title}: ${lowerFirst(field.blank)}` : field.blank
  }

  const needsTitle =
    field.named === true ||
    values.length > 2 ||
    (field.blank === "Not recorded" && values.includes(BLANK))

  return needsTitle ? `${field.title}: ${value}` : value
}

export function filterFieldById(id: ContactFilterId): ContactFilterField {
  return FIELD_BY_ID.get(id)!
}
