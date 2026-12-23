/**
 * A campaign's WhatsApp message: what may be written in it, what one contact
 * receives, and the link that opens it in the caller's own WhatsApp.
 *
 * The form that writes the message, the service that stores it and the card
 * that sends it all read it through here, so they cannot disagree about which
 * names FOLK fills in. Nothing is sent from here: the link opens the chat with
 * the text already typed, and the caller presses Send.
 */

/** `dialer_campaigns_whatsapp_message_length` holds the same limit. */
export const WHATSAPP_MESSAGE_MAX_LENGTH = 1000

export const CONTACT_NAME_TOKEN = "{name}"
export const CALLER_NAME_TOKEN = "{caller}"

export type WhatsAppMessageNames = {
  contactName: string
  callerName: string
}

export type WhatsAppMessagePart = {
  kind: "text" | "name" | "unknown"
  text: string
}

/** One pair of braces on one line reads as a name to fill in. */
const TOKEN = /\{[^{}\n]*\}/g

/** The message in order, with each name filled in and anything else in braces kept apart. */
export function whatsAppMessageParts(
  message: string,
  names: WhatsAppMessageNames,
): WhatsAppMessagePart[] {
  const values = new Map([
    [CONTACT_NAME_TOKEN, messageFirstName(names.contactName)],
    [CALLER_NAME_TOKEN, names.callerName.trim()],
  ])
  const parts: WhatsAppMessagePart[] = []
  let end = 0

  for (const match of message.matchAll(TOKEN)) {
    const token = match[0]
    const start = match.index ?? 0
    const value = values.get(token.toLowerCase().replace(/\s/g, ""))

    if (start > end) {
      parts.push({ kind: "text", text: message.slice(end, start) })
    }

    parts.push(value === undefined ? { kind: "unknown", text: token } : { kind: "name", text: value })
    end = start + token.length
  }

  if (end < message.length) {
    parts.push({ kind: "text", text: message.slice(end) })
  }

  return parts
}

export function fillWhatsAppMessage(message: string, names: WhatsAppMessageNames): string {
  return whatsAppMessageParts(message, names)
    .map((part) => part.text)
    .join("")
}

/** The first thing in braces that FOLK cannot fill in, as it was typed. */
export function unknownMessageName(message: string): string | null {
  const names = { contactName: "", callerName: "" }

  return whatsAppMessageParts(message, names).find((part) => part.kind === "unknown")?.text ?? null
}

/** Text a name should not be glued to; an opening bracket or a line break is fine. */
const NEEDS_SPACE = /[\p{L}\p{M}\p{N}\p{Emoji_Presentation},.!?:;)}]$/u

/** Puts a name where the cursor was, a space clear of the word before it. */
export function insertMessageName(
  message: string,
  token: string,
  start: number,
  end: number,
): { message: string; caret: number } {
  const before = message.slice(0, start)
  const added = NEEDS_SPACE.test(before) ? ` ${token}` : token

  return { message: before + added + message.slice(end), caret: start + added.length }
}

const LETTERS = /[\p{L}\p{M}'’]+/u

/** Common first halves of a two-word name: "Sri Ram" is not "Sri". */
const SRI = /^(?:sri|shri|sree|shree)$/i

/**
 * "S." and "Dr." carry a dot; "S", "AR", "KR" and "Smt" do not, so a single
 * letter, two capitals, or a short run of consonants is not a first name either.
 */
function isInitialOrTitle(word: string): boolean {
  return (
    word.endsWith(".") ||
    /^[a-z]$/i.test(word) ||
    /^[A-Z]{2}$/.test(word) ||
    /^[b-df-hj-np-tv-xz]{2,4}$/i.test(word)
  )
}

/** Names typed all in one case are the form's doing; "McDonald" is the contact's. */
function inNameCase(word: string): string {
  return word === word.toLowerCase() || word === word.toUpperCase()
    ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    : word
}

/**
 * The name to greet a contact by.
 *
 * Contacts are stored as they were given, and in Tamil Nadu that is as often
 * "S. Priya" as "Priya S", so the first word alone would greet half of them by
 * an initial. A name made only of initials is used whole.
 */
export function messageFirstName(fullName: string): string {
  const name = fullName.trim().replace(/\s+/g, " ")
  const [first, second] = name
    .replace(/[.\s]+$/, "")
    .replace(/\./g, ". ")
    .split(/\s+/)
    .filter((word) => !isInitialOrTitle(word))
    .flatMap((word) => word.match(LETTERS) ?? [])
    .map(inNameCase)

  if (!first) {
    return name
  }

  return second && SRI.test(first) ? `${first} ${second}` : first
}

const INDIAN_MOBILE = /^[6-9]\d{9}$/

/**
 * The contact's number the way `wa.me` wants it: country code first, digits only.
 *
 * Contacts are stored as ten Indian digits, but the grid accepts whatever was
 * typed, so a leading 0 or 91 is dropped and a number with its own country code
 * is kept. `null` means WhatsApp could not open a chat, so no button is offered.
 */
export function whatsAppNumber(phone: string): string | null {
  const typed = phone.trim()
  const digits = typed.replace(/\D/g, "")
  const isInternational = typed.startsWith("+") || digits.startsWith("00")
  const full = digits.replace(/^00/, "")

  if (isInternational && !full.startsWith("91")) {
    return /^[1-9]\d{7,14}$/.test(full) ? full : null
  }

  const national = full.length > 10 ? full.replace(/^(?:91|0)/, "") : full

  return INDIAN_MOBILE.test(national) ? `91${national}` : null
}

/** The contact's chat, with the message already typed when there is one to send. */
export function whatsAppHref(phone: string, message?: string): string | null {
  const number = whatsAppNumber(phone)

  if (!number) {
    return null
  }

  return `https://wa.me/${number}${message ? `?text=${encodeURIComponent(message)}` : ""}`
}
