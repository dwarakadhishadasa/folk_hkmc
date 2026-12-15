"use client"

import { useEffect, useRef, useState } from "react"
import { format, parseISO } from "date-fns"

import { AUTH_FIELD_CLASS } from "@/components/auth-form-styles"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { formatDateOfBirth, formatTypedDate, readDateOfBirth } from "@/lib/date-of-birth"
import { cn } from "@/lib/utils"

const PATTERN = "DD/MM/YYYY"

/** `Input` brings its own height, dark fill and focus ring. These give way to the form's. */
const TYPED_FIELD_CLASS = cn(
  AUTH_FIELD_CLASS,
  "h-auto dark:bg-field focus-visible:border-[var(--program-accent)] focus-visible:ring-4 focus-visible:ring-ring/15",
)

/**
 * One date with two ways in: the browser's calendar, and a box to type it into.
 * Each shows what the other was given.
 *
 * A date out of range is still reported through `onChange`, and it is the typed
 * box's validity that stops the form. Reporting an empty value instead would blank
 * the calendar under somebody typing a year into it, because the first digit alone
 * already reads as the year 1.
 */
export function DateOfBirthInput({
  id,
  value,
  onChange,
  required = false,
}: {
  /** The calendar's id, for the label that names the whole field. */
  id: string
  /** `YYYY-MM-DD`, or empty. */
  value: string
  onChange: (value: string) => void
  required?: boolean
}) {
  const [typed, setTyped] = useState(() => formatDateOfBirth(value))
  /** Whether the person is done with the date, so a problem is worth raising. */
  const [isSettled, setIsSettled] = useState(false)
  const typedRef = useRef<HTMLInputElement>(null)

  const { problem } = readDateOfBirth(typed)
  const error = isSettled ? problem : null
  const inWords = value && !problem ? format(parseISO(value), "d MMMM yyyy") : null
  const noteId = `${id}-note`

  useEffect(() => {
    typedRef.current?.setCustomValidity(problem ?? "")
  }, [problem])

  const update = (text: string) => {
    setTyped(text)
    onChange(readDateOfBirth(text).iso)
  }

  return (
    <>
      <input
        id={id}
        name={id}
        type="date"
        value={value}
        onChange={(event) => {
          update(formatDateOfBirth(event.target.value))
          setIsSettled(false)
        }}
        onBlur={() => setIsSettled(true)}
        // A half-typed date leaves the calendar empty too, and then it is the typed
        // box that has to be named as the one to fix.
        required={required && typed === ""}
        className={AUTH_FIELD_CLASS}
      />
      <Field className="gap-2">
        <FieldLabel
          htmlFor={`${id}-typed`}
          className="text-xs font-normal text-muted-foreground"
        >
          Or type the date
        </FieldLabel>
        <Input
          ref={typedRef}
          id={`${id}-typed`}
          inputMode="numeric"
          autoComplete="off"
          placeholder={PATTERN}
          maxLength={PATTERN.length}
          value={typed}
          onChange={(event) => {
            const text = formatTypedDate(event.target.value, typed)
            update(text)
            setIsSettled(text.length === PATTERN.length)
          }}
          onBlur={() => {
            if (value) setTyped(formatDateOfBirth(value))
            setIsSettled(true)
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={noteId}
          className={TYPED_FIELD_CLASS}
        />
        {/* One line either way. The error appears as the field loses focus, and a taller
         * one would move the button out from under the tap that caused it. */}
        {error ? (
          <FieldError id={noteId} className="text-xs">
            {error}
          </FieldError>
        ) : (
          <FieldDescription id={noteId} aria-live="polite" className="text-xs">
            {inWords ?? "For example, 15/08/1995"}
          </FieldDescription>
        )}
      </Field>
    </>
  )
}
