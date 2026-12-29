import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"

import { afterEach, describe, expect, it, vi } from "vitest"

import { listAuthUsersMatching } from "../e2e/fixtures/auth-users"
import { E2E_ROLES } from "../e2e/fixtures/roles"

/**
 * Rules about the source itself, which break without anything else failing. They
 * read files only, so they run here, in CI, and not in the browser suite.
 */

const ROOT = path.join(__dirname, "..")
const HOSTED_URL = "https://etwunirahuucodcxydgs.supabase.co"

const read = (...parts: string[]) => readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n")

function sourceFiles(...dir: string[]): string[] {
  return readdirSync(path.join(ROOT, ...dir), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === ".auth") return []
    if (entry.isDirectory()) return sourceFiles(...dir, entry.name)
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path.posix.join(...dir, entry.name)] : []
  })
}

/** Comments may name what the code must not do. */
const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1")

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe("colours and sizes", () => {
  /**
   * The filter popover's two deliberate exceptions: a footer label that is white
   * on the dark popover, and a cap on the height of a popover, which is not the
   * grid's own scroll area.
   */
  const ALLOWED = [
    "dark:hover:bg-transparent",
    "dark:hover:text-white",
    "max-h-[min(70vh,var(--radix-popover-content-available-height))]",
  ]

  it("the grid takes its colours from the theme and its height from its frame", () => {
    const files = sourceFiles("components", "grid")
    expect(files.length).toBeGreaterThan(20)

    const broken = files.filter((name) => {
      const source = ALLOWED.reduce((text, allowed) => text.replaceAll(allowed, ""), withoutComments(read(name)))

      return (
        /#[0-9a-fA-F]{3,8}\b|rgba?\(|\bdark:|\b(?:bg|text|border|ring|fill|stroke)-(?:white|black)\b/.test(source) ||
        /theme-toggle|ThemeToggle/.test(source) ||
        /\d\s*(?:d?vh|d?vw|svh|lvh)\b/.test(source.replaceAll("max-w-[calc(100vw-2rem)]", ""))
      )
    })
    expect(broken).toEqual([])
  })

  it("the manage pages use no fixed light-only colours", () => {
    const files = [
      ...sourceFiles("components", "manage"),
      ...sourceFiles("apps", "folk", "app", "manage"),
      ...sourceFiles("apps", "gita-life", "app", "manage"),
    ]

    expect(files.length).toBeGreaterThan(3)
    expect(files.filter((name) => /bg-black\/5|bg-white\/95|bg-\[#FFF9F0\]/.test(read(name)))).toEqual([])
  })
})

describe("the two apps' themes", () => {
  it("have the same dark colours", () => {
    const [folk, gitaLife] = ["folk", "gita-life"].map(
      (app) => read("apps", app, "app", "globals.css").match(/^\.dark \{[\s\S]*?^\}/m)?.[0],
    )

    expect(folk).toBeDefined()
    expect(gitaLife).toBe(folk)
  })

  it("open the page the same way, so the theme class causes no hydration error", () => {
    const [folk, gitaLife] = ["folk", "gita-life"].map(
      (app) => read("apps", app, "app", "layout.tsx").match(/<html[^>]*>/)?.[0],
    )

    expect(folk).toContain("suppressHydrationWarning")
    expect(gitaLife).toBe(folk)
  })
})

describe("the browser suite", () => {
  it("refuses to start against anything but this computer", async () => {
    vi.stubEnv("E2E_BASE_URL", HOSTED_URL)
    await expect(import("../playwright.config")).rejects.toThrow("must be a loopback address")
  })

  it("refuses to read sign-ins from the hosted project", async () => {
    vi.stubEnv("SUPABASE_URL", HOSTED_URL)
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "not-a-real-key")
    await expect(listAuthUsersMatching("nobody@example.com")).rejects.toThrow("not a loopback address")
  })

  it("runs one test at a time, regenerates its data, and hides no flake behind a retry", async () => {
    vi.stubEnv("CI", "")
    vi.stubEnv("E2E_BASE_URL", "http://127.0.0.1:3000")
    const { default: config } = await import("../playwright.config")

    expect(config).toMatchObject({ workers: 1, fullyParallel: false, retries: 0, globalSetup: "e2e/global-setup.ts" })
  })

  it("checks that the local database is ready before it starts", () => {
    expect(JSON.parse(read("package.json")).scripts["test:e2e"]).toBe("pnpm local:readiness && playwright test")
  })

  it("signs every role in afresh", () => {
    for (const role of E2E_ROLES) {
      expect(read("e2e", "auth", `${role}.setup.ts`)).toMatch(/rm\(storageState, \{ force: true \}\)/)
    }
  })

  it("opens pages with the `test` that waits until they are ready", () => {
    const bare = sourceFiles("e2e", "specs").filter((name) => /import \{[^}]*\btest\b[^}]*\} from "@playwright\/test"/.test(read(name)))
    expect(bare).toEqual([])
  })

  it("never waits a fixed time", () => {
    const sleeping = sourceFiles("e2e").filter((name) => /\.waitForTimeout\(/.test(withoutComments(read(name))))
    expect(sleeping).toEqual([])
  })
})
