import { AttendanceForm } from "@/components/attendance-form"
import { Header } from "@/components/header"

export default async function AttendPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>
}) {
  const { session } = await searchParams

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto px-4 py-6 sm:py-10 max-w-md">
        <div className="text-center mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-2 font-[family-name:var(--font-poppins)]">
            Mark Attendance
          </h1>
          <p className="text-muted-foreground text-sm">Enter your mobile number to record your attendance</p>
        </div>
        <AttendanceForm sessionId={session || ""} />
      </main>
    </div>
  )
}
