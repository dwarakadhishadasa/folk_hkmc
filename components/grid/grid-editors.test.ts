import { describe, expect, it } from "vitest"

import { GRID_EDITOR_KEYS, resolveGridEditor } from "@/components/grid/grid-editors"
import type { GridEditorContext, GridEditorKey, GridEditorOptions } from "@/components/grid/grid-editor-types"

const options: GridEditorOptions = {
  options: ["Walk-in", "Book stall"],
  users: [{ id: "user-1", name: "Asha" }],
  records: [{ id: "place-1", label: "Adyar" }],
}

function parse(key: GridEditorKey, draft: string): unknown {
  return resolveGridEditor(key)!.parse(draft, { label: "Field", options } as GridEditorContext<unknown>)
}

/** Throwing is how an editor refuses a value; the grid then reverts the cell. */
describe("what each cell editor accepts", () => {
  it.each<[GridEditorKey, string, unknown]>([
    ["text", "Asha", "Asha"],
    ["longtext", "x".repeat(2000), "x".repeat(2000)],
    ["number", " 42.5 ", 42.5],
    ["currency", "19.99", 1999],
    ["checkbox", "TRUE", true],
    ["select", "Walk-in", "Walk-in"],
    ["multiselect", "Walk-in, Book stall", ["Walk-in", "Book stall"]],
    ["date", "2026-03-05", "2026-03-05"],
    ["url", "https://example.com", "https://example.com"],
    ["email", "asha@example.com", "asha@example.com"],
    ["user", "user-1", "user-1"],
    ["linked", "place-1", ["place-1"]],
  ])("%s takes a valid value", (key, draft, expected) => {
    expect(parse(key, draft)).toEqual(expected)
  })

  it.each<[GridEditorKey, string, RegExp]>([
    ["longtext", "x".repeat(2001), /2000 characters or fewer/],
    ["number", "42abc", /must be a number/],
    ["number", "1,000", /must be a number/],
    ["currency", "19.999", /at most two decimal places/],
    ["checkbox", "maybe", /checked or unchecked/],
    ["select", "Nowhere", /is not an option/],
    ["multiselect", "Walk-in, Nowhere", /"Nowhere" is not an option/],
    ["date", "2026-02-31", /real date/],
    ["url", "example.com", /full URL/],
    ["email", "asha@example", /email address/],
    ["user", "stranger", /is not a known/],
    ["linked", "elsewhere", /is not a known/],
  ])("%s refuses %j", (key, draft, message) => {
    expect(() => parse(key, draft)).toThrow(message)
  })

  it("clears to nothing, or to an empty list for a linked record", () => {
    for (const key of ["number", "currency", "select", "multiselect", "date", "url", "email", "user"] as const) {
      expect(parse(key, " "), key).toBeNull()
    }
    expect(parse("linked", "")).toEqual([])
  })

  it("has a working editor for every type", () => {
    expect(GRID_EDITOR_KEYS).toHaveLength(12)
    for (const key of GRID_EDITOR_KEYS) {
      expect(resolveGridEditor(key)?.parse, key).toBeTypeOf("function")
      expect(resolveGridEditor(key)?.renderEditor, key).toBeTypeOf("function")
    }
  })

  it("commits on click only for the checkbox", () => {
    expect(GRID_EDITOR_KEYS.filter((key) => resolveGridEditor(key)?.commitsOnInteraction)).toEqual(["checkbox"])
  })
})
