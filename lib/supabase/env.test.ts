import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  SUPABASE_BROWSER_PROXY_PATH,
  getSupabaseAuthCookieName,
  getSupabaseBrowserUrl,
} from "@/lib/supabase/env"

const PROJECT_URL = "https://etwunirahuucodcxydgs.supabase.co"

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PROJECT_URL)
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_BROWSER_PROXY", "")
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("getSupabaseBrowserUrl", () => {
  it("routes the browser through the app's own origin", () => {
    expect(getSupabaseBrowserUrl("https://folk.hkmchennai.org")).toBe(
      `https://folk.hkmchennai.org${SUPABASE_BROWSER_PROXY_PATH}`,
    )
  })

  it("tolerates a trailing slash on the origin", () => {
    expect(getSupabaseBrowserUrl("https://folk.hkmchennai.org/")).toBe(
      `https://folk.hkmchennai.org${SUPABASE_BROWSER_PROXY_PATH}`,
    )
  })

  it("falls back to the direct project URL without an origin", () => {
    expect(getSupabaseBrowserUrl()).toBe(PROJECT_URL)
  })

  it.each(["0", "false", "off", "OFF"])("uses the direct URL when the proxy is set to %s", (value) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_BROWSER_PROXY", value)
    expect(getSupabaseBrowserUrl("https://folk.hkmchennai.org")).toBe(PROJECT_URL)
  })
})

describe("getSupabaseAuthCookieName", () => {
  it("matches the name supabase-js derives from the direct project URL", () => {
    expect(getSupabaseAuthCookieName()).toBe("sb-etwunirahuucodcxydgs-auth-token")
  })

  it("stays stable for a local stack", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
    expect(getSupabaseAuthCookieName()).toBe("sb-127-auth-token")
  })
})

describe("next.config rewrites", () => {
  it("forwards the browser proxy path to the project URL", async () => {
    const { default: nextConfig } = await import("../../next.config.mjs")
    const rewrites = await nextConfig.rewrites?.()

    expect(rewrites).toEqual([
      {
        source: `${SUPABASE_BROWSER_PROXY_PATH}/:path*`,
        destination: `${PROJECT_URL}/:path*`,
      },
    ])
  })
})
