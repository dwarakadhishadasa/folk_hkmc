/**
 * A campaign's WhatsApp message: written with the campaign, then sent by each
 * caller from their own WhatsApp.
 *
 * `wa.me` is answered by the test itself, so no run ever reaches WhatsApp. What
 * a phone does with the link after that is outside what a browser can show.
 */

import { expect, test, type APIRequestContext, type Page } from "@playwright/test"

import { messageFirstName } from "../../lib/dialer/whatsapp-message"
import { storageStatePath } from "../fixtures/roles"
import {
  assignContacts,
  callerForRole,
  cleanupCampaign,
  createCallerCampaign,
  gotoCallerSession,
  seededContacts,
} from "./campaign-caller-helpers"

test.use({ storageState: storageStatePath("admin") })

const MESSAGE = "Hare Krishna {name}!\nSee you at the camp."

const cleanups: Array<() => Promise<void>> = []

test.afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()?.()
  }
})

/** One contact on this Admin's queue, in a live campaign that carries `MESSAGE`. */
async function campaignWithMessage(request: APIRequestContext, label: string) {
  const caller = await callerForRole("admin")
  cleanups.push(caller.cleanup)
  const campaign = await createCallerCampaign(request, label)
  cleanups.push(campaign.cleanup)

  const saved = await request.patch(`/api/dialer/admin/campaigns/${campaign.campaignId}`, {
    data: { whatsAppMessage: MESSAGE },
  })
  expect(saved.status(), await saved.text()).toBe(200)

  // One seeded contact has no phone number, and so no WhatsApp.
  const contact = (await seededContacts(2)).find(({ phone }) => phone !== "")!
  await assignContacts(campaign.campaignId, caller.callerId, [contact])

  const firstName = messageFirstName(contact.name)

  return {
    url: `/campaigns/assignments?campaign=${campaign.campaignId}`,
    firstName,
    text: `Hare Krishna ${firstName}!\nSee you at the camp.`,
  }
}

/** Taps the WhatsApp button and answers the chat link the browser followed. */
async function openChat(page: Page): Promise<URL> {
  const [chat] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("link", { name: /WhatsApp/ }).click(),
  ])
  await chat.waitForURL("https://wa.me/**")
  const url = new URL(chat.url())
  await chat.close()

  return url
}

test.beforeEach(async ({ context }) => {
  await context.route("https://wa.me/**", (route) => route.fulfill({ body: "WhatsApp" }))
})

test("the message is written with the campaign and changed from its page", async ({ page }) => {
  const endDate = new Date()
  endDate.setMonth(endDate.getMonth() + 1, 15)

  await page.goto("/campaigns")
  await page.getByRole("button", { name: "New campaign" }).click()

  const form = page.getByRole("dialog")
  await form.getByLabel("Campaign name").fill(`e2e-whatsapp-${Date.now().toString(36)}`)
  await form.getByRole("button", { name: /End date/ }).click()
  await page.getByRole("button", { name: /next month/i }).click()
  await page.locator(`button[data-day="${endDate.toLocaleDateString("en-US")}"]`).click()

  // The preview is what a contact would get, so a name shows as a name.
  await form.getByLabel("WhatsApp message").fill("Hare Krishna")
  await form.getByRole("button", { name: "Contact's first name" }).click()
  await expect(form.getByLabel("WhatsApp message")).toHaveValue("Hare Krishna {name}")
  await expect(form.getByText("Hare Krishna Priya", { exact: true })).toBeVisible()
  await form.getByRole("button", { name: "Create campaign" }).click()

  await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]{36}\/assign-contacts$/)
  const campaignId = new URL(page.url()).pathname.split("/")[2]
  cleanups.push(() => cleanupCampaign(campaignId))

  await page.getByRole("button", { name: "WhatsApp message", exact: true }).click()
  const editor = page.getByRole("dialog")
  const box = editor.getByLabel("WhatsApp message")
  await expect(box).toHaveValue("Hare Krishna {name}")

  await box.fill("See you on {date}")
  await editor.getByRole("button", { name: "Save message" }).click()
  await expect(editor.getByRole("alert")).toHaveText(
    "{date} is not a name FOLK can fill in. Use the two buttons above.",
  )

  await box.fill("")
  await editor.getByRole("button", { name: "Save without a message" }).click()
  await expect(page.getByRole("button", { name: "Add WhatsApp message" })).toBeVisible()
})

test("a caller opens the chat with the message typed, and can say it was not sent", async ({
  page,
  request,
}) => {
  const { url, text } = await campaignWithMessage(request, "whatsapp-send")

  await gotoCallerSession(page, url)
  const stored = page.waitForResponse((response) => response.url().endsWith("/message"))
  const chat = await openChat(page)
  expect(chat.pathname).toMatch(/^\/91\d{10}$/)
  expect(chat.searchParams.get("text")).toBe(text)
  expect((await stored).status()).toBe(200)

  // The mark outlives the page, and the chat opens empty so nobody gets it twice.
  await gotoCallerSession(page, url)
  await expect(page.getByText(/^Marked as sent \d{2}:\d{2}$/)).toBeVisible()
  expect((await openChat(page)).searchParams.has("text")).toBe(false)

  await page.getByRole("button", { name: "Queue", exact: true }).click()
  const queue = page.getByRole("dialog")
  await expect(queue.getByText(/^Message sent \d{2}:\d{2}$/)).toBeVisible()
  await queue.getByRole("button", { name: "Close the queue" }).click()

  await page.getByRole("button", { name: "Not sent?" }).click()
  await expect(page.getByText("Ready to call", { exact: true })).toBeVisible()
  expect((await openChat(page)).searchParams.get("text")).toBe(text)
})

test("the outcome screen suggests the message when nobody answered, and withholds it for a wrong number", async ({
  page,
  request,
}) => {
  const { url, firstName } = await campaignWithMessage(request, "whatsapp-outcome")

  // The session writes its contact into the address, which the outcome screen needs.
  await gotoCallerSession(page, url)
  await expect(page).toHaveURL(/assignment=/)
  await gotoCallerSession(page, `${page.url()}&phase=disposition`)

  await page.getByRole("button", { name: "Switched off", exact: true }).click()
  await expect(page.getByText(`Couldn't reach ${firstName}? Send the message instead.`)).toBeVisible()
  await expect(page.getByRole("link", { name: /WhatsApp/ })).toBeVisible()

  await page.getByRole("button", { name: "Wrong number", exact: true }).click()
  await expect(page.getByText("Wrong number, so there is no message to send.")).toBeVisible()
  await expect(page.getByRole("link", { name: /WhatsApp/ })).toHaveCount(0)
})
