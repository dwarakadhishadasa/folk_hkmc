---
ticket: 7
status: done
type: feature
v6_key: "1-7-assign-contacts-selection-surface"
v6_status: "done"
title: 'Assign-contacts selection surface'
created: '2026-10-27'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/design-coverage.md'
  - '{project-root}/docs/architecture/testing.md'
---

**Traces:** R9, R17, R23

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `listAssignableContacts`, `listAssignableCallers` and
`previewAssignmentSplit` are reachable over HTTP, but no screen uses them. The
design's Assign contacts frame (324) is a desktop two-pane surface: a contact
grid with a selection that outlives the page, four calling facets, a `Showing
X–Y of N` pager, and an `Assign to` panel of weighted callers with a live split.
Two properties of that frame are load-bearing and easy to lose in a naive build:
the selection is a set of contact ids, not a page's ticks, and the facet options
come from the whole scoped set rather than the rows on screen. The design also
carries a conflict warning and an `Assign N contacts` button, neither of which
this story can make functional: the pre-check and the write are Story 1.8.

**Approach:** `/campaigns/[campaignId]/assign-contacts` is a server page behind
`requireCampaignAdmin`, `getCampaign` (404 → `notFound()`) and
`listAssignableCallers(staff)`, which passes the AD-3 caller set, the programme's
location names and the campaign id to one client selection surface. A
`matchMedia` gate mounts that surface only at `md` and wider; below it the page
renders an explicit "Open this on a desktop" state and issues no contact read.
The surface pages `GET /api/dialer/admin/campaigns/<id>/contacts`, keeps a
`Set<contactId>` across pages and filters, renders the payload's whole-set facets
as four `<select>`s, and posts `{ total, callers }` to
`/assignments/preview` after every selection or weight change so the per-caller
counts are the service's arithmetic. The primary action renders `Assign N
contacts`, is disabled at zero — and, because no write exists yet, disabled at
every other count too, with the handoff to Story 1.8 stated inline. The campaign
detail page links here only while the campaign is `DRAFT` or `ACTIVE`.

## Boundaries & Constraints

**Always:**
- The page is a server component; only `AssignContactsDesktopGate` and
  `AssignContactsSelect` are `"use client"`. The page applies
  `requireCampaignAdmin` before `getCampaign`, and `listAssignableCallers` is
  AD-3's set — the surface offers no caller it was not given.
- `getCampaign`'s 404 is the page's 404 (`notFound()`), a 401 redirects to
  `/login?redirect=…` and a 403 to `/auth/error?code=staff-authorization-failed`,
  exactly as the campaign detail page does.
- The desktop gate is JavaScript, not CSS: below `md` the contact surface is not
  mounted, so it never fetches contacts and never holds a selection behind a
  hidden element. The server snapshot is the narrowed state, so SSR never
  mounts the grid either.
- Selection is a `Set` of contact ids. A page change or a facet/search change
  keeps every tick, the header reads `X of N selected` where `N` is the
  whole-set total from the first unfiltered read, and a visible `+ K hidden
  selected` names the part of the selection the current page cannot show.
- The select-all checkbox adds or removes **only the current page's ids**, and
  renders indeterminate when some of the page is ticked.
- The four facet `<select>`s take their data options from the response's
  `facets` object, in its order, on every page and under every filter. The only
  extra option is the `Any <facet>` clear control.
- A contact with no `dialer_contact_profiles` row renders an em dash in each of
  the four facet cells, never `null`. A contact with no location renders `—`.
- The split preview is always the route's answer. Each caller's count and the
  total come from `POST …/assignments/preview`, debounced ~250 ms; a preview
  whose key does not match the current selection and weights renders `—`, so a
  stale split is never shown against a newer selection.
- Weights are UI state only: a positive integer per caller, `1` on add, held as
  text, never stored and never sent anywhere but the preview request.
- The primary action is disabled; the inline note says the conflict check and
  the assignment write arrive with the assignment step. No fake success, no
  optimistic row, no request.
- Errors from either route render the server's named `code` and `error`, never
  a generic failure, and the contact list offers `Try again`.
- Shared primitives and programme tokens only; double quotes, the `@/*` alias,
  `cn`.

**Never:**
- No write endpoint, no `POST` to an assignments collection, no `assignments`
  table read. Story 1.8 owns the pre-check, the skip/move choice and the write.
- No client-side re-derivation of the split (no `floor(N × weight ÷ total)`) and
  no weights column, weights table or local storage.
- No second paging, facet or scope implementation: `page`, `pageSize`, `search`
  and the four facet values are forwarded as the route's query parameters, and
  the response is rendered as it arrives.
- No contact grid below `md`, no squeezed table, no `display:none` grid.
- No `Import roster`, `Invite caller`, promote or add-person control; the caller
  picker is AD-3's set (UX-DR32, AD-13).
- Do not render the design's conflict warning: the pre-check that would make it
  true is Story 1.8's.
- Do not edit `lib/**`, `apps/folk/app/api/**`, `components/header.tsx`, the
  proxies, `public/sw.js`, `e2e/fixtures/**`, `e2e/auth/**`,
  `playwright.config.ts` or `package.json`.
- Do not weaken, delete or renumber an existing campaign assertion.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Admin opens the screen | DRAFT campaign, seeded programme | `Assign contacts` title, the contact grid, `Showing 1–25 of N`, the four facets, the caller panel | — |
| Paging | `Next` on page 1 | `Showing 26–50 of N`, page 2's rows, `Previous` enabled; `Previous` returns | — |
| Selection across pages | One row on page 1, one on page 2 | `2 of N selected` and `+ 1 hidden selected`; both ticks survive a return to page 1 | — |
| Select-all on page | Header checkbox | Adds/removes exactly the 25 current page ids; other pages' ticks untouched; indeterminate when partial | — |
| Facet options | A value that only an off-page contact holds | The option exists on page 1, and the select's options equal the payload's `facets` array | — |
| Facet filter | `centre = <value>` | Page resets to 1, selection kept, `Showing 1–1 of 1` when one contact holds it | — |
| Search | A seeded full name, submitted by Enter or `Search` | Page resets to 1, total and rows narrowed to the match | — |
| Contact without a profile | No `dialer_contact_profiles` row | Four em dashes in Centre / Level / Gender / Language | — |
| Contact without a location | `location_ids` empty | Location reads `—` | — |
| Location id with no name | An id absent from the programme lexicon | `Unknown location`, never a silent blank | — |
| Caller picker | Admin, seeded staff | Only AD-3's assignable set; each added row has a weight input defaulting to 1 | — |
| Weighted preview | 6 selected, weights 2 and 1 | Route answers `4` and `2`; the panel reads `Preview: 6 contacts across 2 callers` | — |
| Invalid weight | `0`, `1.5`, empty | No preview request; inline "whole numbers of 1 or more" | — |
| Zero selection | No ticks | `Assign 0 contacts` disabled, `Preview: —`, no dialer write issued | — |
| Narrow viewport | 390 px wide | `Open this on a desktop`, no table, no caller panel, no contact request | — |
| Terminal campaign | `COMPLETED` / `CANCELLED` detail page | No `Assign contacts` link | — |
| Volunteer | No caller profile needed | Refused at the page before the read | `403` → `/auth/error?code=staff-authorization-failed` |
| No session | No cookie | Redirected to sign in, naming the page | `401` → `/login?redirect=…` |
| Missing / other-program campaign | Absent or foreign id | Next's not-found page | `404` → `notFound()` |
| Contact route refuses | `400` / `500` | The server's `code — error` in a `role="alert"` and a `Try again` button | Named message, never generic |
| Preview route refuses | `400` / `500` | The server's `code — error` in the panel; counts read `—` | Named message |

## Human Decisions

1. **The surface is client state; the page is the gate.** Paging, filtering,
   selection, weights and the preview all change without a navigation, so they
   belong to one client component. The page stays a server component because
   AD-2's gate, the campaign 404 and AD-3's caller set must be resolved on the
   server before any markup is sent.

2. **The desktop contract is a JS gate, not a breakpoint class.** UX-DR9/UX-DR10
   say the phone admin surface does not reproduce this grid. A `hidden md:block`
   wrapper would still mount the surface — and its contact reads and selection —
   on a phone. `AssignContactsDesktopGate` reads `matchMedia("(min-width: 768px)")`
   through `useSyncExternalStore`, whose server snapshot is the narrow state, so
   a phone never constructs the component at all.

3. **The selected count's denominator is the whole scoped set.** The page object
   carries the filtered `total` and the whole-set `facets`, but no scope total.
   The surface keeps the `total` of the first unfiltered read for the session.
   A filtered denominator would print `5 of 12 selected` while twenty contacts
   are ticked, which is the exact misreading the hidden count exists to prevent.

4. **`+ K hidden selected` is page-relative, not filter-relative.** The story's
   contract is "the current page cannot show it", so `K = selected − selected on
   this page`. A tick filtered out by a facet counts as hidden, which is honest:
   the admin cannot see or untick it from here either.

5. **The preview's `callerId` is the staff user id.** AD-13's auto-promote means
   an eligible caller usually has no `dialer_callers` row until their first
   assignment writes one, so `callerId` in the AD-3 set is absent. The staff
   `userId` is the only identity every offered caller has, and Story 1.8's write
   resolves it to (or creates) the caller profile. `previewAssignmentSplit` is
   arithmetic over opaque ids, so the preview is exact either way.

6. **Every preview is keyed to the selection it was computed for.** The response
   arrives after a debounce, so a slow answer for weights `1:1` could land after
   the admin has typed `2`. The stored preview carries
   `selection|fingerprint|weights` and is only rendered when that key matches
   the current state; otherwise the count cells read `—`. This is a display
   guard, not a second computation.

7. **The primary action is disabled at every count in this layer.** The story
   keeps the write for Story 1.8. A button that posts nothing and reports
   success, or one that looks live and does nothing, both lie; the button
   carries the real `N`, the real disabled state, and an inline sentence naming
   what arrives next. Story 1.8 replaces this state rather than extending it.

8. **The Location column is resolved by the server page.** The service's page
   object carries `locationIds` only — no names — and this layer may not add a
   join to `lib/dialer/assignments.ts`. The page passes the programme's location
   lexicon from the existing `listLocations()` read, and the client maps ids to
   names. An id with no name reads `Unknown location` rather than pretending the
   contact has no location.

9. **A terminal campaign has no `Assign contacts` link.** AD-12 makes
   `COMPLETED` and `CANCELLED` terminal. The link is absent rather than disabled:
   a control that can never succeed is not an affordance. Direct navigation to
   the URL still renders the surface, because no story decision says it should
   refuse and this layer does not invent one (see "What this layer does not
   prove").

10. **The design's Filter / Sort toolbar, `5 hidden fields` pill and `Reset to
    equal` are not built.** The story's surface is the four facet selects, the
    pager, the selection and the caller panel. A Sort control has no server
    parameter, the field-visibility pill belongs to the manage grid's view
    state, and `Reset to equal` would be the only weight shortcut nobody asked
    for. Each would advertise behaviour with no service behind it.

11. **The facet e2e fixture owns a `dialer_contact_profiles` row.** The seed
    writes no profiles, so a whole-set facet cannot be proved from seeded data:
    an empty facet array would make the assertion vacuous. The spec inserts one
    row for a page-2 contact, reads the expectation from the route's own
    `facets`, and deletes the row in a `finally` through the loopback-guarded
    SQL endpoint (`service_role` holds no DELETE on the dialer tables).

12. **The four facet selects and the search are the only filters.** The route
    accepts `centre`, `level`, `gender`, `language` and `search`; the UI sends
    exactly those. A filter the route does not read would be a control that
    appears to narrow the set and does not.

</frozen-after-approval>

## Code Map

- `apps/folk/app/campaigns/[campaignId]/assign-contacts/page.tsx` — `requireCampaignAdmin`, `getCampaign` (404), `listAssignableCallers`, the location lexicon, the 401/403 redirects and the surface mount.
- `apps/folk/app/campaigns/[campaignId]/page.tsx` — the `Assign contacts` link, present only for `DRAFT` and `ACTIVE`.
- `components/campaign/assign-contacts-desktop-gate.tsx` — the `matchMedia` gate and the "Open this on a desktop" state.
- `components/campaign/assign-contacts-select.tsx` — the only selection client: paging, search, facets, the `Set` selection and hidden count, the caller picker and weights, the debounced preview, the disabled primary action and the named errors.
- `components/campaign/assign-contacts-types.ts` — the client contract mirrored from the `server-only` service (page object, facet keys and labels, caller and split shapes, location option).
- `e2e/specs/campaign-assign-select.spec.ts` — nine tests: paging, cross-page selection, whole-set facets (with the disposable profile), search, weighted preview, zero selection, the detail entry point, the narrow viewport and the Volunteer refusal.
- `lib/dialer/assignments.ts` — `listAssignableContacts`, `listAssignableCallers`, `previewAssignmentSplit` (read-only here).
- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/{contacts,assignments/preview}/route.ts`, `apps/folk/app/api/dialer/admin/assignable-callers/route.ts` — the three routes this surface calls (read-only here).
- `lib/supabase/data.ts` — `listLocations`, the programme's location names (read-only here).
- `e2e/fixtures/dialer-campaign.ts` — `createDisposableCampaign` / `deleteDisposableCampaign` (read-only here).
- `components/ui/{table,button,checkbox,input}.tsx` — the primitives reused (read-only here).

## Tasks & Acceptance

**Execution:**
- [x] `apps/folk/app/campaigns/[campaignId]/assign-contacts/page.tsx` — the gate, the campaign 404, AD-3's caller set and the location names.
- [x] `apps/folk/app/campaigns/[campaignId]/page.tsx` — the `Assign contacts` link for `DRAFT`/`ACTIVE` only.
- [x] `components/campaign/assign-contacts-desktop-gate.tsx` — the desktop-only state and the surface mount.
- [x] `components/campaign/assign-contacts-select.tsx` — the grid, pager, facets, selection, picker, weights, preview and the stubbed primary action.
- [x] `components/campaign/assign-contacts-types.ts` — the client contract and facet labels.
- [x] `e2e/specs/campaign-assign-select.spec.ts` — nine tests with a disposable campaign and a disposable profile.
- [x] `_bmad-output/initiative-folk-hkmc/tickets/epic-campaign-setup/tickets/story-assign-contacts-selection-surface-plan.md` — this record.

**Acceptance Criteria:**
- Given an Admin at a desktop viewport, then `/campaigns/<id>/assign-contacts` renders the scoped contact grid, `Showing 1–25 of N`, the four facet selects and the caller panel.
- Given page 1, then `Next` shows `Showing 26–50 of N` with page 2's rows, and `Previous` returns.
- Given a tick on page 1 and a tick on page 2, then the count reads `2 of N selected`, `+ 1 hidden selected`, and both ticks survive returning to page 1.
- Given a profile value held only by an off-page contact, then that value is an option on page 1 and the select's options equal the payload's `facets` array.
- Given a contact with no profile, then its four facet cells read em dashes.
- Given a seeded name in the search box, then the rows and the total narrow to it and a non-matching page-1 row disappears.
- Given six selected contacts and two callers weighted 2 and 1, then the panel shows `4`, `2` and `Preview: 6 contacts across 2 callers`.
- Given zero selected contacts, then `Assign 0 contacts` is disabled, nothing is previewed and no dialer write is issued.
- Given a 390 px viewport, then the page renders `Open this on a desktop`, no table, no caller panel, and issues no contact request.
- Given a `COMPLETED` campaign, then its detail page has no `Assign contacts` link.
- Given a Volunteer, then the page is refused before the read.
- Given `pnpm test:e2e campaign-`, then 42 tests run (4 role setups + 38 spec tests) and all pass.

## Implementation Notes

### The interaction contract

| Control | What it does | What it keeps |
|---|---|---|
| `Search contacts` + `Search` | Sets `search`, resets to page 1, re-reads the route | Selection |
| Four facet selects | Sets one exact facet value, resets to page 1, re-reads | Selection; the option list stays whole-set |
| Select-all (header checkbox) | Adds or removes exactly the current page's ids; indeterminate when partial | Every other page's ticks |
| Row checkbox | Adds or removes one contact id | — |
| `Previous` / `Next` | Moves one page within `1…totalPages`; disabled at the bounds | Selection and the hidden count |
| `Add caller` | Appends one AD-3 caller at weight 1 | Selection |
| Weight input | Sets that caller's weight; invalid values suppress the preview | Selection and other weights |
| `X` on a caller row | Removes that caller and its count | Selection |
| `Assign N contacts` | Disabled: `N = 0` is the story's floor, `N > 0` awaits Story 1.8 | — |

### Selection carries ids, not page positions

`selectedIds` is a `Set<string>` of `contactId`s, and every mutation produces a
new `Set` so React re-renders. A row is ticked when its id is in the set, so the
same contact stays ticked after a page change, a facet change or a search. The
select-all checkbox compares `pageIds` to `selectedIds`: it never enumerates
anything but the current page.

The header count is `selectedIds.size of <scopeTotal> selected`. `scopeTotal`
is captured from the first read that carries no search and no facet — the only
reads where the route's `total` *is* the scoped set — and kept for the session.
The hidden indicator is `selectedIds.size − (page ids in the set)` and appears
only above zero, so a wholly visible selection never claims hidden ticks. After
the story's two-page scenario it reads `+ 1 hidden selected` on either page.

### Whole-set facets and the disposable profile

The response's `facets` is built by the service from every contact in scope
before search and facet filters, so the four selects are stable across pages and
under their own filters. The select's data options are `facets[key]` in its
order; the `Any <facet>` entry is the clear control, not a data option.

The seed has no `dialer_contact_profiles` rows, so the spec inserts one for a
page-2 contact with a unique `centre`, then asserts that page 1's select offers
it while page 1's rows do not hold it. The expectation is the route's own
`facets` payload, never a hard-coded list. The row is removed in a `finally`
through `POST /pg/query` after the target is asserted loopback; an existing
profile is never overwritten — the spec picks a contact with none and throws a
named error if a future seed leaves no such page-2 row.

### The preview comes from the route

After a selection or weight change the surface waits 250 ms and posts
`{ total: selectedCount, callers: [{ callerId, weight }] }` to
`/api/dialer/admin/campaigns/<id>/assignments/preview`. Each caller's `Contacts`
cell is the matching `split` entry's `count`; the summary is the sum of the
returned counts. Nothing on the client divides by a weight total.

The stored preview is keyed by `selectedCount|sorted ids|weights`, and a key
mismatch renders `—`. That is what keeps a slow `1:1` answer from being shown
against a `2:1` panel that has not answered yet. A zero selection, no callers,
or an invalid weight sends nothing and clears the preview. The e2e's `4`/`2`
for six contacts at `2:1` are the route's own numbers.

### The primary-action stub and its 1.8 handoff

The button renders the real count (`Assign 0 contacts` … `Assign 12 contacts`)
and is always disabled in this layer. The sentence beneath it —
"The conflict check and the assignment write arrive with the assignment step.
Nothing is assigned from this screen yet." — is the whole of the "not built"
claim, and the title repeats it for a hover. Story 1.8 replaces the `disabled`
attribute with the pre-check, the skip/move choice and the write; it also owns
the design's conflict warning, which this layer deliberately does not draw.

The zero-selection e2e row asserts the disabled button, an empty preview line
and **no** non-GET request to `/api/dialer/**`, so "no request is issued" is a
network fact rather than an inference from the attribute.

### Desktop-only

`AssignContactsDesktopGate` uses `useSyncExternalStore` over
`matchMedia("(min-width: 768px)")`; `getServerSnapshot` returns `false`, so the
server-rendered HTML is the desktop notice and a wide client replaces it after
hydration. Below `md` the gate returns the notice and never constructs the
selection surface, which is why the narrow spec can assert an empty set of
`/contacts` requests. The notice is a `<h2>` inside a bordered card with the
copy "Open this on a desktop" and one sentence naming what the phone layout
does not carry.

### Layout and tokens

The surface is a two-column grid from `lg`: the contact card on the left and a
360 px `Assign to` panel on the right, matching frame 324's 944/408 split at a
narrower wrapper. Below `lg` the panel stacks under the grid. The selection
line sits on the `color-mix(--muted 35%, --card)` tint the survey builder uses,
the table is the shared `Table` primitive with the campaign list's header
treatment, and the pagination and picker use the same `Button` sizes as the
lifecycle and survey controls. No new colour token was introduced; the disabled
primary action is the stock disabled style.

A 1440×1000 pass over a throwaway campaign with two cross-page ticks and two
callers at `3:1` measured `document.scrollWidth === clientWidth === 1440` (no
horizontal overflow), the preview reading `2 contacts across 2 callers`, and the
390×844 pass rendering the notice with zero tables.

### The e2e fixture and cleanup

Campaigns come from `createDisposableCampaign` / `deleteDisposableCampaign`,
which create through the admin route and delete through the loopback-guarded
SQL endpoint. Every test deletes its campaign in a `finally`; the facet test
also deletes its profile row there, before the campaign. Expected totals, page
ranges, facet arrays, caller names and matching searches are all read from the
routes the surface calls, so a seed change moves the expectations with it.

## Spec Change Log

- No frozen intent changed. This layer is the UI half of Story 1.7; the service
  and route halves are `1-7-assign-select-server.md` and
  `1-7-assign-select-api.md`.

## Review Triage Log

## Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e campaign-` (the packet's VERIFICATION
  command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — `Monorepo guardrails passed.` and
    `[verify-dialer-route-coverage] All 12 route(s) covered by denial sweep.`,
    with the four pre-existing type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen
    pre-existing and in files this layer did not touch.
- `pnpm test:e2e:list campaign-` — `Total: 42 tests in 9 files`; the filter
  selects the five campaign specs plus the four role setups.
- `pnpm test:e2e:list campaign-assign-select` — `Total: 13 tests in 5 files`
  (4 role setups + 9 spec tests), so the story's filter selects real tests.
- `pnpm test:e2e campaign-` — **PASS**, exit 0, `42 passed (1.7m)`: the four
  role setups plus thirty-eight spec tests, with no `✘` mark anywhere. Run four
  times in this session (twice alone, twice chained with `test:static`), 42
  passed each time with no database reset between runs; the final chained run
  was on the tree this record describes.
- `git rev-parse --short HEAD` at verification time: `3a9a9ba`;
  `@playwright/test` `^1.62.0`; `baseURL` `http://127.0.0.1:3000`; workers `1`.

**Spec tests added (`campaign-assign-select.spec.ts`):**
- `the assign-contacts surface — an Admin › pages the scoped contact set and reports the range it is showing`
- `the assign-contacts surface — an Admin › keeps a selection that spans pages and names the hidden count`
- `the assign-contacts surface — an Admin › builds every facet's options from the whole set, not the current page`
- `the assign-contacts surface — an Admin › narrows the set when a seeded name is searched for`
- `the assign-contacts surface — an Admin › previews the weighted split the assignment route computes`
- `the assign-contacts surface — an Admin › disables the primary action and issues no request at zero selection`
- `the campaign detail — an Admin › offers Assign contacts only while the campaign can take assignments`
- `the assign-contacts surface — a narrow viewport › asks for a desktop and never mounts the contact grid`
- `the assign-contacts page — a Volunteer › is refused before the campaign is read`

**Spec tests kept, unchanged:** the nine in `campaign-campaigns.spec.ts`, the six
in `campaign-surfaces.spec.ts`, the five in `campaign-callers.spec.ts` and the
nine in `campaign-survey.spec.ts` all pass inside the same run. No existing
selector was renamed, scoped differently or loosened; the new page's labels
(`Assign contacts`, `Previous`, `Next`, `Search`) do not collide with any of
them because no existing spec visits this page.

**Post-run state:** `public.dialer_campaigns`, `public.dialer_contact_profiles`
and `public.dialer_callers` hold zero rows after the gated run.

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0
  without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `campaign-`, and
  the full suite belongs to the join layer.
- `pnpm test:e2e:determinism` was not run. The repository defers it to Epic 4,
  Story 4.2; every row this spec writes is deleted in a `finally`, and the three
  tables were confirmed back at zero rows after the gated run.
- `pnpm test:airtable-removal` was not run. It is a known pre-existing failure on
  this branch and is unrelated to these files.

## What this layer does not prove

- **A terminal campaign's direct URL is unrefused.** The detail page hides the
  link for `COMPLETED`/`CANCELLED`, and the e2e asserts that. Navigating to
  `/campaigns/<terminal id>/assign-contacts` still renders the surface, because
  no story decision says the page must refuse and this layer does not invent
  one. If it should refuse, that is a new decision for the page's gate.
- **The contact route's named refusals are unasserted in the browser.** The
  surface only ever sends `page ≥ 1`, `pageSize = 25` and trimmed strings, so
  `invalid_page` / `invalid_page_size` are unreachable from it; the route sweep
  owns those codes. The UI renders `code — error` from whatever the route
  answers, and that rendering is code-only.
- **The preview route's refusals are unasserted.** The surface validates weights
  locally (positive integers, unique callers) and never sends a bad body, so
  `invalid_weight` / `invalid_caller_list` / `invalid_total` need a bypassed
  client. The route sweep covers the happy path.
- **An inactive caller's absence from the picker is not browser-proven.** The
  page passes `listAssignableCallers`' set and the surface offers every entry it
  receives; the exclusion is `campaignScope`'s rule and the seed has no
  deactivated caller. Proving it would mean deactivating a seeded caller, which
  this layer may not do.
- **The Assistant's picker scope is unasserted.** Only the Admin's picker is
  driven in a browser; the Assistant takes the same server prop through
  `campaignScope`, which the route sweep exercises without asserting membership.
- **Facet combinations are unasserted.** One facet value is filtered in the
  browser; the route's intersection of two or more filters is the service's, not
  this layer's, and no browser row proves the combination.
- **The hidden count under a filter is unasserted.** The cross-page scenario
  proves it with paging. A tick that a facet filter hides takes the same
  arithmetic (`selected − selected on page`), but no test filters after ticking.
- **The search's own debounce/clear path is unasserted.** The row submits on
  Enter and on `Search`; clearing the box and submitting re-reads the full set,
  but no test does that round trip.
- **The exact desktop breakpoint boundary is unasserted.** The narrow test runs
  at 390 px and the rest at the desktop default; 767 px and 768 px are not
  exercised.
- **Dark mode was not checked.** The visual pass was light-mode only; the
  surface reuses the campaign tokens (`--program-text`, `--muted`,
  `--border`, `--card`, `--destructive`), which the theme spec covers on other
  surfaces.
- **The 401 redirect on this page is unasserted.** It follows the other campaign
  pages' pattern, but no spec in this filter covers a signed-out visit.
- **Weights are never persisted by construction, not by assertion.** The surface
  holds them in React state and sends them only to the preview route; there is
  no storage write to assert against, and Story 1.8's write must not add one.
- **`assign-contacts-types.ts` mirrors the service contract by hand.** A field
  added to `AssignableContactPage` in `lib/dialer/assignments.ts` will not reach
  the client types until this file is updated; the route's verbatim response and
  the browser reads are the only cross-check today.

## Original story (v6)

As an Admin, Preacher or Assistant,
I want to choose contacts in my scope with facets and paging, see how many are selected including hidden pages, and add callers with weights and a live count,
So that I assign exactly the people I mean, not the current page.

**Requirements:** FR10, FR18, FR24 · AD-3, AD-11, AD-16 · UX-DR9, UX-DR10 · NFR5

**Design:** [`figcraft://node/324`](figcraft://node/324) (contact grid,
`125 of 272 selected`, `12 hidden on other pages`, `Assign to`, weighted
callers, conflict warning, `Assign 120 contacts`).
**Design contract:** desktop only; the phone admin surface does not reproduce
this grid (UX-DR9, UX-DR10).

**Acceptance Criteria:**

**Given** the assign-contacts screen at a desktop viewport
**Then** it renders the scoped contact grid, the caller picker and the weight inputs
**And** a narrow viewport gets an explicit "open this on a desktop" state, never a broken mini-grid.

**Given** the contact list
**Then** it pages server-side and shows `Showing X–Y of N`.

**Given** a selection that spans pages
**Then** the selection count persists and a visible `+ N hidden selected` indicator names the off-page count.

**Given** the facets (`centre`, `level`, `gender`, `language`)
**Then** their options derive from the whole scoped set, not the current page
**And** a missing profile value produces an empty option list, not a crash.

**Given** the caller picker
**Then** it contains only the assigner's assignable set (Admin: program; Preacher: assignees + self; Assistant: preacher's assignees + self) and excludes inactive callers.

**Given** one or more callers and weights
**Then** the preview shows the per-caller counts, summing to N
**And** no weight is persisted anywhere.

**Given** zero selected contacts
**Then** the primary action is disabled and issues no request.

**Test scope:** `pnpm test:static`; `pnpm test:e2e campaign-assign-select`. Do
**not** re-test the grid primitives (`grid-*`); this screen composes campaign
components and does not change `components/grid/**`.

---

Desktop-only contact selection with server paging, hidden-selected count, whole-set facets from dialer_contact_profiles, the scoped caller picker, weight inputs and a live distribution preview. No write yet.

**Dispatch notes (v6):**

DESIGN LINKS (1 frame in campaign.figcraft): figcraft://node/324
Read SPEC.md CAP-2/CAP-5, ARCHITECTURE-SPINE.md AD-3, AD-11, AD-16, data-model.md dialer_assignments, ux-flows.md §6, §7 and §14, and epics.md Story 1.7.
DESIGN: frame 324 is the whole surface — the contact grid, "125 of 272 selected", "12 hidden on other pages", "Assign to", weighted callers, the conflict warning and "Assign 120 contacts". Implement the layout, but keep the write for Story 1.8: the primary action here previews and is disabled at zero selection.
DESKTOP ONLY. A narrow viewport gets an explicit "open this on a desktop" state. Do not invent a phone admin grid.
FACETS COME FROM THE WHOLE SET. centre/level/gender/language live in dialer_contact_profiles; a contact without a profile row is fully callable. Missing values give an empty option list, never a crash and never a facet derived from the current page (the source app's defect).
PAGING IS CORRECTNESS. Exactly 1,000-row PostgREST cap, ~1,030 folk contacts. Use the shared pager from lib/supabase/manage.ts; do not write a bare .range() loop. The hidden-selected indicator is load-bearing: without it an admin assigns the wrong people.
The caller picker is the AD-3 assignable set, excluding inactive. Weights are UI state only; never store them and never add a weights table.
Verify: pnpm test:static; pnpm test:e2e campaign-assign-select. Do NOT re-test components/grid/** — this story does not change it.

## Prior builds

### 1-7-assign-select-api.md

```yaml
title: 'Assign-contacts selection API routes'
type: 'feature'
created: '2026-10-27'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/design-coverage.md'
  - '{project-root}/docs/architecture/testing.md'
```

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

##### Intent

**Problem:** `lib/dialer/assignments.ts` can page the AD-3-scoped contact set, join the four calling facets and build whole-set facet options, but no route reaches it. Without an HTTP surface the assign-contacts screen would have to import a `server-only` module into the client graph, or re-derive scope, paging and validation in a second implementation — the exact drift AD-3 and AD-16 exist to prevent. The AD-8 sweep also has no row for the selection read, so a route the UI will call could ship without a boundary test.

**Approach:** One route file, `GET /api/dialer/admin/campaigns/[campaignId]/contacts`, a thin delegate over `listAssignableContacts`. It resolves `getStaffContext()` first, forwards `page`, `pageSize`, `search`, `centre`, `level`, `gender` and `language` from the query string, and returns the service's page object unchanged — `200 { rows, page, pageSize, total, totalPages, facets }`. The handler is `force-dynamic`, takes `params` as a Promise, and funnels every throw through `dialerErrorResponse`. The sweep gains one `kind: "admin"` row whose owner case runs against a real disposable campaign, plus five payload-contract tests for the envelope and the four named page refusals. There is no `POST` here; the write is Story 1.8.

##### Boundaries & Constraints

**Always:**
- The handler declares `export const dynamic = "force-dynamic"`, calls `await getStaffContext()` first, and returns `dialerErrorResponse(error)` from its catch.
- The gates are the service's own: `listAssignableContacts` opens with `requireCampaignAdmin` (AD-2), resolves the campaign with `getCampaign` (so a malformed, missing or other-program id is `404 campaign_not_found`), reads the contact predicate from `campaignScope` (AD-3), then validates `page` and `pageSize`.
- The route adds no role logic, no scope filter, no facet logic and no paging arithmetic. It forwards the query string and returns the service's `AssignableContactPage` as the response body — no key is renamed, dropped or added.
- `page` and `pageSize` are optional: an absent parameter is `undefined`, so the service's defaults (1 and 25) apply. A present but non-numeric value reaches `Number.isInteger` as `NaN` and becomes the service's named `400 invalid_page` / `invalid_page_size`, never a silent page 1.
- `search`, `centre`, `level`, `gender` and `language` are forwarded as raw strings; the service trims them.
- Next 16's dynamic `params` is a Promise: `const { campaignId } = await context.params`.
- Every route file has a sweep row whose `route:` is exactly the guardrail's directory-derived path, brackets included. Every existing sweep row stays.
- The route's owner row runs against a campaign the fixture creates in `beforeAll` and removes in `afterAll` through `deleteDisposableCampaign`'s local `/pg/query` SQL.

**Never:**
- No `POST` on this route. The weighted, conflict-aware write is Story 1.8.
- No route under `/api/dialer/caller/**` in this story.
- No second paging, facet or scope implementation in the route, and no re-shaping of the service's page object.
- The sweep never creates a contact, a profile, a caller or an assignment: the owner row is a pure read, so the seeded database is unchanged except for the fixture campaign's own row, created and removed in the same run.
- Do not edit `lib/**`, `components/**`, `apps/folk/app/campaigns/**`, `public/sw.js`, the proxies, the migrations or the page/UI layer.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| List as an Admin | Admin session, real campaign, no query | `200` with the service's page object: `rows`, `page = 1`, `pageSize = 25`, real `total` / `totalPages`, four facet arrays | — |
| List as a Preacher / Assistant | Either session, real campaign | `200`, rows scoped by `campaignScope` | — |
| List as a Volunteer | Volunteer session | No read issued | `403 forbidden`, JSON body |
| List with no session | No cookie | No staff context resolved | `401 unauthenticated` |
| List a malformed campaign id | `"abc"` | No contact read | `404 campaign_not_found` |
| List a missing or other-program campaign | Valid UUID with no row in `staff.programId` | No contact read | `404 campaign_not_found` |
| Page past the end | `page = 99` | `200`, `rows: []`, real `total`, `page = 99` | — |
| Page not a whole number | `page = abc`, `page = 0`, `page = 1.5` | No page slice | `400 invalid_page` |
| Page size above the cap | `pageSize = 101` | No page slice | `400 invalid_page_size` |
| Page size not a whole number | `pageSize = abc`, `0`, `2.5` | No page slice | `400 invalid_page_size` |
| Search | `search = anand` | Case-insensitive substring over name and phone | — |
| One or more facet filters | `centre`, `level`, `gender`, `language` | Exact trimmed matches, intersected | — |
| Facets | Any page | Whole-set options, identical across pages | — |
| Contact without a profile | No `dialer_contact_profiles` row | Row returned with an all-null profile | — |
| Contact read fails | PostgREST error | No partial page | `500 contact_list_read_failed` / `contact_profile_read_failed` |
| Contact read truncates | Full final page at the page budget | No short list | `500 contact_list_truncated` |

##### Human Decisions

1. **One route file, one method.** The selection read is a single `GET`; the write, the pre-check and the skip/move decision are Story 1.8's, so exporting a stub `POST` here would advertise a write that does not exist. Next answers `405` for it, and the sweep registers only the row that exists.
2. **The route returns the service's page object verbatim.** `Response.json(page)` means the envelope is `AssignableContactPage`'s own contract. A route that nested it under `{ contacts }` or renamed `rows` would create a second shape for the UI layer to reconcile, and would put the route in the business of shaping data it does not own.
3. **Page validation stays in the service.** The route converts the two numeric parameters because `AssignableContactQuery` is numeric, but it does not validate them: a non-numeric value becomes `NaN` and `Number.isInteger` refuses it with the named 400. The four payload tests exist so the difference between "passed through" and "silently defaulted" is asserted, not assumed.
4. **The owner sweep row uses a real campaign.** `listAssignableContacts` resolves the campaign before it reads a contact, so an absent id is a `404` and the owner row would prove only that the gate admits the Admin. The fixture already owns the create/delete path for this file's survey rows, so the assign row reuses `createDisposableCampaign` / `deleteDisposableCampaign` and adds a second fixture row rather than a second cleanup mechanism.
5. **A second `beforeAll`/`afterAll` pair, not a widened survey pair.** Each fixture campaign is created and removed by the group that uses it, so a failure in one group cannot leave the other without a campaign, and the pair is readable as a unit.
6. **The envelope test is shape-only, never value-bound.** `total`, `totalPages` and the facet contents depend on the seeded contact population, which other specs mutate; asserting exact numbers here would make the sweep flaky and would bind one route's gate to another feature's fixtures. The UI layer's `campaign-assign-select` spec owns the values.
7. **No caller-picker route and no preview route in this layer.** The packet's scope names the contacts read only. `listAssignableCallers` and `previewAssignmentSplit` remain route-less; see "What this layer does not prove".

</frozen-after-approval>

##### Code Map

- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/contacts/route.ts` — `GET` through `listAssignableContacts`.
- `apps/folk/app/api/dialer/_lib/request-body.ts` — read-only here; this route has no body.
- `lib/dialer/assignments.ts` — `listAssignableContacts`, `AssignableContactQuery`, `AssignableContactPage` and every named error (read-only here).
- `lib/dialer/scope.ts` — `dialerErrorResponse`, `requireCampaignAdmin`, `campaignScope` (read-only here).
- `lib/dialer/campaigns.ts` — `getCampaign`, the campaign 404 gate (read-only here).
- `lib/authz.ts` — `getStaffContext`, `AuthzError`, `authzErrorResponse` (read-only here).
- `e2e/specs/dialer-route-sweep.spec.ts` — one admin row, a second fixture campaign pair, five payload-contract tests.
- `scripts/verify-dialer-route-coverage.mjs` — read-only here; it needed no change (`All 10 route(s) covered`).
- `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-7-assign-select-api.md` — this record.

##### Tasks & Acceptance

**Execution:**
- [x] `.../admin/campaigns/[campaignId]/contacts/route.ts` — `GET` assignable contacts, query forwarded, page object returned verbatim.
- [x] `e2e/specs/dialer-route-sweep.spec.ts` — one `kind: "admin"` row against a disposable campaign, the second fixture pair, five payload contracts.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-7-assign-select-api.md` — this record.

**Acceptance Criteria:**
- Given an Admin and a real campaign, when they `GET` the contacts route, then the answer is `200` with `{ rows, page, pageSize, total, totalPages, facets }` and `page`/`pageSize` default to 1/25.
- Given `page=2` and `pageSize=25`, then rows 26–50 of the same ordered set and the same `total` are returned.
- Given a page past the end, then `rows: []` and the real `total` are returned, with the requested `page` unchanged.
- Given `page=abc`, `page=0` or `pageSize=101`, then the answer is the service's named 400, not a silent default.
- Given a Volunteer, then the answer is `403 forbidden` before any read.
- Given no session, then the answer is `401 unauthenticated`.
- Given a malformed, missing or other-program campaign id, then the answer is `404 campaign_not_found`.
- Given the route file exists, then `pnpm guardrails` sees a sweep row for it and prints `All 10 route(s) covered by denial sweep.`
- Given `pnpm test:e2e dialer-route`, then 63 tests run (4 role setups + 59 spec tests) and all pass.

##### Implementation Notes

###### Route table

| Method | Path | Gate | Success | Refusals |
|---|---|---|---|---|
| `GET` | `/api/dialer/admin/campaigns/[campaignId]/contacts` | `getStaffContext()` → `requireCampaignAdmin` inside `listAssignableContacts`, then `getCampaign` (404), then `campaignScope`, then page/pageSize validation | `200 { rows, page, pageSize, total, totalPages, facets }` | `401 unauthenticated`; `403 forbidden`; `403 campaign_scope_missing`; `404 campaign_not_found`; `400 invalid_page`; `400 invalid_page_size`; `500 contact_list_read_failed` / `contact_profile_read_failed` / `contact_list_truncated` / `dialer_roster_read_failed` / `dialer_roster_truncated` |

There is no `POST` handler on this route: the assignment write is Story 1.8.

**Order inside `GET`:** staff context → campaign id → campaign resolution → scope → page validation → contact read → profile join → filter → slice. The order is the service's; the route only reads the query string before it calls it, so nothing the route does can reorder a refusal.

**The route reads the query string, not the body.** `page` and `pageSize` go through a local `readNumberParam` that returns `undefined` for an absent key and `Number(raw)` otherwise. `Number("abc")` is `NaN`, which `requirePage`/`requirePageSize` reject; `Number("")` is `0`, likewise rejected. Nothing defaults a malformed value to a page.

###### The query contract, as the service reads it

| Parameter | Route hands over | Service behaviour |
|---|---|---|
| `page` | `number \| undefined` (`NaN` when non-numeric) | default 1; non-integer or `< 1` → `400 invalid_page` |
| `pageSize` | `number \| undefined` (`NaN` when non-numeric) | default 25; non-integer, `< 1` or `> 100` → `400 invalid_page_size` |
| `search` | raw string or `null` | trimmed; empty means no search; case-insensitive over name and phone |
| `centre` / `level` / `gender` / `language` | raw string or `null` | trimmed; exact match; empty means no filter |

###### Sweep rows

| Method | `route:` (guardrail) | `url:` (request) | Owner statuses | Why that status |
|---|---|---|---|---|
| `GET` | `/api/dialer/admin/campaigns/[campaignId]/contacts` | `/api/dialer/admin/campaigns/<fixture id>/contacts` | `[200]` | the real campaign exists, so the read reaches the contacts and answers a page |

The campaign is created in a second `beforeAll`/`afterAll` pair via `createDisposableCampaign(adminRequest, "assign contacts")` and removed with `deleteDisposableCampaign`. Both reuse the fixture's existing local-SQL cleanup; the route creates no contact, profile, caller or assignment, so the delete cannot be blocked by a foreign key.

###### Payload contracts beside the rows

| Test | Asserts |
|---|---|
| `Assignable contacts envelope › is `{ rows, page, pageSize, total, totalPages, facets }`` | `rows` is an array, page/pageSize default to 1/25, `total`/`totalPages` are numbers, all four facets are arrays |
| `Assignable contacts query: page validation is the service's › is a 400 invalid_page for a page that is not a whole number` | `page=abc` is a named 400, never a silent page 1 |
| `… › is a 400 invalid_page for a page below 1` | `page=0` is the same named 400 |
| `… › is a 400 invalid_page_size above the 100-row cap` | `pageSize=101` is a 400, not a clamp |
| `… › is a 400 invalid_page_size for a size that is not a whole number` | `pageSize=abc` is a 400 |

###### What this layer does not prove

- **The caller picker has no HTTP surface.** `listAssignableCallers` returns AD-3's assignable set, but this layer's scope names only the contacts read. The selection UI's "Assign to" picker therefore has no endpoint that returns exactly that set; the roster read (`GET /api/dialer/admin/callers`) is a different population — it includes inactive callers and carries roster semantics. Story 1.7's UI layer cannot finish the picker from this layer alone.
- **The weighted preview has no route.** `previewAssignmentSplit` is exported and used by Story 1.8's write, but nothing serves it to the browser. The live preview the story's outcome asks for must either recompute the formula client-side (a second implementation, with the divergence risk AD-11 exists to prevent) or wait for a preview endpoint.
- **Facet and paging values are unasserted by the gate.** The sweep proves the envelope, the named refusals and the gate. It does not prove that `total` equals the scoped contact count, that page 2 continues page 1, or that facet options come from the whole set — those depend on the seeded contact population other specs mutate. The UI layer's `campaign-assign-select` spec owns them.
- **The browser surface.** The desktop-only gate, `Showing X–Y of N`, the hidden-selected count, the selection surviving a page change and the disabled primary action at zero selection are client state and belong to the UI layer.
- **The conflict pre-check and the write.** Story 1.8 owns naming already-assigned contacts, the skip/move choice and the transaction. This route reads no assignment and writes nothing.
- **`pnpm test:e2e campaign-assign-select` matches no tests**, because that spec is the UI layer's. The packet's filter is `dialer-route`, which is what this layer ran.
- **`pnpm test:e2e:determinism` was not run.** The packet's verification is the single `dialer-route` filter and only one runner may be active; this file creates and removes one campaign per run and writes nothing else.

##### Spec Change Log

None.

##### Review Triage Log

None.

##### Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e dialer-route` (the packet's VERIFICATION command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — `[verify-dialer-route-coverage] All 10 route(s) covered by denial sweep.` and `Monorepo guardrails passed.`, with the same four pre-existing type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects passed (implied by `test:static`'s exit 0).
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen warnings are pre-existing and in files this layer did not touch.
- `pnpm test:e2e dialer-route` — **PASS**, exit 0. `63 passed (31.6s)` — the four role setup projects plus fifty-nine spec tests.

**Spec tests added (5):**
- `Assignable contacts envelope › is `{ rows, page, pageSize, total, totalPages, facets }``
- `Assignable contacts query: page validation is the service's › is a 400 invalid_page for a page that is not a whole number`
- `… › is a 400 invalid_page for a page below 1`
- `… › is a 400 invalid_page_size above the 100-row cap`
- `… › is a 400 invalid_page_size for a size that is not a whole number`

**Sweep rows added (1):**
- `Denial sweep: GET /api/dialer/admin/campaigns/[campaignId]/contacts — {unauthenticated, non-owner (volunteer), owner (admin)}`

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `dialer-route`, and the full suite belongs to the join layer.
- `pnpm test:e2e campaign-assign-select` was not run: it selects no tests (see above).

**Post-run state:** `public.dialer_campaigns` holds zero rows after the run — both fixture campaigns, this layer's and the survey group's, were removed in `afterAll`.

**Scope note:** this story record sits at
`_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-7-assign-select-api.md`, which the api layer's
entry in `.hedgehog/core.yaml` does not list (the server layer's does). `hedgehog verify`
needs the path granted before it runs:

```bash
hedgehog override add STORY-1-7-ASSIGN-SELECT-API \
  --scope '_bmad-output/initiative-folk-hkmc/tickets/**' \
  --reason 'api layer records its story beside the code, as every prior layer did'
```

The packet's FIRST ARRIVAL block lists `apps/folk/app/api/dialer`, `e2e/auth` and `e2e/fixtures`
as absent; all three were already present, so no package shell was created and nothing outside
the packet's ALLOWED SCOPE was written.

### 1-7-assign-select-server.md

```yaml
title: 'Assign-contacts selection service layer'
type: 'feature'
created: '2026-10-27'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/data-model.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ux-flows.md'
  - '{project-root}/docs/architecture/testing.md'
```

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

##### Intent

**Problem:** `campaignScope` already computes the AD-3 contact predicate and the assignable caller set, and `dialer_contact_profiles` already holds the four calling facets, but nothing in the server layer can answer the assign-contacts screen. Without this service the API layer would re-derive the scope, invent its own paging, and build facets from the page it happened to load — the exact defect AD-11 and AD-16 exist to prevent. The weighted split also has no single implementation, so the preview the admin sees and the rows Story 1.8 writes could disagree.

**Approach:** Add one server-only module, `lib/dialer/assignments.ts`, with three operations. `listAssignableContacts` resolves the campaign through `getCampaign` (so a missing, malformed or other-program id is `404 campaign_not_found`), takes the contact predicate from `campaignScope`, reads the whole scoped contact set through the shared AD-16 pager, joins `dialer_contact_profiles` by contact id, and returns one page plus the real total and whole-set facets. `listAssignableCallers` returns `campaignScope(staff).assignableCallers` unchanged. `previewAssignmentSplit` is the pure floor-plus-largest-remainder distribution that Story 1.8's write will reuse, so the preview and the persisted counts cannot diverge.

##### Boundaries & Constraints

**Always:**
- `listAssignableContacts` and `listAssignableCallers` open with `requireCampaignAdmin(staff)`. A Volunteer is refused with `403 forbidden` before any read.
- `listAssignableContacts` resolves the campaign with `getCampaign(staff, campaignId)` before reading contacts. A malformed id, a missing row and another program's campaign are all `404 campaign_not_found`.
- The contact predicate comes from `campaignScope(staff)`: `kind: "program"` reads every contact in the program; `kind: "preacher"` reads `contacts.assigned_preacher_id = scope.userId`. A Preacher or Assistant with no scope id keeps `403 campaign_scope_missing` and is never widened to the program.
- The caller picker is `campaignScope(staff).assignableCallers` exactly — Admin: the program; Preacher: assignees plus self; Assistant: the preacher's assignees plus self; a user with an inactive `dialer_callers` profile is absent. No second read and no re-derivation.
- Contacts are read through `lib/supabase/paging.ts` (AD-16) ordered by `id`, so a page boundary is stable; a read error is `500 contact_list_read_failed` and a read that exhausts the page budget is `500 contact_list_truncated`, never a short list.
- Profiles are read by the in-scope contact ids in chunks of 200, filtered by `program_id`, also through the shared pager. A contact with no profile row is returned with `profile: { centre: null, level: null, gender: null, language: null }` and is fully selectable.
- `page` defaults to 1 and must be a whole number ≥ 1; `pageSize` defaults to 25 and must be a whole number between 1 and 100. `page` beyond the last page returns `rows: []` with the real `total`, never an error and never a clamped page number.
- Every row is `contactId, name, phone, locationIds, assignedPreacherUserId?, profile`. `locationIds` is `[]` when `contacts.location_ids` is null; `assignedPreacherUserId` is absent, not null, when the column is null.
- Search is a case-insensitive substring over `contacts.name` and `contacts.phone`, applied after trimming; an empty or non-string value means no search.
- Facet filters (`centre`, `level`, `gender`, `language`) are exact matches against the trimmed profile value. A null profile value, a missing profile row and a padded-empty value are excluded when that facet is filtered. Two or more facet filters intersect.
- `facets` is the distinct, sorted, non-null values of each facet across the **whole scoped set**, computed before search and facet filters. A scope with no profile rows yields four empty arrays.
- `total` is the count of scoped contacts after search and facet filters. `totalPages` is `Math.ceil(total / pageSize)` and is 0 when `total` is 0.
- `previewAssignmentSplit(total, callers)` validates at least one caller, each `callerId` a non-empty string appearing once, each `weight` a positive safe integer, and `total` a non-negative safe integer. It returns one entry per input caller in input order with `{ callerId, weight, count }`, and the counts sum exactly to `total`.
- The module is `import "server-only"`, uses double quotes, `@/*` alias imports, the service-role client, `Database` row aliases and camelCase DTOs. DTOs and the split function are exported for the API layer.

**Never:**
- Do not exclude contacts already assigned in the campaign. Story 1.8's pre-check names them by current caller; hiding them here would make the conflict list disagree with what the admin selected.
- Do not store an audience filter, a weight or a split. AD-11 makes both selection-time values; the database keeps only the resulting `(contact_id, campaign_id, caller_id)` rows.
- Do not derive facets from the current page or from the filtered set. The source app's defect was a facet list that changed while paging.
- Do not silently clamp `pageSize` or a page beyond the end. The caller gets the real page number and the real total, or a named `400`.
- Do not create a contact, a caller profile or a campaign, and do not write anything. This layer issues no insert, update or delete.
- Do not add a `dialer_assignments` read, a conflict list or a transaction; those are Story 1.8.
- Do not read `dialer_contact_profiles` by `program_id` alone for a preacher scope. Profiles are read by the contact ids already proven in scope, so another preacher's facet values never leak.
- Do not add an `/api` route, page, component, migration, e2e spec, package manifest or Playwright config.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Contacts, Admin | Program with contacts | Every program contact, page 1, `pageSize = 25`, real `total`, `totalPages` | — |
| Contacts, Preacher | Contacts owned by the Preacher and by others | Only `assigned_preacher_id = staff.userId` | — |
| Contacts, Assistant | `assigned_preacher_id` set | Only the preacher's contacts | — |
| Contacts, Assistant without a preacher | `assigned_preacher_id` absent | No read | `403 campaign_scope_missing` |
| Contacts, Volunteer | Any query | No read | `403 forbidden` |
| Contacts, malformed campaign id | `"abc"` | No contact read | `404 campaign_not_found` |
| Contacts, missing or other-program campaign | Valid UUID, no row in `staff.programId` | No contact read | `404 campaign_not_found` |
| Contacts, second page | `page = 2`, `pageSize = 25` | Rows 26–50 of the same ordered set; same `total` | — |
| Contacts, page past the end | `page = 99` with 10 contacts | `rows: []`, `total = 10`, `totalPages = 1`, `page = 99` | — |
| Contacts, page size default | `pageSize` absent | `pageSize = 25` | — |
| Contacts, page size at the cap | `pageSize = 100` | 100 rows | — |
| Contacts, page size above the cap | `pageSize = 101` | No read | `400 invalid_page_size` |
| Contacts, page size not a positive integer | `0`, `-1`, `2.5`, `NaN` | No read | `400 invalid_page_size` |
| Contacts, page not a positive integer | `0`, `-1`, `1.5` | No read | `400 invalid_page` |
| Contacts, search matches a name | `"anand"` with `"Anand Kumar"` | The contact is returned; matching is case-insensitive | — |
| Contacts, search matches a phone fragment | `"98765"` | Contacts whose phone contains the fragment | — |
| Contacts, search matches nothing | `"zzzz"` | `rows: []`, `total = 0`, `totalPages = 0`; facets still whole-set | — |
| Contacts, search padded or empty | `"  "` | Treated as no search | — |
| Contacts, one facet filter | `centre = "Kolkata"` | Only contacts whose trimmed centre equals it; no-profile and null-centre contacts excluded | — |
| Contacts, facet filters intersect | `centre` and `gender` set | Only contacts matching both | — |
| Contacts, facet value absent from the scope | `level = "PhD"` with no such profile | `rows: []`, `total = 0`; facets unchanged | — |
| Contacts, filter contradicts another facet | `centre` excludes every `gender` option | `rows: []`, `total = 0`; no crash | — |
| Contacts, contact without a profile row | No `dialer_contact_profiles` row | Row returned, `profile` all null, contributes nothing to facets | — |
| Contacts, profile row with null fields | Some or all facet columns null | Row returned with those fields null; only non-null values reach facets | — |
| Contacts, padded stored value | `centre = " Kolkata "` | Offered and matched as `"Kolkata"` | — |
| Contacts, facets ignore the current page | Page 2 of 3 | Facets identical to page 1 | — |
| Contacts, selection already assigned | Contact has a `dialer_assignments` row in this campaign | Contact is still returned; this layer reads no assignments | — |
| Contacts, two contacts share a name | Equal names | Stable order | `contactId` tie-break |
| Contacts, contact read fails | PostgREST error | No partial page | `500 contact_list_read_failed` |
| Contacts, contact read truncates | Full final page at the page budget | No short list | `500 contact_list_truncated` |
| Contacts, profile read fails | PostgREST error | No partial page | `500 contact_profile_read_failed` |
| Contacts, profile read truncates | Full final page at the page budget | No short list | `500 contact_list_truncated` |
| Contacts, `campaignScope` read fails | Its own staff or caller-profile read fails | No contact read | `500 dialer_roster_read_failed` / `500 dialer_roster_truncated` |
| Callers, Admin | Program with active staff and caller profiles | Every active staff user, sorted by name, `callerId` present when a profile exists | — |
| Callers, Preacher | Preacher's assignees plus self | Assignees and the Preacher; another preacher's staff absent | — |
| Callers, Assistant | `assigned_preacher_id` set | The preacher's assignees plus the Assistant | — |
| Callers, inactive caller | `dialer_callers.is_active = false` | Absent from the list | — |
| Callers, Volunteer | Any request | No read | `403 forbidden` |
| Split, zero contacts | `total = 0`, one or more callers | Every `count = 0` | — |
| Split, one caller | `total = 120`, one weight | That caller gets 120 | — |
| Split, uneven weights | `total = 120`, weights 3 / 2 / 2 | `52 / 34 / 34`, summing to 120 | — |
| Split, remainder tie | Equal remainders, different weights | Higher weight takes the leftover first | — |
| Split, remainder and weight tie | Equal remainders and weights | Earlier list position takes the leftover first | — |
| Split, weight not a positive integer | `0`, `-1`, `2.5`, `NaN` | No split | `400 invalid_weight` |
| Split, no callers | `[]` | No split | `400 invalid_caller_list` |
| Split, duplicate caller | The same `callerId` twice | No split | `400 invalid_caller_list` |
| Split, empty caller id | `""` or whitespace | No split | `400 invalid_caller_list` |
| Split, bad count | `-1`, `2.5`, `NaN` | No split | `400 invalid_total` |

##### Human Decisions

1. **The module is `lib/dialer/assignments.ts`.** It is named for the thing it prepares (`dialer_assignments`), not for the screen. `listAssignableContacts`, `listAssignableCallers` and `previewAssignmentSplit` are the only exports besides the DTOs, and Story 1.8 imports the split from here rather than re-deriving it.
2. **The whole scoped set is read per request and paged in memory.** AD-16's pager already reads every page; joining profiles needs the contact ids anyway; and one contact read answers both the page slice and `total`, so there is no separate count query to disagree with the page at a boundary. At ~1,030 folk contacts this is two contact pages and ~6 profile chunks. A program above the pager's 50,000-row budget fails loudly rather than degrading.
3. **Facets ignore the search and the facet filters.** The design requirement is "from the whole scoped set, not the current page", and the source app's defect was options that moved underneath the admin. A selected facet can therefore offer a combination with zero results; that is rendered as the ordinary empty state, not as a filter that silently disappeared.
4. **Facet values are trimmed once, on read.** `" Kolkata "` and `"Kolkata"` become one option and one filter value, and a padded-empty string is absent. Case is not folded: `"Kolkata"` and `"kolkata"` remain two options, because exact match is the contract and inventing a collation would make the stored data and the option disagree.
5. **`pageSize` above 100 is a `400`, not a silent clamp.** "Max 100" is read as a contract with the caller, not as advice; a clamped page reported as the requested size would misstate what the page contains. A page past the end is the other half of the same rule: the response keeps the requested `page` and the real `total` rather than pretending page 99 is page 1.
6. **Already-assigned contacts stay in the list.** AD-11's pre-check names them by current caller and the admin chooses skip or move; the selection surface must offer the same population the pre-check will report, or the conflict list is about people the admin could not see.
7. **The split's invalid count is `invalid_total`.** The layer brief names `invalid_weight` and `invalid_caller_list`; a non-integer or negative `total` needs its own named refusal rather than being coerced to 0, which would claim a preview of an unknown selection is empty.
8. **A duplicated `callerId` is `invalid_caller_list`.** Two entries for one caller would produce two rows in the preview and an ambiguous write; the UI has one weight input per caller, so a duplicate is a malformed request, not a case to merge.
9. **The facet filter is exclusive of missing data.** Filtering `gender = "Female"` excludes a contact with no profile row and a contact whose profile row has `gender = null`. "Unknown" is not a selectable facet value; an admin who wants everyone clears the filter.
10. **Search is a substring, not tokenised and not phone-normalised.** Name and phone are matched case-insensitively against the trimmed term; `+91`/spacing variants in the phone are not normalised, so a term must appear in the stored digits as typed. Normalisation would be a new contract, not an implementation detail.

</frozen-after-approval>

##### Code Map

- `lib/dialer/assignments.ts` — `listAssignableContacts`, `listAssignableCallers`, `previewAssignmentSplit`, the DTOs, the scoped contact read, the chunked profile join, the in-memory search/facet filter and the whole-set facet builder.
- `lib/dialer/scope.ts` — `campaignScope`, `requireCampaignAdmin` and the `AssignableCaller` DTO, reused as the scope, caller-set and contact-predicate source (read-only here).
- `lib/dialer/campaigns.ts` — `getCampaign`, the campaign 404 shape this read reuses (read-only here).
- `lib/supabase/paging.ts` — `collectPagedRows`, AD-16's shared pager, used by both contact and profile reads (read-only here).
- `lib/supabase/admin.ts` — `createSupabaseAdminClient`, the service-role client (read-only here).
- `lib/supabase/types.ts` — the generated `contacts` and `dialer_contact_profiles` row aliases (read-only here).
- `lib/authz.ts` — `AuthzError`, `StaffContext` and `requireRole` (read-only here).
- `supabase/migrations/20261025000000_create_dialer_tables.sql` — `dialer_contact_profiles` columns, the nullable facets and the `contact_id` primary key this layer reads against (read-only here).
- `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-7-assign-select-server.md` — this record.

##### Tasks & Acceptance

**Execution:**
- [x] `lib/dialer/assignments.ts` — `listAssignableContacts` with the campaign 404 gate, the AD-3 contact predicate, the AD-16 contact read, the chunked profile join, the search/facet filter and the page slice.
- [x] `lib/dialer/assignments.ts` — whole-set facets for `centre`, `level`, `gender`, `language`, ignoring search and facet filters, sorted and distinct.
- [x] `lib/dialer/assignments.ts` — `listAssignableCallers`, delegating to `campaignScope` with no second derivation.
- [x] `lib/dialer/assignments.ts` — `previewAssignmentSplit` with weight, caller-list and count validation and the floor-plus-largest-remainder distribution.
- [x] `lib/dialer/assignments.ts` — the exported `AssignableContact`, `AssignableContactProfile`, `AssignableContactQuery`, `AssignableContactPage`, `ContactFacets`, `AssignmentWeight` and `AssignmentSplitEntry` DTOs.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-7-assign-select-server.md` — this record.

**Acceptance Criteria:**
- Given an Admin, when they list assignable contacts, then every contact in the program is reachable across pages and `total` is the scoped count, not the page length.
- Given a Preacher, when they list assignable contacts, then only contacts with `assigned_preacher_id = staff.userId` are returned; an Assistant sees only their preacher's contacts, and an Assistant without a preacher is `403 campaign_scope_missing`.
- Given a Volunteer, when either list runs, then `403 forbidden` is returned before a read.
- Given a campaign id that is malformed, missing or belongs to another program, when contacts are listed, then no contact is read and `404 campaign_not_found` is returned.
- Given a facet filter, then the result contains only contacts whose profile value matches exactly, and a contact with no profile row or a null value in that field is excluded.
- Given any page of a scope, then `facets` is identical across pages and contains the distinct non-null values of the whole scope.
- Given a contact with no `dialer_contact_profiles` row, then it is returned with a null profile and is still selectable.
- Given a selection, then a contact already assigned in the campaign is still returned by this layer; the conflict list belongs to Story 1.8.
- Given any page request, then the page size is at most 100, the page slice comes from a stable order, and a truncated read is a 500 rather than a short list.
- Given callers and weights, then the preview's per-caller counts sum exactly to the contact count and no weight is stored or written.
- Given a zero-length caller list, a duplicate caller, a non-positive weight or a negative count, then the split is refused with a 400 named error and returns no counts.

##### Implementation Notes

###### Exported surface

| Export | Signature |
|---|---|
| `AssignableContactProfile` | `{ centre: string \| null; level: string \| null; gender: string \| null; language: string \| null }` |
| `AssignableContact` | `{ contactId: string; name: string; phone: string; locationIds: string[]; assignedPreacherUserId?: string; profile: AssignableContactProfile }` |
| `AssignableContactQuery` | `{ page?; pageSize?; search?; centre?; level?; gender?; language? }` |
| `AssignableContactPage` | `{ rows: AssignableContact[]; page; pageSize; total; totalPages; facets }` |
| `ContactFacetKey` | `"centre" \| "level" \| "gender" \| "language"` |
| `ContactFacets` | `Record<ContactFacetKey, string[]>` |
| `AssignmentWeight` | `{ callerId: string; weight: number }` |
| `AssignmentSplitEntry` | `{ callerId: string; weight: number; count: number }` |
| `listAssignableContacts` | `(staff: StaffContext, campaignId: string, query?: AssignableContactQuery) => Promise<AssignableContactPage>` |
| `listAssignableCallers` | `(staff: StaffContext) => Promise<AssignableCaller[]>` |
| `previewAssignmentSplit` | `(total: number, callers: AssignmentWeight[]) => AssignmentSplitEntry[]` |

###### Paging and total

`readScopedContacts` orders by `contacts.id` before `.range(from, to)`, so consecutive pages cannot overlap or skip while the set is unchanged. `collectPagedRows` fails at `POSTGREST_MAX_PAGES` (50) with `contact_list_truncated`; it never returns a partial set. The page is sliced from the same in-memory sorted array that produced `total`, so `Showing X–Y of N` cannot contradict the rows.

- `page` default 1, integer ≥ 1, else `400 invalid_page`.
- `pageSize` default 25, integer 1–100, else `400 invalid_page_size`.
- `totalPages = ceil(total / pageSize)`; `0` when there are no matches.
- A page beyond `totalPages` returns no rows and keeps the requested `page`; `total` remains real.

###### Facet contract

Each row's profile is normalised once: `trim()`, then `null` for an absent profile row, a null column or a padded-empty string. Facets are accumulated from every entry in the scoped read, before `search` and the four filters are applied, then sorted with `localeCompare` and deduplicated with a `Set`. Filtering compares the normalised profile value to the normalised query value exactly, so a missing profile and a null field both fail a filter.

The design's requirement is that the option lists describe the whole scope. That means a selected combination may return zero rows (for example `centre` chosen together with a `gender` that exists only in another centre); the response is then `rows: []`, `total: 0`, with the facets unchanged. No request recomputes options from the result.

###### Weighted split

For `N` contacts and `k` callers with positive integer weights `w₁…wₖ`:

1. `W = Σ wᵢ`.
2. `baseᵢ = ⌊N × wᵢ ÷ W⌋`.
3. `rᵢ = (N × wᵢ) mod W`.
4. `leftover = N − Σ baseᵢ`, which is always less than `k`.
5. Sort by `rᵢ` descending, then `wᵢ` descending, then input position; give the first `leftover` entries one extra unit.

Input order is preserved in the returned array, so the UI's rows and the preview's rows line up. The multiplication and remainder run in `BigInt` so a large weight cannot lose a remainder unit to floating-point rounding. The counts always sum to `N`.

**Worked example:** `N = 120`, weights A = 3, B = 2, C = 2 (`W = 7`).

| Caller | `N × w` | base | remainder |
|---|---|---|---|
| A | 360 | 51 | 3 |
| B | 240 | 34 | 2 |
| C | 240 | 34 | 2 |

Base total is 119, so one unit is left. A has the largest remainder and receives it: **A = 52, B = 34, C = 34**, summing to 120. Ties are honest too: with `N = 2`, weights 3 and 1, both remainders are 2, so the higher weight takes the unit (2 and 0); with `N = 3`, equal weights, both remainders are 1 and the first listed caller takes it (2 and 1).

###### Error codes

| Code | HTTP | Raised by | Trigger |
|---|---|---|---|
| `forbidden` | 403 | both lists | Volunteer |
| `campaign_scope_missing` | 403 | both lists | a Preacher/Assistant scope with no scope id |
| `campaign_not_found` | 404 | contacts | malformed, missing or other-program campaign id |
| `invalid_page` | 400 | contacts | `page` not an integer ≥ 1 |
| `invalid_page_size` | 400 | contacts | `pageSize` not an integer 1–100 |
| `contact_list_read_failed` | 500 | contacts | a `contacts` read error |
| `contact_list_truncated` | 500 | contacts | a `contacts` or profile read exhausted the page budget |
| `contact_profile_read_failed` | 500 | contacts | a `dialer_contact_profiles` read error |
| `dialer_roster_read_failed` / `dialer_roster_truncated` | 500 | both lists | inherited from `campaignScope`'s assignable-set read |
| `invalid_total` | 400 | split | `total` not an integer ≥ 0 |
| `invalid_caller_list` | 400 | split | no callers, a duplicate caller, or an empty caller id |
| `invalid_weight` | 400 | split | a weight not a positive integer |

###### No stored audience filter, and no stored weight

AD-11 makes the target audience a selection-time facet over `dialer_contact_profiles` and the weight a write-time distribution rule. This module persists neither: it reads `contacts` plus the profile join and computes the distribution in memory. There is no `audience_filter` column and no weights table to keep in sync. The same reasoning keeps contacts already assigned in the campaign visible — the pre-check is Story 1.8's, and this layer reads no `dialer_assignments` row at all.

###### The caller picker is not a second query

`listAssignableCallers` calls `campaignScope` and returns its `assignableCallers` untouched. That set already excludes a user with an inactive `dialer_callers` profile, already includes the Preacher or Assistant themselves, and already carries `callerId` when a profile exists. A second `users` read here would let the picker and the roster disagree about who may receive work, which is the failure AD-3 exists to prevent.

##### Spec Change Log

None.

##### Review Triage Log

None.

##### Verification

**Commands run:**
- `pnpm test:static` — **PASS**, exit 0, at `1623cb7`.
  - `pnpm guardrails` — "Monorepo guardrails passed." with the four pre-existing type-import warnings in `lib/auth-context.tsx`, `components/auth-hash-callback.tsx`, `components/invite-user-form.tsx` and `components/staff-auth-shell.tsx`, and `[verify-dialer-route-coverage] All 9 route(s) covered by denial sweep.`
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — "✖ 16 problems (0 errors, 16 warnings)"; all sixteen warnings are pre-existing and in files this layer did not touch.
- `pnpm exec eslint lib/dialer/assignments.ts` — no output, exit 0 (targeted check before the full gate).

An out-of-repo `node` replica of the split formula was run against 20,923 totals and weight triples: every result summed exactly to the total and every count was the floor or ceiling of its exact share. That checks the formula, not the module — the module itself has no caller in this layer.

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- No e2e command was run. This layer has no route or page, and the story's `pnpm test:e2e campaign-assign-select` scope belongs to the UI layer.
- No runtime smoke test was possible: the module is `server-only`, has no route, and the repo has no unit runner. See "What this layer does not prove".

**Post-run state:** no database was contacted, so no contact, profile, campaign or assignment row was created or changed.

##### What this layer does not prove

There is no unit runner in this repo and no `/api/dialer/**` route reaches this module yet, so `pnpm test:static` proves types, import boundaries and lint only. The paging arithmetic, the facet exclusion rule and the split's remainder ordering are unproven until the API layer's route sweep and Story 1.8's write exercise them. In particular, `previewAssignmentSplit` has no consumer in this layer and is verified only by reading it.

Two things this layer deliberately cannot account for:

- **The browser surface.** `pnpm test:e2e campaign-assign-select` belongs to the UI layer: the desktop-only gate, the hidden-selected count, the selection that survives a page change and the disabled primary action at zero selection are all client state. This layer supplies `total`, `page`, `pageSize` and the rows; it cannot prove what the screen does with them.
- **The conflict pre-check and the write.** Story 1.8 owns naming already-assigned contacts, the skip/move choice and the one transaction that writes the confirmed set. This layer returns those contacts in the selection population but reads no assignment and writes nothing.

A smaller limitation: the whole scoped set and its profiles are read on every page request, which is correct at ~1,030 contacts and bounded by AD-16's 50,000-row pager budget, but it does not scale to a much larger programme without moving the search and facet predicates into the query. That is recorded as debt rather than invented as a database-side filter this layer cannot test. A second: facet matching is exact and case-sensitive after trimming, so mixed-case stored values become separate options; folding case would need a collation decision from Dwaraka.
