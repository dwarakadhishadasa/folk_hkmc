"use client"

import { useRef, useState } from "react"

import { AUTH_FIELD_CLASS, AUTH_LABEL_CLASS } from "@/components/auth-form-styles"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { RegistrationCenter } from "@/lib/public-registration"
import { cn } from "@/lib/utils"

const FIELD_ID = "closestCenter"
const ERROR_ID = `${FIELD_ID}-error`

/** `SelectTrigger` brings its own height, fill and focus ring. These give way to the form's. */
const TRIGGER_CLASS = cn(
  AUTH_FIELD_CLASS,
  "data-[size=default]:h-auto data-[placeholder]:text-foreground dark:bg-field dark:hover:bg-field focus-visible:border-[var(--program-accent)] focus-visible:ring-4 focus-visible:ring-ring/15",
)

/**
 * Where the person would attend, which decides the preacher they arrive with. For
 * the public Register page only: a session link already names both.
 */
export function ClosestCenterField({
  centers,
  value,
  onChange,
}: {
  centers: readonly RegistrationCenter[]
  /** The chosen center's id, or empty. */
  value: string
  onChange: (centerId: string) => void
}) {
  const [isMissing, setIsMissing] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  return (
    <Field
      className="gap-2"
      // The browser checks a hidden copy of the list, so its own message would point
      // at nothing. This one stands under the field that has to be filled in.
      onInvalidCapture={(event) => {
        event.preventDefault()
        setIsMissing(true)
        triggerRef.current?.focus()
      }}
    >
      <FieldLabel htmlFor={FIELD_ID} className={AUTH_LABEL_CLASS}>
        Closest Center <span className="text-destructive">*</span>
      </FieldLabel>
      <Select
        // Only `undefined` counts as unanswered; an empty string passes the check.
        value={value || undefined}
        onValueChange={(centerId) => {
          setIsMissing(false)
          onChange(centerId)
        }}
        required
      >
        <SelectTrigger
          ref={triggerRef}
          id={FIELD_ID}
          aria-invalid={isMissing ? true : undefined}
          aria-describedby={isMissing ? ERROR_ID : undefined}
          className={TRIGGER_CLASS}
        >
          <SelectValue placeholder="Select your closest center" />
        </SelectTrigger>
        <SelectContent>
          {centers.map((center) => (
            <SelectItem key={center.id} value={center.id} className="min-h-11 pl-3">
              {center.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {isMissing ? (
        <FieldError id={ERROR_ID} className="text-xs">
          Choose your closest center.
        </FieldError>
      ) : null}
    </Field>
  )
}
