import { describe, expect, it } from "vitest"

import {
  forgetOldPicks,
  keepPicks,
  NO_PICKS,
  parsePicks,
  picksKey,
  readPicks,
  usablePicks,
  type CampaignPicks,
} from "./kept-picks"

const NOW = Date.UTC(2026, 11, 23, 6)
const DAY = 24 * 60 * 60 * 1000

/** Enough of `Storage` to hold strings; what it holds can be read back through `entries`. */
class MemoryStore {
  entries = new Map<string, string>()

  get length() {
    return this.entries.size
  }

  key(index: number) {
    return [...this.entries.keys()][index] ?? null
  }

  getItem(key: string) {
    return this.entries.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.entries.set(key, value)
  }

  removeItem(key: string) {
    this.entries.delete(key)
  }
}

class RefusingStore extends MemoryStore {
  override getItem(): string {
    throw new Error("storage is off")
  }

  override setItem(): void {
    throw new Error("storage is full")
  }
}

const PICKS: CampaignPicks = {
  contactIds: ["contact-1", "contact-2"],
  callers: [
    { userId: "divya", share: 2 },
    { userId: "anand", share: 5 },
  ],
  uneven: true,
}

const KEY = picksKey("operator", "campaign-1")

describe("keepPicks and readPicks", () => {
  it("reads back what was kept", () => {
    const store = new MemoryStore()
    keepPicks(KEY, PICKS, store, NOW)

    expect(readPicks(KEY, store, NOW + DAY)).toEqual(PICKS)
  })

  it("keeps each person's and each campaign's picks apart", () => {
    const store = new MemoryStore()
    keepPicks(KEY, PICKS, store, NOW)

    expect(readPicks(picksKey("someone-else", "campaign-1"), store, NOW)).toBeNull()
    expect(readPicks(picksKey("operator", "campaign-2"), store, NOW)).toBeNull()
  })

  it("forgets the campaign once nothing is picked", () => {
    const store = new MemoryStore()
    keepPicks(KEY, PICKS, store, NOW)
    keepPicks(KEY, NO_PICKS, store, NOW)

    expect(store.entries.size).toBe(0)
  })

  it("keeps the callers even while no contact is picked", () => {
    const store = new MemoryStore()
    keepPicks(KEY, { ...PICKS, contactIds: [] }, store, NOW)

    expect(readPicks(KEY, store, NOW)?.callers).toEqual(PICKS.callers)
  })

  it("carries on without storage", () => {
    const store = new RefusingStore()

    expect(() => keepPicks(KEY, PICKS, store, NOW)).not.toThrow()
    expect(readPicks(KEY, store, NOW)).toBeNull()
    expect(readPicks(KEY, null, NOW)).toBeNull()
  })
})

describe("parsePicks", () => {
  it("drops picks nobody came back to for two weeks", () => {
    const raw = JSON.stringify({ ...PICKS, savedAt: NOW })

    expect(parsePicks(raw, NOW + 14 * DAY)).toEqual(PICKS)
    expect(parsePicks(raw, NOW + 14 * DAY + 1)).toBeNull()
  })

  it("answers nothing for text that is not picks", () => {
    for (const raw of [null, "", "{", "null", "[]", "7", '{"contactIds":[],"callers":[]}', '{"savedAt":1}']) {
      expect(parsePicks(raw, NOW)).toBeNull()
    }
  })

  it("repairs a share that is out of range and skips entries that are not ids", () => {
    const raw = JSON.stringify({
      contactIds: ["contact-1", 7, null],
      callers: [{ userId: "divya", share: 99 }, { userId: "anand", share: 3 }, { share: 2 }, null],
      uneven: "yes",
      savedAt: NOW,
    })

    expect(parsePicks(raw, NOW)).toEqual({
      contactIds: ["contact-1"],
      callers: [
        { userId: "divya", share: 2 },
        { userId: "anand", share: 3 },
      ],
      uneven: false,
    })
  })
})

describe("usablePicks", () => {
  it("lets go of contacts and callers who are no longer offered", () => {
    expect(usablePicks(PICKS, new Set(["contact-2", "contact-3"]), new Set(["anand"]))).toEqual({
      contactIds: ["contact-2"],
      callers: [{ userId: "anand", share: 5 }],
      uneven: true,
    })
  })
})

describe("forgetOldPicks", () => {
  it("clears old and broken picks and leaves everything else alone", () => {
    const store = new MemoryStore()
    keepPicks(KEY, PICKS, store, NOW)
    keepPicks(picksKey("operator", "campaign-old"), PICKS, store, NOW - 15 * DAY)
    store.setItem(picksKey("operator", "campaign-broken"), "{")
    store.setItem("hkmc.campaigns.viewSidebarConfig", "{}")

    forgetOldPicks(store, NOW)

    expect([...store.entries.keys()].sort()).toEqual([KEY, "hkmc.campaigns.viewSidebarConfig"].sort())
  })
})
