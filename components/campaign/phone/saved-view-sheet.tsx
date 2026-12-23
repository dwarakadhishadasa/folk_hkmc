"use client"

import { useMemo } from "react"

import type { LocationNames } from "@/components/campaign/assign-contacts-columns"
import type { AssignableContactView } from "@/components/campaign/assign-contacts-types"
import { BottomSheet } from "@/components/campaign/phone/bottom-sheet"
import { readSavedView } from "@/components/campaign/phone/saved-view-list"
import { OPTION_ROW, TickMark } from "@/components/campaign/phone/step-ui"
import type { SavedGridView } from "@/components/grid/saved-view-types"
import { formatCount } from "@/lib/dashboard/format"

/** The views saved on a computer, one tap each. */
export function SavedViewSheet({
  open,
  onClose,
  ...choices
}: {
  open: boolean
  onClose: () => void
  views: SavedGridView[]
  /** `null` for the whole list. */
  viewId: string | null
  onChoose: (viewId: string | null) => void
  contacts: readonly AssignableContactView[]
  locationNames: LocationNames
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Saved views">
      <ViewChoices {...choices} />
    </BottomSheet>
  )
}

/** On its own so that the counts are worked out when the sheet opens, not on every tap in the list behind it. */
function ViewChoices({
  views,
  viewId,
  onChoose,
  contacts,
  locationNames,
}: {
  views: SavedGridView[]
  viewId: string | null
  onChoose: (viewId: string | null) => void
  contacts: readonly AssignableContactView[]
  locationNames: LocationNames
}) {
  const choices = useMemo(
    () => [
      { id: null, name: "All contacts", count: contacts.length },
      ...views.map((view) => ({
        id: view.id,
        name: view.name,
        count: contacts.filter(readSavedView(view.config, locationNames).shows).length,
      })),
    ],
    [views, contacts, locationNames],
  )

  return (
    <>
      {choices.map((choice) => (
        <button
          key={choice.id ?? "all"}
          type="button"
          aria-current={choice.id === viewId ? "true" : undefined}
          onClick={() => onChoose(choice.id)}
          className={OPTION_ROW}
        >
          <TickMark on={choice.id === viewId} round />
          <span className="min-w-0 flex-1 py-2">{choice.name}</span>
          <span className="shrink-0 text-sm text-muted-foreground">
            {formatCount(choice.count)}
            <span className="sr-only"> {choice.count === 1 ? "contact" : "contacts"}</span>
          </span>
        </button>
      ))}
      <p className="pt-3.5 text-[13px] leading-[18px] text-muted-foreground">
        For anything more detailed, save a view on a computer. It shows up here.
      </p>
    </>
  )
}
