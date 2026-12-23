import { Suspense } from "react"
import { notFound, redirect } from "next/navigation"

import { AssignContactsSurface } from "@/components/campaign/assign-contacts-surface"
import type { AssigningCampaignView } from "@/components/campaign/assign-contacts-types"
import { CampaignAssignHeader } from "@/components/campaign/campaign-assign-header"
import { CampaignCompletedReport } from "@/components/campaign/campaign-completed-report"
import { AuthzError, type StaffContext } from "@/lib/authz"
import { listAllAssignableContacts, listAssignableCallers } from "@/lib/dialer/assignments"
import { getCampaign } from "@/lib/dialer/campaigns"
import { getCampaignProgress } from "@/lib/dialer/progress"
import { requireCampaignAdmin } from "@/lib/dialer/scope"
import { listLocations } from "@/lib/supabase/data"
import { loadLastSavedView, loadSavedViews } from "@/lib/supabase/saved-views"

import { AssignContactsLoading, AssignContactsPhoneLoading } from "../../../_components/loading"
import { getCampaignStaff } from "../../staff"

export const dynamic = "force-dynamic"

async function AssignContactsWorkspace({
  staff,
  campaign,
}: {
  staff: StaffContext
  campaign: AssigningCampaignView
}) {
  const [contacts, callers, locations, views, lastViewId] = await Promise.all([
    listAllAssignableContacts(staff, campaign.id),
    listAssignableCallers(staff),
    listLocations(),
    loadSavedViews(staff, "campaigns"),
    loadLastSavedView(staff, "campaigns"),
  ])

  return (
    <AssignContactsSurface
      campaign={campaign}
      contacts={contacts}
      views={views}
      lastViewId={lastViewId}
      currentUserId={staff.userId}
      yourName={staff.name}
      callers={callers.map((caller) => ({
        userId: caller.userId,
        name: caller.name,
        email: caller.email,
        role: caller.role,
        ...(caller.callerId ? { callerId: caller.callerId } : {}),
      }))}
      locations={locations.map((location) => ({ id: location.id, name: location.name }))}
    />
  )
}

/**
 * Frame 324's assign-contacts surface, now also the campaign's property sheet.
 *
 * The page is the AD-2 gate and the reads the client cannot do itself: the
 * campaign (which turns a missing, malformed or other-program id into one 404),
 * AD-3's assignable caller set, the programme's location lexicon, and the whole
 * scoped contact set — the grid sorts, filters and selects across all of it.
 *
 * A COMPLETED campaign takes no assignments, so it is not shown the grid at all:
 * it is a finished campaign, and the page reads as its report. That is also the
 * only place a closed campaign is opened from, since the list's action is Open.
 *
 * On a phone, choosing contacts takes the whole screen and names the campaign
 * itself, so the header here is for wider screens. A CANCELLED campaign has
 * nothing to choose, and keeps it.
 *
 * The gate and the campaign read stay outside the Suspense boundary rather than
 * behind a `loading.tsx`: once a fallback has streamed, the response is already
 * a 200 and a missing campaign could no longer answer 404.
 */
export default async function AssignContactsPage({
  params,
}: {
  params: Promise<{ campaignId: string }>
}) {
  const { campaignId } = await params

  try {
    const staff = await getCampaignStaff()
    requireCampaignAdmin(staff)
    const campaign = await getCampaign(staff, campaignId)

    const view: AssigningCampaignView = {
      id: campaign.id,
      name: campaign.name,
      description: campaign.description,
      campaignDate: campaign.campaign_date,
      status: campaign.status,
      whatsAppMessage: campaign.whatsapp_message,
    }

    if (campaign.status === "COMPLETED") {
      const progress = await getCampaignProgress(staff, campaign.id)

      return (
        <>
          <CampaignAssignHeader campaign={view} callerName={staff.name} />

          <CampaignCompletedReport summary={progress.summary} callers={progress.callers} />
        </>
      )
    }

    const isOpen = campaign.status !== "CANCELLED"

    return (
      <>
        <div className={isOpen ? "hidden md:block" : undefined}>
          <CampaignAssignHeader campaign={view} callerName={staff.name} />
        </div>

        {isOpen ? null : (
          <p className="text-sm leading-5 text-[var(--muted-foreground)] md:hidden">
            This campaign was cancelled, so no contacts can be added to it.
          </p>
        )}

        <Suspense
          fallback={
            <>
              <AssignContactsLoading />
              {isOpen ? (
                <AssignContactsPhoneLoading
                  name={view.name}
                  endDay={view.campaignDate}
                  running={view.status === "ACTIVE"}
                />
              ) : null}
            </>
          }
        >
          <AssignContactsWorkspace staff={staff} campaign={view} />
        </Suspense>
      </>
    )
  } catch (error) {
    if (error instanceof AuthzError && error.status === 401) {
      redirect(`/login?redirect=/campaigns/${campaignId}/assign-contacts`)
    }

    if (error instanceof AuthzError && error.status === 404) {
      notFound()
    }

    // Only the gate's refusal is an authorization failure; a read error keeps
    // its own status and surfaces as an error, not as a role refusal.
    if (error instanceof AuthzError && error.status === 403) {
      redirect("/auth/error?code=staff-authorization-failed")
    }

    console.error("[campaigns] assign contacts failed", error)
    throw error
  }
}
