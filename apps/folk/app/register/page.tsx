import { loadRegistrationCenters } from "@/lib/public-registration"

import { RegisterPageClient } from "./register-page-client"

// Read per request, so a location added on the Invite page shows here at once.
export const dynamic = "force-dynamic"

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string | string[] }>
}) {
  const { session } = await searchParams
  // A session link, the QR code's, already decides the center and the preacher.
  const centers = session ? [] : await loadRegistrationCenters()

  return <RegisterPageClient centers={centers} />
}
