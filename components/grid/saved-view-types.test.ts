import { describe, expect, it } from "vitest"

import { mergeSavedViews, type SavedGridView } from "./saved-view-types"

function view(id: string, updatedAt: string, sort: string): SavedGridView {
  return {
    id,
    name: id,
    viewType: "grid",
    config: { sorting: [{ id: sort, desc: false }] } as unknown as SavedGridView["config"],
    position: 0,
    ownerUserId: null,
    visibility: "personal",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt,
  }
}

const EARLIER = "2026-01-02T00:00:00.000Z"
const LATER = "2026-01-03T00:00:00.000Z"

function merged(current: SavedGridView[], incoming: SavedGridView[], removed: string[] = []) {
  return mergeSavedViews(current, incoming, new Set(removed)).map((entry) => [entry.id, entry.config.sorting[0]?.id])
}

describe("mergeSavedViews", () => {
  it("takes the server's copy when it is newer", () => {
    expect(merged([view("a", EARLIER, "name")], [view("a", LATER, "phone")])).toEqual([["a", "phone"]])
  })

  it("keeps the copy here when it is newer", () => {
    expect(merged([view("a", LATER, "phone")], [view("a", EARLIER, "name")])).toEqual([["a", "phone"]])
  })

  it("keeps an edit whose save has not been answered yet", () => {
    expect(merged([view("a", EARLIER, "phone")], [view("a", EARLIER, "name")])).toEqual([["a", "phone"]])
  })

  it("never brings back a view that was deleted here", () => {
    expect(merged([], [view("a", LATER, "name")], ["a"])).toEqual([])
  })
})
