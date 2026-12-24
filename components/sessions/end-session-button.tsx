"use client"

import { useState, useTransition, type ReactNode } from "react"

import { DestinationLoading } from "@/components/destination-loading"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

/**
 * Closes a live session's attendance before its time is up.
 *
 * It asks first: the QR code stops working for everyone, and an ended session
 * cannot be opened again. `openingFrame` is the loading frame of the page that
 * follows, shown from the click as it is when a session starts; without one the
 * question stays up until `onEnded` takes the session off the screen. A failed
 * end brings the question back with the reason, and pressing again is safe.
 */
export function EndSessionButton({
  sessionId,
  sessionName,
  openingFrame,
  onEnded,
}: {
  sessionId: string
  sessionName: string
  openingFrame?: ReactNode
  onEnded: (sessionId: string) => void
}) {
  const [isAsking, setIsAsking] = useState(false)
  const [isEnding, setIsEnding] = useState(false)
  const [isLeaving, startLeaving] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const busy = isEnding || isLeaving
  const showsFrame = busy && Boolean(openingFrame)

  const endSession = async () => {
    setIsEnding(true)
    setError(null)

    try {
      const response = await fetch(`/api/sessions/${sessionId}/end`, { method: "POST" })

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null
        setError(payload?.error ?? "The session could not be ended.")
        return
      }

      setIsAsking(false)
      startLeaving(() => onEnded(sessionId))
    } catch {
      setError("Unable to reach the server. Check your connection and try again.")
    } finally {
      setIsEnding(false)
    }
  }

  return (
    <>
      {showsFrame ? <DestinationLoading>{openingFrame}</DestinationLoading> : null}

      <Button
        type="button"
        variant="outline"
        className="h-10 rounded-full font-semibold"
        onClick={() => {
          setError(null)
          setIsAsking(true)
        }}
      >
        End session
      </Button>

      <AlertDialog
        open={isAsking && !showsFrame}
        onOpenChange={(open) => {
          if (!busy) {
            setIsAsking(open)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base">End “{sessionName}”?</AlertDialogTitle>
            <AlertDialogDescription className="text-[13px]">
              Attendance closes now, and the QR code and link stop working. Everyone already marked stays on the
              list. You cannot open this session again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error ? (
            <p role="alert" className="text-center text-[13px] text-destructive sm:text-left">
              {error}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel className="text-[13px]" disabled={busy}>
              Keep it open
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-[13px] text-destructive-foreground hover:bg-destructive/90"
              disabled={busy}
              onClick={(event) => {
                // Closing on the click would hide a failure; the answer decides.
                event.preventDefault()
                void endSession()
              }}
            >
              {busy ? "Ending…" : "End session"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
