"use client"

import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"

/** Choosing contacts, looking over the chosen ones, choosing callers: in the order they are gone through. */
const STEPS = ["contacts", "selected", "callers"] as const

export type CampaignStep = (typeof STEPS)[number]

const STEP_PARAM = "step"

/** On the history entries these steps add, to tell them from a reloaded or pasted address. */
const ADDED_BY_STEP = "campaignStep"

function isAddedByStep(): boolean {
  return (window.history.state as Record<string, unknown> | null)?.[ADDED_BY_STEP] === true
}

/**
 * Names the step in the address without a trip to the server: Next.js mirrors
 * both history calls into `useSearchParams`.
 *
 * The state is always a new object. Next.js takes one that carries its own marks
 * for one of its own calls, and would leave `useSearchParams` as it was.
 */
function setAddress(step: CampaignStep, mode: "push" | "replace") {
  const url = new URL(window.location.href)

  if (step === "contacts") {
    url.searchParams.delete(STEP_PARAM)
  } else {
    url.searchParams.set(STEP_PARAM, step)
  }

  const href = `${url.pathname}${url.search}`

  if (mode === "push") {
    window.history.pushState({ [ADDED_BY_STEP]: true }, "", href)
  } else {
    window.history.replaceState({ [ADDED_BY_STEP]: step !== "contacts" && isAddedByStep() }, "", href)
  }
}

/**
 * Which step is on show, kept in the address so that the phone's own Back goes
 * one step back instead of out of the campaign.
 */
export function useCampaignStep({
  hasPicks,
  isLeaving,
}: {
  /** Whether there is anything to show beyond the first step. */
  hasPicks: boolean
  /** Another page is on its way. Touching the address now would call it off. */
  isLeaving: boolean
}) {
  const asked = useSearchParams().get(STEP_PARAM)
  const step: CampaignStep = hasPicks && (asked === "selected" || asked === "callers") ? asked : "contacts"
  const isGoingBack = useRef(false)
  const [trail, setTrail] = useState<{ step: CampaignStep; from: CampaignStep | null }>({ step, from: null })

  if (trail.step !== step) {
    setTrail({ step, from: trail.step })
  }

  useEffect(() => {
    isGoingBack.current = false
  }, [asked])

  // An address naming a step with nothing to show on it is put right, so that
  // picking a contact does not jump there. Next.js takes over the history calls
  // in an effect that runs after this one on a first load, hence the microtask.
  useEffect(() => {
    if (asked === null || step !== "contacts" || isLeaving) {
      return
    }

    const pathname = window.location.pathname

    queueMicrotask(() => {
      if (window.location.pathname === pathname) {
        setAddress("contacts", "replace")
      }
    })
  }, [asked, step, isLeaving])

  return {
    step,
    /** Which way the last change of step went; `null` until there has been one. */
    direction: trail.from === null ? null : STEPS.indexOf(step) > STEPS.indexOf(trail.from) ? "forward" : "back",
    /** Looking the picks over is a side step: choosing callers takes its place in the history. */
    openStep: (next: "selected" | "callers") => {
      if (new URL(window.location.href).searchParams.get(STEP_PARAM) !== next) {
        setAddress(next, step === "contacts" ? "push" : "replace")
      }
    },
    backToContacts: () => {
      if (isGoingBack.current) {
        return
      }

      if (isAddedByStep()) {
        isGoingBack.current = true
        window.history.back()
      } else {
        setAddress("contacts", "replace")
      }
    },
  }
}
