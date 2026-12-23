"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { ChevronRight } from "lucide-react"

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
import { preloadContactRecordFrames } from "@/components/contacts/contact-record-provider"
import { cn } from "@/lib/utils"

/** The height of a contact with nothing extra to say; the real one is measured once it is drawn. */
const ROW_HEIGHT = 64

/**
 * The contacts to tick, a screenful at a time.
 *
 * A programme has more contacts than a phone can draw at once without stuttering,
 * so only the ones in sight exist. The tick box at the start of a row picks the
 * contact; the rest of the row opens their details.
 */
export function ContactList({
  contacts,
  picked,
  onToggle,
  onOpen,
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
  onOpen: (contactId: string, trigger: HTMLElement) => void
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
            <div
              key={row.key}
              ref={virtualizer.measureElement}
              data-index={row.index}
              className={cn(
                "absolute top-0 left-0 flex min-h-16 w-full items-stretch border-b border-border",
                isPicked && "bg-[var(--grid-selected)]",
              )}
              style={{ transform: `translateY(${row.start}px)` }}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={isPicked}
                aria-label={contact.name}
                onClick={() => onToggle(contact.contactId)}
                className={cn("flex w-14 shrink-0 items-center justify-center", FOCUS_RING)}
              >
                <TickMark on={isPicked} />
              </button>
              <button
                type="button"
                aria-haspopup="dialog"
                onPointerEnter={preloadContactRecordFrames}
                onFocus={preloadContactRecordFrames}
                onClick={(event) => onOpen(contact.contactId, event.currentTarget)}
                className={cn("flex min-w-0 flex-1 items-center gap-2 py-2.5 pr-3 text-left", FOCUS_RING)}
              >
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
                <ChevronRight aria-hidden="true" className="size-[18px] shrink-0 text-muted-foreground" />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
