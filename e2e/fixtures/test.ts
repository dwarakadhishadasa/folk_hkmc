/**
 * The `test` every spec uses: Playwright's own, except that opening a page waits
 * until the page is ready for a person.
 *
 * The `load` event comes earlier than that, by up to half a second. Until then:
 *
 * - Late pieces of the page sit in a hidden `<div id="S:0">` at the end of
 *   `<body>` until React swaps them in, so one element can exist twice and a
 *   locator fails with "resolved to 2 elements".
 * - The content slides a few pixels into place, so a measured position is wrong.
 * - Controls are drawn but React has not attached to them, so a click is lost.
 *
 * Which test loses that race changes from run to run, so it is settled here, once.
 *
 * A call that names its own `waitUntil` is left alone: the loading-state specs
 * use that to look at a page before it has finished.
 */

import { test as base, type Browser, type Page } from "@playwright/test"

export * from "@playwright/test"

/** A page that never gets there carries on, and fails on the spec's own assertion. */
const READY_TIMEOUT_MS = 5_000

/** The slide into place can start a frame after everything else has settled. */
const READY_FRAMES = 6

/** Asked once a frame; true once the page has looked ready for `frames` in a row. */
function pageIsReady(frames: number): boolean {
  const state = window as unknown as { __readyFrames?: number }
  const readyFrames = state.__readyFrames ?? 0
  state.__readyFrames = 0

  if (document.querySelector('body > div[hidden][id^="S:"]')) return false

  const moving = document
    .getAnimations()
    .some((animation) => animation.playState === "running" && animation.effect?.getTiming().iterations !== Infinity)
  if (moving) return false

  // React adds this property to an element when it attaches to it.
  const attached = [...document.querySelectorAll("button, input, select, textarea")].every((control) =>
    Object.keys(control).some((key) => key.startsWith("__reactProps$")),
  )
  if (!attached) return false

  state.__readyFrames = readyFrames + 1
  return state.__readyFrames >= frames
}

function waitUntilReady(page: Page): void {
  const goto = page.goto.bind(page)
  const reload = page.reload.bind(page)
  const ready = () =>
    page.waitForFunction(pageIsReady, READY_FRAMES, { timeout: READY_TIMEOUT_MS }).catch(() => undefined)

  page.goto = async (url, options) => {
    const response = await goto(url, options)
    if (!options?.waitUntil) await ready()
    return response
  }
  page.reload = async (options) => {
    const response = await reload(options)
    if (!options?.waitUntil) await ready()
    return response
  }
}

export const test = base.extend<object, { browser: Browser }>({
  // The worker's browser, not the `page` fixture, so a page a spec opens in a
  // context of its own (a second staff member's, say) is covered too.
  browser: [
    async ({ browser }, use) => {
      const newContext = browser.newContext.bind(browser)
      browser.newContext = async (options) => {
        const context = await newContext(options)
        const newPage = context.newPage.bind(context)
        context.newPage = async () => {
          const page = await newPage()
          waitUntilReady(page)
          return page
        }
        return context
      }
      await use(browser)
    },
    { scope: "worker" },
  ],
})
