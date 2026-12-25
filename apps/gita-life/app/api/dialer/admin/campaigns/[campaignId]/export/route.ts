import { getStaffContext } from "@/lib/authz"
import { getCampaign } from "@/lib/dialer/campaigns"
import { getCampaignReport } from "@/lib/dialer/progress"
import { buildCampaignReportCsv, reportFileName } from "@/lib/dialer/reports"
import { dialerErrorResponse } from "@/lib/dialer/scope"

export const dynamic = "force-dynamic"

interface CampaignExportContext {
  params: Promise<{ campaignId: string }>
}

/**
 * AD-5's one reporting read, rendered as a file.
 *
 * The export is not a second computation: it makes the reports screen's own
 * read, `getCampaignReport`, and arranges what came back. The campaign read
 * happens first so a missing or foreign campaign is a 404 before anything is
 * counted, exactly as the screen's page does.
 *
 * The people in it are paged through `lib/supabase/paging`, which fails loudly
 * rather than truncating (AD-16); a transient read error is a named JSON error,
 * never an empty file that looks like a successful export.
 */
export async function GET(_request: Request, context: CampaignExportContext) {
  try {
    const staff = await getStaffContext()
    const { campaignId } = await context.params

    const campaign = await getCampaign(staff, campaignId)
    const report = await getCampaignReport(staff, campaignId)
    const csv = buildCampaignReportCsv(campaign, report)

    // Without the mark at its start, Excel misreads the notes' ’ and Tamil letters.
    return new Response(`\uFEFF${csv}`, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${reportFileName(campaign.name)}"`,
      },
    })
  } catch (error) {
    return dialerErrorResponse(error)
  }
}
