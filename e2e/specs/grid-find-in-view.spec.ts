/**
 * Find in view — the Airtable-style floating find bar on the desktop grid.
 *
 * The bar highlights and navigates occurrences without filtering rows, without
 * writing the URL and without the source product's Omni action. Ctrl+F opens or
 * focuses it from the grid.
 */

import { expect, test } from "@playwright/test"

import {
  findInViewControl,
  findInViewInput,
  gridRoot,
  inScopeCounts,
  openContactsGrid,
} from "../fixtures/manage-grid"
import { storageStatePath } from "../fixtures/roles"

test.use({ storageState: storageStatePath("preacher") })

test.describe("Find in view", () => {
  test("the toolbar glyph opens the floating bar without Omni and leaves rows unfiltered", async ({
    page,
  }) => {
    await openContactsGrid(page)
    const before = await inScopeCounts(page)
    const urlBefore = page.url()

    await findInViewControl(page).click()

    const bar = page.locator("[data-grid-find-bar]")
    const input = findInViewInput(page)

    await expect(bar).toBeVisible()
    await expect(bar).toHaveAttribute("role", "search")
    await expect(bar).toHaveAttribute("aria-label", "Find in view")
    await expect(input).toBeFocused()
    await expect(page.getByRole("button", { name: /Ask Omni/i })).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Close find bar" })).toBeVisible()

    const box = await bar.boundingBox()
    expect(box, "the find bar renders").not.toBeNull()
    expect(Math.round(box!.width), "the reference bar is 370px wide").toBe(370)
    expect(Math.round(box!.height), "the reference bar is 40px tall").toBe(40)

    await input.fill("a")
    await expect(page.locator("[data-grid-find-count]")).toHaveText(/^\d+ of \d+$/)
    await expect(page.getByRole("button", { name: "Previous match" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Next match" })).toBeVisible()
    await expect(page.locator("[data-grid-find-mark]").first()).toBeVisible()
    await expect(page.locator('[data-grid-find-match="active"]')).toHaveCount(1)

    // Find highlights; it does not filter, and it is not a saved grid key.
    const after = await inScopeCounts(page)
    expect(after.visible, "find must not hide rows").toBe(before.total)
    expect(page.url(), "find is ephemeral and does not rewrite the URL").toBe(urlBefore)

    const count = page.locator("[data-grid-find-count]")
    const first = await count.textContent()
    await page.keyboard.press("Enter")
    await expect(count).not.toHaveText(first ?? "")
    await page.keyboard.press("Shift+Enter")
    await expect(count).toHaveText(first ?? "")

    await page.keyboard.press("Escape")
    await expect(bar).toHaveCount(0)
    await expect(page.locator("[data-grid-find-mark]")).toHaveCount(0)
  })

  test("matches scroll into view and become the grid's active cell while the input keeps focus", async ({
    page,
  }) => {
    await openContactsGrid(page)
    const scroll = page.locator("[data-grid-scroll]")

    // Pick a name from the bottom of the list so the match starts off-screen.
    await scroll.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect
      .poll(async () => scroll.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0)
    const bottomName = (
      await page.locator("tr[data-grid-row]").last().locator('[data-grid-cell$="~name"]').innerText()
    ).trim()
    await scroll.evaluate((element) => {
      element.scrollTop = 0
    })

    await findInViewControl(page).click()
    const input = findInViewInput(page)
    await input.fill(bottomName)
    await expect(page.locator("[data-grid-find-count]")).toHaveText(/\d+ of \d+/)
    await expect(input).toBeFocused()

    const visible = () =>
      page.evaluate(() => {
        const active = document.querySelector('[data-grid-find-match="active"]')
        const container = document.querySelector<HTMLElement>("[data-grid-scroll]")
        if (!active || !container) return false
        const rect = active.getBoundingClientRect()
        const frame = container.getBoundingClientRect()
        const header = container.querySelector("thead th")?.getBoundingClientRect()
        const top = header ? Math.max(frame.top, header.bottom) : frame.top
        const bottom = frame.top + container.clientHeight
        return rect.top >= top - 1 && rect.bottom <= bottom + 1 && rect.left >= frame.left - 1 && rect.right <= frame.right + 1
      })

    await expect.poll(visible, { message: "the active match is in the viewport" }).toBe(true)
    await expect(page.locator('[data-grid-find-match="active"]')).toHaveAttribute("data-grid-cell-active", "true")

    // An off-screen column scrolls into view too.
    const collectedBy = page.locator('[data-grid-cell$="~collectedBy"]').filter({ hasText: /\S/ })
    if ((await collectedBy.count()) > 0) {
      const collector = (await collectedBy.first().innerText()).trim()
      await input.fill(collector)
      await expect(page.locator("[data-grid-find-count]")).toHaveText(/\d+ of \d+/)
      await expect.poll(visible, { message: "the horizontal reveal lands on the match" }).toBe(true)
    }

    await page.keyboard.press("Escape")
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.hasAttribute("data-grid-cell")))
      .toBe(true)
  })

  test("Ctrl+F opens and focuses the bar, and selects the existing query again", async ({ page }) => {
    await openContactsGrid(page)
    await page.locator("[data-grid-scroll]").focus()

    await page.keyboard.press("ControlOrMeta+f")

    const input = findInViewInput(page)
    await expect(page.locator("[data-grid-find-bar]")).toBeVisible()
    await expect(input).toBeFocused()

    await input.fill("a")
    await page.evaluate(() => {
      const element = document.activeElement as HTMLInputElement | null
      element?.setSelectionRange(0, 0)
    })
    await page.keyboard.press("ControlOrMeta+f")

    expect(
      await input.evaluate((element) => {
        const field = element as HTMLInputElement
        return [field.selectionStart, field.selectionEnd, field.value.length]
      }),
      "a second Ctrl+F selects the whole query",
    ).toEqual([0, 1, 1])

    await page.keyboard.press("Escape")
    await expect(page.locator("[data-grid-find-bar]")).toHaveCount(0)
    await expect(gridRoot(page)).toBeVisible()
  })

  test("no results reads No results, hides the chevrons and closes from the X", async ({ page }) => {
    await openContactsGrid(page)
    await findInViewControl(page).click()
    await findInViewInput(page).fill("zzz-no-such-text-zzz")

    await expect(page.locator("[data-grid-find-count]")).toHaveText("No results")
    await expect(page.getByRole("button", { name: "Previous match" })).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Next match" })).toHaveCount(0)
    await expect(page.locator("[data-grid-find-mark]")).toHaveCount(0)

    await page.getByRole("button", { name: "Close find bar" }).click()
    await expect(page.locator("[data-grid-find-bar]")).toHaveCount(0)
  })
})
