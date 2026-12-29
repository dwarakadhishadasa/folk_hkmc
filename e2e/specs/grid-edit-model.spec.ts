/**
 * The grid edit model — the open, commit and discard gestures.
 *
 * `grid-editors.spec.ts` opens and commits each *editor*, and `grid-keyboard.spec.ts`
 * covers moving around without editing. This file covers the **gesture model**:
 *
 * | Test | Claim |
 * | ---- | ----- |
 * | single click | a single click makes a cell active and opens nothing |
 * | read-only / checkbox | `openEditor` returns false on a read-only column; a checkbox double-click nets unchanged |
 * | second dblclick | a second double-click on the open cell commits, once |
 * | blur, touched | moving focus away commits exactly one write and does not pull focus back |
 * | blur, untouched | moving focus away with no keystroke issues **zero** requests |
 * | popover close | an outside click on a popover editor **commits**, and a picked option survives it |
 * | `Escape` | discards on every editor, including the ones with no local handler |
 * | openers | a double-click, `Enter`, and the first printable character open the editor |
 * | validation | validation runs before the save; a rejected draft is never sent |
 *
 * ## Why "untouched" is a flag and not a value comparison
 *
 * `openEditor` seeds the draft from the cell's current value, so an untouched
 * draft is always *equal* to what is stored. Comparing the two would also make
 * "clear a select by picking nothing" impossible to express, and would break the
 * deliberate case of retyping a value on `Enter`. The hook therefore tracks a
 * boolean set by the editor-facing setter alone, and **this file asserts the
 * consequence**: zero requests, and the grid unchanged. A regression that
 * compared strings, or that seeded through the editor's own setter, shows up as
 * a request count above zero.
 *
 * ## Both harnesses, and why
 *
 * `/dev/grid-preview` carries `currency`, `number`, `url`, `email`, `user` and
 * `checkbox` with an in-memory commit, so nothing needs restoring afterwards —
 * which is what makes "one commit, not two" cheap to assert there. `/manage`
 * carries `text`, `longtext`, `select`, `multiselect` and `date` and writes real
 * columns through the real route, so "zero requests on an untouched blur" is a
 * statement about production data rather than about a preview harness. The
 * request-counting cases are therefore on `/manage`, where a stray PATCH would
 * really be a stray PATCH.
 */

import { expect, test, type Locator, type Page } from "../fixtures/test"

import { inScopeContacts } from "../fixtures/bulk-contacts"
import { storageStatePath } from "../fixtures/roles"
import {
  SINGLE_CONTACT_ROUTE,
  cellAt,
  cellIn,
  filterGlobally,
  openCellEditor,
  openContactsGrid,
  openPreviewGrid,
  readContactColumn,
  restoreContactColumn,
  rowById,
} from "../fixtures/manage-grid"

/** The in-cell input the single-line editors mount. */
function cellEditor(page: Page) {
  return page.getByRole("textbox", { name: "Edit cell value" })
}

test.use({ storageState: storageStatePath("preacher") })

/** One in-scope bulk row, by position. Each test takes its own offset. */
async function inScopeRow(offset: number): Promise<{ id: string; name: string }> {
  const rows = await inScopeContacts()
  const row = rows[offset]

  if (!row) {
    throw new Error(
      `No in-scope contact at offset ${offset}; the suite needs generated fixtures. ` +
        "Run `pnpm seed:bulk-local` and let globalSetup generate them.",
    )
  }

  return { id: row.id, name: row.name }
}

/**
 * `/manage` narrowed to one row, with that row's cell addressable.
 *
 * The single click is the *whole* setup: since CAP-10 it makes the cell active
 * and opens nothing, which is the first half of what a click is now allowed to
 * do.
 */
async function contactsCell(page: Page, id: string, name: string, columnId: string): Promise<Locator> {
  // An empty `hide=` shows every column; `source` and `booksRead` are hidden by default.
  await openContactsGrid(page, { params: { hide: "" } })
  await filterGlobally(page, name)
  await expect(rowById(page, id), "the filtered row should be the one under test").toBeVisible()
  const cell = cellIn(rowById(page, id), columnId)
  await cell.click()
  return cell
}

/** Counts and reads the single-row PATCHes the grid's `onCellCommit` issues. */
async function countContactPatches(
  page: Page,
): Promise<{ count: () => number; bodies: () => unknown[]; stop: () => Promise<void> }> {
  const seen: unknown[] = []

  await page.route(SINGLE_CONTACT_ROUTE, async (route) => {
    if (route.request().method() === "PATCH") seen.push(route.request().postDataJSON())
    await route.continue()
  })

  return {
    count: () => seen.length,
    bodies: () => [...seen],
    stop: async () => {
      await page.unroute(SINGLE_CONTACT_ROUTE)
    },
  }
}

test.describe("CAP-10 — the edit gestures", () => {
  test("a single click opens nothing and makes the clicked cell active", async ({ page }) => {
    await openPreviewGrid(page)

    await cellAt(page, 0, "owner").click()
    await expect(cellAt(page, 0, "owner"), "a single click still focuses the cell").toBeFocused()
    await expect(cellEditor(page), "a single click must not open an editor").toHaveCount(0)

    // Nor does it open a popover editor: the retired click-to-open display was
    // the second half of that gesture, and both halves are asserted together
    // because a restoration of only the display would pass the first line.
    await cellAt(page, 0, "assignee").click()
    await expect(cellAt(page, 0, "assignee")).toBeFocused()
    await expect(
      page.getByRole("textbox", { name: /Find Assignee/ }),
      "a click-to-open display must not open its popover",
    ).toHaveCount(0)
    await expect(page.getByRole("option"), "and no option list appears").toHaveCount(0)
  })

  test("a read-only column opens nothing, and a checkbox cell nets unchanged", async ({ page }) => {
    await openPreviewGrid(page)

    // `ref` is the frozen identity column: read-only, so outside the
    // `meta.grid.editable` guard `openEditor` returns false on.
    const refBefore = (await cellAt(page, 0, "ref").textContent()) ?? ""
    await openCellEditor(cellAt(page, 0, "ref"))
    await expect(cellEditor(page), "a read-only column must not open an editor").toHaveCount(0)
    await expect(cellAt(page, 0, "ref"), "and must not change the cell").toHaveText(refBefore)

    // A double-click is two clicks, and a checkbox commits on each, so the value
    // nets unchanged — and no editor may appear over it either.
    const box = cellAt(page, 1, "flagged").getByRole("checkbox")
    await expect(box).toHaveAttribute("aria-checked", "false")
    await openCellEditor(cellAt(page, 1, "flagged"))
    await expect(box, "two clicks net unchanged").toHaveAttribute("aria-checked", "false")
    await expect(cellEditor(page), "and a toggle opens no editor").toHaveCount(0)
  })
})

test.describe("CAP-10 — one commit path", () => {
  test("a second double-click commits the open draft exactly once", async ({ page }) => {
    const target = await inScopeRow(31)
    const original = await readContactColumn([target.id], "name")
    const renamed = `${target.name}-Second`

    const cell = await contactsCell(page, target.id, target.name, "name")
    const patches = await countContactPatches(page)

    try {
      await openCellEditor(cell)
      await expect(cellEditor(page)).toBeFocused()
      await cellEditor(page).press("ControlOrMeta+a")
      await page.keyboard.type(renamed)

      await openCellEditor(cell)

      await expect(cellEditor(page), "the second double-click closes the editor").toHaveCount(0)
      await expect.poll(() => patches.count(), { message: "one edit is one PATCH" }).toBe(1)
      expect(patches.bodies()[0]).toMatchObject({ contactId: target.id, name: renamed })
      await expect(cellIn(rowById(page, target.id), "name")).toHaveText(renamed)
      await expect
        .poll(async () => (await readContactColumn([target.id], "name")).get(target.id))
        .toBe(renamed)
    } finally {
      await patches.stop()
      await restoreContactColumn(original, "name")
    }
  })

  test("blur commits a touched draft exactly once, and does not pull focus back", async ({ page }) => {
    const target = await inScopeRow(32)
    const original = await readContactColumn([target.id], "name")
    const renamed = `${target.name}-Blurred`

    const cell = await contactsCell(page, target.id, target.name, "name")
    const patches = await countContactPatches(page)

    try {
      await openCellEditor(cell)
      await expect(cellEditor(page)).toBeFocused()
      await cellEditor(page).press("ControlOrMeta+a")
      await page.keyboard.type(renamed)

      await page.locator("h1").click()

      await expect.poll(() => patches.count(), { message: "blur is one commit" }).toBe(1)
      await expect
        .poll(async () => (await readContactColumn([target.id], "name")).get(target.id))
        .toBe(renamed)

      // Focus is not yanked back: `runCommit` hands focus to the edited cell for
      // `Enter` and `Escape`, and the blur path is the one that has to suppress
      // that, because the operator deliberately moved somewhere else.
      const focused = await page.evaluate(() => {
        const active = document.activeElement
        if (!(active instanceof HTMLElement)) return "none"
        return active.getAttribute("data-grid-cell") ?? active.tagName
      })
      expect(focused, "a blur-commit must not return focus to the edited cell").not.toBe(
        `${target.id}~name`,
      )
    } finally {
      await patches.stop()
      await restoreContactColumn(original, "name")
    }
  })

  test("blur of an UNTOUCHED draft issues zero requests and leaves the grid alone", async ({ page }) => {
    const target = await inScopeRow(33)
    const original = await readContactColumn([target.id], "name")
    const before = original.get(target.id)

    const cell = await contactsCell(page, target.id, target.name, "name")
    const patches = await countContactPatches(page)

    try {
      await openCellEditor(cell)
      await expect(cellEditor(page), "the editor opens").toBeFocused()

      // No keystroke at all. The draft was seeded from the cell's own value, so
      // committing it would PATCH production data on every stray cell click.
      await page.locator("h1").click()

      await expect(cellEditor(page), "the editor closes").toHaveCount(0)
      expect(patches.count(), "an untouched blur must issue no request at all").toBe(0)
      await expect(cellIn(rowById(page, target.id), "name")).toHaveText(before ?? "")
      expect((await readContactColumn([target.id], "name")).get(target.id)).toBe(before)
      await expect(cellIn(rowById(page, target.id), "name"), "and left it unmarked").not.toHaveClass(
        /text-destructive/,
      )
    } finally {
      await patches.stop()
    }
  })

  test("an untouched popover editor commits nothing either", async ({ page }) => {
    const target = await inScopeRow(34)
    const original = await readContactColumn([target.id], "source")

    const cell = await contactsCell(page, target.id, target.name, "source")
    const patches = await countContactPatches(page)

    try {
      await openCellEditor(cell)
      await expect(page.getByRole("option").first()).toBeVisible()
      await page.locator("h1").click()

      await expect(page.getByRole("option"), "the popover closed").toHaveCount(0)
      expect(patches.count(), "a select opened and dismissed without a pick must not write").toBe(0)
      expect((await readContactColumn([target.id], "source")).get(target.id)).toBe(
        original.get(target.id),
      )
    } finally {
      await patches.stop()
    }
  })

  test("a picked dropdown option survives the click-away that closes its popover", async ({ page }) => {
    const target = await inScopeRow(35)
    const original = await readContactColumn([target.id], "source")

    const cell = await contactsCell(page, target.id, target.name, "source")
    const patches = await countContactPatches(page)

    try {
      await openCellEditor(cell)
      const option = page.getByRole("option", { name: "preview-fixture", exact: true })
      await expect(option).toBeVisible()
      await option.click()

      // The click-away is what closes the popover, and closing is now a commit.
      // With the old `onOpenChange` this discarded the option the operator had
      // just picked — the most expensive regression in this story, because
      // nothing about the interaction looks wrong.
      await page.locator("h1").click()

      await expect.poll(() => patches.count(), { message: "the pick is one commit" }).toBe(1)
      expect(patches.bodies()[0]).toMatchObject({ contactId: target.id, source: "preview-fixture" })
      await expect
        .poll(async () => (await readContactColumn([target.id], "source")).get(target.id))
        .toBe("preview-fixture")
      await expect(cellIn(rowById(page, target.id), "source")).toHaveText("preview-fixture")
    } finally {
      await patches.stop()
      await restoreContactColumn(original, "source")
    }
  })

  test("validation runs before the save: a rejected draft is never sent", async ({ page }) => {
    const target = await inScopeRow(36)
    const original = await readContactColumn([target.id], "initial_contact")
    const before = original.get(target.id)

    const cell = await contactsCell(page, target.id, target.name, "initialContact")
    const patches = await countContactPatches(page)

    try {
      await openCellEditor(cell)
      const field = page.getByRole("textbox", { name: "Initial Contact as YYYY-MM-DD" })
      await expect(field, "the calendar's typed alternative is rendered").toBeVisible()

      // `2026-02-31` is the editor's own rejection: `parse` throws before any
      // value exists to send. That is the distinction this test is about — a
      // *server* rejection (an empty required name) is sent and refused, and
      // `grid-editors.spec.ts` covers that one; a *client* rejection must never
      // reach the network at all, which is what proves the typed editor supplies
      // validation only and the commit path still owns the save.
      await field.pressSequentially("2026-02-31")
      await field.press("Enter")

      const dateCell = cellIn(rowById(page, target.id), "initialContact")
      await expect(dateCell, "a rejected draft reverts").toHaveText(
        // CHANGED by premium-grid story 3 (CAP-3, blank-not-dash): the em-dash that
        // stood in for an empty baseline is gone, so an empty column reverts to the
        // empty string. Recorded contract change, not a weakened gate — the
        // destructive marking and the `data-grid-cell-error` message below still
        // prove the draft was refused rather than saved.
        String(before ?? ""),
      )
      await expect(dateCell, "and is marked destructive").toHaveClass(/text-destructive/)
      await expect(dateCell, "the refusal rides the cell itself").toHaveAttribute(
        "data-grid-cell-error",
        /must be a real date/,
      )
      expect(patches.count(), "a rejected draft must not be sent").toBe(0)
      expect((await readContactColumn([target.id], "initial_contact")).get(target.id)).toBe(before)
    } finally {
      await patches.stop()
    }
  })
})

test.describe("CAP-10 — Escape is the only discard", () => {
  test("Escape discards on an in-cell editor", async ({ page }) => {
    await openPreviewGrid(page)
    const before = (await cellAt(page, 0, "owner").textContent()) ?? ""

    await openCellEditor(cellAt(page, 0, "owner"))
    await expect(cellEditor(page)).toBeFocused()
    await cellEditor(page).press("ControlOrMeta+a")
    await page.keyboard.type("Discarded")
    await page.keyboard.press("Escape")

    await expect(cellEditor(page), "Escape closes the editor").toHaveCount(0)
    await expect(cellAt(page, 0, "owner"), "Escape writes nothing").toHaveText(before)
  })

  test("Escape discards a multiselect pick, which has no local Escape handler of its own", async ({
    page,
  }) => {
    const target = await inScopeRow(38)
    const original = await readContactColumn([target.id], "books_read")

    const cell = await contactsCell(page, target.id, target.name, "booksRead")
    const patches = await countContactPatches(page)

    try {
      await openCellEditor(cell)
      await expect(page.getByRole("option").first()).toBeVisible()
      await page.getByRole("option").first().click()

      // The multiselect option list has **no** local `Escape` handler: a bare
      // `Escape` reaches Radix and dismisses the popover. Now that closing
      // commits, that would silently commit the pick instead of discarding it —
      // which is why the discard is a flag Radix's own handler reads.
      await page.keyboard.press("Escape")

      await expect(page.getByRole("option"), "Escape closed the multiselect").toHaveCount(0)
      expect(patches.count(), "Escape must discard a multiselect pick, not commit it").toBe(0)
      expect((await readContactColumn<string[]>([target.id], "books_read")).get(target.id)).toEqual(
        original.get(target.id) ?? [],
      )
    } finally {
      await patches.stop()
    }
  })

})

test.describe("CAP-10 — what still works", () => {
  test("`e`, a printable character, Space and Enter all open the editor", async ({ page }) => {
    await openPreviewGrid(page)
    const cell = cellAt(page, 0, "owner")
    const before = (await cell.textContent()) ?? ""

    await cell.click()

    // Airtable's type-to-edit: the first character replaces the value and the
    // editor opens with the caret after it.
    await page.keyboard.press("e")
    await expect(cellEditor(page), "`e` starts type-to-edit").toBeVisible()
    await expect(cellEditor(page)).toHaveValue("e")
    await page.keyboard.press("Escape")
    await expect(cellEditor(page)).toHaveCount(0)

    await page.keyboard.press("R")
    await expect(cellEditor(page), "a printable character starts type-to-edit").toBeVisible()
    await expect(cellEditor(page)).toHaveValue("R")
    await page.keyboard.press("Escape")
    await expect(cellEditor(page)).toHaveCount(0)

    await page.keyboard.press("Space")
    await expect(cellEditor(page), "Space starts type-to-edit on a text cell").toBeVisible()
    await expect(cellEditor(page)).toHaveValue(" ")
    await page.keyboard.press("Escape")
    await expect(cellEditor(page)).toHaveCount(0)

    // `Enter` opens with the existing value and the caret at the end, not a
    // selected-all value: the reference grid appends from where you were.
    await page.keyboard.press("Enter")
    await expect(cellEditor(page), "Enter opens the editor").toBeVisible()
    await expect(cellEditor(page)).toHaveValue(before)
    expect(
      await cellEditor(page).evaluate((el) => [
        el.selectionStart,
        el.selectionEnd,
        el.value.length,
      ]),
      "Enter places the caret at the end",
    ).toEqual([before.length, before.length, before.length])
    await page.keyboard.press("Escape")
    await expect(cellEditor(page)).toHaveCount(0)

    await expect(cell, "and none of them changed the cell").toHaveText(before)
    await expect(cell, "or left it marked").not.toHaveClass(/text-destructive/)
  })
})
