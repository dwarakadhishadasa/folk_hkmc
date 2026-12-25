import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * FOLK and Gita Life are one product with two looks. A page or endpoint added to
 * FOLK alone leaves shared screens in Gita Life linking to a 404, and nothing else
 * fails when that happens.
 */

const APPS = path.join(__dirname, "..", "apps")
const FOLK = path.join(APPS, "folk", "app")
const GITA_LIFE = path.join(APPS, "gita-life", "app")

/** Routes only FOLK has: the paid youth course sold on FOLK's own home page. */
const FOLK_ONLY = ["api/gita-life/registration/route.ts"]

const ROUTE_FILE = /^(page|layout|loading|error|route)\.tsx?$/

function routeFiles(root: string, dir = ""): string[] {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const name = dir ? `${dir}/${entry.name}` : entry.name

    if (entry.isDirectory()) return routeFiles(root, name)
    return ROUTE_FILE.test(entry.name) ? [name] : []
  })
}

const read = (root: string, name: string) => readFileSync(path.join(root, name), "utf8").replace(/\r\n/g, "\n")

describe("Gita Life keeps up with FOLK", () => {
  const folkRoutes = routeFiles(FOLK)

  it("has every page and endpoint FOLK has", () => {
    expect(folkRoutes.length).toBeGreaterThan(50)

    const missing = folkRoutes.filter(
      (name) => !FOLK_ONLY.includes(name) && !existsSync(path.join(GITA_LIFE, name)),
    )
    expect(missing).toEqual([])
  })

  it("serves the same campaign endpoints, line for line", () => {
    const drifted = folkRoutes.filter(
      (name) => name.startsWith("api/dialer/") && read(FOLK, name) !== read(GITA_LIFE, name),
    )
    expect(drifted).toEqual([])
  })

  it("imports nothing from the other app", () => {
    const crossed = routeFiles(GITA_LIFE).filter((name) => read(GITA_LIFE, name).includes("apps/folk"))
    expect(crossed).toEqual([])
  })
})
