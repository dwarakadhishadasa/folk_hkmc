/**
 * CAP-12 — the filter conditions popover: what the operator does in it, and the
 * URL and rows that follow.
 *
 * Which operators a column offers, how a condition is written in a link, and
 * which cells it matches are `components/grid/grid-filter-operators.test.ts`;
 * groups are `grid-filter-tree.test.ts`. A case that needs no popover, no typing
 * and no reload belongs there.
 *
 * Expected counts are computed from the fixture data through the service client
 * rather than read back off the grid, so the assertion is "the filter produced
 * exactly the rows the data implies" and not "the grid agrees with itself".
 */

import { expect, test } from "../fixtures/test"
import type { Locator, Page } from "@playwright/test"

import { BULK_CONTACT_COLUMNS, bulkFixtureClient, preacherId, type BulkContact } from "../fixtures/bulk-contacts"
import { storageStatePath } from "../fixtures/roles"
import {
  expectVisibleCount,
  headerCell,
  manageContactsUrl,
  openColumnMenu,
  openContactsGrid,
  filterGlobally,
} from "../fixtures/manage-grid"

/**
 * Every contact in the section's personal scope — the set the grid shows.
 *
 * `inScopeContacts()` is the generated subset only; the seeded contact assigned
 * to the Preacher is in the payload too, so the expectation is read from the
 * same column the server filters on.
 */
async function scopedContacts(): Promise<BulkContact[]> {
  const staffId = await preacherId("folk")
  const { data, error } = await bulkFixtureClient()
    .from("contacts")
    .select(BULK_CONTACT_COLUMNS)
    .eq("program_id", "folk")
    .eq("assigned_preacher_id", staffId)

  if (error) throw new Error(`Reading the program's contacts failed: ${error.message}`)
  return (data ?? []) as BulkContact[]
}

test.use({ storageState: storageStatePath("preacher") })

/**
 * Navigates to the grid WITHOUT requiring a non-zero row count.
 *
 * `openContactsGrid` deliberately insists on a non-zero scope, which is right for
 * the specs that need rows to look at. Half of these assertions are about a
 * filter that matches nothing — a stale value, an unparseable date, a null cell —
 * and those are exactly the cases the non-zero gate refuses. Waiting on either
 * panel variant covers both.
 */
async function gotoGrid(page: Page, options: { params?: Record<string, string> } = {}): Promise<void> {
  // Same options shape as `openContactsGrid` on purpose. An earlier version took
  // the params directly while its call sites were written against this shape, and
  // `gotoGrid(page, { params: { params } })` stringified to `params=[object Object]` — landing
  // on a grid with no filters at all, so every assertion passed on nothing.
  await page.goto(manageContactsUrl(options))
  // `empty:no-matches` is `gridPanelKey`'s own encoding, not `no-matches`.
  await expect(
    page.locator('tbody[data-grid-panel="ready"], tbody[data-grid-panel="empty:no-matches"]').first(),
  ).toBeAttached()
  await expect(filterControl(page)).toBeVisible()
}

function filterControl(page: Page): Locator {
  return page.locator("[data-grid-filter-control]")
}

function popover(page: Page): Locator {
  return page.locator("[data-grid-filter-popover]")
}

function conditionRow(page: Page, columnId: string): Locator {
  return popover(page).locator(`[data-grid-filter-condition="${columnId}"]`)
}

async function openPopover(page: Page): Promise<void> {
  await filterControl(page).click()
  await expect(popover(page)).toBeVisible()
}

/**
 * Every control in the popover row, plus the query string, read in ONE
 * `page.evaluate`.
 *
 * **Why a raw `evaluate` and not `expect(locator).toHaveText(...)`.** A web-first
 * assertion retries, so it passes on the slow build too: the field Select used to
 * settle on the right text a quarter second later, so "it eventually reads Phone"
 * proves nothing about whether it read Phone *immediately*. What these specs claim
 * is the pair — the trigger has moved AND the URL has not — and the pair is only
 * honest if both sides are read at the same instant, one JS turn, with no retry in
 * between. The window is the 250 ms debounce plus a router transition; the read
 * lands within a few milliseconds of the click that armed it.
 *
 * `valueDisabled` is in the same read because the value control's SHAPE is part of
 * the claim: an operator that takes no value renders a greyed control, and whether
 * that happened on this paint is the same question.
 */
async function choiceState(
  page: Page,
): Promise<{ field: string; operator: string; connective: string; valueDisabled: boolean; search: string }> {
  return page.evaluate(() => ({
    field: document.querySelector("[data-grid-filter-field]")?.textContent?.trim() ?? "",
    operator: document.querySelector("[data-grid-filter-operator]")?.textContent?.trim() ?? "",
    connective: document.querySelector("[data-grid-filter-connective]")?.textContent?.trim() ?? "",
    valueDisabled: document.querySelector("[data-grid-filter-value-disabled]") !== null,
    search: window.location.search,
  }))
}

test.describe("CAP-12 — the filter conditions popover", () => {
  test("the toolbar control names the columns it is filtering, and no header carries an indicator", async ({
    page,
  }) => {
    await openContactsGrid(page)

    await expect(filterControl(page), "the control is at rest until something filters").toHaveText(/^Filter$/)

    await gotoGrid(page, { params: { "f.name": "isNotEmpty:", "f.phone": "contains:" } })
    await expect(filterControl(page), `landed on ${page.url()}`).toContainText("Filtered by Name, Phone")

    // CAP-14 forbids a permanently visible per-column control, and the
    // two-indicator rule went with the withdrawn inline bar.
    await expect(headerCell(page, "name").getByRole("button", { name: /Filter/ })).toHaveCount(0)
    await expect(headerCell(page, "name")).not.toContainText(/Filtered by/)
  })

  test("an operator with no value renders its control disabled, not absent", async ({ page }) => {
    await gotoGrid(page, { params: { "f.name": "isEmpty:" } })
    await openPopover(page)

    const value = conditionRow(page, "name").locator("[data-grid-filter-value-disabled]")
    await expect(value).toBeVisible()
    await expect(value).toBeDisabled()
    await expect(value).toHaveAttribute("aria-disabled", "true")
    // Greyed means not applicable. It must not look like a broken input.
    const background = await value.evaluate((el) => getComputedStyle(el).backgroundColor)
    const surface = await popover(page).evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(background, "the disabled control must read as disabled against the surface").not.toBe(surface)

    // And it must not accept a value even programmatically. `disabled` alone
    // would say so; `readonly` is asserted too because a reader that finds the
    // element and sets `.value` directly is exactly the "greyed but still
    // accepted" case this rule exists to forbid.
    await expect(value).toHaveAttribute("readonly", "")
    await value.fill("anything", { force: true }).catch(() => undefined)
    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.name"), {
        message: "a disabled value control must not write a value into the URL",
      })
      .toBe("isEmpty:")
  })

  test("changing the field resets the operator and the value", async ({ page }) => {
    await gotoGrid(page, { params: { "f.name": "contains:zzz" } })
    await openPopover(page)

    const row = conditionRow(page, "name")
    await row.locator("[data-grid-filter-field]").click()
    await page.getByRole("option", { name: "Date of Birth", exact: true }).click()

    // `contains` does not exist on a date column, and `zzz` is not a date.
    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.dateOfBirth"))
      .toBe("is:")

    const operator = conditionRow(page, "dateOfBirth").getByRole("combobox").nth(1)
    await expect(operator).toHaveText("is")
  })

  /**
   * One column may carry several conditions, so the field list offers every column
   * to every row, and picking one another row already uses adds to the filter.
   *
   * The counts carry the claim. The pair of names is chosen so that each condition
   * alone, both together and either one are four different numbers, which a filter
   * that quietly kept only one of the two could not produce.
   *
   * The console is read because two rows naming one column collide the moment a
   * row's `key` is reduced to its column id, and React reports that nowhere else.
   * It drops the warning from a production build, so that last check means
   * something only because the suite boots the app in development.
   */
  test("a column another row filters on can be picked again, and both conditions apply", async ({ page }) => {
    const consoleOutput: string[] = []

    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") {
        consoleOutput.push(`${message.type()}: ${message.text()}`)
      }
    })

    const names = (await scopedContacts()).map((row) => (row.name ?? "").toLowerCase())
    const countOf = (matches: (name: string) => boolean) => names.filter(matches).length

    const pair = names
      .map((name) => name.split(" "))
      .find(([given, family]) => {
        if (!given || !family) return false

        const both = countOf((name) => name.includes(given) && name.includes(family))
        const counts = [countOf((name) => name.includes(given)), countOf((name) => name.includes(family))]

        return both < Math.min(...counts) && counts[0] !== counts[1]
      })

    expect(pair, "the fixture must reuse given and family names across contacts").toBeDefined()

    const [given, family] = pair!

    await gotoGrid(page, { params: { "f.name": `contains:${given}`, "f.phone": "contains:8" } })
    await openPopover(page)

    await conditionRow(page, "phone").locator("[data-grid-filter-field]").click()
    await expect(page.getByRole("option", { name: "Phone", exact: true })).toBeVisible()
    await expect(page.getByRole("listbox").locator('[aria-disabled="true"]')).toHaveCount(0)
    await page.getByRole("option", { name: "Name", exact: true }).click()

    const rows = conditionRow(page, "name")
    const value = (index: number) => rows.nth(index).locator("[data-grid-filter-value]")

    await expect(rows).toHaveCount(2)
    await value(1).fill(family)

    await expectVisibleCount(page, countOf((name) => name.includes(given) && name.includes(family)))
    await expect(value(0)).toHaveValue(given)

    // `f.name` holds one condition, so a repeated column has to travel as a tree.
    const params = () => new URL(page.url()).searchParams
    await expect.poll(() => params().get("fg")).not.toBeNull()
    expect(params().get("f.name"), "one filter must not be written in two forms").toBeNull()

    await rows.nth(1).locator("[data-grid-filter-connective]").click()
    await page.getByRole("option", { name: "or", exact: true }).click()

    const either = countOf((name) => name.includes(given) || name.includes(family))
    await expectVisibleCount(page, either)

    await page.reload()
    await expectVisibleCount(page, either)
    await openPopover(page)
    await expect(value(0)).toHaveValue(given)
    await expect(value(1)).toHaveValue(family)

    // Deleting one leaves the other showing its own value, not the deleted row's.
    await rows.nth(0).getByRole("button", { name: "Delete Name condition" }).click()
    await expect(rows).toHaveCount(1)
    await expect(value(0)).toHaveValue(family)
    await expectVisibleCount(page, countOf((name) => name.includes(family)))

    const duplicateKeys = consoleOutput.filter((text) => /same key/i.test(text))

    expect(duplicateKeys, `console output:\n${consoleOutput.join("\n")}`).toEqual([])
  })

  test("an unparseable date matches no rows and says so", async ({ page }) => {
    await gotoGrid(page, { params: { "f.dateOfBirth": "after:not-a-date" } })

    // Zero rows, but by EXCLUSION and visibly — a silent NaN drop is the failure
    // mode this branch exists to prevent.
    await expectVisibleCount(page, 0)
    await openPopover(page)
    await expect(conditionRow(page, "dateOfBirth").locator("[data-grid-filter-value]")).toHaveAttribute(
      "aria-invalid",
      "true",
    )
  })

  test("the column menu holds exactly four items and Filter opens THIS popover", async ({ page }) => {
    await gotoGrid(page, {})
    await openColumnMenu(page, "notes", "Notes")

    await expect(page.getByRole("menuitem")).toHaveText([
      "Sort ascending",
      "Sort descending",
      "Hide column",
      "Filter",
    ])

    await page.getByRole("menuitem", { name: "Filter" }).click()

    // The SAME toolbar-anchored surface — not a thirteenth per-column popover.
    await expect(popover(page)).toHaveCount(1)
    const control = (await filterControl(page).boundingBox())!
    await expect
      .poll(async () => (await popover(page).boundingBox())!.y, {
        message: "the popover opens below the toolbar control",
      })
      .toBeGreaterThanOrEqual(control.y + control.height)

    // Pre-filled with that column and a valid operator.
    await expect(conditionRow(page, "notes")).toBeVisible()
    await expect(conditionRow(page, "notes").locator("[data-grid-filter-field]")).toHaveText("Notes")
    await expect(conditionRow(page, "notes").locator("[data-grid-filter-operator]")).toHaveText("contains")
  })

  test("add, delete and clear all drive the URL", async ({ page }) => {
    await gotoGrid(page, {})
    await openPopover(page)

    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()
    await expect.poll(() => new URL(page.url()).searchParams.get("f.name")).toBe("contains:")
    await expect(filterControl(page)).toContainText("Name")

    // A condition with no value is inert: it must narrow nothing, because the
    // count is read while the operator is still typing.
    await expectVisibleCount(page, (await scopedContacts()).length)

    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()
    await expect(conditionRow(page, "phone")).toBeVisible()

    await conditionRow(page, "phone").getByRole("button", { name: /Delete/ }).click()
    await expect(conditionRow(page, "phone")).toHaveCount(0)
    await expect.poll(() => new URL(page.url()).searchParams.get("f.phone")).toBeNull()

    await popover(page).getByRole("button", { name: "Clear all" }).click()
    await expect(conditionRow(page, "name")).toHaveCount(0)
    await expect.poll(() => new URL(page.url()).searchParams.get("f.name")).toBeNull()
  })

  test("a condition combines with the global search", async ({ page }) => {
    const rows = await scopedContacts()
    const bulk = rows.filter((row) => row.source === "preview-fixture-bulk")
    expect(bulk.length).toBeGreaterThan(10)
    const needle = bulk[0].name!.slice(0, 6)
    const both = bulk.filter((row) => row.name!.includes(needle))

    // `q` ANDs with `f.<colId>`: the count is the intersection, not either alone.
    await gotoGrid(page, { params: { q: needle, "f.source": "is:preview-fixture-bulk" } })
    await expectVisibleCount(page, both.length)
  })
})

/**
 * The four defects Dwaraka reported against the first build on 2026-10-14.
 *
 * Each of these was a value or a rule the operator could see was wrong, so each
 * asserts the OBSERVABLE thing rather than the implementation: the field's text
 * after a blur, the URL after a keystroke, the computed borders, the calendar.
 */
test.describe("CAP-12 — the four reported defects", () => {
  test("AC-D1: a committed value survives focus and blur", async ({ page }) => {
    const rows = await scopedContacts()
    const name = rows.find((row) => (row.name ?? "").length > 3)!.name!

    await gotoGrid(page, { params: { "f.name": `is:${name}` } })
    await openPopover(page)

    const value = conditionRow(page, "name").locator("[data-grid-filter-value]")
    await expect(value).toHaveValue(name)

    // Two full cycles. The first build cleared its draft to "" on blur, so the
    // SECOND cycle is where the value was visibly gone and the placeholder back.
    for (let cycle = 0; cycle < 2; cycle += 1) {
      await value.click()
      await value.blur()
      await expect(value, `cycle ${cycle + 1} must still read the committed value`).toHaveValue(name)
    }

    // And the condition is still doing its job, not merely displaying.
    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.name"))
      .toBe(`is:${name}`)
  })

  test("AC-D1: an emptied value shows the placeholder, not a stale value", async ({ page }) => {
    await gotoGrid(page, { params: { "f.name": "contains:abc" } })
    await openPopover(page)

    const value = conditionRow(page, "name").locator("[data-grid-filter-value]")
    await value.click()
    await value.fill("")
    await value.blur()

    await expect(value).toHaveValue("")
    await expect(value).toHaveAttribute("placeholder", "Enter a value")
    // An empty value is inert, not invalid — it must not paint the error border.
    await expect(value).not.toHaveAttribute("aria-invalid", "true")
  })

  test("AC-D2: a keystroke filters, with no Enter and no blur", async ({ page }) => {
    const rows = await scopedContacts()
    const bulk = rows.filter((row) => row.source === "preview-fixture-bulk")
    expect(bulk.length).toBeGreaterThan(10)
    const name = bulk[0].name!
    const partial = name.slice(0, 4)

    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()

    const value = conditionRow(page, "name").locator("[data-grid-filter-value]")
    await value.click()

    // No `press("Enter")` and no `blur()` anywhere in this test. The URL must
    // carry a partial value because the commit is the keystroke.
    await value.fill(partial)

    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.name"), { timeout: 5000 })
      .toBe(`contains:${partial}`)

    // And the grid actually narrowed, which is what "filtering" means. The URL
    // alone would pass even if nothing evaluated the condition.
    await expectVisibleCount(page, rows.filter((row) => (row.name ?? "").includes(partial)).length)
  })

  test("AC-D2: every keystroke inside the debounce window survives", async ({ page }) => {
    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()

    const value = conditionRow(page, "name").locator("[data-grid-filter-value]")
    await value.click()

    // Typed faster than the 250 ms write debounce. A draft that reconciles from
    // the URL mid-typing drops characters; this asserts the last one survives.
    await value.pressSequentially("abcdefgh", { delay: 10 })
    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.name"), { timeout: 5000 })
      .toBe("contains:abcdefgh")

    await value.blur()
    await expect(value).toHaveValue("abcdefgh")
  })

  test("AC-D4: clicking a day sets the value", async ({ page }) => {
    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()

    const row = conditionRow(page, "name")
    await row.locator("[data-grid-filter-field]").click()
    await page.getByRole("option", { name: "Date of Birth", exact: true }).click()

    const dateRow = conditionRow(page, "dateOfBirth")
    await dateRow.locator("[data-grid-filter-calendar-trigger]").click()

    const calendar = page.locator("[data-grid-filter-calendar]")
    await expect(calendar).toBeVisible()

    // `data-outside` is on the day CELL (the `td`), not on the button the
    // calendar's DayButton renders — so it is excluded on the `td` or not at all,
    // and an outside day would otherwise be clickable as day one.
    const day = calendar.locator("td:not([data-outside]) button[data-day]").first()
    const dayText = (await day.innerText()).trim()
    expect(dayText.length, "a day cell must be named").toBeGreaterThan(0)
    await day.click()

    // The picker is the whole interaction: the calendar closed and the value
    // landed, with no Set button to press.
    await expect(calendar).toHaveCount(0)
    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.dateOfBirth"))
      .toMatch(/^is:\d{4}-\d{2}-\d{2}$/)
    await expect(dateRow.locator("[data-grid-filter-calendar-trigger]")).not.toHaveText("Choose a date")
  })

  test("AC-D4: `is within` takes two clicks and serialises the two days clicked", async ({ page }) => {
    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()

    await conditionRow(page, "name").locator("[data-grid-filter-field]").click()
    await page.getByRole("option", { name: "Date of Birth", exact: true }).click()

    const row = conditionRow(page, "dateOfBirth")
    await row.locator("[data-grid-filter-operator]").click()
    await page.getByRole("option", { name: "is within", exact: true }).click()

    // Let both local writes land before the calendar is opened. This assertion
    // below reads the query string directly, and a URL that has not been written
    // yet answers `null` — which is not the same thing as "not a span". It also
    // means the two clicks that follow are not racing a landing write.
    await expect.poll(() => new URL(page.url()).searchParams.get("f.dateOfBirth")).toBe("within:")

    await row.locator("[data-grid-filter-calendar-trigger]").click()
    const calendar = page.locator("[data-grid-filter-calendar]")
    await expect(calendar).toBeVisible()

    const days = calendar.locator("td:not([data-outside]) button[data-day]")
    // Resolved BY DAY, not by index: the first click re-renders the calendar, and
    // an index-based locator re-resolves against the new DOM — pointing at a
    // different day, or at a node that was detached mid-click.
    const first = await days.nth(2).getAttribute("data-day")
    const second = await days.nth(6).getAttribute("data-day")
    expect(first && second, "the calendar must name its days").toBeTruthy()

    await calendar.locator(`button[data-day="${first}"]`).click()

    // The first click alone must NOT commit a half-built range: a span with one
    // end is unparseable and would match nothing while looking finished.
    await expect(calendar).toBeVisible()
    expect(
      await new URL(page.url()).searchParams.get("f.dateOfBirth"),
      "one click is not yet a span",
    ).not.toMatch(/\.\./)

    await calendar.locator(`button[data-day="${second}"]`).click()

    await expect(calendar).toHaveCount(0)
    // The cells clicked are the 3rd and the 7th of one month. Both ends are pinned,
    // not just the shape: `03..03` is a well-formed span that filters by one day.
    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.dateOfBirth"))
      .toMatch(/^within:(\d{4}-\d{2})-03\.\.\1-07$/)
    await expect(row.locator("[data-grid-filter-calendar-trigger]")).toHaveText(/^3 \w+ – 7 \w+ \d{4}$/)
  })

})

/**
 * Dwaraka's follow-up, 2026-10-14: an unfinished condition should not outlive
 * the popover, the choice controls should look like dropdowns, and the stack
 * should grow downward.
 */
test.describe("CAP-12 — the follow-up requests", () => {
  test("`is empty` is complete without a value and must survive the close", async ({ page }) => {
    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()

    await conditionRow(page, "name").locator("[data-grid-filter-operator]").click()
    await page.getByRole("option", { name: "is empty", exact: true }).click()

    await popover(page).getByRole("button", { name: "Close filters" }).click()
    await expect(popover(page)).toHaveCount(0)

    // The condition has no value BY DESIGN. Pruning it would delete the one
    // operator whose whole meaning is an absent value.
    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.name"))
      .toBe("isEmpty:")
    await openPopover(page)
    await expect(conditionRow(page, "name")).toBeVisible()
  })

  test("a filled condition and an unfinished one: only the unfinished one goes", async ({ page }) => {
    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()

    const value = conditionRow(page, "name").locator("[data-grid-filter-value]")
    await value.click()
    await value.fill("a")
    await expect.poll(() => new URL(page.url()).searchParams.get("f.name")).toBe("contains:a")

    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()
    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.phone"))
      .toBe("contains:")

    await popover(page).getByRole("button", { name: "Close filters" }).click()

    await expect.poll(() => new URL(page.url()).searchParams.get("f.name")).toBe("contains:a")
    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.phone"))
      .toBeNull()
  })

  test("a single select's value is chosen from a dropdown", async ({ page }) => {
    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()

    await conditionRow(page, "name").locator("[data-grid-filter-field]").click()
    await page.getByRole("option", { name: "Source", exact: true }).click()

    const row = conditionRow(page, "source")
    await expect(row.locator("[data-grid-filter-value]")).toHaveText("Choose a value")

    await row.locator("[data-grid-filter-value]").click()
    const listbox = page.getByRole("listbox")
    await expect(listbox).toBeVisible()
    const options = (await listbox.getByRole("option").allInnerTexts()).map((t) => t.trim())
    expect(options.length, "the dropdown must offer the column's own options").toBeGreaterThan(0)

    await listbox.getByRole("option").first().click()
    await expect
      .poll(() => new URL(page.url()).searchParams.get("f.source"))
      .toBe(`is:${options[0]}`)
    await expect(row.locator("[data-grid-filter-value]")).toHaveText(options[0])
  })

  test("the stack survives a reload in the order it was built", async ({ page }) => {
    await gotoGrid(page, {
      params: { "f.name": "contains:a", "f.phone": "contains:9", "f.notes": "contains:z" },
    })
    await openPopover(page)

    const order = await popover(page)
      .locator("[data-grid-filter-condition]")
      .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-grid-filter-condition")))

    // The query string's own key order, which is the order they were added.
    expect(order).toEqual(["name", "phone", "notes"])
  })
})
/**
 * The three choice controls — field, operator, connective — render from a local
 * mirror, so the option just picked is on screen before the URL carries it.
 *
 * Everything in here is about the ORDER of two things that used to be the wrong
 * way round. The commit is immediate and local; the URL is a debounced
 * `router.replace` for a condition change and a whole `router.push` transition
 * for the connective. The controls rendered straight from the prop, so each one
 * showed the value from BEFORE the pick for as long as the write took — the
 * field Select snapping back to the previous column, the operator Select to the
 * previous operator, the connective to `and`.
 *
 * The risk of fixing that is a second source of truth, and it is the one thing
 * that would make this worse than the bug: a display that stops believing the URL
 * is a display that keeps showing conditions a shared link, Back or `Clear
 * filters` has already removed. So the last test here is the one that matters
 * most — it drives an external change and asserts the mirror follows it.
 */
test.describe("CAP-12 — the choice controls lead the URL", () => {
  test("the operator trigger shows a newly picked operator, and the value control changes shape", async ({
    page,
  }) => {
    await gotoGrid(page, { params: { "f.name": "contains:a" } })
    await openPopover(page)

    await conditionRow(page, "name").locator("[data-grid-filter-operator]").click()
    await page.getByRole("option", { name: "is empty", exact: true }).click()

    const picked = await choiceState(page)

    expect(picked.operator, "the operator trigger leads the URL").toBe("is empty")
    expect(new URLSearchParams(picked.search).get("f.name")).toBe("contains:a")
    // The control renders the NEW operator's shape on this paint rather than the
    // text box that belonged to the operator just replaced: `is empty` takes no
    // value, so it is greyed out — present, not absent.
    expect(picked.valueDisabled, "the value control follows the operator's shape").toBe(true)

    await expect.poll(() => new URL(page.url()).searchParams.get("f.name")).toBe("isEmpty:")
    await expect(conditionRow(page, "name").locator("[data-grid-filter-operator]")).toHaveText("is empty")
  })

  test("picking `or` in the popover keeps every condition and shows the union", async ({ page }) => {
    const rows = await scopedContacts()
    const target = rows.find((row) => row.source === "preview-fixture-bulk")!

    // Two conditions that cannot both hold: an exact source value, and a name
    // fragment that is absent from every row.
    const absent = "zzz-no-such-name-zzz"

    await gotoGrid(page, { params: { "f.source": `is:${target.source}`, "f.name": `contains:${absent}` } })
    await expectVisibleCount(page, 0)

    await openPopover(page)
    await popover(page).locator("[data-grid-filter-connective]").first().click()
    await page.getByRole("option", { name: "or", exact: true }).click()

    // The conditions travel to the `fa.` family intact. The regression this
    // pins made the switch read as a no-op: the push wrote `fa.` correctly and
    // the next write put the table's emptied `columnFilters` back over the
    // URL, so both conditions vanished and the grid showed everything.
    await expect
      .poll(() => new URL(page.url()).searchParams.get("fa.source"), {
        message: "the first condition must survive the switch to `or`",
      })
      .toBe(`is:${target.source}`)
    await expect
      .poll(() => new URL(page.url()).searchParams.get("fa.name"), {
        message: "the second condition must survive the switch to `or`",
      })
      .toBe(`contains:${absent}`)
    await expect(conditionRow(page, "source")).toBeVisible()
    await expect(conditionRow(page, "name")).toBeVisible()

    // ...and the grid shows the union, not the intersection.
    await expectVisibleCount(page, rows.filter((row) => row.source === target.source).length)

    // A state change AFTER the switch must not clobber the conditions either:
    // the table runs match-any with EMPTY `columnFilters`, and writing those
    // back over the URL is what erased the `fa.` family next. Writing the
    // URL-backed global filter `q` is one such state change; clearing it
    // afterwards must restore the union, not an unfiltered grid.
    await filterGlobally(page, "zzz-no-such-text-zzz")
    await expectVisibleCount(page, 0)
    await expect
      .poll(() => new URL(page.url()).searchParams.get("fa.source"), {
        message: "a later state change must not erase the `fa.` conditions",
      })
      .toBe(`is:${target.source}`)

    await filterGlobally(page, "")
    await expectVisibleCount(page, rows.filter((row) => row.source === target.source).length)

    await page.keyboard.press("Escape")
    await openPopover(page)
    await expect(conditionRow(page, "source")).toBeVisible()
    await expect(conditionRow(page, "name")).toBeVisible()
  })

  test("three field picks inside one debounce window all display, and the URL carries the last", async ({
    page,
  }) => {
    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition", exact: true }).click()
    await expect.poll(() => new URL(page.url()).searchParams.get("f.name")).toBe("contains:")

    // Each pick is read back in the instant it is made, so a build that displays
    // only after the write lands fails on the SECOND pick rather than quietly
    // passing on the last. The picks are issued faster than the 250 ms debounce
    // and nothing here waits for the URL; that they share one window is what the
    // debounce is for, and the assertions do not depend on it.
    //
    // `Source` sits in the middle on purpose. It is a single-valued select, so
    // `emptyCondition` hands it `value: []` while the codec reads the same token
    // back as `value: ""` — a round trip that is invisible in the UI and breaks
    // any comparison made on the raw list rather than on what the URL will carry.
    const picks: ReadonlyArray<readonly [string, string]> = [
      ["phone", "Phone"],
      ["source", "Source"],
      ["notes", "Notes"],
    ]

    let columnId = "name"

    for (const [nextColumn, label] of picks) {
      await conditionRow(page, columnId).locator("[data-grid-filter-field]").click()
      await page.getByRole("option", { name: label, exact: true }).click()

      const picked = await choiceState(page)

      expect(picked.field, `the ${label} pick must display on the next paint`).toBe(label)
      columnId = nextColumn
    }

    // One surviving write, carrying the last pick and neither of the others: each
    // pick replaced the same condition rather than adding to a list the prop had
    // not caught up with.
    await expect.poll(() => new URL(page.url()).searchParams.get("f.notes")).toBe("contains:")
    await expect(new URL(page.url()).searchParams.get("f.phone")).toBeNull()
    await expect(new URL(page.url()).searchParams.get("f.source")).toBeNull()
    await expect(popover(page).locator("[data-grid-filter-condition]")).toHaveCount(1)
    await expect(conditionRow(page, "notes").locator("[data-grid-filter-field]")).toHaveText("Notes")
  })

  test("Back restores the previous conditions, so the mirror is not the only truth", async ({ page }) => {
    // `Clear filters` is a PUSH and the only control in the grid that puts a
    // change in history — a condition change is a debounced `replace`, so nothing
    // else here can build the entry Back needs. It is also only reachable from the
    // no-matches panel, which is why the grid is landed on a filter that matches
    // nothing.
    await gotoGrid(page, { params: { "f.name": "contains:zzz-no-such-name-zzz" } })
    await expectVisibleCount(page, 0)
    await openPopover(page)

    // A local change that lands, so the mirror has been through a full round trip
    // and has handed the display back to the prop before Back arrives. The value
    // is filled on purpose: an unfinished condition is pruned on close, and a
    // pruned row would leave nothing for Back to restore.
    await conditionRow(page, "name").locator("[data-grid-filter-field]").click()
    await page.getByRole("option", { name: "Notes", exact: true }).click()

    const value = conditionRow(page, "notes").locator("[data-grid-filter-value]")
    await value.click()
    await value.pressSequentially("zzz")
    await expect.poll(() => new URL(page.url()).searchParams.get("f.notes")).toBe("contains:zzz")

    await popover(page).getByRole("button", { name: "Close filters" }).click()
    await expect(popover(page)).toHaveCount(0)

    await page.getByRole("button", { name: "Clear filters" }).click()
    await expect.poll(() => new URL(page.url()).searchParams.get("f.notes")).toBeNull()
    await expectVisibleCount(page, (await scopedContacts()).length)

    await page.goBack()

    await expect.poll(() => new URL(page.url()).searchParams.get("f.notes")).toBe("contains:zzz")
    await expectVisibleCount(page, 0)

    // The rows are rendered from the mirror, so a mirror that had stopped
    // reconciling shows an EMPTY list here — and passes both assertions above.
    // This is the assertion that keeps the mirror subordinate to the URL.
    await openPopover(page)
    await expect(conditionRow(page, "notes")).toBeVisible()
    await expect(conditionRow(page, "notes").locator("[data-grid-filter-field]")).toHaveText("Notes")
    await expect(conditionRow(page, "notes").locator("[data-grid-filter-value]")).toHaveValue("zzz")
  })
})

/**
 * CAP-12 extension — condition groups.
 *
 * Airtable's live filter state and its `updateFilters` request body were
 * observed on 2026-10-29: a recursive `{ conjunction, filterSet }` tree, a leaf
 * `{ columnId, operator, value }`, and a group `{ type: "nested", conjunction,
 * filterSet }`. These tests assert the same observable behaviour in this grid:
 * a group is one item in its parent's connective, a group has its own
 * connective, the whole tree survives a reload, and deleting the group removes
 * its subtree from the URL.
 */
test.describe("CAP-12 — condition groups", () => {
  function treeParam(page: Page): unknown {
    const raw = new URL(page.url()).searchParams.get("fg")
    return raw ? JSON.parse(raw) : null
  }

  async function addConditionToGroup(page: Page): Promise<void> {
    await popover(page).locator("[data-grid-filter-group-add]").first().click()
    await page.getByRole("menuitem", { name: "Add condition", exact: true }).click()
  }

  test("Add condition group creates a nested group and survives a reload", async ({ page }) => {
    const rows = await scopedContacts()
    const value = rows.find((row) => row.name && row.name.length > 4)!.name!.slice(0, 3)

    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition group", exact: true }).click()

    await expect(popover(page).locator("[data-grid-filter-group]")).toHaveCount(1)
    await expect(conditionRow(page, "name")).toBeVisible()

    await conditionRow(page, "name").locator("[data-grid-filter-value]").fill(value)

    await expect
      .poll(() => treeParam(page), { message: "the grouped filter must reach the URL" })
      .not.toBeNull()

    const tree = treeParam(page) as {
      conjunction: string
      filterSet: Array<{ type?: string; conjunction?: string; filterSet?: unknown[] }>
    }
    expect(tree.conjunction).toBe("and")
    expect(tree.filterSet).toHaveLength(1)
    expect(tree.filterSet[0].type).toBe("nested")
    expect(tree.filterSet[0].conjunction).toBe("and")
    expect(tree.filterSet[0].filterSet).toHaveLength(1)

    const expected = rows.filter((row) => (row.name ?? "").toLowerCase().includes(value.toLowerCase())).length
    await expectVisibleCount(page, expected)

    await page.reload()
    await expect(popover(page)).toBeHidden()
    await filterControl(page).click()
    await expect(popover(page).locator("[data-grid-filter-group]")).toHaveCount(1)
    await expect(conditionRow(page, "name")).toBeVisible()
    await expectVisibleCount(page, expected)
  })

  test("a group's own connective combines its children, independently of the root", async ({ page }) => {
    const rows = await scopedContacts()
    const nameValue = rows[0].name!.slice(0, 2)

    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition group", exact: true }).click()

    await addConditionToGroup(page)

    const rowsInPopover = popover(page).locator("[data-grid-filter-condition]")
    await expect(rowsInPopover).toHaveCount(2)

    // Make the second column explicit: the auto-pick is the next free field,
    // but the expectation below needs to know which comparison it is counting.
    await rowsInPopover.nth(1).locator("[data-grid-filter-field]").click()
    await page.getByRole("option", { name: "Phone", exact: true }).click()
    const secondId = "phone"

    await conditionRow(page, "name").locator("[data-grid-filter-value]").fill(nameValue)
    await conditionRow(page, secondId).locator("[data-grid-filter-value]").fill("009")

    // The group has two children, so its connective selector is the one in the
    // second row's gutter; switch it to OR.
    const connective = popover(page)
      .locator("[data-grid-filter-group] [data-grid-filter-connective]")
      .first()
    await expect(connective).toHaveText("and")
    await connective.click()
    await page.getByRole("option", { name: "or", exact: true }).click()

    await expect
      .poll(() => {
        const tree = treeParam(page) as
          | { filterSet?: Array<{ type?: string; conjunction?: string }> }
          | null
        return tree?.filterSet?.[0]?.conjunction ?? null
      })
      .toBe("or")

    const expected = rows.filter((row) => {
      const first = (row.name ?? "").toLowerCase().includes(nameValue.toLowerCase())
      const cell = (row as unknown as Record<string, unknown>)[secondId]
      const second = String(cell ?? "").toLowerCase().includes("009")
      return first || second
    }).length

    await expectVisibleCount(page, expected)

    // The root still has one child (the group), so its own connective does not
    // change the result: the group's OR is the whole expression.
    await page.reload()
    await filterControl(page).click()
    await expect(popover(page).locator("[data-grid-filter-group]")).toHaveCount(1)
    await expectVisibleCount(page, expected)
  })

  test("deleting a condition group removes its subtree from the URL", async ({ page }) => {
    const rows = await scopedContacts()

    await gotoGrid(page, {})
    await openPopover(page)
    await popover(page).getByRole("button", { name: "Add condition group", exact: true }).click()
    await conditionRow(page, "name").locator("[data-grid-filter-value]").fill("a")
    await expect.poll(() => new URL(page.url()).searchParams.get("fg")).not.toBeNull()

    await popover(page).getByRole("button", { name: "Delete condition group" }).click()

    await expect(popover(page).locator("[data-grid-filter-group]")).toHaveCount(0)
    await expect.poll(() => new URL(page.url()).searchParams.get("fg")).toBeNull()
    await expectVisibleCount(page, rows.length)
  })

})
