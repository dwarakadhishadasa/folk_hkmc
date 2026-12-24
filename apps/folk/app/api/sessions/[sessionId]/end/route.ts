import { handleEndSession } from "@/lib/sessions/end"

export const dynamic = "force-dynamic"

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { sessionId } = await params
  return handleEndSession(sessionId)
}
