import { afterEach, describe, expect, it, vi } from "vitest"

import { createMessageSync } from "@/components/campaign/caller/message-sync"

/** Records each request, and answers it when the test says so. */
function heldStore() {
  const requests: Array<{ id: string; sent: boolean; answer: (isStored: boolean) => Promise<void> }> = []

  const store = (id: string, sent: boolean) =>
    new Promise<boolean>((resolve) => {
      requests.push({
        id,
        sent,
        answer: async (isStored) => {
          resolve(isStored)
          await new Promise((done) => setTimeout(done))
        },
      })
    })

  return { requests, store, asked: () => requests.map(({ id, sent }) => `${id}:${sent}`) }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("createMessageSync", () => {
  it("asks during the tap itself, before the page can be hidden", () => {
    const { asked, store } = heldStore()

    createMessageSync(store).set("priya", true)

    expect(asked()).toEqual(["priya:true"])
  })

  it("holds an undo until the mark it undoes is stored", async () => {
    const { asked, requests, store } = heldStore()
    const sync = createMessageSync(store)

    sync.set("priya", true)
    sync.set("priya", false)
    expect(asked()).toEqual(["priya:true"])

    await requests[0].answer(true)
    expect(asked()).toEqual(["priya:true", "priya:false"])

    await requests[1].answer(true)
    sync.retry()
    expect(asked()).toHaveLength(2)
  })

  it("does not make one contact wait for another", () => {
    const { asked, store } = heldStore()
    const sync = createMessageSync(store)

    sync.set("priya", true)
    sync.set("arun", true)

    expect(asked()).toEqual(["priya:true", "arun:true"])
  })

  it("keeps what could not be stored for the next try, and only that", async () => {
    const { asked, requests, store } = heldStore()
    const sync = createMessageSync(store)

    sync.set("priya", true)
    sync.set("arun", true)
    await requests[0].answer(false)
    await requests[1].answer(true)
    expect(asked()).toHaveLength(2)

    sync.retry()
    sync.retry()
    expect(asked()).toEqual(["priya:true", "arun:true", "priya:true"])

    await requests[2].answer(true)
    sync.retry()
    expect(asked()).toHaveLength(3)
  })

  it("sends the latest tap when the first request failed", async () => {
    const { asked, requests, store } = heldStore()
    const sync = createMessageSync(store)

    sync.set("priya", true)
    sync.set("priya", false)
    await requests[0].answer(false)

    expect(asked()).toEqual(["priya:true", "priya:false"])
  })

  it.each([
    ["stored", () => Promise.resolve({ status: 200 }), 1],
    ["refused", () => Promise.resolve({ status: 404 }), 1],
    ["failed on the server", () => Promise.resolve({ status: 500 }), 2],
    ["offline", () => Promise.reject(new TypeError("Failed to fetch")), 2],
  ])("asks the message route, and again only when it helps: %s", async (_case, answer, requests) => {
    const fetchMock = vi.fn(answer)
    vi.stubGlobal("fetch", fetchMock)
    const sync = createMessageSync()

    sync.set("priya", true)
    await new Promise((done) => setTimeout(done))
    sync.retry()

    expect(fetchMock).toHaveBeenCalledTimes(requests)
    expect(fetchMock).toHaveBeenLastCalledWith("/api/dialer/caller/assignments/priya/message", {
      method: "POST",
      keepalive: true,
    })
  })

  it("takes a mark back with DELETE", () => {
    const fetchMock = vi.fn(() => Promise.resolve({ status: 200 }))
    vi.stubGlobal("fetch", fetchMock)

    createMessageSync().set("priya", false)

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/dialer/caller/assignments/priya/message",
      expect.objectContaining({ method: "DELETE" }),
    )
  })
})
