---
type: epic
title: "Grid keyboard completeness, typed editors, and a light/dark switch"
parent: initiative-folk-hkmc
covers: ["R47"]
sources:
  - _bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-grid-keyboard-editors-and-theme/SPEC.md
  - _bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-grid-keyboard-editors-and-theme/stories.yaml
companions:
  - _bmad-output/initiative-folk-hkmc/tickets/epic-grid-keyboard-and-theme/editor-catalog.md
  - _bmad-output/initiative-folk-hkmc/tickets/epic-grid-keyboard-and-theme/existing-state.md
  - _bmad-output/initiative-folk-hkmc/tickets/epic-grid-keyboard-and-theme/keyboard-model.md
  - _bmad-output/initiative-folk-hkmc/tickets/epic-grid-keyboard-and-theme/theme-contract.md
after: []
status: in-progress
risk: low
---

# Grid keyboard completeness, typed editors, and a light/dark switch

## Description

`_bmad-output/initiative-folk-hkmc/tickets/epic-manage-dashboard-grid/` built the `/manage` grid. Stories 1 and 2 landed the primitives and the contacts port; **story 2 is `done` as of `3c7bfc1`**. What exists today is a real virtualized grid with a text-only editor and a partial keyboard model.

The gap is specific and was verified by grep, not inferred. Absent from `components/grid/`:

- **Arrow keys, `Tab`, `Shift+Tab`, `Home`/`End`.** `use-grid-keyboard.ts` handles `j`, `k`, `e`, `Enter`, `Escape` and nothing else. No `ArrowDown` string appears in the module.
- **Type-to-edit, `Delete`/`Backspace` clear, `Space` toggle.** No printable-key branch, no clipboard code.
- **Clipboard.** No `clipboard` identifier anywhere in `components/grid/`.
- **Cell range selection.** No shift-key handling; `focusedColumnId` is a single string.
- **Add record / delete row.** No `addRow`/`deleteRow` in `components/`.
- **Typed editors.** Only `name`, `phone`, `notes` are `editable`, and all three are plain text accessors. There is no select, multi-select, date, currency, URL, email, user, or long-text editor. `GridColumnMeta` has no `editor` field. The screenshot the user supplied shows an inline select dropdown and a resize tooltip — the dropdown does not exist here.
- **Column virtualization.** Rows only.

Separately, the app has a dark theme that is **never activated**. `next-themes` is a dependency, `components/theme-provider.tsx` exists, `apps/*/app/globals.css:78` defines a complete `.dark` block, and `@custom-variant dark (&:is(.dark *))` is declared — but `Providers` (`components/providers.tsx:12`) does **not** mount `ThemeProvider`, neither `layout.tsx` sets `suppressHydrationWarning`, and no `setTheme` call exists anywhere. `grep -rn "setTheme" components/` returns nothing. The theme is defined and dead.

## Outcome

Grid keyboard completeness, typed editors, and a light/dark switch.

## Requirements

- R1 (CAP-1, parent R47): Spreadsheet key navigation. Success: Arrow keys move the focused cell across rows and columns; `Tab`/`Shift+Tab` commit and advance; `Home`/`End` jump to row ends; the focused cell scrolls into view.
- R2 (CAP-2, parent R47): Direct-manipulation keys. Success: Typing a printable character on a selected cell opens the editor seeded with that character; `Delete`/`Backspace` clears the value through the normal commit path; `Space` toggles a checkbox cell.
- R3 (CAP-3, parent R47): Clipboard. Success: `Cmd/Ctrl+C` copies the selection, `Cmd/Ctrl+V` pastes it, and a paste into an editable cell commits through the existing revertable write path.
- R4 (CAP-4, parent R47): Cell range selection. Success: `Shift+click` and `Shift+Arrow` extend a rectangular range from an anchor; `Escape` collapses it back to the anchor; the range is distinguishable from the single focused cell.
- R5 (CAP-5, parent R47): Typed editors. Success: Each editor type renders its own control inside the cell, commits a typed value, and validates before commit. Every editor is registered once in the primitive and consumed by column metadata.
- R6 (CAP-6, parent R47): Row lifecycle. Success: "Add record" appends a blank row and focuses its first editable cell; deleting a row asks for confirmation and reports the outcome per row the way the existing bulk action does.
- R7 (CAP-7, parent R47): Light/dark theme. Success: `ThemeProvider` is mounted per the shadcn recipe, a toggle switches the theme and persists across a reload, and the grid is legible in both.
- R8 (CAP-8, parent R47): Scope preservation. Success: Every capability added here remains table-agnostic: zero `Manage*`, `/api/manage` or contacts vocabulary under `components/grid/`.

## Constraints

- **Extend, do not fork.** `components/grid/` is a primitive consumed by four tables. `SPEC-manage-dashboard-grid.md:74` forbids a parallel implementation. Every addition lands in the existing modules; `components/grid/grid.tsx` grows a keyboard branch, not a second grid.
- **The commit path is reused, never bypassed.** `use-grid-keyboard.ts` already owns draft, optimistic display and visible revert. A typed editor supplies *input parsing and validation*; it does not get its own write path. A new editor that calls `fetch` directly is a defect.
- **One `onCellCommit` per write.** Typed editors must not add a second mutation channel.
- **Registry, not a switch statement.** Editors are looked up by an `editor` key on `GridColumnMeta` through a typed registry. A new editor is a new registry entry, not a new branch in the cell renderer.
- **`GridColumnMeta` stays presentation-only.** It describes how a cell looks and is edited. It never carries a value.
- **Keyboard must not steal text input.** The existing `isGuardedTarget` guard is the model: container keys are inert while a draft, input, textarea or `[contenteditable]` has focus. This applies to the new keys identically.
- **`event.preventDefault()` on `e` is load-bearing** and the reason is recorded at `use-grid-keyboard.ts:423`. Every new key that opens an editor needs the same call, or the key both opens the editor and types itself.
- **Theme work follows the shadcn recipe the user named:** `next-themes` `ThemeProvider` with `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange`, plus `suppressHydrationWarning` on `<html>`. `components/theme-provider.tsx` already exists and needs no rewrite.
- **Both apps must stay byte-identical where they already are.** `apps/folk` and `apps/gita-life` `layout.tsx` and `globals.css` mirror each other; edits land in both.
- **Grid colors stay semantic.** Zero occurrences of a raw hex or a `white`/`black` literal under `components/grid/` today and that must remain true — it is what makes CAP-7 a token question rather than a rewrite. `components/manage/` already has `text-white` and `hover:bg-black/5` on program-primary headers; those are in scope for the theme story, the grid is not.
- **Verification.** `pnpm typecheck:workspace`, `pnpm lint`, `pnpm guardrails`, `pnpm test:unit`, and `pnpm test:e2e`. Per `AGENTS.md`, `pnpm test` runs the unit layer only, CI runs `test:unit` but not e2e, and `pnpm build` is not a type gate. One runner at a time — the suite shares one seeded database.
- **`scripts/verify-monorepo-guardrails.mjs` must not be edited**; `scripts/verify-airtable-removal.mjs` asserts its contents.

## Done when

An operator on `/manage` selects a cell with the mouse, presses `→`, types `Ravi` and presses `Enter` — the value appears immediately and survives a reload. They select three rows' `Status` cells with `Shift+↓`, copy, and paste the value into one `Status` cell. They click a `Status` cell and pick `Follow up` from a popover anchored to that cell. They toggle the theme and the grid stays legible, hairline borders intact, no shadows, no stripes. Every one of those flows is a committed Playwright spec, and `grep -rn "dark:" components/grid/` is still zero.

## Boundaries

- No undo/redo, saved views, grouped rows, linked records, formula fields, or CSV export — all already out of scope upstream and untouched here.
- No multi-user or realtime collaboration.
- No change to the Supabase schema or RLS.
- **No column virtualization.** Noted as missing, deliberately excluded: it interacts with the sticky header, the frozen run and `columnOrder` in ways that need their own spec, and no table here has enough columns for it to matter.
- The `/manage` per-table routes, loader split and remaining table ports (stories 3–6 of the upstream spec) stay where they are.

## References

- parent — `_bmad-output/initiative-folk-hkmc/initiative-folk-hkmc.md`, Requirements
- source — `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-grid-keyboard-editors-and-theme/SPEC.md`
- source — `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-grid-keyboard-editors-and-theme/stories.yaml`
- companion — `_bmad-output/initiative-folk-hkmc/tickets/epic-grid-keyboard-and-theme/editor-catalog.md`
- companion — `_bmad-output/initiative-folk-hkmc/tickets/epic-grid-keyboard-and-theme/existing-state.md`
- companion — `_bmad-output/initiative-folk-hkmc/tickets/epic-grid-keyboard-and-theme/keyboard-model.md`
- companion — `_bmad-output/initiative-folk-hkmc/tickets/epic-grid-keyboard-and-theme/theme-contract.md`

## Notes

- Assumption: `next-themes@0.4.6` is already installed at the workspace root and resolves for both apps. **Verified** against `package.json:96`.
- Assumption: A complete `.dark` token block already exists in both `globals.css` files. **Verified** — `apps/folk/app/globals.css:78`, 31 tokens.
- Assumption: The editor set can be built on primitives already in `components/ui/`: `select`, `popover`, `command`, `calendar`, `checkbox`, `textarea`, `input`. **Verified** — all present.
- Assumption: Contact data can supply users for a person selector (`payload.staffNames`) and a location list (`payload.locations`). **Verified** — both already feed `accessorFn` columns in `manage-contacts-table.tsx`.
- Assumption: Browser clipboard permission for `Cmd+C` in Playwright requires a granted `clipboard-read`/`clipboard-write` context permission. Treated as an implementation detail of the spec, not a blocker.
- Parked: R8 (CAP-8): no v6 story names it.

## Carried from the v6 SPEC

> **Canonical contract.** This SPEC and the files in `companions:` are the complete contract for what to build and validate.

### Resolved questions

- **Dark vs light is not a conflict.** The user's prompt says light surface; the screenshot is dark; `design-constraints.md` forbids shadows and stripes. Resolution: neither wins. All three agree that density, hairline borders, no drop shadows and no alternating stripes hold in *both* themes, and CAP-7 makes light/dark a switch rather than a choice. `design-constraints.md`'s prohibitions are theme-independent and remain binding.
- **Editor set scope.** The user listed ten editor types. All ten ship; none are stubs. `editor-catalog.md` records which contact column exercises each one so the set is demonstrable against real data rather than a preview fixture.
- **Copy/paste format.** Tab-separated text, matching what a spreadsheet expects, so copy out of the grid pastes into one and vice versa. Range selection is what makes this meaningful; CAP-4 precedes CAP-3 in delivery for that reason.

### Decisions this spec rests on

- **Stories build in dependency order and each is independently shippable:** range selection → keyboard completion → typed editors → row lifecycle → theme. The theme story is last because it is the only one that can be verified visually against a fully populated grid; verifying it earlier would grade a half-built surface.
- **The theme toggle goes in the app shell, not the grid toolbar.** It is an app-level control, `components/theme-toggle.tsx`, consumed by the shared header. The grid consumes it by being legible, not by owning it.
