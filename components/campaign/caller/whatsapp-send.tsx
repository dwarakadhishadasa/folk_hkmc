"use client"

import { Check } from "lucide-react"

import { formatMessageSentAt } from "@/components/campaign/campaign-format"
import { WhatsAppIcon } from "@/components/whatsapp-icon"
import { cn } from "@/lib/utils"

/** The campaign's message for the contact on screen. */
export interface ContactMessage {
  firstName: string
  /** The chat, with the message typed until it is marked as sent. */
  href: string
  sentAt: string | null
  onSent: () => void
  onNotSent: () => void
}

/**
 * Opens the contact's chat in the caller's own WhatsApp, where they press Send.
 *
 * A real link, because phones hand only those straight to the app. FOLK cannot
 * see the chat, so the tap itself counts as sent and "Not sent?" takes it back.
 */
export function WhatsAppButton({
  message,
  isSuggested = false,
}: {
  message: ContactMessage
  isSuggested?: boolean
}) {
  const isSent = message.sentAt !== null

  return (
    <a
      href={message.href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={isSent ? undefined : message.onSent}
      aria-label={
        isSent
          ? `Sent. Open the WhatsApp chat with ${message.firstName}`
          : `WhatsApp: open the message for ${message.firstName}`
      }
      className={cn(
        "flex h-14 w-[132px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#D3DBE6] bg-card text-[15px] font-semibold text-[var(--program-text)] transition-colors hover:bg-[var(--secondary)] focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:ring-offset-2 focus-visible:outline-none max-[359px]:w-14 dark:border-white/26",
        isSuggested && "border-2 border-[var(--program-primary)] dark:border-[var(--program-primary)]",
      )}
    >
      <WhatsAppIcon className="size-[22px]" />
      <span className="max-[359px]:hidden">{isSent ? "Sent" : "WhatsApp"}</span>
      {isSent ? (
        <Check
          className="-ml-[3px] size-4 text-[#15803D] motion-safe:animate-in motion-safe:zoom-in-50 dark:text-[#4ADE80]"
          strokeWidth={3}
          aria-hidden="true"
        />
      ) : null}
    </a>
  )
}

export function MessageSentLine({ sentAt, onNotSent }: { sentAt: string; onNotSent: () => void }) {
  return (
    <p className="mb-2.5 flex items-center justify-center gap-1.5 text-[12px] leading-4 text-[var(--muted-foreground)]">
      <span role="status">Marked as sent {formatMessageSentAt(sentAt)}</span>
      <span aria-hidden="true">·</span>
      <button
        type="button"
        onClick={onNotSent}
        className="relative rounded-sm font-semibold text-[var(--program-text)] underline underline-offset-[3px] after:absolute after:-inset-x-3 after:-top-[18px] after:-bottom-2.5 focus-visible:ring-2 focus-visible:ring-[var(--program-primary)] focus-visible:outline-none"
      >
        Not sent?
      </button>
    </p>
  )
}
