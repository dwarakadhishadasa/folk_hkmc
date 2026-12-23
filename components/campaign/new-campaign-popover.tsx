"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import {
  AssignContactsLoading,
  AssignHeaderSkeleton,
} from "@/apps/folk/app/_components/loading/assign-contacts-loading"
import { CampaignDateField } from "@/components/campaign/campaign-date-field"
import {
  WhatsAppMessageBox,
  WhatsAppMessagePreview,
  whatsAppMessageError,
} from "@/components/campaign/whatsapp-message-field"
import { DestinationLoading } from "@/components/destination-loading"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

interface CreateCampaignResponse {
  campaign?: { id?: string }
  error?: string
}

/**
 * Frame 212's first step, in a popover: name the campaign, choose when it ends
 * and, if callers should have one, write its WhatsApp message. Everything else
 * about the campaign is edited on its own screen once it exists.
 *
 * Both Overview entry points (`New campaign` and the empty state's `Create
 * campaign`) render this same control, so the two paths cannot drift.
 *
 * The assign screen's loading frame shows from the click; a failed create brings
 * the form back with its values and the error.
 */
export function NewCampaignPopover({
  label,
  today,
  callerName,
}: {
  label: string
  /** The programme day, so the picker cannot choose a day before it. */
  today: string
  /** Stands in for the caller in the message preview. */
  callerName: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [campaignDate, setCampaignDate] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isOpening, startOpening] = useTransition()
  const busy = isSaving || isOpening

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    if (busy) {
      return
    }

    if (!name.trim()) {
      setError("Enter a campaign name.")
      return
    }

    if (!campaignDate) {
      setError("Choose a campaign end date.")
      return
    }

    const messageError = whatsAppMessageError(message)
    if (messageError) {
      setError(messageError)
      return
    }

    setIsSaving(true)

    try {
      const response = await fetch("/api/dialer/admin/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: null,
          campaignDate,
          whatsAppMessage: message,
        }),
      })
      const payload = (await response.json().catch(() => null)) as CreateCampaignResponse | null

      if (!response.ok) {
        setError(payload?.error ?? "Unable to create the campaign.")
        setIsSaving(false)
        return
      }

      const campaignId = payload?.campaign?.id
      if (!campaignId) {
        setError("The campaign was created but the server returned no id. Reload the campaign list.")
        setIsSaving(false)
        return
      }

      startOpening(() => router.push(`/campaigns/${campaignId}/assign-contacts`))
      setIsSaving(false)
    } catch {
      setError("Unable to reach the server. Your campaign was not created.")
      setIsSaving(false)
    }
  }

  return (
    <>
      {busy ? (
        <DestinationLoading>
          <AssignHeaderSkeleton name={name.trim()} />
          <AssignContactsLoading />
        </DestinationLoading>
      ) : null}
      <Popover
        open={open && !busy}
        onOpenChange={(next) => {
          if (busy) {
            return
          }

          setOpen(next)
          if (!next) {
            setError(null)
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button size="lg" className="h-10 rounded-lg px-4">
            {label}
          </Button>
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
                  New campaign
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  Name it, choose when it ends and write the message.
                </p>
              </div>

              <div className="grid gap-x-3 gap-y-4 sm:grid-cols-[minmax(0,1fr)_170px]">
                <div className="grid content-start gap-1.5">
                  <Label
                    htmlFor="new-campaign-name"
                    className="text-[13px] leading-normal font-semibold text-[var(--program-text)]"
                  >
                    Campaign name
                  </Label>
                  <Input
                    id="new-campaign-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Weekend Camp 2026"
                    maxLength={120}
                    autoComplete="off"
                    className="h-10 rounded-lg"
                  />
                </div>

                <CampaignDateField
                  id="new-campaign-date"
                  label="End date"
                  value={campaignDate}
                  onChange={setCampaignDate}
                  disabledBefore={today}
                />
              </div>

              <div className="flex flex-col gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Label
                      htmlFor="new-campaign-message"
                      className="text-[13px] font-semibold text-[var(--program-text)]"
                    >
                      WhatsApp message
                    </Label>
                    <span className="rounded-full bg-[var(--muted)] px-[7px] py-0.5 text-[11px] leading-[14px] font-medium text-[var(--muted-foreground)]">
                      Optional
                    </span>
                  </div>
                  <p id="new-campaign-message-help" className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                    Opens in each caller&apos;s own WhatsApp, ready to send.
                  </p>
                </div>
                <WhatsAppMessageBox
                  id="new-campaign-message"
                  aria-describedby="new-campaign-message-help"
                  value={message}
                  onChange={(next) => {
                    setMessage(next)
                    setError(null)
                  }}
                />
              </div>

              {error ? (
                <p role="alert" className="text-[13px] text-[var(--destructive)]">
                  {error}
                </p>
              ) : null}

              <Button type="submit" disabled={busy} className="h-10 w-full">
                Create campaign
              </Button>
            </div>

            <WhatsAppMessagePreview
              message={message}
              callerName={callerName}
              className="md:w-[320px] md:shrink-0"
            />
          </form>
        </PopoverContent>
      </Popover>
    </>
  )
}
