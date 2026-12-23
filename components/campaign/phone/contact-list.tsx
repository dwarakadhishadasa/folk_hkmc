"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"

import type { LocationNames } from "@/components/campaign/assign-contacts-columns"
import type { AssignableContactView } from "@/components/campaign/assign-contacts-types"
import type { ContactFilterField } from "@/components/campaign/phone/contact-filters"
import { FOCUS_RING, STEP_ENTER, TickMark } from "@/components/campaign/phone/step-ui"
import {
  contactFilterLine,
  contactLine,
  contactNote,
  hasNotesFilter,
  isDoNotCall,
} from "@/components/campaign/phone/step-words"
import { cn } from "@/lib/utils"

/** The height of a contact with nothing extra to say; the real one is measured once it is drawn. */
const ROW_HEIGHT = 64

/**
 * The contacts to tick, a screenful at a time.
 *
 * A programme has more contacts than a phone can draw at once without stuttering,
 * so only the ones in sight exist. Each row is one large tick box.
 */
export function ContactList({
  contacts,
  picked,
  onToggle,
  filterFields,
  locationNames,
  today,
  showsPhone,
  listKey,
  initialOffset = 0,
  onLeave,
  className,
}: {
  contacts: readonly AssignableContactView[]
  picked: ReadonlySet<string>
  onToggle: (contactId: string) => void
  /** The filters in use: a row says what it holds in them. */
  filterFields: readonly ContactFilterField[]
  locationNames: LocationNames
  today: string
  /** The search is a number, so the rows show theirs. */
  showsPhone: boolean
  /** Changes with what is being looked for, and takes the list back to its top. */
  listKey: string
  initialOffset?: number
  /** Told how far the list was scrolled when it goes, so coming back can start there. */
  onLeave?: (offset: number) => void
  className?: string
}) {
  // In state rather than a ref: setting it renders again, and that render is
  // what gives the virtualizer something to listen to.
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null)
  const shownKey = useRef(listKey)
  const showsNotes = hasNotesFilter(filterFields)

  const virtualizer = useVirtualizer({
    count: contacts.length,
    getScrollElement: () => scrollElement,
    getItemKey: (index) => contacts[index].contactId,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
    initialRect: { width: 390, height: 640 },
    initialOffset,
  })

  useEffect(() => {
    if (shownKey.current !== listKey) {
      shownKey.current = listKey
      scrollElement?.scrollTo({ top: 0 })
    }
  }, [listKey, scrollElement])

  // A layout effect: by the time an ordinary one is cleaned up, the list has left the page.
  useLayoutEffect(() => {
    if (!scrollElement || !onLeave) {
      return
    }

    return () => onLeave(scrollElement.scrollTop)
  }, [scrollElement, onLeave])

  return (
    <div
      ref={setScrollElement}
      role="group"
      aria-label="Contacts"
      className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", STEP_ENTER, className)}
    >
      <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
        {virtualizer.getVirtualItems().map((row) => {
          const contact = contacts[row.index]
          const isPicked = picked.has(contact.contactId)
          const extra = [
            ...(showsPhone ? [contact.phone] : []),
            contactFilterLine(contact, filterFields, locationNames, today),
          ]
            .filter(Boolean)
            .join(" · ")
          const note = showsNotes ? contactNote(contact) : null

          return (
            <button
              key={row.key}
              ref={virtualizer.measureElement}
              data-index={row.index}
              type="button"
              role="checkbox"
              aria-checked={isPicked}
              onClick={() => onToggle(contact.contactId)}
              className={cn(
                "absolute top-0 left-0 flex min-h-16 w-full items-center gap-3.5 border-b border-border px-4 py-2.5 text-left",
                isPicked && "bg-[var(--grid-selected)]",
                FOCUS_RING,
              )}
              style={{ transform: `translateY(${row.start}px)` }}
            >
              <TickMark on={isPicked} />
              <span className="flex min-w-0 flex-1 flex-col text-[13px] leading-[18px]">
                <span className="line-clamp-2 text-base leading-[22px] font-medium">{contact.name}</span>
                <span className={cn("truncate", isDoNotCall(contact) ? "text-destructive" : "text-muted-foreground")}>
                  {contactLine(contact, locationNames, today)}
                </span>
                {extra ? <span className="truncate text-muted-foreground">{extra}</span> : null}
                {note ? <span className="truncate">Note: {note}</span> : null}
              </span>
              {contact.assignedCallerName ? (
                <span className="max-w-[38%] shrink-0 truncate rounded-full bg-[var(--grid-linked-bg)] px-2.5 py-1 text-xs leading-4 text-[var(--grid-linked-fg)]">
                  With {contact.assignedCallerName}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
