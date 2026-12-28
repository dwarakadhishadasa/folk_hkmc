/**
 * The public Register page's "Closest Center", which decides the preacher a person
 * arrives with.
 *
 * Who that preacher is, in every case, are unit tests in
 * `tests/public-registration.test.ts`. This file holds what only a browser can show:
 * the list itself, where the form stops when it is left empty, and that a session
 * link's page does not ask.
 *
 * The registration request is answered here, so nothing is written. The service
 * worker is blocked because it would answer that request first.
 */

import { expect, test, type Page } from "@playwright/test"

import { readFixtureLocations, sessionsFixtureClient } from "../fixtures/sessions"
import { chooseCenter, closestCenter } from "./register-form-helpers"

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: "block" })

const register = (page: Page) => page.getByRole("button", { name: "Register", exact: true })
const welcome = (page: Page) => page.getByRole("heading", { name: "Welcome to FOLK Chennai!" })
const problem = (page: Page) => page.getByText("Choose your closest center.")

/** Opens the form with everything but the center filled in, and records what it sends. */
async function openForm(page: Page, address = "/register"): Promise<unknown[]> {
  const sent: unknown[] = []

  await page.route("**/api/registration", async (route) => {
    sent.push(route.request().postDataJSON())
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ completed: true, contact: { id: "closest-center-contact" } }),
    })
  })

  await page.goto(address)
  await page.getByLabel("Full Name").fill("Closest Center Participant")
  await page.getByLabel("Mobile Number").fill("9876543221")
  await page.getByLabel("Date of Birth").fill("1995-08-15")
  await page.getByLabel("Occupation").selectOption("Working")

  return sent
}

test.describe("registration closest center", () => {
  test("lists the program's centers and sends the chosen one", async ({ page }) => {
    const centers = await readFixtureLocations(sessionsFixtureClient())
    const chosen = centers[centers.length - 1]
    const sent = await openForm(page)

    await closestCenter(page).click()
    await expect(page.getByRole("option")).toHaveText(centers.map(({ name }) => name))
    await page.keyboard.press("Escape")

    await chooseCenter(page, chosen.name)
    await expect(closestCenter(page)).toHaveText(chosen.name)

    await register(page).click()
    await expect(welcome(page)).toBeVisible()
    expect(sent).toMatchObject([{ locationId: chosen.id }])
  })

  test("left empty, it is named and stops the form until it is chosen", async ({ page }) => {
    const sent = await openForm(page)

    await register(page).click()
    await expect(problem(page)).toBeVisible()
    await expect(closestCenter(page)).toBeFocused()
    expect(sent).toEqual([])

    await chooseCenter(page)
    await expect(problem(page)).toBeHidden()
    await register(page).click()
    await expect(welcome(page)).toBeVisible()
    expect(sent).toHaveLength(1)
  })

  test("is not asked for through a session's link", async ({ page }) => {
    const session = "11111111-1111-4111-8111-111111111111"
    const sent = await openForm(page, `/register?session=${session}`)

    await expect(page.getByText("Your attendance will be completed automatically after registration.")).toBeVisible()
    await expect(closestCenter(page)).toHaveCount(0)

    await register(page).click()
    await expect(welcome(page)).toBeVisible()
    expect(sent).toMatchObject([{ sessionId: session, locationId: "" }])
  })
})
