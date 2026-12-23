import { CallStatusPill } from "@/components/campaign/call-status"
import { formatCallTime } from "@/components/campaign/campaign-format"
import type { ManageContactCampaignEvent } from "@/components/manage/manage-types"
import { WhatsAppIcon } from "@/components/whatsapp-icon"

/**
 * Every call the contact had in one campaign, newest first: its result, what the
 * caller typed and what the contact answered in the campaign's survey. The
 * WhatsApp message stands in its own place among them.
 */
export function ContactCampaignCalls({ events }: { events: ManageContactCampaignEvent[] }) {
  return (
    <ul className="mt-2 flex flex-col gap-2 border-t border-foreground/10 pt-2 text-[11px] leading-[16.5px]">
      {events.map((event) => (
        <li key={`${event.kind}:${event.id}`} data-contact-campaign-event={event.kind} className="flex items-start gap-2">
          <time
            dateTime={event.at}
            className="w-[84px] shrink-0 pt-[3px] whitespace-nowrap tabular-nums text-muted-foreground"
          >
            {formatCallTime(event.at)}
          </time>
          {event.kind === "message" ? (
            <span className="flex min-w-0 items-center gap-[5px] pt-[3px] text-foreground">
              <WhatsAppIcon className="size-3" />
              WhatsApp message sent
            </span>
          ) : (
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <CallStatusPill status={event.dispositionStatus} group={event.statusGroup} />
              {event.notes || event.answers.length > 0 ? (
                <dl className="flex flex-col gap-0.5">
                  {event.notes ? (
                    <div className="flex gap-1">
                      <dt className="shrink-0 text-muted-foreground">Notes</dt>
                      <dd className="min-w-0 whitespace-pre-wrap break-words text-foreground">{event.notes}</dd>
                    </div>
                  ) : null}
                  {/* A question can be a whole sentence, so its answer follows on rather than beside it. */}
                  {event.answers.map(({ questionId, question, answer }) => (
                    <div key={questionId} className="break-words">
                      <dt className="inline text-muted-foreground">{question}</dt>{" "}
                      <dd className="inline whitespace-pre-wrap text-foreground">{answer}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}
