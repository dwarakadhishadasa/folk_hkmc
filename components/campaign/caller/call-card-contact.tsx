"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { ChevronRight } from "lucide-react"

import type { ContactRecordPayload, ContactRecordState } from "@/components/contacts/contact-record-types"
import { loadedRecordView } from "@/components/contacts/contact-record-view"
import { useDeviceView } from "@/hooks/use-mobile"

import type { CallerQueueEntry } from "./caller-types"

const ContactRecordPhoneFrame = dynamic(
  () => import("@/components/contacts/contact-record-phone").then((module) => module.ContactRecordPhoneFrame),
  { ssr: false },
)

const LOAD_FAILED = "Unable to load this contact's details. Check your connection and try again."
const NOT_IN_QUEUE = "This contact is no longer in your queue."

const NAME = "font-[family-name:var(--font-poppins)] text-[26px] leading-[1.15] font-semibold tracking-tight"
const TAP_TARGET =
  "rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--program-primary)]"

/**
 * Who is being called. On a phone, the name and the number open their details.
 *
 * A caller may be a volunteer, who cannot open the Contacts tab's record. So
 * this asks for the contact by the assignment, and what comes back is to be
 * looked at, not changed. A larger screen shows the two as plain text.
 */
export function CallCardContact({ entry, copy }: { entry: CallerQueueEntry; copy: React.ReactNode }) {
  const isPhone = useDeviceView() === "mobile"
  const [trigger, setTrigger] = useState<HTMLElement | null>(null)
  const number = entry.phone || "No phone number"

  return (
    <>
      <h2 className={NAME}>
        {isPhone ? (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={(event) => setTrigger(event.currentTarget)}
            className={`flex min-h-11 w-full items-center gap-2 ${TAP_TARGET}`}
          >
            <span className="min-w-0 flex-1 break-words">{entry.contactName}</span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-[var(--muted-foreground)]" />
          </button>
        ) : (
          entry.contactName
        )}
      </h2>

      <div className="mt-2 flex items-center gap-2">
        {isPhone ? (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={`${number}, contact details`}
            onClick={(event) => setTrigger(event.currentTarget)}
            className={`-my-2 min-h-11 min-w-0 flex-1 text-[15px] leading-6 ${TAP_TARGET}`}
          >
            {number}
          </button>
        ) : (
          <p className="flex-1 text-[15px] leading-6">{number}</p>
        )}
        {copy}
      </div>

      {isPhone && trigger ? (
        <CallerContactRecord assignmentId={entry.assignmentId} trigger={trigger} onClose={() => setTrigger(null)} />
      ) : null}
    </>
  )
}

function CallerContactRecord({
  assignmentId,
  trigger,
  onClose,
}: {
  assignmentId: string
  trigger: HTMLElement
  onClose: () => void
}) {
  const [state, setState] = useState<ContactRecordState>({ status: "loading" })

  useEffect(() => {
    const controller = new AbortController()

    const load = async (): Promise<ContactRecordState> => {
      try {
        const response = await fetch(`/api/dialer/caller/assignments/${encodeURIComponent(assignmentId)}/contact`, {
          cache: "no-store",
          signal: controller.signal,
        })

        if (!response.ok) {
          const isGone = response.status === 404 || response.status === 409
          return { status: "error", message: isGone ? NOT_IN_QUEUE : LOAD_FAILED }
        }

        return loadedRecordView((await response.json()) as ContactRecordPayload, null)
      } catch {
        return { status: "error", message: LOAD_FAILED }
      }
    }

    void load().then((next) => {
      if (!controller.signal.aborted) {
        setState(next)
      }
    })

    return () => controller.abort()
  }, [assignmentId])

  return <ContactRecordPhoneFrame viewOnly state={state} onClose={onClose} returnFocusTo={trigger} />
}
