"use client"

import { useRef } from "react"
import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { WhatsAppIcon } from "@/components/whatsapp-icon"
import {
  CALLER_NAME_TOKEN,
  CONTACT_NAME_TOKEN,
  WHATSAPP_MESSAGE_MAX_LENGTH,
  insertMessageName,
  unknownMessageName,
  whatsAppMessageParts,
} from "@/lib/dialer/whatsapp-message"
import { currentProgramProfile } from "@/lib/current-program"
import { cn } from "@/lib/utils"

const SAMPLE_CONTACT = "Priya"

const NAMES = [
  { token: CONTACT_NAME_TOKEN, label: "Contact's first name" },
  { token: CALLER_NAME_TOKEN, label: "Caller's name" },
]

/** Why this message cannot be saved, in the words the two buttons answer, or `null`. */
export function whatsAppMessageError(message: string): string | null {
  const unknown = unknownMessageName(message)

  return unknown ? `${unknown} is not a name the app can fill in. Use the two buttons above.` : null
}

/** The box a campaign's message is written in, and the two names it can carry. */
export function WhatsAppMessageBox({
  id,
  value,
  onChange,
  className,
  ...props
}: {
  id: string
  value: string
  onChange: (value: string) => void
  /** For the box itself, not the buttons below it. */
  className?: string
  "aria-label"?: string
  "aria-describedby"?: string
}) {
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const isUsedRef = useRef(false)

  const insert = (token: string) => {
    const box = boxRef.current

    if (!box) {
      return
    }

    // A box nobody has clicked in reports its cursor at the start, and a name
    // belongs after what is already written.
    const start = isUsedRef.current ? box.selectionStart : value.length
    const end = isUsedRef.current ? box.selectionEnd : value.length
    const next = insertMessageName(value, token, start, end)

    if (next.message.length > WHATSAPP_MESSAGE_MAX_LENGTH) {
      return
    }

    onChange(next.message)
    requestAnimationFrame(() => {
      box.focus()
      box.setSelectionRange(next.caret, next.caret)
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        {...props}
        ref={boxRef}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={(event) => {
          if (!isUsedRef.current) {
            isUsedRef.current = true
            event.currentTarget.setSelectionRange(value.length, value.length)
          }
        }}
        maxLength={WHATSAPP_MESSAGE_MAX_LENGTH}
        placeholder={`Hare Krishna ${CONTACT_NAME_TOKEN}, this is ${CALLER_NAME_TOKEN} from ${currentProgramProfile.branding.name}…`}
        className={cn(
          "max-h-[280px] min-h-[154px] resize-y rounded-lg py-2.5 text-[var(--program-text)] md:leading-[21px]",
          className,
        )}
      />

      <div className="flex flex-wrap gap-2">
        {NAMES.map(({ token, label }) => (
          <Button
            key={token}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => insert(token)}
            className="rounded-full text-[13px] text-[var(--program-text)] shadow-none max-md:h-11 max-md:px-4 max-md:text-sm"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            {label}
          </Button>
        ))}
      </div>
    </div>
  )
}

/** The message as one contact would get it, so a name that is not filled in shows before it is saved. */
export function WhatsAppMessagePreview({
  message,
  callerName,
  className,
}: {
  message: string
  callerName: string
  className?: string
}) {
  const parts = whatsAppMessageParts(message.trim(), { contactName: SAMPLE_CONTACT, callerName })

  return (
    <div className={cn("flex min-w-0 flex-col gap-3 bg-[#FDF6E0] p-5 dark:bg-[#16181D]", className)}>
      <h3 className="flex items-center gap-2 text-[13px] leading-[22px] font-semibold text-[var(--program-text)]">
        <WhatsAppIcon className="size-[18px]" />
        What {SAMPLE_CONTACT} will see
      </h3>

      {parts.length > 0 ? (
        <>
          <p className="rounded-2xl rounded-tl bg-card px-3.5 py-3 text-[14px] leading-[22px] [overflow-wrap:anywhere] whitespace-pre-wrap text-[var(--program-text)] shadow-[0_1px_2px_rgba(69,26,3,0.12),0_6px_18px_rgba(69,26,3,0.06)] dark:bg-[#2A2D35] dark:shadow-none">
            {parts.map((part, index) =>
              part.kind === "text" ? (
                part.text
              ) : (
                <mark
                  key={index}
                  className={cn(
                    "rounded box-decoration-clone px-1 py-px",
                    part.kind === "name"
                      ? "bg-[#FEF3C7] text-[var(--program-text)] dark:bg-[#4A3B14]"
                      : "bg-[#FDE8EC] text-[#B00030] dark:bg-[#4A1A25] dark:text-[#FDA4AF]",
                  )}
                >
                  {part.text}
                </mark>
              ),
            )}
          </p>
          <p className="text-xs leading-[17px] text-[var(--muted-foreground)]">
            {parts.some((part) => part.kind === "name")
              ? "The marked names change for each person. Everything else goes out as you wrote it."
              : "Everyone gets exactly what you wrote."}
          </p>
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-[#B07A4A] p-4 text-[13px] leading-[19px] text-[var(--muted-foreground)] dark:border-white/30">
          No message. Callers will only see Call, as they do today.
        </p>
      )}
    </div>
  )
}
