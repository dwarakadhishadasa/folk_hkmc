/**
 * Story 2.6 — the finished campaign, and calling people again.
 *
 * The fixture gives the Admin a confirmed contact, one who missed a call, one at
 * the missed-call limit and a skip, plus one Preacher-owned row that must never
 * appear or move. Calling again and taking it back change only the assignment's
 * status; the call logs stay as they were.
 */

import { expect, test } from "@playwright/test"

import {
  assignContacts,
  gotoCallerSession,
  assignmentStatus,
  callerForRole,
  createCallerCampaign,
  createCallLog,
  latestCallLog,
  runLocalSql,
  seededContacts,
  setAssignmentStatus,
} from "./campaign-caller-helpers"
import { storageStatePath } from "../fixtures/roles"

test.use({ storageState: storageStatePath("admin") })

let campaignId = ""
let campaignCleanup: (() => Promise<void>) | null = null
let adminCallerCleanup: (() => Promise<void>) | null = null
let preacherCallerCleanup: (() => Promise<void>) | null = null
let recallableAssignmentId = ""
let cappedAssignmentId = ""
let recallableContactName = ""
let confirmedAssignmentId = ""
let confirmedContactName = ""

test.beforeAll(async ({ request }) => {
  const campaign = await createCallerCampaign(request, "session-summary", { gapDuration: 5, maxAttempts: 2 })
  campaignId = campaign.campaignId
  campaignCleanup = campaign.cleanup

  const adminCaller = await callerForRole("admin")
  adminCallerCleanup = adminCaller.cleanup
  const preacherCaller = await callerForRole("preacher")
  preacherCallerCleanup = preacherCaller.cleanup

  const contacts = await seededContacts(5)
  const adminAssignments = await assignContacts(campaignId, adminCaller.callerId, contacts.slice(0, 4))
  const [preacherAssignment] = await assignContacts(campaignId, preacherCaller.callerId, contacts.slice(4))

  recallableAssignmentId = adminAssignments[1].id
  cappedAssignmentId = adminAssignments[2].id
  recallableContactName = contacts[1].name
  confirmedAssignmentId = adminAssignments[0].id
  confirmedContactName = contacts[0].name

  await createCallLog({
    assignmentId: adminAssignments[0].id,
    callerId: adminCaller.callerId,
    phone: contacts[0].phone,
    attempt: 1,
    dispositionStatus: "CONFIRMED",
  })
  await setAssignmentStatus(adminAssignments[0].id, "COMPLETED")

  await createCallLog({
    assignmentId: recallableAssignmentId,
    callerId: adminCaller.callerId,
    phone: contacts[1].phone,
    attempt: 1,
    dispositionStatus: "CALL_DID_NOT_CONNECT",
  })
  await setAssignmentStatus(recallableAssignmentId, "COMPLETED")

  await createCallLog({
    assignmentId: cappedAssignmentId,
    callerId: adminCaller.callerId,
    phone: contacts[2].phone,
    attempt: 1,
    dispositionStatus: "SWITCHED_OFF",
  })
  await createCallLog({
    assignmentId: cappedAssignmentId,
    callerId: adminCaller.callerId,
    phone: contacts[2].phone,
    attempt: 2,
    dispositionStatus: "SWITCHED_OFF",
  })
  await setAssignmentStatus(cappedAssignmentId, "COMPLETED")

  await setAssignmentStatus(adminAssignments[3].id, "SKIPPED")

  await createCallLog({
    assignmentId: preacherAssignment.id,
    callerId: preacherCaller.callerId,
    phone: contacts[4].phone,
    attempt: 1,
    dispositionStatus: "CALL_DID_NOT_CONNECT",
  })
  await setAssignmentStatus(preacherAssignment.id, "COMPLETED")
})

test.afterAll(async () => {
  await campaignCleanup?.()
  await preacherCallerCleanup?.()
  await adminCallerCleanup?.()
})

test("a finished campaign offers those who did not pick up, and Undo takes them back out", async ({ page }) => {
  await gotoCallerSession(page, `/campaigns/assignments?campaign=${campaignId}`)

  await expect(page.getByRole("heading", { name: "All 4 calls are done" })).toBeVisible()
  await expect(page.getByText(/didn’t pick up\. 1 more is closed after 2 missed calls in a row\.$/)).toBeVisible()

  await page.getByRole("button", { name: /^Call .* again$/ }).click()
  await expect(page.getByRole("heading", { name: recallableContactName })).toBeVisible()
  await expect(page.getByText(/is back in your queue$/)).toBeVisible()
  expect(await assignmentStatus(recallableAssignmentId)).toBe("PENDING")
  expect(await assignmentStatus(cappedAssignmentId)).toBe("COMPLETED")
  expect(await latestCallLog(recallableAssignmentId)).toMatchObject({ attempt: 1 })

  await page.getByRole("button", { name: "Undo" }).click()
  await expect(page.getByRole("heading", { name: "All 4 calls are done" })).toBeVisible()
  expect(await assignmentStatus(recallableAssignmentId)).toBe("COMPLETED")
})

test("confirmed people are called again from the queue, and Remove keeps their result", async ({ page, request }) => {
  await gotoCallerSession(page, `/campaigns/assignments?campaign=${campaignId}`)
  await page.getByRole("button", { name: "Open queue" }).click()

  const queue = page.getByRole("dialog")
  await queue.getByRole("button", { name: "Confirmed 1" }).click()
  await queue.getByRole("button", { name: `Call ${confirmedContactName} again` }).click()

  await expect(page.getByRole("heading", { name: confirmedContactName })).toBeVisible()
  expect(await assignmentStatus(confirmedAssignmentId)).toBe("PENDING")

  await page.getByRole("button", { name: "Queue", exact: true }).click()
  await queue.getByRole("button", { name: "To call 1" }).click()
  await queue.getByRole("button", { name: `Remove ${confirmedContactName} from your queue` }).click()
  await expect(queue.getByText(/is out of your queue\. The earlier result is kept\.$/)).toBeVisible()
  await expect(queue.getByRole("button", { name: "Confirmed 1" })).toBeVisible()
  expect(await assignmentStatus(confirmedAssignmentId)).toBe("COMPLETED")

  await runLocalSql(`UPDATE public.dialer_campaigns SET status = 'CANCELLED' WHERE id = '${campaignId}'`)
  const refused = await request.post("/api/dialer/caller/session/recall", {
    data: { campaignId, assignmentIds: [confirmedAssignmentId] },
  })
  expect(refused.status()).toBe(409)
  expect(await refused.json()).toMatchObject({ code: "campaign_not_active" })
})
