"use client"

import type React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle } from "lucide-react"
import {
  AUTH_ERROR_CLASS,
  AUTH_FIELD_CLASS,
  AUTH_LABEL_CLASS,
  AUTH_NOTICE_CLASS,
  AUTH_PANEL_BODY_CLASS,
  AUTH_PANEL_CLASS,
  AUTH_PANEL_HEADER_CLASS,
  AUTH_PRIMARY_BUTTON_CLASS,
} from "@/components/auth-form-styles"
import { cn } from "@/lib/utils"

export function AttendanceForm({ sessionId }: { sessionId: string }) {
  const router = useRouter()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [isDuplicate, setIsDuplicate] = useState(false)
  const [userName, setUserName] = useState("")
  const [error, setError] = useState("")
  const [mobile, setMobile] = useState("")

  const isMobileValid = mobile.replace(/\D/g, "").length === 10

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError("")

    try {
      const response = await fetch("/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile: mobile.replace(/\D/g, ""), sessionId }),
      })

      const data = await response.json()

      if (response.status === 202 && data.queued) {
        setError("You are offline. Your attendance will be submitted when you're back online.")
        setIsSubmitting(false)

        if ("serviceWorker" in navigator && "sync" in ServiceWorkerRegistration.prototype) {
          const registration = await navigator.serviceWorker.ready
          await (registration as ServiceWorkerRegistration & { sync: { register: (tag: string) => Promise<void> } }).sync.register(
            "sync-requests",
          )
        }
        return
      }

      if (response.status === 404) {
        setTimeout(() => {
          const params = new URLSearchParams({ mobile: data.mobile || mobile.replace(/\D/g, "") })
          if (data.sessionId || sessionId) {
            params.set("session", data.sessionId || sessionId)
          }
          router.push(`/register?${params.toString()}`)
        }, 1000)
        return
      }

      if (response.status === 409 && data.duplicate) {
        setUserName(data.userName || "")
        setIsDuplicate(true)
        setIsSubmitting(false)
        return
      }

      if (!response.ok) throw new Error(data.error || "Failed to mark attendance")

      setUserName(data.userName || "")
      setIsSuccess(true)
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to mark attendance. Please try again.")
      setIsSubmitting(false)
    }
  }

  const handleMarkAnother = () => {
    setIsSuccess(false)
    setIsDuplicate(false)
    setUserName("")
    setMobile("")
    setIsSubmitting(false)
  }

  // Duplicate state view
  if (isDuplicate) {
    return (
      <div className={cn(AUTH_PANEL_CLASS, "animate-fade-in-up p-6 text-center sm:p-8")}>
        <div className="mb-6">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-info/10 animate-checkmark">
            <svg className="h-10 w-10 text-info" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h2 className="mb-2 font-[family-name:var(--font-poppins)] text-xl font-bold text-foreground sm:text-2xl">
            Hare Krishna {userName}!
          </h2>
          <p className="text-sm text-muted-foreground sm:text-base">
            Your attendance has already been marked for today
          </p>
          <p className="mt-2 text-sm text-muted-foreground">Thank you for attending the session</p>
        </div>
        <button onClick={handleMarkAnother} className={cn(AUTH_PRIMARY_BUTTON_CLASS, "sm:w-auto")}>
          Mark Another Attendance
        </button>
      </div>
    )
  }

  // Success state view
  if (isSuccess) {
    return (
      <div className={cn(AUTH_PANEL_CLASS, "animate-fade-in-up p-6 text-center sm:p-8")}>
        <div className="mb-6">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-success/10 animate-checkmark">
            <svg className="h-12 w-12 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="mb-2 font-[family-name:var(--font-poppins)] text-xl font-bold text-foreground sm:text-2xl">
            Hare Krishna {userName}!
          </h2>
          <p className="text-base font-medium text-success sm:text-lg">Attendance marked successfully</p>
          <p className="mt-2 text-sm text-muted-foreground">Thank you for attending the session</p>
        </div>
        <button onClick={handleMarkAnother} className={cn(AUTH_PRIMARY_BUTTON_CLASS, "sm:w-auto")}>
          Mark Another Attendance
        </button>
      </div>
    )
  }

  // Form view
  return (
    <div className={AUTH_PANEL_CLASS}>
      <div className={AUTH_PANEL_HEADER_CLASS}>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
            <span className="text-xl">📱</span>
          </div>
          <div>
            <h2 className="font-[family-name:var(--font-poppins)] text-lg font-semibold">Quick Check-in</h2>
            <p className="text-sm text-white/75">Enter your registered mobile number</p>
          </div>
        </div>
      </div>

      <div className={AUTH_PANEL_BODY_CLASS}>
        {!sessionId && (
          <div className={cn(AUTH_NOTICE_CLASS, "mb-4")}>
            Please use the session-specific attendance link shared by your coordinator.
          </div>
        )}
        {error && (
          <div className={cn(AUTH_ERROR_CLASS, "mb-4 flex items-start gap-3")} role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="mobile" className={cn(AUTH_LABEL_CLASS, "mb-2")}>
              Mobile Number
            </label>
            <input
              id="mobile"
              type="tel"
              inputMode="numeric"
              placeholder="Enter 10-digit mobile number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
              maxLength={10}
              required
              className={AUTH_FIELD_CLASS}
            />
            {mobile && !isMobileValid && (
              <p className="mt-2 text-xs text-destructive">Please enter a valid 10-digit number</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !isMobileValid || !sessionId}
            className={AUTH_PRIMARY_BUTTON_CLASS}
          >
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                    fill="none"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Checking...
              </span>
            ) : (
              "Mark Attendance"
            )}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-muted-foreground">New member? Enter your number to register</p>
      </div>
    </div>
  )
}
