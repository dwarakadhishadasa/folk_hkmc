import { describe, expect, it } from "vitest"

import {
  fillWhatsAppMessage,
  insertMessageName,
  messageFirstName,
  unknownMessageName,
  whatsAppHref,
  whatsAppMessageParts,
  whatsAppNumber,
} from "@/lib/dialer/whatsapp-message"

const names = { contactName: "S. Priya", callerName: "Karthik R" }

describe("fillWhatsAppMessage", () => {
  it("fills in the contact's first name and the caller's full name", () => {
    expect(
      fillWhatsAppMessage("Hare Krishna {name}, this is {caller} from FOLK Chennai.", names),
    ).toBe("Hare Krishna Priya, this is Karthik R from FOLK Chennai.")
  })

  it("fills in every use, however the braces were typed", () => {
    expect(fillWhatsAppMessage("{Name} { name } {CALLER}", names)).toBe("Priya Priya Karthik R")
  })

  it("leaves the rest exactly as it was written", () => {
    const message = "Sunday, 5 pm 🙏\n\n*Bring a friend* & come: https://example.test/?a=1&b=2"

    expect(fillWhatsAppMessage(message, names)).toBe(message)
  })

  it("does not read a name that itself looks like a placeholder", () => {
    expect(
      fillWhatsAppMessage("{name}, {caller}", { contactName: "Priya", callerName: "{name}" }),
    ).toBe("Priya, {name}")
  })
})

describe("whatsAppMessageParts", () => {
  it("keeps the filled-in names apart from the wording around them", () => {
    expect(whatsAppMessageParts("Hi {name}!", names)).toEqual([
      { kind: "text", text: "Hi " },
      { kind: "name", text: "Priya" },
      { kind: "text", text: "!" },
    ])
  })

  it("marks anything else in braces as it was typed", () => {
    expect(whatsAppMessageParts("{Date} at 5", names)).toEqual([
      { kind: "unknown", text: "{Date}" },
      { kind: "text", text: " at 5" },
    ])
  })

  it("has nothing to show for an empty message", () => {
    expect(whatsAppMessageParts("", names)).toEqual([])
  })
})

describe("unknownMessageName", () => {
  it("accepts the two names and ordinary punctuation", () => {
    expect(unknownMessageName("Hi {name}, {caller} here :{ see you")).toBeNull()
  })

  it.each([
    ["Hi {name}, see you on {date}", "{date}"],
    ["Hi {first name}", "{first name}"],
    ["Hi {}", "{}"],
  ])("names the first one it cannot fill in: %s", (message, unknown) => {
    expect(unknownMessageName(message)).toBe(unknown)
  })
})

describe("insertMessageName", () => {
  it.each([
    ["after a space", "Hi | there", "Hi {name}| there"],
    ["straight after a word", "Hi| there", "Hi {name}| there"],
    ["straight after another name", "{caller}|", "{caller} {name}|"],
    ["straight after an emoji", "Hi 🙏|", "Hi 🙏 {name}|"],
    ["at the start", "|, hello", "{name}|, hello"],
    ["on a new line", "Hi\n|", "Hi\n{name}|"],
    ["inside a bracket", "(|)", "({name}|)"],
    ["over a selected word", "Hi |friend|, hello", "Hi {name}|, hello"],
  ])("puts the name %s", (_where, typed, expected) => {
    const start = typed.indexOf("|")
    const end = Math.max(start, typed.lastIndexOf("|") - 1)
    const result = insertMessageName(typed.replaceAll("|", ""), "{name}", start, end)

    expect(`${result.message.slice(0, result.caret)}|${result.message.slice(result.caret)}`).toBe(
      expected,
    )
  })
})

describe("messageFirstName", () => {
  it.each([
    ["Priya Raman", "Priya"],
    ["  Priya   Raman ", "Priya"],
    ["Priya S", "Priya"],
    ["Priya S.", "Priya"],
    ["Priya.", "Priya"],
    ["Priya", "Priya"],
  ])("uses the first word of %j", (fullName, expected) => {
    expect(messageFirstName(fullName)).toBe(expected)
  })

  it.each([
    ["S. Priya", "Priya"],
    ["S Priya", "Priya"],
    ["R.Priya", "Priya"],
    ["K.S. Raman", "Raman"],
    ["KR Ramesh", "Ramesh"],
    ["AR Rahman", "Rahman"],
    ["Dr. Anand Kumar", "Anand"],
    ["Mr Anand", "Anand"],
    ["Smt Lakshmi", "Lakshmi"],
    ["Md Irfan", "Irfan"],
    ["சு. பிரியா", "பிரியா"],
  ])("steps over the initials and titles in %j", (fullName, expected) => {
    expect(messageFirstName(fullName)).toBe(expected)
  })

  it.each([
    ["Sri Ram", "Sri Ram"],
    ["SRI VIDYA K", "Sri Vidya"],
    ["Sri", "Sri"],
  ])("keeps both halves of %j", (fullName, expected) => {
    expect(messageFirstName(fullName)).toBe(expected)
  })

  it.each([
    ["PRIYA RAMAN", "Priya"],
    ["priya raman", "Priya"],
    ["McDonald Raj", "McDonald"],
    ["D'souza", "D'souza"],
  ])("tidies the capitals of %j", (fullName, expected) => {
    expect(messageFirstName(fullName)).toBe(expected)
  })

  it.each([
    ["Priya(SRM)", "Priya"],
    ["Priya, Anna Nagar", "Priya"],
    ["Priya 🌸", "Priya"],
  ])("drops what was typed around the name in %j", (fullName, expected) => {
    expect(messageFirstName(fullName)).toBe(expected)
  })

  it.each(["S K", "VJ", "S.", "9876"])("uses %j whole when there is no first name in it", (fullName) => {
    expect(messageFirstName(fullName)).toBe(fullName)
  })
})

describe("whatsAppNumber", () => {
  it.each([
    ["9876543210", "919876543210"],
    ["98765 43210", "919876543210"],
    ["09876543210", "919876543210"],
    ["919876543210", "919876543210"],
    ["+91 98765-43210", "919876543210"],
    ["0091 9876543210", "919876543210"],
    ["9198765432", "919198765432"],
    ["+1 415 555 0134", "14155550134"],
    ["0044 20 7946 0958", "442079460958"],
  ])("reads %j", (phone, expected) => {
    expect(whatsAppNumber(phone)).toBe(expected)
  })

  it.each([
    ["", "blank"],
    ["n/a", "not a number"],
    ["98765", "too short"],
    ["044 2345 6789", "a landline"],
    ["+91 44 2345 6789", "a landline with its country code"],
    ["9876543210 / 9123456780", "two numbers in one field"],
  ])("offers no chat for %j (%s)", (phone) => {
    expect(whatsAppNumber(phone)).toBeNull()
  })
})

describe("whatsAppHref", () => {
  it("opens the chat with the message typed, line breaks and symbols intact", () => {
    const message = "Hare Krishna Priya 🙏\nTea & talk, 100% free?"
    const href = whatsAppHref("9876543210", message)

    expect(href).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/)
    expect(new URL(href ?? "").searchParams.get("text")).toBe(message)
  })

  it("opens the chat alone when there is nothing to type", () => {
    expect(whatsAppHref("9876543210")).toBe("https://wa.me/919876543210")
  })

  it("has no link for a number WhatsApp cannot open", () => {
    expect(whatsAppHref("044 2345 6789", "Hi")).toBeNull()
  })
})
