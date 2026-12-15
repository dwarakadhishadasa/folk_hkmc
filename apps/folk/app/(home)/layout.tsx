import type { ReactNode } from "react"

import { CourseHeader } from "@/components/folk-home/course-header"

import { HomeAuthShell } from "./home-auth-shell"
import { loadHomeLocations, loadHomeStaff } from "./staff"

export default async function HomeLayout({ children }: { children: ReactNode }) {
  void loadHomeLocations().catch(() => undefined)
  const staff = await loadHomeStaff()

  return (
    <HomeAuthShell staff={staff}>
      <CourseHeader initialStaff={staff} />
      <main>{children}</main>
    </HomeAuthShell>
  )
}
