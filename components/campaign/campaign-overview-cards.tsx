import { CampaignStatusPill } from "@/components/campaign/campaign-status-pill"
import { formatCampaignDate } from "@/components/campaign/campaign-format"
import { CampaignNextStep } from "@/components/campaign/phone/campaign-next-step"
import { DestinationLink } from "@/components/destination-link"
import type { CampaignOverviewEntry } from "@/lib/dialer/progress"

/**
 * Frame 1752's phone Overview: the ACTIVE campaigns as cards, then the drafts
 * and the finished ones as a compact list.
 *
 * The card carries every count the desktop row carries, in the frame's three
 * cells plus Attempted and Confirmed: the phone is the only Overview a caller-
 * adjacent role gets, so it may not show fewer numbers than the table.
 *
 * Everything here is a `md:hidden` sibling of the desktop table rather than a
 * client-side viewport check — the page stays a server component, and the two
 * arrangements are the same rows in two shapes.
 */
export function CampaignOverviewCards({
  entries,
  userId,
  today,
}: {
  entries: CampaignOverviewEntry[]
  /** The reader, whose half-made choices on this phone are picked up again. */
  userId: string
  today: string
}) {
  const active = entries.filter((entry) => entry.campaign.status === "ACTIVE")
  const drafts = entries.filter((entry) => entry.campaign.status === "DRAFT")
  const closed = entries.filter((entry) => !active.includes(entry) && !drafts.includes(entry))
  const others = [...drafts, ...closed]

  return (
    <div className="flex flex-col gap-5 md:hidden">
      {active.length > 0 ? (
        <section aria-label="Active campaigns" className="flex flex-col gap-2.5">
          <h2 className="text-[13px] font-semibold text-[var(--muted-foreground)]">Active</h2>
          {active.map((entry) => (
            <CampaignCard key={entry.campaign.id} entry={entry} userId={userId} today={today} />
          ))}
        </section>
      ) : null}

      {others.length > 0 ? (
        <section aria-label="Other campaigns" className="flex flex-col gap-2.5">
          <h2 className="text-[13px] font-semibold text-[var(--muted-foreground)]">Other campaigns</h2>
          <ul className="overflow-hidden rounded-xl border border-[var(--border)] bg-card">
            {others.map(({ campaign, summary }) => {
              const isDraft = campaign.status === "DRAFT"

              return (
                <li
                  key={campaign.id}
                  className="relative flex flex-col gap-1 border-b border-[var(--border)] px-4 py-3.5 last:border-b-0"
                >
                  <CampaignTitle campaign={campaign} today={today} />
                  {/* A draft nobody has been added to yet has only zeros to show. */}
                  {isDraft && summary.assigned === 0 ? null : (
                    <p className="text-[13px] leading-[18px] text-[var(--muted-foreground)]">
                      {summary.assigned} assigned · {summary.reached} reached · {summary.confirmed} confirmed ·{" "}
                      {summary.neverAttempted} never attempted
                    </p>
                  )}
                  {isDraft ? (
                    <CampaignNextStep
                      campaignId={campaign.id}
                      userId={userId}
                      status={campaign.status}
                      assigned={summary.assigned}
                    />
                  ) : null}
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

function CampaignCard({ entry, userId, today }: { entry: CampaignOverviewEntry; userId: string; today: string }) {
  const { campaign, summary } = entry
  const counts = [
    { label: "Assigned", value: summary.assigned },
    { label: "Attempted", value: summary.attempted },
    { label: "Reached", value: summary.reached },
    { label: "Confirmed", value: summary.confirmed },
    { label: "Never attempted", value: summary.neverAttempted },
  ]

  return (
    <article className="relative flex flex-col gap-1 rounded-xl border border-[var(--border)] bg-card px-4 py-3.5">
      <CampaignTitle campaign={campaign} today={today} heading />

      <dl className="grid grid-cols-3 gap-x-2 gap-y-2 pt-1.5">
        {counts.map((count) => (
          <div key={count.label}>
            <dt className="text-xs leading-4 text-[var(--muted-foreground)]">{count.label}</dt>
            <dd className="text-base leading-[22px] font-semibold text-[var(--program-text)] tabular-nums">
              {count.value}
            </dd>
          </div>
        ))}
      </dl>

      <CampaignNextStep
        campaignId={campaign.id}
        userId={userId}
        status={campaign.status}
        assigned={summary.assigned}
      />
    </article>
  )
}

/** The name, status and end date. The name is the link, and it reaches over the whole card. */
function CampaignTitle({
  campaign,
  today,
  heading = false,
}: {
  campaign: CampaignOverviewEntry["campaign"]
  today: string
  heading?: boolean
}) {
  const link = (
    <DestinationLink
      href={`/campaigns/${campaign.id}/assign-contacts`}
      recordName={campaign.name}
      campaignStatus={campaign.status}
      campaignEndDay={campaign.campaign_date}
      className="outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-[var(--program-accent)] focus-visible:after:ring-inset"
    >
      {campaign.name}
    </DestinationLink>
  )
  const nameClass = "min-w-0 text-base leading-[22px] font-semibold text-[var(--program-text)] [overflow-wrap:anywhere]"

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        {heading ? <h3 className={nameClass}>{link}</h3> : <p className={nameClass}>{link}</p>}
        <CampaignStatusPill status={campaign.status} />
      </div>
      <p className="text-[13px] leading-[18px] text-[var(--muted-foreground)]">
        {campaign.campaign_date < today ? "Ended" : "Ends"} {formatCampaignDate(campaign.campaign_date)}
      </p>
    </>
  )
}
