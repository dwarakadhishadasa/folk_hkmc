"use client"

import type { FormEvent } from "react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { LiveAttendanceDashboard, type DashboardSessionContext } from "@/components/live-attendance-dashboard"
import { EASE_IN_OUT_SINE, EASE_OUT_CUBIC } from "@/lib/motion"
import { isSessionLive, nextSessionBoundary, parseSessionTime } from "@/lib/sessions/live"

interface LocationOption {
  id: string
  name: string
}

interface SessionSummary {
  id: string
  name: string
  sessionDate: string | null
  locationIds: string[]
  publicAttendanceEnabled: boolean
  attendanceOpensAt: string | null
  attendanceClosesAt: string | null
  attendanceUrl: string | null
}

interface SessionForm {
  name: string
  locationId: string
  durationMinutes: string
}

const DEFAULT_SESSION_DURATION_MINUTES = "15"
const MAX_SESSION_DURATION_MINUTES = 24 * 60

function sessionStartTime(session: SessionSummary): number {
  return parseSessionTime(session.attendanceOpensAt) || parseSessionTime(session.sessionDate) || 0
}

const MAX_TIMEOUT_DELAY_MS = 2_147_483_647

const SESSION_LOADING_ROWS = [
  { titleWidth: "w-44 sm:w-64", metaWidth: "w-28 sm:w-40", pillWidth: "w-16" },
  { titleWidth: "w-56 sm:w-80", metaWidth: "w-36 sm:w-52", pillWidth: "w-20" },
  { titleWidth: "w-48 sm:w-72", metaWidth: "w-24 sm:w-44", pillWidth: "w-14" },
]
const LOADER_ROW_STAGGER_SECONDS = 0.08
const LOADER_DOT_STAGGER_SECONDS = 0.12
const LOADER_SHIMMER_STAGGER_SECONDS = 0.08
const LOADER_SHIMMERS_PER_ROW = 3
const sessionFieldClass =
  "w-full rounded-lg border border-input bg-field px-4 py-3 text-sm text-foreground shadow-sm transition-all placeholder:text-muted-foreground/60 focus:border-[var(--program-accent)] focus:outline-none focus:ring-4 focus:ring-ring/15 disabled:bg-muted disabled:text-muted-foreground"
const sessionLabelClass = "space-y-1.5 text-sm font-semibold text-foreground"

function LoadingBar({
  className,
  delay,
  shouldReduceMotion,
}: {
  className: string
  delay: number
  shouldReduceMotion: boolean
}) {
  return (
    <span className={`relative block overflow-hidden rounded-full bg-muted ${className}`}>
      <motion.span
        initial={shouldReduceMotion ? { x: 0, opacity: 0.45 } : { x: "-135%" }}
        animate={shouldReduceMotion ? { x: 0, opacity: 0.45 } : { x: "235%" }}
        transition={
          shouldReduceMotion ? { duration: 0 } : { duration: 1.35, ease: "linear", repeat: Infinity, delay }
        }
        className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-foreground/20 to-transparent"
      />
    </span>
  )
}

function SessionsLoadingState() {
  const shouldReduceMotion = useReducedMotion() ?? false

  return (
    <section
      aria-busy="true"
      aria-live="polite"
      className="mx-auto max-w-5xl rounded-lg border border-border bg-card p-5 shadow-overlay sm:p-6"
    >
      <span className="sr-only" role="status">
        Loading sessions...
      </span>
      <div className="space-y-4">
        {SESSION_LOADING_ROWS.map((row, index) => (
          <motion.div
            key={index}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.28,
              ease: EASE_OUT_CUBIC,
              delay: shouldReduceMotion ? 0 : index * LOADER_ROW_STAGGER_SECONDS,
            }}
            className="grid grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-lg border border-border bg-muted/70 px-4 py-3"
          >
            <motion.span
              initial={shouldReduceMotion ? { scale: 1, opacity: 1 } : { scale: 0.86, opacity: 0.72 }}
              animate={shouldReduceMotion ? { scale: 1, opacity: 1 } : { scale: [0.86, 1], opacity: [0.72, 1] }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : {
                      duration: 0.75,
                      ease: EASE_IN_OUT_SINE,
                      repeat: Infinity,
                      repeatType: "mirror",
                      delay: index * LOADER_DOT_STAGGER_SECONDS,
                    }
              }
              className="h-8 w-8 rounded-full bg-muted ring-1 ring-[var(--program-accent)]"
              aria-hidden="true"
            />
            <span className="min-w-0 space-y-2">
              <LoadingBar
                className={`h-3 max-w-full ${row.titleWidth}`}
                delay={index * LOADER_SHIMMERS_PER_ROW * LOADER_SHIMMER_STAGGER_SECONDS}
                shouldReduceMotion={shouldReduceMotion}
              />
              <LoadingBar
                className={`h-2.5 max-w-full ${row.metaWidth}`}
                delay={(index * LOADER_SHIMMERS_PER_ROW + 1) * LOADER_SHIMMER_STAGGER_SECONDS}
                shouldReduceMotion={shouldReduceMotion}
              />
            </span>
            <LoadingBar
              className={`hidden h-6 ${row.pillWidth} sm:block`}
              delay={(index * LOADER_SHIMMERS_PER_ROW + 2) * LOADER_SHIMMER_STAGGER_SECONDS}
              shouldReduceMotion={shouldReduceMotion}
            />
          </motion.div>
        ))}
      </div>
    </section>
  )
}

export function SessionsManager({ locations }: { locations: LocationOption[] }) {
  const defaultLocationId = locations[0]?.id || ""
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [message, setMessage] = useState("")
  const [now, setNow] = useState(() => Date.now())
  const [form, setForm] = useState<SessionForm>({
    name: "",
    locationId: defaultLocationId,
    durationMinutes: DEFAULT_SESSION_DURATION_MINUTES,
  })

  const locationById = useMemo(() => new Map(locations.map((location) => [location.id, location.name])), [locations])

  const activeSession = useMemo(() => {
    return sessions
      .filter((session) => isSessionLive(session, now))
      .sort((left, right) => sessionStartTime(right) - sessionStartTime(left))[0]
  }, [sessions, now])

  const dashboardSession = useMemo<DashboardSessionContext | undefined>(() => {
    if (!activeSession) {
      return undefined
    }

    return {
      id: activeSession.id,
      name: activeSession.name,
      locationNames: activeSession.locationIds.map((locationId) => locationById.get(locationId) || locationId),
      attendanceClosesAt: activeSession.attendanceClosesAt,
      attendanceUrl: activeSession.attendanceUrl,
    }
  }, [activeSession, locationById])

  useEffect(() => {
    async function loadSessions() {
      setIsLoading(true)
      setMessage("")

      try {
        const response = await fetch("/api/sessions", { cache: "no-store" })
        const data = await response.json()

        if (response.ok) {
          setSessions(data.sessions || [])
          setNow(Date.now())
        } else {
          setMessage(data.error || "Failed to load sessions.")
        }
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Failed to load sessions.")
      } finally {
        setIsLoading(false)
      }
    }

    void loadSessions()
  }, [])

  useEffect(() => {
    setForm((current) => {
      if (locations.some((location) => location.id === current.locationId)) {
        return current
      }

      return { ...current, locationId: defaultLocationId }
    })
  }, [defaultLocationId, locations])

  useEffect(() => {
    const boundary = nextSessionBoundary(sessions, Date.now())
    if (boundary === null) {
      return
    }

    const delay = Math.min(Math.max(boundary - Date.now() + 50, 0), MAX_TIMEOUT_DELAY_MS)
    const timeout = window.setTimeout(() => setNow(Date.now()), delay)
    return () => window.clearTimeout(timeout)
  }, [sessions, now])

  const dropSession = useCallback((sessionId: string) => {
    setSessions((current) => current.filter((session) => session.id !== sessionId))
  }, [])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setIsSubmitting(true)
    setMessage("")

    try {
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to start session.")
      }

      setSessions((current) => [data.session, ...current])
      setNow(Date.now())
      setForm({ name: "", locationId: defaultLocationId, durationMinutes: DEFAULT_SESSION_DURATION_MINUTES })
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to start session.")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) {
    return <SessionsLoadingState />
  }

  if (dashboardSession) {
    return <LiveAttendanceDashboard activeSession={dashboardSession} onEnded={dropSession} />
  }

  return (
    <section className="mx-auto max-w-5xl rounded-lg border border-border bg-card p-5 shadow-overlay sm:p-6">
      <div>
        <h1 className="font-[family-name:var(--font-poppins)] text-2xl font-bold text-foreground">
          Start Session
        </h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Start an attendance window for one location.
        </p>
      </div>

      {message && (
        <div className="mt-4 rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm leading-6 text-foreground">
          {message}
        </div>
      )}

      {locations.length === 0 && (
        <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm leading-6 text-destructive">
          No locations are available for this staff account.
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 grid gap-4 md:grid-cols-3">
        <label className={sessionLabelClass}>
          Session Name
          <input
            value={form.name}
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            required
            placeholder="Enter session name"
            className={sessionFieldClass}
          />
        </label>

        <label className={sessionLabelClass}>
          Location
          <select
            value={form.locationId}
            onChange={(event) => setForm((current) => ({ ...current, locationId: event.target.value }))}
            required
            disabled={locations.length === 0}
            className={sessionFieldClass}
          >
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
        </label>

        <label className={sessionLabelClass}>
          Duration (minutes)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_SESSION_DURATION_MINUTES}
            step={1}
            value={form.durationMinutes}
            onChange={(event) => setForm((current) => ({ ...current, durationMinutes: event.target.value }))}
            required
            className={sessionFieldClass}
          />
        </label>

        <button
          type="submit"
          disabled={isSubmitting || locations.length === 0}
          className="inline-flex h-12 items-center justify-center rounded-full bg-[var(--program-accent)] px-5 text-sm font-semibold text-[var(--program-accent-foreground)] shadow-lg shadow-[var(--program-accent)]/20 transition-[background-color,box-shadow,transform] hover:-translate-y-0.5 hover:bg-[var(--program-accent-dark)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:hover:translate-y-0 md:col-span-3"
        >
          {isSubmitting ? "Starting..." : "Start Session"}
        </button>
      </form>
    </section>
  )
}
