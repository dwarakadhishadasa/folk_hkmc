/**
 * The registration form's date of birth: a calendar, and a box below it to type into.
 *
 * How the text is laid out and which dates it accepts are unit tests, in
 * `lib/date-of-birth.test.ts`. This file holds what only a browser can show: each
 * input following the other, and where the form stops when the date is wrong.
 *
 * The registration request is answered here, so nothing is written. The service
 * worker is blocked because it would answer that request first.
 */

import { expect, test, type Page } from "@playwright/test"

import { chooseCenter } from "./register-form-helpers"

test.use({ storageState: { cookies: [], origins: [] }, serviceWorkers: "block" })

const calendar = (page: Page) => page.getByLabel("Date of Birth")
const typed = (page: Page) => page.getByLabel("Or type the date")
const register = (page: Page) => page.getByRole("button", { name: "Register", exact: true })
const welcome = (page: Page) => page.getByRole("heading", { name: "Welcome to FOLK Chennai!" })
const problem = (page: Page) => page.getByText("Check the date. Type it like 15/08/1995.")

/** Opens the form with everything but the date filled in, and records what it sends. */
async function openForm(page: Page): Promise<unknown[]> {
  const sent: unknown[] = []

  await page.route("**/api/registration", async (route) => {
    sent.push(route.request().postDataJSON())
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ contact: { id: "typed-date-contact" } }),
    })
  })

  await page.goto("/register")
  await page.getByLabel("Full Name").fill("Typed Date Participant")
  await page.getByLabel("Mobile Number").fill("9876543220")
  await page.getByLabel("Occupation").selectOption("Working")
  await chooseCenter(page)

  return sent
}

test.describe("registration date of birth", () => {
  test("digits typed on a number pad fill the calendar and are what is sent", async ({ page }) => {
    const sent = await openForm(page)

    // Pressed key by key, because the slashes go in between the keys.
    await typed(page).pressSequentially("15081995")
    await expect(typed(page)).toHaveValue("15/08/1995")
    await expect(calendar(page)).toHaveValue("1995-08-15")
    await expect(page.getByText("15 August 1995", { exact: true })).toBeVisible()

    await register(page).click()
    await expect(welcome(page)).toBeVisible()
    expect(sent).toMatchObject([{ dateOfBirth: "1995-08-15" }])
  })

  test("a day picked in the calendar shows in the typed box and can be corrected there", async ({ page }) => {
    await openForm(page)

    await calendar(page).fill("1996-03-05")
    await expect(typed(page)).toHaveValue("05/03/1996")

    await typed(page).press("End")
    await typed(page).press("Backspace")
    await expect(calendar(page), "an unfinished date is not a date yet").toHaveValue("")

    await typed(page).pressSequentially("4")
    await expect(calendar(page)).toHaveValue("1994-03-05")
  })

  test("a wrong date is named at once and stops the form until it is corrected", async ({ page }) => {
    const sent = await openForm(page)

    await typed(page).pressSequentially("31021995")
    await expect(problem(page)).toBeVisible()
    await register(page).click()
    await expect(typed(page)).toBeFocused()
    expect(sent).toEqual([])

    await typed(page).clear()
    await expect(problem(page)).toBeHidden()
    await typed(page).pressSequentially("28021995")
    await register(page).click()
    await expect(welcome(page)).toBeVisible()
    expect(sent).toMatchObject([{ dateOfBirth: "1995-02-28" }])
  })

  test("an unfinished date is named on leaving the box, without moving the button", async ({ page }) => {
    const sent = await openForm(page)
    // Layout distance from the box to the button. Positions on screen also change as
    // the page slides in, scrolls, and lifts the button on hover.
    const distance = async () => {
      const [box, button] = await Promise.all(
        [typed(page), register(page)].map((target) => target.evaluate((el: HTMLElement) => el.offsetTop)),
      )
      return button - box
    }

    await typed(page).pressSequentially("1508")
    await expect(problem(page)).toBeHidden()
    const before = await distance()

    // Here it is the tap on the button that leaves the box and brings the message up.
    // A button that moved in that moment would miss the tap.
    await register(page).click()
    await expect(problem(page)).toBeVisible()
    expect(await distance()).toBe(before)

    // The calendar is empty as well, but it is not the one to correct.
    await expect(typed(page)).toBeFocused()
    expect(sent).toEqual([])
  })

  test("a year typed into the calendar itself survives its first digits", async ({ page }) => {
    await openForm(page)

    // One digit already makes a date in the year 1, which is out of range. Day and
    // month are the same number because their order follows the browser's language.
    await calendar(page).focus()
    await page.keyboard.type("05051995")
    await expect(calendar(page)).toHaveValue("1995-05-05")
    await expect(typed(page)).toHaveValue("05/05/1995")
  })
})
