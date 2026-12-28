/** Shared by the specs that fill in the public Register page. */

import type { Page } from "@playwright/test"

export const closestCenter = (page: Page) => page.getByLabel("Closest Center")

/** The page opened from a session link has no such field, so only call this on the public one. */
export async function chooseCenter(page: Page, name?: string): Promise<void> {
  await closestCenter(page).click()
  await page.getByRole("option", { name, exact: true }).first().click()
}
