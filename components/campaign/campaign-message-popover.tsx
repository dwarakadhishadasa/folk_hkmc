"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, ChevronDown } from "lucide-react"

import {
  WhatsAppMessageBox,
  WhatsAppMessagePreview,
  whatsAppMessageError,
} from "@/components/campaign/whatsapp-message-field"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { WhatsAppIcon } from "@/components/whatsapp-icon"

const SAVED_NOTICE_MS = 2_500

/**
 * The campaign's WhatsApp message, from its own page: the same box and preview
 * as New campaign, because the wording is often fixed after the first calls.
 *
 * Unlike the name and end date beside it, this saves with a button. It goes out
 * to people, so half a sentence must not become the message when focus moves.
 */
export function CampaignMessagePopover({
  campaignId,
  message,
  callerName,
}: {
  campaignId: string
  message: string | null
  callerName: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [stored, setStored] = useState(message ?? "")
  const [draft, setDraft] = useState(stored)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isSaved, setIsSaved] = useState(false)

  useEffect(() => {
    if (!isSaved) {
      return
    }

    const timer = window.setTimeout(() => setIsSaved(false), SAVED_NOTICE_MS)
    return () => window.clearTimeout(timer)
  }, [isSaved])

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (isSaving) {
      return
    }

    const text = draft.trim()
    const problem = whatsAppMessageError(text)
    setError(problem)

    if (problem) {
      return
    }

    setIsSaving(true)

    try {
      const response = await fetch(`/api/dialer/admin/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ whatsAppMessage: text }),
      })
      const payload = (await response.json().catch(() => null)) as { error?: string } | null

      if (!response.ok) {
        setError(payload?.error ?? "Unable to save the message.")
        return
      }

      setStored(text)
      setOpen(false)
      setIsSaved(true)
      router.refresh()
    } catch {
      setError("Unable to reach the server. The message was not saved.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (isSaving) {
          return
        }

        // Opens on what callers have now; closing without saving changes nothing.
        setDraft(stored)
        setError(null)
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-card px-3 text-[13px] font-semibold whitespace-nowrap text-[var(--program-text)] transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
        >
          <WhatsAppIcon className="size-[18px]" />
          {/* "Saved" takes the words' place for a moment, so nothing beside it moves. */}
          <span className="grid *:[grid-area:1/1]">
            <span className={isSaved ? "invisible" : undefined}>
              {stored ? "WhatsApp message" : "Add WhatsApp message"}
            </span>
            {isSaved ? (
              <span className="flex items-center gap-1.5 text-[#14783A] dark:text-[#4ADE80]">
                <Check className="size-4" strokeWidth={2.6} aria-hidden="true" />
                Saved
              </span>
            ) : null}
          </span>
          <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-[var(--muted-foreground)]" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        side="bottom"
        collisionPadding={8}
        className="max-h-(--radix-popover-content-available-height) w-[min(744px,calc(100vw-1rem))] overflow-y-auto rounded-[14px] p-0"
      >
        <form onSubmit={handleSubmit} noValidate className="flex flex-col md:flex-row">
          <div className="flex min-w-0 flex-1 flex-col gap-4 p-5">
            <div>
              <h2 className="font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-[var(--program-text)]">
                WhatsApp message
              </h2>
              <p id="campaign-message-help" className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                Callers get the new wording with their next contact.
              </p>
            </div>

            <WhatsAppMessageBox
              id="campaign-message"
              aria-label="WhatsApp message"
              aria-describedby="campaign-message-help"
              value={draft}
              onChange={(next) => {
                setDraft(next)
                setError(null)
              }}
            />

            {error ? (
              <p role="alert" className="text-[13px] text-[var(--destructive)]">
                {error}
              </p>
            ) : null}

            <Button type="submit" disabled={isSaving} className="h-10 w-full">
              {isSaving ? "Saving…" : draft.trim() ? "Save message" : "Save without a message"}
            </Button>
          </div>

          <WhatsAppMessagePreview
            message={draft}
            callerName={callerName}
            className="md:w-[320px] md:shrink-0"
          />
        </form>
      </PopoverContent>
    </Popover>
  )
}
