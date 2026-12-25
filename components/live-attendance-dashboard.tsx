"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Copy, Share2 } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { SessionDetailSkeleton } from "@/components/loading/session-skeletons"
import { DestinationLink } from "@/components/destination-link"
import { tagSlot } from "@/components/grid/grid-cell-renderers"
import { EndSessionButton } from "@/components/sessions/end-session-button"
import { currentProgramProfile } from "@/lib/current-program"
import { ATTENDANCE_OPEN_HEADER } from "@/lib/sessions/live"

interface AttendanceRecord {
  id: string
  mobile: string
  userName: string
  createdAt: string
}

export interface DashboardSessionContext {
  id: string
  name: string
  locationNames: string[]
  attendanceClosesAt: string | null
  attendanceUrl: string | null
}

const MAX_TIMEOUT_DELAY_MS = 2_147_483_647
const MAX_KNOWN_ATTENDANCE_IDS = 1000

export function LiveAttendanceDashboard({
  activeSession,
  onEnded,
}: {
  activeSession?: DashboardSessionContext
  /** Takes the screen on once the session has ended early. Without it, the page asks the server again. */
  onEnded?: (sessionId: string) => void
}) {
  const { branding } = currentProgramProfile
  const router = useRouter()
  const [attendanceList, setAttendanceList] = useState<AttendanceRecord[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [shareMessage, setShareMessage] = useState<string | null>(null)
  const [timeSignal, setTimeSignal] = useState(() => Date.now())
  const attendanceIdsRef = useRef<string[]>([])

  const activeSessionExpiresAt = activeSession?.attendanceClosesAt ? Date.parse(activeSession.attendanceClosesAt) : null
  const hasActiveSession =
    Boolean(activeSession) &&
    activeSessionExpiresAt !== null &&
    Number.isFinite(activeSessionExpiresAt) &&
    activeSessionExpiresAt > timeSignal
  const activeSessionId = hasActiveSession && activeSession ? activeSession.id : ""

  useEffect(() => {
    if (!activeSession?.attendanceClosesAt || activeSessionExpiresAt === null || !Number.isFinite(activeSessionExpiresAt)) {
      return
    }

    const delay = Math.min(Math.max(activeSessionExpiresAt - Date.now() + 50, 0), MAX_TIMEOUT_DELAY_MS)
    const timeout = window.setTimeout(() => setTimeSignal(Date.now()), delay)
    return () => window.clearTimeout(timeout)
  }, [activeSession?.attendanceClosesAt, activeSessionExpiresAt])

  useEffect(() => {
    setAttendanceList([])
    setLastRefresh(null)
  }, [activeSessionId])

  useEffect(() => {
    attendanceIdsRef.current = attendanceList.map((record) => record.id)
  }, [attendanceList])

  const leaveEndedSession = useCallback(
    (sessionId: string) => {
      if (onEnded) {
        onEnded(sessionId)
      } else {
        // The server answers a closed session's live URL with the session's own
        // page. Refreshing also drops the list kept for Back, which would still
        // show the session as live.
        router.refresh()
      }
    },
    [onEnded, router],
  )

  const fetchAttendance = useCallback(async () => {
    if (!activeSessionId || document.hidden) {
      return
    }

    setIsLoading(true)
    setError(null)
    try {
      const attendanceUrl = new URL("/attendance", window.location.origin)
      attendanceUrl.searchParams.set("session", activeSessionId)
      attendanceUrl.searchParams.set("t", String(Date.now()))

      const knownAttendanceIds = attendanceIdsRef.current.slice(-MAX_KNOWN_ATTENDANCE_IDS)
      if (knownAttendanceIds.length > 0) {
        attendanceUrl.searchParams.set("knownAttendanceIds", knownAttendanceIds.join(","))
      }

      const res = await fetch(attendanceUrl, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      })

      if (res.headers.get(ATTENDANCE_OPEN_HEADER) === "false") {
        leaveEndedSession(activeSessionId)
      } else if (res.ok) {
        const data = await res.json()
        setAttendanceList((prevList) => {
          const newRecords = data as AttendanceRecord[]
          const existingIds = new Set(prevList.map((r) => r.id))
          const addedRecords = newRecords.filter((r) => !existingIds.has(r.id))
          return [...prevList, ...addedRecords]
        })
        setLastRefresh(new Date())
      } else {
        const errorText = await res.text()
        setError(`Failed to fetch: ${res.status}`)
        console.error("[v0] Dashboard fetch error:", errorText)
      }
    } catch (err) {
      setError(`Error: ${err}`)
      console.error("[v0] Failed to fetch attendance:", err)
    } finally {
      setIsLoading(false)
    }
  }, [activeSessionId, leaveEndedSession])

  useEffect(() => {
    if (!activeSessionId) {
      return
    }

    fetchAttendance()
    const interval = setInterval(fetchAttendance, 20000)
    return () => clearInterval(interval)
  }, [activeSessionId, fetchAttendance])

  useEffect(() => {
    if (!activeSessionId) {
      return
    }

    function refreshWhenVisible() {
      if (!document.hidden) {
        fetchAttendance()
      }
    }

    document.addEventListener("visibilitychange", refreshWhenVisible)
    return () => document.removeEventListener("visibilitychange", refreshWhenVisible)
  }, [activeSessionId, fetchAttendance])

  const attendanceLink = hasActiveSession && activeSession?.attendanceUrl ? activeSession.attendanceUrl : ""
  const activeSessionName = activeSession?.name.trim()
  const sessionSubtitle = hasActiveSession && activeSessionName ? activeSessionName : "No active session"

  const copyAttendanceLink = async () => {
    if (!attendanceLink) {
      return
    }

    await navigator.clipboard.writeText(attendanceLink)
    setShareMessage("Attendance link copied.")
  }

  const shareAttendanceLink = async () => {
    if (!attendanceLink) {
      return
    }

    if (navigator.share) {
      await navigator.share({
        title: activeSessionName || "Attendance",
        text: "Mark attendance using this session link.",
        url: attendanceLink,
      })
      setShareMessage("Attendance link shared.")
      return
    }

    await copyAttendanceLink()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="font-[family-name:var(--font-poppins)] text-2xl font-bold text-foreground sm:text-3xl">
            Live Attendance
          </h1>
          <p className="text-sm leading-6 text-muted-foreground">{sessionSubtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-3 py-1.5 text-sm font-semibold text-success">
            <span className="h-2 w-2 animate-pulse rounded-full bg-success" />
            Live
          </span>
          {activeSession && hasActiveSession ? (
            <EndSessionButton
              // An open question must not carry over to the next session on this screen.
              key={activeSession.id}
              sessionId={activeSession.id}
              sessionName={activeSession.name}
              openingFrame={onEnded ? undefined : <SessionDetailSkeleton name={activeSession.name} />}
              onEnded={leaveEndedSession}
            />
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-overlay">
          <div className="bg-panel-header px-6 py-4 text-white">
            <h2 className="text-lg font-semibold font-[family-name:var(--font-poppins)]">Attendance QR Code</h2>
            <p className="text-white/70 text-sm">Show this QR to members for quick check-in</p>
          </div>
          <div className="flex min-h-[356px] flex-col items-center justify-center p-6">
            {attendanceLink ? (
              <>
                <div className="rounded-lg border border-border bg-white p-4 shadow-inner">
                  <QRCodeSVG value={attendanceLink} size={220} className="rounded-lg" />
                </div>
                <div className="mt-4 text-center">
                  <span className="inline-block rounded-full bg-foreground/5 px-4 py-2 text-sm font-medium text-foreground">
                    {branding.shortName} Attendance
                  </span>
                  <p className="mt-2 max-w-[250px] break-all text-xs text-muted-foreground">
                    {attendanceLink}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={copyAttendanceLink}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border px-4 text-sm font-semibold text-foreground transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={shareAttendanceLink}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--program-accent)] px-4 text-sm font-semibold text-[var(--program-accent-foreground)] shadow-sm shadow-[var(--program-accent)]/20 transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-[var(--program-accent-dark)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      Share
                    </button>
                  </div>
                  {shareMessage && (
                    <p className="mt-3 text-xs font-medium text-success" role="status">
                      {shareMessage}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="max-w-sm text-center">
                <p className="text-sm font-semibold text-foreground">No active attendance QR code</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Start a session to generate a session-specific attendance link and QR code.
                </p>
                <DestinationLink
                  href="/sessions"
                  className="mt-4 inline-flex h-11 items-center justify-center rounded-full bg-[var(--program-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--program-primary-light)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Open Sessions
                </DestinationLink>
              </div>
            )}
          </div>
        </div>

        {/* Attendance List Card */}
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-overlay">
          <div className="bg-panel-header px-6 py-4 text-white">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold font-[family-name:var(--font-poppins)] flex items-center gap-2">
                  {"Today's Attendance"}
                  <span className="inline-block bg-[var(--program-accent)] text-[var(--program-accent-foreground)] px-2.5 py-0.5 rounded-full text-xs font-bold">
                    {attendanceList.length}
                  </span>
                </h2>
                <p className="text-white/70 text-sm">Live updates</p>
              </div>
              <button
                onClick={fetchAttendance}
                disabled={isLoading}
                className="rounded-full bg-primary-foreground/10 px-4 py-2 text-sm font-semibold transition-colors hover:bg-primary-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                {isLoading ? "..." : "Refresh"}
              </button>
            </div>
            {lastRefresh && (
              <p className="text-xs text-white/50 mt-2">Last updated: {lastRefresh.toLocaleTimeString()}</p>
            )}
          </div>
          <div className="p-4">
            {error && (
              <p className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs leading-5 text-destructive">
                {error}
              </p>
            )}
            {attendanceList.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <div className="mb-3 text-5xl opacity-30">📋</div>
                <p className="font-medium">No attendance recorded yet</p>
                <p className="text-xs mt-1">Attendance will appear here in real-time</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {attendanceList.map((record, index) => (
                  <div
                    key={record.id}
                    className="flex items-center justify-between rounded-lg p-3 transition-all hover:scale-[1.01]"
                    style={{
                      backgroundColor: `color-mix(in oklab, var(--tag-${tagSlot(record.id)}) 11%, var(--card))`,
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex items-center justify-center h-9 w-9 rounded-full bg-[var(--program-primary)] text-white text-sm font-bold">
                        {index + 1}
                      </span>
                      <div>
                        <p className="font-medium text-foreground">{record.userName}</p>
                        <p className="text-xs text-muted-foreground">{record.mobile}</p>
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {new Date(record.createdAt).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
