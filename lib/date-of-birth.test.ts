import { describe, expect, it } from "vitest"

import { formatDateOfBirth, formatTypedDate, readDateOfBirth } from "@/lib/date-of-birth"

/** Feeds the keys in one at a time, as the field does. */
function type(keys: string, start = ""): string {
  return [...keys].reduce((shown, key) => formatTypedDate(shown + key, shown), start)
}

const backspace = (shown: string) => formatTypedDate(shown.slice(0, -1), shown)
const today = new Date(2026, 11, 15)

describe("formatTypedDate", () => {
  it("adds the slashes for digits typed on a number pad", () => {
    expect(type("1")).toBe("1")
    expect(type("15")).toBe("15")
    expect(type("150")).toBe("15/0")
    expect(type("15081995")).toBe("15/08/1995")
    expect(type("150819951")).toBe("15/08/1995")
  })

  it("keeps separators the person types, whichever they use", () => {
    expect(type("5/3/1995")).toBe("5/3/1995")
    expect(type("15-08-1995")).toBe("15/08/1995")
    expect(type("15.8.1995")).toBe("15/8/1995")
    expect(type("15 8 1995")).toBe("15/8/1995")
    expect(type("15//08")).toBe("15/08")
  })

  it("lays out a date pasted in one go", () => {
    expect(formatTypedDate("15081995", "")).toBe("15/08/1995")
    expect(formatTypedDate("15 - 08 - 1995", "")).toBe("15/08/1995")
    expect(formatTypedDate("5-3-1995", "15/08/1995")).toBe("5/3/1995")
  })

  it("deletes one character at a time, slashes included", () => {
    let shown = "15/08/1995"

    for (const expected of ["15/08/199", "15/08/19", "15/08/1", "15/08/", "15/08", "15/0", "15/", "15", "1", ""]) {
      shown = backspace(shown)
      expect(shown).toBe(expected)
    }
  })

  it("carries on from a partly deleted date", () => {
    expect(type("1990", "15/08/")).toBe("15/08/1990")
    expect(type("071990", "15")).toBe("15/07/1990")
  })

  it("leaves the month and year alone while the day is corrected", () => {
    expect(formatTypedDate("5/08/1995", "15/08/1995")).toBe("5/08/1995")
    expect(formatTypedDate("25/08/1995", "5/08/1995")).toBe("25/08/1995")
    expect(formatTypedDate("/08/1995", "5/08/1995")).toBe("/08/1995")
    expect(formatTypedDate("2/08/1995", "/08/1995")).toBe("2/08/1995")
  })

  it("ignores anything that is not part of a date", () => {
    expect(type("abc")).toBe("")
    expect(type("/")).toBe("")
  })
})

describe("readDateOfBirth", () => {
  it("reads a date with or without leading zeros", () => {
    const usable = { iso: "1995-03-05", problem: null }

    expect(readDateOfBirth("05/03/1995", today)).toEqual(usable)
    expect(readDateOfBirth("5/3/1995", today)).toEqual(usable)
    expect(readDateOfBirth("05031995", today)).toEqual(usable)
  })

  it("has no date and no complaint when nothing is typed", () => {
    expect(readDateOfBirth("", today)).toEqual({ iso: "", problem: null })
  })

  it.each(["1", "15/08", "15/08/", "15/08/95", "31/02/1995", "29/02/2023", "08/15/1995", "00/08/1995", "/08/1995"])(
    "asks for the date again after %s",
    (text) => {
      const { iso, problem } = readDateOfBirth(text, today)

      expect(iso).toBe("")
      expect(problem).toMatch(/^Check the date\./)
    },
  )

  it("accepts 29 February in a leap year", () => {
    expect(readDateOfBirth("29/02/2024", today)).toEqual({ iso: "2024-02-29", problem: null })
  })

  it("accepts 1900 to today and questions the year outside that", () => {
    expect(readDateOfBirth("01/01/1900", today).problem).toBeNull()
    expect(readDateOfBirth("15/12/2026", today).problem).toBeNull()

    for (const [text, iso] of [
      ["31/12/1899", "1899-12-31"],
      ["16/12/2026", "2026-12-16"],
      ["15/08/0001", "0001-08-15"],
    ]) {
      const read = readDateOfBirth(text, today)

      expect(read.iso).toBe(iso)
      expect(read.problem).toMatch(/between 1900 and today/)
    }
  })
})

describe("formatDateOfBirth", () => {
  it("turns a stored date into what the field shows, and back again", () => {
    expect(formatDateOfBirth("1995-08-15")).toBe("15/08/1995")
    expect(readDateOfBirth(formatDateOfBirth("1995-08-15"), today).iso).toBe("1995-08-15")
    expect(formatDateOfBirth("")).toBe("")
  })
})
