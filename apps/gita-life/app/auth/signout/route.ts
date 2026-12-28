import { NextResponse } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"
export const revalidate = 0

// `scope: "local"` ends this app's session on this device. The default ends every
// session the person has, and FOLK and Gita Life share one sign-in.
function signedOutResponse(request: Request) {
  const response = NextResponse.redirect(new URL("/login?signedOut=1", request.url), { status: 303 })
  response.headers.set("Cache-Control", "no-store, max-age=0")
  response.headers.set("Pragma", "no-cache")
  response.headers.set("Expires", "0")
  response.headers.set("Vary", "Cookie")
  return response
}

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient()
  await supabase.auth.signOut({ scope: "local" })
  return signedOutResponse(request)
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient()
  await supabase.auth.signOut({ scope: "local" })
  return signedOutResponse(request)
}
