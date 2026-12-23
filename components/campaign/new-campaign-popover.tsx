"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Plus } from "lucide-react"

import { AssignPageLoading } from "@/apps/folk/app/_components/loading/assign-contacts-loading"
import { CampaignDateField } from "@/components/campaign/campaign-date-field"
import { createCampaignRequest } from "@/components/campaign/campaign-requests"
import { CampaignDetailsSheet } from "@/components/campaign/phone/campaign-details-sheet"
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
import { useIsMobile } from "@/hooks/use-mobile"
import { programDay } from "@/lib/program-day"

/**
 * Frame 212's first step, in a popover, or on a phone in a sheet: name the
 * campaign, choose when it ends and, if callers should have one, write its
 * WhatsApp message. Everything else about the campaign is edited on its own
 * screen once it exists.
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
  const isPhone = useIsMobile()

  const create = async () => {
    // The sheet can still be tapped while it slides away.
    if (busy) {
      return
    }

    setError(null)
    setIsSaving(true)

    const result = await createCampaignRequest({
      name: name.trim(),
      description: null,
      campaignDate,
      whatsAppMessage: message,
    })

    if (result.ok) {
      startOpening(() => router.push(`/campaigns/${result.data.campaign.id}/assign-contacts`))
    } else {
      setError(
        result.unreachable
          ? "Unable to reach the server. Check the campaign list before you try again."
          : (result.error ?? "Unable to create the campaign."),
      )
    }

    setIsSaving(false)
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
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

    void create()
  }

  return (
    <>
      {busy ? (
        <DestinationLoading>
          <AssignPageLoading name={name.trim()} endDay={campaignDate} />
        </DestinationLoading>
      ) : null}
      {isPhone ? (
        <CampaignDetailsSheet
          open={open && !busy}
          onClose={() => {
            setOpen(false)
            setError(null)
          }}
          title="New campaign"
          name={name}
          onNameChange={setName}
          endDay={campaignDate}
          onEndDayChange={setCampaignDate}
          // Asked again here: the page may have been open since yesterday.
          today={programDay()}
          message={message}
          onMessageChange={setMessage}
          messageHelp="Opens in each caller's own WhatsApp, ready to send."
          callerName={callerName}
          submitLabel="Next: choose who to call"
          note="Saved as a draft, so you can finish it later."
          problem={error}
          onSubmit={() => void create()}
        />
      ) : null}
      <Popover
        open={open && !busy && !isPhone}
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
          <Button
            size="lg"
            className="h-12 rounded-xl text-[15px] font-semibold md:h-10 md:rounded-lg md:text-sm md:font-medium"
          >
            <Plus aria-hidden="true" className="size-5 md:hidden" />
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
