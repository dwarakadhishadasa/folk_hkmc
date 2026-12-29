/**
 * Typed editors — CAP-5, over both harnesses: each of the eleven editors opens
 * on a double-click and commits its value through the grid's one write path.
 *
 * What each editor accepts and refuses is `components/grid/grid-editors.test.ts`.
 * A refused draft, a rejected paste, a server 400 and the value shown before the
 * response lands do not depend on the editor, so each is asserted once: here on
 * `date`, in `grid-clipboard.spec.ts` and in `manage-contacts-edit.spec.ts`.
 *
 * `text`, `longtext`, `select`, `multiselect` and `date` are asserted on the
 * contacts grid against the real route, because there they write a real column.
 * The rest are on `/dev/grid-preview`: an in-memory commit, nothing to restore.
 */

import { expect, test, type Page } from "../fixtures/test"

import { bulkFixtureClient, inScopeContacts } from "../fixtures/bulk-contacts"
import { storageStatePath } from "../fixtures/roles"
import {
  cellAt,
  cellIn,
  filterGlobally,
  openCellEditor,
  openCellEditorAtCorner,
  openContactsGrid,
  openPreviewGrid,
  readContactColumn,
  restoreContactColumn,
  rowById,
  SINGLE_CONTACT_ROUTE,
} from "../fixtures/manage-grid"

/* -------------------------------------------------------------------------- */
/* Shared helpers                                                             */
/* -------------------------------------------------------------------------- */

test.use({ storageState: storageStatePath("preacher") })

/** An empty `hide=` shows every column; `source` and `booksRead` are hidden by default. */
const ALL_COLUMNS = { params: { hide: "" } }

/** The single in-cell input the text-like editors mount. */
function cellEditor(page: Page) {
  return page.getByRole("textbox", { name: "Edit cell value" })
}

/** The search box every popover list editor opens with. */
function optionSearch(page: Page, label: RegExp) {
  return page.getByRole("textbox", { name: label })
}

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
 * Open `/manage` narrowed to one row and focus one of its cells.
 *
 * A single click and nothing more: since CAP-10 a click-to-open display no
 * longer opens its popover, so there is nothing to dismiss afterwards and no
 * `Escape` to press here. The click is still needed for the tests whose subject
 * is a grid-level gesture — a paste is swallowed while a cell is open, and the
 * paste cannot happen without the cell being closed first — and for the ones
 * that assert on a *closed* cell's own text.
 *
 * A test that wants an editor open double-clicks through `openCellEditor`, which
 * focuses the cell on its way down and so makes this helper's click redundant.
 */
async function focusContactsCell(page: Page, id: string, name: string, columnId: string) {
  await openContactsGrid(page, ALL_COLUMNS)
  await filterGlobally(page, name)
  await expect(rowById(page, id), "the filtered row should be the one under test").toBeVisible()
  await cellIn(rowById(page, id), columnId).click()
}

/**
 * Put a column back exactly as it was, `null` included.
 *
 * `restoreContactColumn` skips a `null` prior value because it was written for
 * renames, where "the row was not found" also reads as `null`. Here `null` is a
 * real prior value — `initial_contact` and `date_of_birth` are null on every
 * bulk row — so skipping it would leave the fixture permanently edited.
 */
async function restoreExactly(
  ids: readonly string[],
  column: string,
  values: ReadonlyMap<string, unknown>,
): Promise<void> {
  const db = bulkFixtureClient()

  for (const id of ids) {
    const { error } = await db
      .from("contacts")
      .update({ [column]: values.get(id) ?? null })
      .eq("id", id)
    if (error) throw new Error(`Restoring ${column} for ${id} failed: ${error.message}`)
  }
}

/* -------------------------------------------------------------------------- */
/* text                                                                       */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — text, on /manage", () => {
  test("commit — an edited name is written through the one commit path", async ({ page }) => {
    const target = await inScopeRow(31)
    const original = await readContactColumn([target.id], "name")
    const renamed = `${target.name}-Text`

    await focusContactsCell(page, target.id, target.name, "name")

    const requests: unknown[] = []
    await page.route(SINGLE_CONTACT_ROUTE, async (route) => {
      if (route.request().method() === "PATCH") requests.push(route.request().postDataJSON())
      await route.continue()
    })

    try {
      await openCellEditor(cellIn(rowById(page, target.id), "name"))
      await expect(cellEditor(page), "the text editor opens an in-cell input").toBeFocused()
      // A double-click puts the caret after the existing name.
      await page.keyboard.press("ControlOrMeta+a")
      await page.keyboard.type(renamed)
      await page.keyboard.press("Enter")

      await expect
        .poll(() => requests.length, { message: "one edit is one PATCH" })
        .toBe(1)
      expect(requests[0]).toMatchObject({ contactId: target.id, name: renamed })

      await expect
        .poll(async () => (await readContactColumn([target.id], "name")).get(target.id))
        .toBe(renamed)
      await expect(cellIn(rowById(page, target.id), "name")).toHaveText(renamed)
      expect(requests, "and moving on from the cell does not save it again").toHaveLength(1)
      await expect(cellIn(rowById(page, target.id), "name"), "a committed cell is left unmarked").not.toHaveClass(
        /text-destructive/,
      )
    } finally {
      await page.unroute(SINGLE_CONTACT_ROUTE)
      await restoreContactColumn(original, "name")
    }
  })
})

/* -------------------------------------------------------------------------- */
/* longtext                                                                   */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — longtext, on /manage", () => {
  test("commit — the popover textarea writes a multi-line note", async ({ page }) => {
    const target = await inScopeRow(37)
    const original = await readContactColumn([target.id], "notes")
    const note = "first line\nsecond line"

    await focusContactsCell(page, target.id, target.name, "notes")

    try {
      await openCellEditor(cellIn(rowById(page, target.id), "notes"))
      const textarea = page.getByRole("textbox", { name: "Edit Notes" })
      await expect(textarea, "longtext opens in a popover, not in the cell").toBeFocused()
      await textarea.press("ControlOrMeta+a")
      await textarea.press("Backspace")
      // Typed line by line: `Enter` has to stay a newline, which is the whole
      // reason the commit is `Cmd`/`Ctrl+Enter` and a button rather than `Enter`.
      await textarea.pressSequentially("first line")
      await textarea.press("Enter")
      await textarea.pressSequentially("second line")
      await page.getByRole("button", { name: "Save" }).click()

      await expect
        .poll(async () => (await readContactColumn([target.id], "notes")).get(target.id))
        .toBe(note)
      await expect(cellIn(rowById(page, target.id), "notes")).toContainText("first line")
    } finally {
      await restoreContactColumn(original, "notes")
    }
  })
})

/* -------------------------------------------------------------------------- */
/* select                                                                     */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — select, on /manage", () => {
  test("commit — picking an option writes `source`, and it survives a reload", async ({ page }) => {
    const target = await inScopeRow(43)
    const original = await readContactColumn([target.id], "source")

    try {
      await focusContactsCell(page, target.id, target.name, "source")
      await openCellEditor(cellIn(rowById(page, target.id), "source"))

      const option = page.getByRole("option", { name: "preview-fixture", exact: true })
      await expect(option, "the select opens in a popover with its options").toBeVisible()
      await option.click()

      await expect
        .poll(async () => (await readContactColumn([target.id], "source")).get(target.id))
        .toBe("preview-fixture")

      // AC8: the write is the server's, not a local mirror.
      await openContactsGrid(page, ALL_COLUMNS)
      await filterGlobally(page, target.name)
      await expect(cellIn(rowById(page, target.id), "source")).toHaveText("preview-fixture")
    } finally {
      await restoreContactColumn(original, "source")
    }
  })
})

/* -------------------------------------------------------------------------- */
/* multiselect                                                                */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — multiselect, on /manage", () => {
  /**
   * **A multiselect cell shows at most two values; the rest is a `+N` badge.**
   *
   * `multiselectEditor.renderDisplay` splits the text and renders a `Pill` for
   * the first two entries, then a muted `+N` counting the rest. So a picked book
   * that lands third or later is *deliberately* absent from the cell's text, and
   * every test in this block was asserting against a string the component is
   * built not to produce.
   *
   * Two consequences, both of which cost a red run here:
   *
   * - **The full value lives in `title`**, comma-joined. That is where an
   *   operator reaches a collapsed value too, so asserting there is asserting the
   *   real contract rather than working around it.
   * - **The pills carry no separator.** Their `textContent` is the values run
   *   together; a comma between them would be a stray visual artifact. Joining
   *   the stored array with `", "` and asserting that as *text* was wrong about
   *   the component, not the other way round.
   *
   * During a rejection the `title` is overwritten by the **error message**, so a
   * revert is proved by the value returning once the error clears — never by
   * reading `title` while the error stands.
   */

  test.describe.configure({ mode: "serial" })

  /** Book titles carry `.`, `:` and `-`, all of which are regex-significant. */
  function escapeForRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  }

  /**
   * A book the row does not already hold.
   *
   * The control is a checklist seeded from the cell, so picking the value it
   * already has *removes* it — a commit that would still pass an assertion
   * looking for that name on screen.
   */
  function secondBookFor(held: readonly string[]): string {
    // Prabhupad's titles, as the seeder now writes them. Kept as a literal rather
    // than imported so this spec stays independent of the seeder's pool: the
    // assertion is about *picking a book the row does not hold*, and a candidate
    // list that moved with the seeder would let the two agree with each other
    // while disagreeing with the grid.
    const candidates = [
      "Bhagavad-gita As It Is",
      "Krsna: The Supreme Personality of Godhead",
      "Srimad Bhagavatam",
      "Caitanya-caritamrita",
      "Nectar of Instruction",
    ]
    const book = candidates.find((candidate) => !held.includes(candidate))

    if (!book) {
      throw new Error("Every candidate book is already on the row; the fixture changed.")
    }

    return book
  }

  test("commit — a second book is written, and it survives a reload", async ({ page }) => {
    const target = await inScopeRow(49)
    const original = await readContactColumn<string[]>([target.id], "books_read")
    const first = (original.get(target.id) ?? [])[0] ?? ""
    const secondBook = secondBookFor(original.get(target.id) ?? [])

    try {
      await focusContactsCell(page, target.id, target.name, "booksRead")
      await openCellEditor(cellIn(rowById(page, target.id), "booksRead"))

      const option = page.getByRole("option", { name: secondBook, exact: true })
      await expect(option, "the multiselect lists payload.booksReadOptions").toBeVisible()
      await option.click()
      await page.getByRole("button", { name: "Apply" }).click()

      await expect
        .poll(async () => (await readContactColumn<string[]>([target.id], "books_read")).get(target.id))
        .toEqual(expect.arrayContaining([first, secondBook]))

      await openContactsGrid(page, ALL_COLUMNS)
      await filterGlobally(page, target.name)
      await expect(
        cellIn(rowById(page, target.id), "booksRead"),
        "the picked book survives the reload in the cell's full value",
      ).toHaveAttribute("title", new RegExp(escapeForRegExp(secondBook)))
    } finally {
      await restoreContactColumn(original, "books_read")
    }
  })
})

/* -------------------------------------------------------------------------- */
/* date                                                                       */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — date, on /manage", () => {
  const ISO = "2026-03-05"
  const DISPLAY = "5 Mar 2026"

  test("commit — a picked date is written, and it survives a reload", async ({ page }) => {
    const target = await inScopeRow(55)
    const original = await readContactColumn([target.id], "initial_contact")

    try {
      await focusContactsCell(page, target.id, target.name, "initialContact")
      await openCellEditor(cellIn(rowById(page, target.id), "initialContact"))

      const field = page.getByRole("textbox", { name: "Initial Contact as YYYY-MM-DD" })
      await expect(page.locator('[data-grid-editor="calendar"]'), "the calendar is rendered").toBeVisible()
      await expect(field, "the typed alternative is rendered beside it").toBeVisible()
      await field.pressSequentially(ISO)
      await field.press("Enter")

      await expect
        .poll(async () => (await readContactColumn([target.id], "initial_contact")).get(target.id))
        .toBe(ISO)

      await openContactsGrid(page, ALL_COLUMNS)
      await filterGlobally(page, target.name)
      // The cell renders a short date, which is the display widget reading the
      // overridden `text` rather than the raw stored string.
      await expect(cellIn(rowById(page, target.id), "initialContact")).toHaveText(DISPLAY)
    } finally {
      await restoreExactly([target.id], "initial_contact", original)
    }
  })

  test("rejection — a day the month does not have reverts in the cell", async ({ page }) => {
    const target = await inScopeRow(57)
    const original = await readContactColumn([target.id], "initial_contact")

    await focusContactsCell(page, target.id, target.name, "initialContact")

    try {
      await openCellEditor(cellIn(rowById(page, target.id), "initialContact"))
      const field = page.getByRole("textbox", { name: "Initial Contact as YYYY-MM-DD" })
      await expect(page.locator('[data-grid-editor="calendar"]')).toBeVisible()
      await field.pressSequentially("2026-02-31")
      await field.press("Enter")

      const cell = cellIn(rowById(page, target.id), "initialContact")
      await expect(cell, "the rejected draft leaves the cell empty, as it was").toHaveText("")
      await expect(cell, "a rejected draft is marked destructive").toHaveClass(/text-destructive/)
      await expect(cell, "the refusal rides the cell itself").toHaveAttribute(
        "data-grid-cell-error",
        /must be a real date/,
      )
      expect((await readContactColumn([target.id], "initial_contact")).get(target.id)).toBe(
        original.get(target.id),
      )
    } finally {
      await restoreExactly([target.id], "initial_contact", original)
    }
  })
})

/* -------------------------------------------------------------------------- */
/* checkbox                                                                   */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — checkbox, on /dev/grid-preview", () => {
  test("commit — clicking the cell's checkbox flips it and writes the value", async ({ page }) => {
    await openPreviewGrid(page)

    const box = cellAt(page, 0, "flagged").getByRole("checkbox")
    // Read before touching the cell: clicking it *is* the commit, so a click
    // first would toggle it and leave nothing to assert about the initial state.
    await expect(box, "row-1 starts unchecked").toHaveAttribute("aria-checked", "false")

    // A checkbox is the one editor whose control is the cell, so a plain click
    // commits — there is nothing to open and nothing to press.
    await box.click()
    await expect(box, "the click commits immediately").toHaveAttribute("aria-checked", "true")
    await expect(cellEditor(page), "a toggle opens no editor").toHaveCount(0)
  })
})

/* -------------------------------------------------------------------------- */
/* currency                                                                   */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — currency, on /dev/grid-preview", () => {
  test("commit — a typed amount is formatted on the cell", async ({ page }) => {
    await openPreviewGrid(page)
    const before = (await cellAt(page, 0, "amount").textContent()) ?? ""
    expect(before, "the test needs a different amount to prove the change").not.toContain("1,234.50")

    await openCellEditor(cellAt(page, 0, "amount"))
    await expect(cellEditor(page)).toBeFocused()
    await cellEditor(page).press("ControlOrMeta+a")
    await cellEditor(page).press("Backspace")
    await page.keyboard.type("1234.50")
    await page.keyboard.press("Enter")

    await expect(
      cellAt(page, 0, "amount"),
      "the currency display renders the committed minor units",
    ).toContainText("1,234.50")
    await expect(cellAt(page, 0, "amount"), "a committed cell is left unmarked").not.toHaveClass(
      /text-destructive/,
    )
  })
})

/* -------------------------------------------------------------------------- */
/* number                                                                     */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — number, on /dev/grid-preview", () => {
  test("commit — a typed number is written and shown right-aligned", async ({ page }) => {
    await openPreviewGrid(page)
    const before = (await cellAt(page, 0, "quantity").textContent()) ?? ""

    await openCellEditor(cellAt(page, 0, "quantity"))
    await expect(cellEditor(page)).toBeFocused()
    await cellEditor(page).press("ControlOrMeta+a")
    await cellEditor(page).press("Backspace")
    await page.keyboard.type("42")
    await page.keyboard.press("Enter")

    expect(before, "the test needs a different value to prove the change").not.toBe("42")
    await expect(cellAt(page, 0, "quantity")).toHaveText("42")
  })
})

/* -------------------------------------------------------------------------- */
/* url                                                                        */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — url, on /dev/grid-preview", () => {
  const URL_TEXT = "https://example.com/edited"

  test("commit — a typed URL is written and renders as a link", async ({ page }) => {
    await openPreviewGrid(page)
    // The cell's padding, not the anchor: for this column the centre of the cell
    // is the link itself, and the first click of the double-click would navigate.
    await openCellEditorAtCorner(cellAt(page, 0, "website"))
    await expect(cellEditor(page), "the url editor opens an in-cell input").toBeFocused()
    await expect(cellEditor(page)).toBeFocused()
    await cellEditor(page).press("ControlOrMeta+a")
    await cellEditor(page).press("Backspace")
    await page.keyboard.type(URL_TEXT)
    await page.keyboard.press("Enter")

    const link = cellAt(page, 0, "website").getByRole("link")
    await expect(link, "the url display renders the committed value as a link").toHaveText(URL_TEXT)
    await expect(link).toHaveAttribute("href", URL_TEXT)
  })
})

/* -------------------------------------------------------------------------- */
/* email                                                                      */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — email, on /dev/grid-preview", () => {
  const ADDRESS = "edited.person@example.org"

  test("commit — a typed address is written and shown", async ({ page }) => {
    await openPreviewGrid(page)
    await openCellEditor(cellAt(page, 0, "emailAddress"))
    await expect(cellEditor(page)).toBeFocused()
    await cellEditor(page).press("ControlOrMeta+a")
    await cellEditor(page).press("Backspace")
    await page.keyboard.type(ADDRESS)
    await page.keyboard.press("Enter")

    await expect(cellAt(page, 0, "emailAddress")).toHaveText(ADDRESS)
    await expect(cellAt(page, 0, "emailAddress"), "a committed cell is left unmarked").not.toHaveClass(
      /text-destructive/,
    )
  })
})

/* -------------------------------------------------------------------------- */
/* user                                                                       */
/* -------------------------------------------------------------------------- */

test.describe("typed editor — user, on /dev/grid-preview", () => {
  test("commit — a picked person is written and shown with their initials", async ({ page }) => {
    await openPreviewGrid(page)
    const before = (await cellAt(page, 0, "assignee").textContent()) ?? ""

    await openCellEditor(cellAt(page, 0, "assignee"))
    const search = optionSearch(page, /Find Assignee/)
    await expect(search, "the user editor opens a searchable popover").toBeFocused()

    const option = page.getByRole("option", { name: "M. Nair" })
    await option.click()

    expect(before, "the test needs a different person to prove the change").not.toContain("M. Nair")
    await expect(cellAt(page, 0, "assignee")).toContainText("M. Nair")
    await expect(
      cellAt(page, 0, "assignee").locator('[data-grid-editor="user"] span[aria-hidden="true"]'),
      "the avatar carries the initials",
    ).toHaveText("MN")
  })
})

/* -------------------------------------------------------------------------- */
/* Positioning, the row contract, and the registry itself                     */
/* -------------------------------------------------------------------------- */

test.describe("typed editors — positioning and the registry", () => {
  test("AC2 — an open popover editor is anchored to its cell and the row does not move", async ({
    page,
  }) => {
    // `initialContact`, because a null date renders as the plain placeholder with
    // no click-to-open widget — so the double-click is the only thing that opens
    // the editor here, and the
    // test is about the popover rather than about the click affordance.
    const target = await inScopeRow(59)

    await focusContactsCell(page, target.id, target.name, "initialContact")
    const row = rowById(page, target.id)
    const before = await row.evaluate((element) => element.getBoundingClientRect().height)

    await openCellEditor(cellIn(rowById(page, target.id), "initialContact"))
    const popover = page.locator('[data-grid-editor="calendar"]')
    await expect(popover, "the calendar is rendered").toBeVisible()

    // The body lives in a portal, so it is not inside the cell — the structural
    // reason a popover editor cannot push the row, asserted rather than assumed.
    expect(
      await popover.evaluate((element) => element.closest("tr") !== null),
      "the popover body must not be inside a row",
    ).toBe(false)

    const after = await row.evaluate((element) => element.getBoundingClientRect().height)
    expect(after, "opening an editor must not resize the row").toBe(before)

    await page.keyboard.press("Escape")
  })

  /**
   * AC4 **reversed** — clicking away mid-edit now *writes*.
   *
   * This used to read "AC4 — clicking away mid-edit writes nothing" and assert
   * zero PATCHes. **Why the behaviour was removed:** upstream story 2's AC4 was
   * written when the popover editors discarded on close, so a correction an
   * operator typed and then clicked away from was silently lost — the opposite of
   * what an edit needs. CAP-10 makes moving focus away *commit*, through the one
   * commit path, and `Escape` is the only discard. The replacement is not merely
   * the negation of the old assertion: it asserts that exactly one write carries
   * the typed text and reaches the database, because "clicking away commits"
   * would be satisfied as well by a commit that lost the draft.
   */
  test("AC4 (retired, inverted) — clicking away mid-edit commits through the one path", async ({ page }) => {
    const target = await inScopeRow(61)
    const original = await readContactColumn([target.id], "notes")
    const note = "committed by clicking away"

    await focusContactsCell(page, target.id, target.name, "notes")

    const requests: unknown[] = []
    await page.route(SINGLE_CONTACT_ROUTE, async (route) => {
      if (route.request().method() === "PATCH") requests.push(route.request().postDataJSON())
      await route.continue()
    })

    try {
      await openCellEditor(cellIn(rowById(page, target.id), "notes"))
      const textarea = page.getByRole("textbox", { name: "Edit Notes" })
      await expect(textarea).toBeFocused()
      // Emptied first, because the textarea seeds from whatever the cell already
      // holds and `pressSequentially` *appends*: on a row carrying a leftover
      // note the assertion would then read a concatenation.
      await textarea.press("ControlOrMeta+a")
      await textarea.press("Backspace")
      await textarea.pressSequentially(note)

      // An outside click: Radix dismisses the popover, and closing is now a
      // commit. `checkbox` still commits on interaction — that assertion survives
      // below, unchanged.
      await page.locator("h1").click()

      await expect(textarea, "the editor closed").toHaveCount(0)
      await expect
        .poll(() => requests.length, { message: "clicking away is one commit" })
        .toBe(1)
      expect(requests[0]).toMatchObject({ contactId: target.id, notes: note })
      await expect(cellIn(rowById(page, target.id), "notes")).toContainText(note)
      await expect
        .poll(async () => (await readContactColumn([target.id], "notes")).get(target.id))
        .toBe(note)
    } finally {
      await page.unroute(SINGLE_CONTACT_ROUTE)
      await restoreContactColumn(original, "notes")
    }
  })
})
