---
ticket: 5
status: done
type: feature
v6_key: "1-5-the-per-campaign-survey-builder"
v6_status: "done"
title: 'The per-campaign survey builder'
created: '2026-10-26'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/design-coverage.md'
  - '{project-root}/docs/architecture/testing.md'
---

**Traces:** R7, R8

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `lib/dialer/surveys.ts` and the four `/questions` route files can
add, edit, order, retire and delete a campaign's survey, but no screen reaches
them. Frame 279 shows the panel an Admin uses, and it also shows a `Status?`
RADIO question whose options are the 13 dispositions — a duplicate status the
product removed on purpose. UX-DR13's Retire/Delete states are not drawn at all,
so the panel alone cannot say what a question with recorded answers offers.

**Approach:** `/campaigns/[campaignId]` reads the campaign and its survey
(`includeRetired: true`) behind the same admin gate, then mounts one client
builder below the lifecycle strip. The builder renders the design's header,
subtitle, numbered question rows with a type pill, a `Required`/`Optional` pill
and the choice options as chips, then a full-width `Add question` button. A
question's controls are driven by its recorded response count and by the
campaign's status; the editor is an inline panel that posts the route's own body
shape and shows the route's own named message on a refusal. An e2e spec owns one
disposable campaign per test, proves each control transition, and removes the
campaign and every question and option in a `finally`.

## Boundaries & Constraints

**Always:**
- `/campaigns/[campaignId]` stays a server component; only the builder is
  `"use client"`. The page applies the admin gate before the survey read, so a
  Volunteer is refused before learning whether the campaign exists.
- The builder reads with `includeRetired: true`. A retired question is history
  this surface shows read-only; the service's live-only default is for the
  caller's new dispositions, not for the builder.
- The panel is frame 279's: the `Call-outcome survey` heading, the subtitle
  `Every caller records these answers, for this campaign only.`, numbered rows,
  a type pill (`TEXT`, `DROPDOWN`, `RADIO`, `MULTI_SELECT`, `DATE`), a
  `Required`/`Optional` pill, choices as chips, and a full-width
  `Add question` button under the rows.
- The builder **never seeds and never offers a `Status?` question**. The 13-chip
  disposition is the only status. The frame's `Status?` card is its known defect,
  not a requirement.
- A choice question (`DROPDOWN`, `RADIO`, `MULTI_SELECT`) is saved with at least
  one option. The builder does not block a zero-option save silently: it posts and
  shows the route's `400 options_required` message verbatim.
- `TEXT` and `DATE` render no option editor and post `options: []`, so switching a
  question away from a choice type removes the stored options instead of leaving
  them behind.
- The survey stays editable in `DRAFT` and `ACTIVE` with no transition required.
  `COMPLETED` and `CANCELLED` render it read-only with a note that the campaign
  is closed.
- Shared primitives and program tokens only: `Button`, `Input`, `Label`,
  `Checkbox`, `AlertDialog`, `--program-text`, `--muted`,
  `--muted-foreground`, `--grid-linked-fg`, `--success`, `--destructive`,
  `--border`, `--card`. Double quotes, the `@/*` alias, `cn` from `@/lib/utils`.
- Every control is reachable by keyboard and has an accessible name; the
  move-order buttons are icon-only and carry `aria-label`s that name the
  question.
- `pnpm test:e2e campaign-` keeps the two existing campaign specs green.

**Never:**
- Do not seed, pre-fill or offer a `Status?` question, and do not render the 13
  disposition chips as survey options.
- Do not render `Delete` for a question with one or more responses — not
  disabled, not hidden-but-present: it is not rendered at all.
- Do not let the client restate the server's validation. `options_required`,
  `invalid_question_title`, `invalid_option_label` and `question_type_locked`
  are shown in the server's words.
- Do not claim the server refuses survey writes on a terminal campaign. It does
  not; this layer's read-only state is a surface rule and is recorded as such.
- Do not edit `lib/**`, `apps/folk/app/api/**`, `components/header.tsx`, the
  proxies, `public/sw.js`, `e2e/fixtures/**`, `e2e/auth/**`,
  `playwright.config.ts` or `package.json`.
- Do not weaken, delete or renumber an existing campaign assertion.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Admin opens a campaign with no questions | Zero survey rows | `Call-outcome survey`, the subtitle, `No questions yet`, `Add question`; no `Status?` row and no disposition chip | — |
| Admin opens the builder | `DRAFT` | Every control enabled | — |
| Admin opens the builder | `ACTIVE` | Every control enabled; no transition needed | — |
| Admin opens the builder | `COMPLETED` or `CANCELLED` | Rows and chips render read-only with a closed-campaign note; no `Edit`, `Retire`, `Delete`, move or `Add question` | — |
| Admin adds a choice question | title + type + ≥1 option | `201 { question }`, row appears numbered in order with its type pill, required pill and option chips | — |
| Admin adds a choice question with no options | `DROPDOWN`, no options | No insert; the editor shows `A DROPDOWN question needs at least one option.` | `400 options_required`, message verbatim |
| Admin adds a `TEXT`/`DATE` question | type `TEXT` or `DATE`, required unticked | No option editor; row appears with `Optional` where `Required` goes, no chips | — |
| Admin edits a live question | title, required, options | `200 { question }`, row re-renders in place, order unchanged | `400`/`409` message verbatim |
| Admin edits a question with responses | `responseCount > 0` | Type renders as text with a note; title, required and options still editable | `409 question_type_locked` if the type were sent |
| Admin reorders | move up / move down | `POST …/questions/order` with every live id once; the new order survives a reload | `400 invalid_question_order` shown verbatim |
| Admin moves the first question up or the last down | ends of the live order | The button is disabled | — |
| Admin retires a live question | `POST …/[questionId]/retire` | Confirmed first; the row stays, labelled `Retired`, read-only, chips kept | Server message verbatim on failure |
| Admin deletes a question with no responses | `DELETE …/[questionId]` | Confirmed first; `204`, the row disappears, the API list is empty | Server message verbatim on failure |
| Admin deletes a question with responses | `responseCount > 0` | `Delete` is not rendered at all | `409 question_has_responses` shown if reached by another path |
| Admin opens an absent campaign | Any non-matching id | Next's not-found page | `404 campaign_not_found` → `notFound()` |
| Volunteer opens the detail | No caller profile | Refused before the read; no survey region, no `Add question` | `403` → `/auth/error?code=staff-authorization-failed` |
| No session | No cookie | Redirected to sign in, naming the path | `401` → `/login?redirect=/campaigns/<id>` |

## Human Decisions

1. **Retired questions stay in the builder, read-only.** UX-DR13 and this
   packet's control matrix both name a `Retired` state with no controls, which
   only exists if the panel lists the row. The page therefore reads with
   `includeRetired: true`; the service's live-only default still governs the
   caller's new dispositions. A retired row keeps its title, type, options and
   chips — history, not a live question.

2. **The terminal-campaign read-only state is a surface rule, not an enforced
   one.** The story says survey edits are allowed in `DRAFT` and `ACTIVE` and
   says nothing about `COMPLETED`/`CANCELLED`; the service does not refuse them
   either (server layer Decision 9, inherited here). The builder renders closed
   campaigns read-only because a survey on a completed campaign is history, and
   the note says the campaign is closed rather than claiming the server would
   refuse a write. Enforcing it belongs to a service-layer change.

3. **`Delete` is absent, not disabled, once a question has responses.** UX-DR13
   says the builder offers Retire rather than Delete for such a question. A
   disabled Delete would still advertise a control the product refuses, so the
   row renders only the controls that work: `Edit` and `Retire`, plus the copy
   that Retire keeps the recorded answers.

4. **The type is read-only text at one or more responses, and the server stays
   the enforcer.** `updateQuestion` refuses a type change with
   `409 question_type_locked`; the editor mirrors that by not offering a
   selector, and still does not pre-validate anything else.

5. **The client mirrors the survey DTO instead of importing the service.** The
   service module is `server-only`, so the builder's prop types live in
   `components/campaign/campaign-survey-types.ts`. The page passes the service's
   own objects, which are structurally those types, and the client graph never
   reaches `lib/dialer/*` — the rule Story 1.3 set and Story 1.4 kept.

6. **No client-side validation of the option set or the title.** The route owns
   those rules and names them; the builder posts and displays. The one client
   check the 1.4 form makes (an empty name never leaves the browser) has no
   equivalent here, because a choice question with zero options is exactly the
   case the story wants the server to answer.

7. **The 1.4 spec text was left untouched.** The detail page's new section adds
   `Add question`, `Edit`, `Retire`, `Delete` and the editor's `Cancel`/`Save
   question` controls, but none of them collides with the lifecycle buttons
   (`Start campaign`, `Complete`, `Cancel` on a campaign, not a question), the
   `DRAFT`/`ACTIVE` text or the `Delete`-free existing assertions. No existing
   selector was renamed or loosened.

</frozen-after-approval>

## Code Map

- `apps/folk/app/campaigns/[campaignId]/page.tsx` — the admin gate, the campaign read, the survey read with `includeRetired: true`, the detail fields and the builder mount.
- `components/campaign/campaign-survey-builder.tsx` — the panel, the question rows, the response-count and status control matrix, the inline editor, the retire/delete confirmations and the order writer.
- `components/campaign/campaign-survey-types.ts` — the browser-safe DTO mirror and the five types.
- `e2e/specs/campaign-survey.spec.ts` — nine tests: empty survey, add RADIO, zero-option refusal, add TEXT, edit, reorder, retire, delete, Volunteer refusal; one disposable campaign per test and a loopback-guarded `finally` cleanup.
- `e2e/fixtures/dialer-campaign.ts` — `createDisposableCampaign` / `deleteDisposableCampaign` reused unchanged (read-only here).
- `e2e/specs/campaign-campaigns.spec.ts`, `e2e/specs/campaign-surfaces.spec.ts` — unchanged, re-run and green (read-only here).
- `lib/dialer/surveys.ts` — `listCampaignQuestions`, `createQuestion`, `updateQuestion`, `reorderQuestions`, `retireQuestion`, `deleteQuestion` and the named errors (read-only here).
- `lib/dialer/campaigns.ts` — `getCampaign` (read-only here).
- `components/ui/{button,input,label,checkbox,alert-dialog}.tsx` — the primitives the builder reuses (read-only here).

## Tasks & Acceptance

**Execution:**
- [x] `apps/folk/app/campaigns/[campaignId]/page.tsx` — read the survey behind the same gate; mount the builder below the lifecycle section.
- [x] `components/campaign/campaign-survey-types.ts` — the client-side DTO and the five types.
- [x] `components/campaign/campaign-survey-builder.tsx` — header, subtitle, numbered rows, pills, chips, add/edit/order/retire/delete, the closed-campaign read-only state.
- [x] `e2e/specs/campaign-survey.spec.ts` — nine tests with a disposable campaign and an ordered cleanup.
- [x] `_bmad-output/initiative-folk-hkmc/tickets/epic-campaign-setup/tickets/story-the-per-campaign-survey-builder-plan.md` — this record.

**Acceptance Criteria:**
- Given a new campaign, then its survey says `No questions yet`, offers `Add question`, and renders no `Status?` row or disposition chip.
- Given `Add question`, then the type selector offers exactly `TEXT`, `DROPDOWN`, `RADIO`, `MULTI_SELECT` and `DATE`.
- Given a choice question with zero options, then the save is refused with the server's `options_required` message and no question is added.
- Given an added `RADIO` question with two options and required, then it appears as `1` with the `RADIO`, `Required` and both option chips.
- Given an added `TEXT` question with required unticked, then it appears as `2`, labelled `Optional`, with no chips.
- Given a rename, then the title changes and the question keeps its position.
- Given `Move … up`, then the order changes, survives a reload and matches the API's list.
- Given a retired question, then it reads `Retired`, keeps its chips and offers no `Edit`, `Retire`, `Delete` or move control.
- Given a question with no responses, then `Delete` is offered, confirmed, returns `204`, and the row and the API list are empty.
- Given `pnpm test:e2e campaign-`, then 28 tests run (4 role setups + 24 spec tests) and all pass.

## Implementation Notes

### The control matrix the builder renders

| Campaign status | Question state | Recorded answers | Controls |
|---|---|---|---|
| `DRAFT` / `ACTIVE` | live | 0 | `Edit`, `Retire`, `Delete`, move up/down |
| `DRAFT` / `ACTIVE` | live | ≥ 1 | `Edit`, `Retire`, move up/down; no `Delete`; "N recorded answers. Retiring keeps them." |
| `DRAFT` / `ACTIVE` | retired | any | none — `Retired` pill, title, type, options; no editor |
| `COMPLETED` / `CANCELLED` | live or retired | any | none; a "campaign is closed" note replaces the `Add question` button |

The move buttons are disabled at the ends of the live order. A retired row is
outside the live order and contributes no id to the order request: the service
requires exactly the live set (`invalid_question_order` otherwise), and a retired
question keeps the `sort_order` it had when it was retired.

### Confirmation copy

`Retire` with recorded answers: "This question has N recorded answers; retiring
keeps them and stops the question appearing in new call outcomes." `Retire` with
none: "The question stops appearing in new call outcomes and stays in the
campaign's history." `Delete` (zero responses only): "This question has no
responses, so deleting it loses nothing. This cannot be undone." Each is the
design system's `AlertDialog`, not `window.confirm`, so the consequence is
assertable by role and stated in the campaign's words.

### The no-status-question rule

Frame 279's first card is a RADIO question titled `Status?` whose option chips
are the 13 dispositions. The disposition is the only status in this product, so a
second, per-campaign status question is a defect: it would let the same campaign
record two contradictory answers and it would let an Admin reword the
dispositions. The builder seeds nothing, the type selector offers no status
shortcut, and the spec asserts both the absence of the `Status?` text and the
absence of `Confirmed`, so a later edit cannot quietly reintroduce the card.

### Where the response count comes from

`listCampaignQuestions` computes `responseCount` per question. Until Story 2.3
creates `dialer_survey_responses`, the helper treats the absent relation
(`42P01` / `PGRST205`) as an honest `0` — no response row can exist yet — so every
live question in this build renders the zero-response controls. The ≥ 1 branch is
implemented and unreachable, not unimplemented.

### The read and the ordering

`page.tsx` reads the campaign, then the survey with `includeRetired: true`, so a
retired question appears once as read-only history. Rows render in the service's
order (`sort_order`, then `created_at`), and the displayed number is the live
position (`1..n`) rather than `sort_order`, because `Delete` renumbers the live
set while a retired row keeps its old slot: an absolute `sort_order + 1` could
print two `1`s. A retired row renders no number at all.

### Tokens

| Element | Design | Shipped |
|---|---|---|
| Type pill | `#e2e8f0` fill, dark ink | `--muted` fill, `--grid-linked-fg` ink |
| `Required` pill | `#e8f5ec` fill, `#15803d` ink | `--success` mixed 12% into `--card`, `--success` ink |
| `Optional` pill | `#f2f4f7` fill | `--muted` fill, `--muted-foreground` ink |
| `Retired` pill | not drawn (UX-DR13) | `--border` outline, `--muted-foreground` ink |
| Option chip | white fill, `#e2e8f0` border | `--card` fill, `--border` outline |
| Question row | `#f8fafc` fill, `#e2e8f0` border | `--muted` mixed 35% into `--card`, `--border` outline |

The required/optional tints reuse the status pill's `color-mix` technique, so a
theme switch flips one token. No new palette entry was added.

### The delete grant

The API layer recorded that `service_role` held no `DELETE` on
`dialer_survey_questions` / `dialer_survey_options`, so a real delete ended in
`500 question_write_failed`. The schema layer's
`supabase/migrations/20261026000000_grant_dialer_survey_delete.sql` grants both,
and this spec is the first automated proof: the delete test observes `204`, the
row leaves the page and the API list is empty. Removing an option on edit uses
the same grant.

### The e2e fixture and cleanup

`e2e/fixtures/dialer-campaign.ts` is read-only here, so the spec owns its own
loopback-guarded `runLocalSql`: the service-role credential is read from the
app's env file at runtime, the target is asserted loopback with
`isLocalSupabaseUrl`, and the campaign id is UUID-checked before interpolation.
Cleanup runs `dialer_survey_options` → `dialer_survey_questions` →
`dialer_campaigns` in that order, because options cascade from a question and a
question restricts its campaign. Each test creates its own campaign through
`POST /api/dialer/admin/campaigns` and removes it in a `finally`, so no test
depends on another's order. Preconditions that are not the behaviour under test
(a first RADIO question, a second TEXT question) are created through the same
route the builder posts to.

## Spec Change Log

- No frozen intent changed. This layer is the UI half of Story 1.5; the service
  and route halves are `1-5-survey-builder-server.md` and
  `1-5-survey-builder-api.md`.

## Review Triage Log

## Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e campaign-` (the packet's VERIFICATION
  command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — `Monorepo guardrails passed.`, `[verify-dialer-route-coverage] All 7 route(s) covered by denial sweep.`, with the four pre-existing type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen are pre-existing and in files this layer did not touch.
- `pnpm test:e2e:list campaign-` — `Total: 28 tests in 7 files`.
- `pnpm test:e2e:list campaign-survey` — `Total: 13 tests in 5 files` (4 role setups + 9 spec tests), so the story's filter selects real tests.
- `pnpm test:e2e campaign-` — **PASS**, exit 0. `28 passed (1.1m)` — the four role setup projects plus twenty-four spec tests.
- `pnpm exec eslint components/campaign/campaign-survey-builder.tsx components/campaign/campaign-survey-types.ts "apps/folk/app/campaigns/[campaignId]/page.tsx" e2e/specs/campaign-survey.spec.ts` — no output, exit 0 (a targeted check before the full gate).

**Spec tests added (`campaign-survey.spec.ts`):**
- `the campaign survey — a new campaign › renders no seeded Status? question`
- `the survey builder — an Admin adding questions › adds a RADIO question with required options`
- `the survey builder — an Admin adding questions › rejects a choice question with no options in the server's words`
- `the survey builder — an Admin adding questions › adds a TEXT question as optional with no options`
- `the survey builder — an Admin editing and ordering › renames a question and keeps its position`
- `the survey builder — an Admin editing and ordering › moves a question up and the order survives a reload`
- `the survey builder — retire and delete › retires a question and leaves it read-only`
- `the survey builder — retire and delete › deletes a question with no responses`
- `the campaign detail — a Volunteer › is refused before the survey is read`

**Spec tests kept, unchanged:** the nine in `campaign-campaigns.spec.ts` and the
six in `campaign-surfaces.spec.ts` all pass inside the same run.

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0
  without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `campaign-`, and
  the full suite belongs to the join layer.
- `pnpm test:e2e:determinism` was not run. The repository defers it to Epic 4,
  Story 4.2; every row this spec creates is deleted, and the four dialer tables
  were confirmed back at zero rows after the run.
- `pnpm test:airtable-removal` was not run. It is a known pre-existing failure on
  this branch and is unrelated to these files.

**Post-run state:** `dialer_campaigns`, `dialer_survey_questions`,
`dialer_survey_options` and `dialer_callers` hold zero rows after the gated run.

## What this layer does not prove

- **The ≥ 1 response branch is implemented but unreachable.** No
  `dialer_survey_responses` relation exists until Story 2.3, so every question
  reads `responseCount = 0`. The missing `Delete`, the "Retiring keeps them" copy,
  the read-only type and the `409 question_has_responses` refusal are proven by
  code reading only; the first automated proof is Story 2.3's own surface.
- **Option removal and option reordering are implemented but not asserted.** The
  editor's `Remove option N` and `Move option N up/down` controls post a shortened
  or reordered option list; the spec adds and edits two option labels and proves
  the chips, not the removal path (which is also the batch that needed the
  `dialer_survey_options` delete grant).
- **The move controls' disabled ends are not asserted.** They are disabled at the
  first and last live position; the reorder test moves the second of two, so the
  ends are code-only.
- **The terminal-campaign read-only state is not asserted.** There is no spec row
  that completes a campaign and asserts the builder's controls disappear, and the
  server does not refuse the write anyway (Human Decision 2).
- **A second program's questions are not exercised.** The service scopes every
  read and write by `staff.programId`; the repo has no second-program staff
  fixture, so cross-program isolation is the service layer's contract, not this
  spec's.
- **`is_required` is rendered but not enforced anywhere.** The story says the
  marker is honest only because the disposition RPC will enforce it in Story 2.3;
  until then the marker is a promise the product has not yet kept, and the spec
  asserts only that it renders.
- **`question_retired`, `option_value_locked` and the duplicate-option refusals
  are not exercised in the browser.** The route layer's sweep owns the codes; this
  spec reaches the success paths and the one zero-option refusal.
- **Dark mode and the 390px layout were not checked at all.** No screenshot pass
  was made for this section, and no theme or mobile spec covers the campaign
  surfaces.
- **The unauthenticated `401` redirect on the detail page is not asserted.** It is
  unchanged from Story 1.4 and no spec in this filter covers it.

## Original story (v6)

As an Admin, Preacher or Assistant,
I want a free-form survey per campaign with ordered questions and options, enforced required answers, and retire-not-delete,
So that every caller records the same answers for this campaign and history survives later edits.

**Requirements:** FR8, FR9 · AD-12 · UX-DR13 · NFR8

**Design:** [`figcraft://node/212`](figcraft://node/212) (survey step,
`Add question`, `Next`).
**Design omission/defect:** the frame's redundant `Status?` survey card is
removed — the 13-chip disposition is the only status. Retire/Delete states are
not in the frame (UX-DR13).

**Acceptance Criteria:**

**Given** the builder
**Then** `Add question` offers `TEXT`, `DROPDOWN`, `RADIO`, `MULTI_SELECT` and `DATE`
**And** options can be added, edited and ordered
**And** the builder does not seed a status question.

**Given** a choice question with zero options
**When** it is saved
**Then** the request is rejected with a named validation error.

**Given** `is_required`
**Then** the builder renders the marker only because the RPC will enforce it in story 2.3
**And** it never renders a marker it does not enforce.

**Given** a question with at least one response
**Then** only Retire is offered; Delete is not
**And** retiring keeps the row and historical answers, and removes it from the builder and new dispositions.

**Given** a question with zero responses
**Then** Delete is offered and the control says it is safe.

**Given** a campaign in `DRAFT` or `ACTIVE`
**Then** the survey remains editable, subject to the response-driven retire rule; no status transition is required to edit it.

**Given** a second program
**Then** questions and options are program-scoped and never appear across programs.

**Test scope:** `pnpm test:static`; `pnpm test:e2e campaign-survey`. Do **not**
re-test the disposition's survey rendering here; story 2.3 owns it.

---

Free-form survey questions and options per campaign, choice questions rejected with zero options, required markers backed by RPC enforcement, retire-not-delete for questions with responses, and program scoping.

**Dispatch notes (v6):**

DESIGN LINKS (1 frame in campaign.figcraft): figcraft://node/212
Read SPEC.md CAP-2 and the survey-builder constraint, ARCHITECTURE-SPINE.md AD-12, data-model.md dialer_survey_questions/options, ux-flows.md §10 and §10a, design-coverage.md, and epics.md Story 1.5.
DESIGN: frame 212 owns the builder. Its former Status? survey card was removed on purpose: the 13-chip disposition is the only status, and the builder must not seed a second status question. Retire/Delete states are not drawn — implement them from ux-flows §10a (UX-DR13).
OPTIONS ARE A CHILD TABLE, not a comma-separated string. A label may contain a comma; value is the stable key so a rename does not orphan answers. A DROPDOWN/RADIO/MULTI_SELECT question with zero options is rejected at save time. is_required is enforced by the disposition RPC in Story 2.3; render the marker only because it will be enforced.
Survey edits are allowed while DRAFT and while ACTIVE. Once a question has responses, Retire only; Delete is offered only at zero responses and says so. A retired question keeps its rows, historical answers and export.
Verify: pnpm test:static; pnpm test:e2e campaign-survey. Do NOT test the disposition survey here; Story 2.3 owns it.

## Prior builds

### 1-5-survey-builder-api.md

```yaml
title: 'Survey builder API routes'
type: 'feature'
created: '2026-10-26'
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

**Problem:** `lib/dialer/surveys.ts` can list, create, edit, order, retire and delete a campaign's survey, but nothing in the app reaches it. Without HTTP routes the builder would import a `server-only` module into a client graph and re-invent the admin gate, the `includeRetired` switch, the option-set body shape and the retire/delete distinction on every surface. The denial sweep also has no row shape for a route nested two dynamic segments deep under a route that already exists.

**Approach:** Four route files under `/api/dialer/admin/campaigns/[campaignId]/questions` as thin delegates over the service: `GET`/`POST` on the collection, `PATCH`/`DELETE` on one question, `POST` on its retire, `POST` on the static `order` segment. Every handler is `force-dynamic`, resolves `getStaffContext()` before the body, reads the body through the shared `readJsonBody` (`400 invalid_body`, never a 500), and funnels every throw through `dialerErrorResponse`. The sweep gains six rows, and its owner case resolves `url` lazily against a campaign created for the file, because the service resolves the campaign before it validates anything.

##### Boundaries & Constraints

**Always:**
- Every handler declares `export const dynamic = "force-dynamic"`, calls `await getStaffContext()` first, and returns `dialerErrorResponse(error)` from its catch.
- The gate is the service's own `requireCampaignAdmin` (AD-2), reached through the six operations. The routes add no role logic of their own.
- `GET` the collection answers `200 { questions }`, with `includeRetired=true` forwarded from the query string; `POST` answers `201 { question }`; `PATCH` answers `200 { question }`; `POST /retire` answers `200 { question }`; `POST /order` answers `200 { questions }`; `DELETE` answers `204` with no body.
- Next 16's dynamic `params` is a Promise: `const { campaignId, questionId } = await context.params`.
- Every route file has a sweep row whose `route:` is exactly the guardrail's directory-derived path, brackets included. `[questionId]` carries two rows (`PATCH`, `DELETE`).
- A body that is not a JSON object is `400 invalid_body` through `_lib/request-body.ts`, not a route-local parse.

**Never:**
- No create-field, option, order or retire validation in a route. The service owns every named error; the route forwards the fields and lets them surface.
- No `/api/dialer/caller/**` route in this story.
- No status gate on survey edits. `DRAFT`/`ACTIVE` editability is a positive rule from AD-12, and no text says what `COMPLETED`/`CANCELLED` must do — the routes do not invent it.
- The sweep never creates a question. A question would make the fixture campaign's cleanup `DELETE` fail (`dialer_survey_questions.campaign_id` is `ON DELETE RESTRICT`), and no sweep row needs one.
- Do not fork `sweepRoute`. One helper, two shapes (`kind: "caller"` / `kind: "admin"`).
- Do not edit `lib/**`, `components/**`, `apps/folk/app/campaigns/**`, `public/sw.js`, the proxies or the migrations.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| List as an admin | Admin session, campaign in the program | `200 { questions: [...] }`, live questions only | — |
| List with history | `?includeRetired=true` | Retired rows included | — |
| List as a Volunteer | Volunteer session | No read issued | `403 forbidden`, JSON body |
| List with no session | No cookie | No staff context resolved | `401` |
| List an absent campaign | Valid UUID with no row | No survey read issued | `404 campaign_not_found` |
| Create, valid body | `{ questionTitle, questionType, isRequired?, options? }` | `201 { question }`, service rules applied | — |
| Create, `{}` | Empty object | No insert | `400 invalid_question_title` |
| Create, choice with zero options | `questionType: "DROPDOWN"`, no `options` | No insert | `400 options_required` |
| Create, explicit empty options | `options: []` on `RADIO`/`MULTI_SELECT` | No insert | `400 options_required` |
| Create, options on `TEXT` | `options: [{ label }]` | No insert | `400 options_not_allowed` |
| Create, prototype-key type | `questionType: "constructor"` | No insert | `400 invalid_question_type` |
| Create, malformed JSON | `{not json`, `[]`, `null` | No parse result reaches the service | `400 invalid_body` |
| Create as a Volunteer | Valid body | Refused before the body or the campaign is read | `403 forbidden` |
| Update one | `{ questionTitle? , questionType?, isRequired?, options? }` | `200 { question }` | `400`/`409` codes from the service |
| Update an absent question | Valid UUID with no row | Nothing written | `404 question_not_found` |
| Update a retired question | `retired_at` set | Nothing written | `409 question_retired` |
| Delete a question with no responses | Valid id, `responseCount = 0` | `204`, no body | — |
| Delete a question with responses | `responseCount > 0` | No delete | `409 question_has_responses` |
| Delete an absent question | Valid UUID with no row | Nothing deleted | `404 question_not_found` |
| Retire a question | Valid id | `200 { question }`, `retiredAt` set; row and answers kept | — |
| Retire an already-retired question | `retired_at` set | `200 { question }`, no write | — |
| Reorder, full live set | `{ orderedIds: [...] }`, every live id once | `200 { questions }` in the new order | — |
| Reorder, missing/extra/duplicate id | Subset, unknown id, repeat | No write | `400 invalid_question_order` |
| Reorder, `{}` | No `orderedIds` | No write | `400 invalid_question_order` |
| Any route as a Volunteer | Volunteer session | Refused before the body or the id is read | `403 forbidden`, JSON body |

##### Human Decisions

1. **The six owner rows need a real campaign, so the sweep owns a fixture campaign.** `lib/dialer/surveys.ts` resolves the campaign with `getCampaign` before every validation, so an absent campaign id makes `GET`/`POST`/`order` answer `404 campaign_not_found` — never `200` or `400`. Pinning `404` on those three rows would only re-prove that the gate admits an Admin, which all six rows already share. The file therefore creates one DRAFT campaign in `beforeAll` through the admin route and removes it in `afterAll`; no question is ever created.
2. **`url` accepts a resolver.** The campaign id exists only after `beforeAll`, while `sweepRoute` builds its request path at module load. `url` now takes `string | (() => string)`, and the request path is resolved per request. The guardrail only parses `route:`, so its contract is unchanged and no assertion was weakened.
3. **The fixture campaign is removed through the local SQL endpoint.** `service_role` holds SELECT/INSERT/UPDATE on `dialer_campaigns` and no DELETE (AD-12 grants no delete), so PostgREST cannot remove the row. The cleanup reuses `campaign-campaigns.spec.ts`'s pattern: service-role credentials read from the app env file, the target asserted loopback, the id UUID-checked before interpolation.
4. **The `POST` owner case is `{}` → `400`, not a created question.** It proves the gate admits an Admin and the service's own title refusal, and the shared database is untouched. A created question would also block the fixture campaign's `ON DELETE RESTRICT` cleanup.
5. **`DELETE` answers `204` with no body.** The route has nothing to return, and the builder reads the refusal (`409 question_has_responses`) as the signal to offer Retire (UX-DR13).
6. **`order` is a static segment, and the sibling `[questionId]` cannot shadow it.** The App Router ranks a static segment above a dynamic one, and `[questionId]/route.ts` exports only `PATCH` and `DELETE`, so no method collision exists either way.
7. **The payload contracts sit beside the rows, not inside them.** The zero-option refusal, the options-on-`TEXT` refusal, the prototype-key type refusal and the list envelope are one route family's contract, not the three-case population gate; `sweepRoute` stays one helper with two shapes.

</frozen-after-approval>

##### Code Map

- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/questions/route.ts` — `GET` list (with `includeRetired`), `POST` create.
- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/questions/[questionId]/route.ts` — `PATCH` update, `DELETE` 204.
- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/questions/[questionId]/retire/route.ts` — `POST` retire.
- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/questions/order/route.ts` — `POST` reorder.
- `apps/folk/app/api/dialer/_lib/request-body.ts` — the JSON-object body reader, reused unchanged.
- `e2e/specs/dialer-route-sweep.spec.ts` — six new admin rows, the lazy `url` resolver, the file's fixture campaign, and the survey payload contracts.
- `e2e/fixtures/dialer-campaign.ts` — `createDisposableCampaign`, `deleteDisposableCampaign`.
- `scripts/verify-dialer-route-coverage.mjs` — read-only here; it needed no change (`All 7 route(s) covered`).
- `lib/dialer/surveys.ts` — `listCampaignQuestions`, `createQuestion`, `updateQuestion`, `reorderQuestions`, `retireQuestion`, `deleteQuestion` (read-only here).
- `lib/dialer/scope.ts` — `dialerErrorResponse` (read-only here).
- `lib/authz.ts` — `getStaffContext`, `AuthzError`, `authzErrorResponse` (read-only here).

##### Tasks & Acceptance

**Execution:**
- [x] `.../questions/route.ts` — list and create.
- [x] `.../questions/[questionId]/route.ts` — update and delete.
- [x] `.../questions/[questionId]/retire/route.ts` — retire.
- [x] `.../questions/order/route.ts` — reorder.
- [x] `e2e/fixtures/dialer-campaign.ts` — the disposable campaign the owner rows read.
- [x] `e2e/specs/dialer-route-sweep.spec.ts` — six rows, lazy `url`, payload contracts.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-5-survey-builder-api.md` — this record.

**Acceptance Criteria:**
- Given an Admin, when they `GET /api/dialer/admin/campaigns/[campaignId]/questions`, then the answer is `200 { questions }` for that campaign, live rows only unless `includeRetired=true`.
- Given a Volunteer, when they call any of the four route files, then the answer is `403` with a JSON `code` before any read or write.
- Given no session, when any route is called, then the answer is `401` regardless of the body or the ids.
- Given a choice question with no options, when it is posted, then the answer is `400 options_required` and nothing is written.
- Given `{ questionType: "constructor" }`, then the answer is `400 invalid_question_type`, never a 500.
- Given `POST .../questions/order` with `{}`, then the answer is `400 invalid_question_order`.
- Given an absent question id under a real campaign, when it is patched, deleted or retired, then the answer is `404 question_not_found`.
- Given `pnpm test:e2e dialer-route`, then 44 tests run (4 role setups + 40 spec tests) and all pass.

##### Implementation Notes

###### Route table

| Method | Path | Gate | Success | Refusals |
|---|---|---|---|---|
| `GET` | `/api/dialer/admin/campaigns/[campaignId]/questions` | `getStaffContext()` → `requireCampaignAdmin` inside `listCampaignQuestions` | `200 { questions }` | `401`; `403 forbidden`; `404 campaign_not_found`; `500 question_read_failed` / `option_read_failed` / `response_count_*` / `survey_list_truncated` |
| `POST` | `.../questions` | same, inside `createQuestion` | `201 { question }` | `401`; `403`; `400 invalid_body`; `400 invalid_question_title` / `invalid_question_type` / `invalid_is_required` / `invalid_options` / `invalid_option_*` / `options_required` / `options_not_allowed` / `duplicate_option_*`; `404 campaign_not_found`; `500 question_write_*` |
| `PATCH` | `.../questions/[questionId]` | same, inside `updateQuestion` | `200 { question }` | `401`; `403`; `400 invalid_body` + the create set; `404 campaign_not_found` / `question_not_found`; `409 question_retired` / `question_type_locked` / `option_value_locked`; `500 question_write_failed` / `option_write_failed` |
| `DELETE` | `.../questions/[questionId]` | same, inside `deleteQuestion` | `204` no body | `401`; `403`; `404 campaign_not_found` / `question_not_found`; `409 question_has_responses`; `500 question_write_failed` / `question_reorder_failed` |
| `POST` | `.../questions/[questionId]/retire` | same, inside `retireQuestion` | `200 { question }` with `retiredAt` | `401`; `403`; `404 campaign_not_found` / `question_not_found`; `500 question_write_failed` |
| `POST` | `.../questions/order` | same, inside `reorderQuestions` | `200 { questions }` | `401`; `403`; `400 invalid_body` / `invalid_question_order`; `404 campaign_not_found`; `500 question_reorder_failed` |

There is no `/api/dialer/caller/**` route in this story.

###### Sweep rows

| Method | `route:` (guardrail) | `url:` (request) | Owner statuses | Why that status |
|---|---|---|---|---|
| `GET` | `.../[campaignId]/questions` | fixture campaign `/questions` | `[200]` | the list envelope for a campaign with no questions |
| `POST` | `.../[campaignId]/questions` | fixture campaign `/questions`, body `{}` | `[400]` | `invalid_question_title`; the gate admits the owner and nothing is written |
| `PATCH` | `.../[campaignId]/questions/[questionId]` | fixture campaign + absent question, `{ questionTitle: "x" }` | `[404]` | `question_not_found` under a campaign that exists |
| `DELETE` | `.../[campaignId]/questions/[questionId]` | fixture campaign + absent question | `[404]` | `question_not_found` |
| `POST` | `.../[campaignId]/questions/[questionId]/retire` | fixture campaign + absent question | `[404]` | `question_not_found` |
| `POST` | `.../[campaignId]/questions/order` | fixture campaign `/order`, body `{}` | `[400]` | `invalid_question_order`; no write |

The fixture campaign is created once per file and deleted in `afterAll`. Post-run counts are `dialer_campaigns = 0`, `dialer_survey_questions = 0`, `dialer_survey_options = 0`.

###### The `DELETE` grant defect (outside this layer's scope)

`supabase/migrations/20261025000000_create_dialer_tables.sql` revokes `ALL` on `dialer_survey_questions` and `dialer_survey_options` from `service_role` and grants back only `SELECT, INSERT, UPDATE`. The service-role client bypasses RLS but not table privileges, so:

- `deleteQuestion` on a real zero-response question ends in `500 question_write_failed` (`42501`), not `204`. Observed by a one-off probe against the local dev server.
- `updateQuestion` that removes an option ends in `500 option_write_failed`.
- `rollbackQuestionInsert` cannot roll back a failed option insert, so that path reports `500 question_write_rollback_failed` with the leftover question id.

The routes are correct as thin delegates; the fix is a migration grant (or a SECURITY DEFINER function), which `supabase/migrations/**` owns. Recorded as debt, not worked around here.

###### What this layer does not prove

- **Create, update and retire success are unproven by the gate.** No test creates a question: the sweep's `POST` is a `400` refusal, and a created question would block the fixture campaign's `ON DELETE RESTRICT` cleanup. The `201 { question }`, `PATCH 200`, `retire 200` and reorder success paths are proven by code reading and by the one-off probe below, not by an automated assertion. The UI layer's `campaign-survey` spec is the natural owner; it can clean up through `/pg/query`.
- **`DELETE 204` is currently unreachable** for a real question — see the grant defect above. The automated row only proves the `404` arm.
- **Campaign status is not consulted.** Survey edits are allowed on a `COMPLETED` or `CANCELLED` campaign because no rule says otherwise (inherited from the server layer's Decision 9). If the UI must refuse the builder for a terminal campaign, that gate does not exist server-side yet.
- **`pnpm test:e2e campaign-survey` matches no tests.** The story's test-scope line names a spec the UI layer has not written; the packet's own filter is `dialer-route`, which is what this layer ran.
- `pnpm test:e2e:determinism` was not run. The repository defers it to Story 4.2; this spec creates and removes one campaign per run and depends on no other spec's leftovers.

##### Spec Change Log

##### Review Triage Log

##### Verification

**Commands run:**
- `pnpm test:static && pnpm test:e2e dialer-route` (the packet's VERIFICATION command, chained) — **PASS**, exit 0.
- `pnpm test:static` — **PASS**, exit 0.
  - `pnpm guardrails` — `[verify-dialer-route-coverage] All 7 route(s) covered by denial sweep.` and `Monorepo guardrails passed.`, with the same four pre-existing type-import warnings.
  - `pnpm typecheck:workspace` — all six workspace projects `Done`. `apps/folk/.next/dev/types/validator.ts` names all four new routes as `RouteHandlerConfig<"...">`.
  - `pnpm lint` — `✖ 16 problems (0 errors, 16 warnings)`; all sixteen warnings are pre-existing and in files this layer did not touch.
- `pnpm test:e2e:list dialer-route` was not needed: the run itself reported its scope.
- `pnpm test:e2e dialer-route` — **PASS**, exit 0. `44 passed (26.7s)` — the four role setup projects plus forty spec tests.

**One-off manual probe (not part of the gate):** the local dev server was booted on `127.0.0.1:3000`, the seeded Admin `storageState` cookie was replayed, and the server was stopped afterwards. Observed: `POST /api/dialer/admin/campaigns` → `201`; `POST .../questions` with `{ questionTitle: "Notes", questionType: "TEXT" }` → `201` with the question DTO; `POST .../questions/<id>/retire` → `200` with `retiredAt` set; `DELETE .../questions/<id>` → **`500 {"error":"Unable to delete the question.","code":"question_write_failed"}`** — the grant defect above. The campaign and its question were then removed through the local SQL endpoint, and the three tables were confirmed back at zero rows.

**Spec tests added:**
- `Denial sweep: GET /api/dialer/admin/campaigns/[campaignId]/questions — {unauthenticated, non-owner (volunteer), owner (admin)}`
- `Denial sweep: POST /api/dialer/admin/campaigns/[campaignId]/questions — {…}`
- `Denial sweep: PATCH /api/dialer/admin/campaigns/[campaignId]/questions/[questionId] — {…}`
- `Denial sweep: DELETE /api/dialer/admin/campaigns/[campaignId]/questions/[questionId] — {…}`
- `Denial sweep: POST /api/dialer/admin/campaigns/[campaignId]/questions/[questionId]/retire — {…}`
- `Denial sweep: POST /api/dialer/admin/campaigns/[campaignId]/questions/order — {…}`
- `Campaign survey list envelope › is `{ questions }` for a campaign with none, with and without retired rows`
- `Campaign survey create: the option rule › is a 400 options_required for a choice question with no options`
- `Campaign survey create: the option rule › is a 400 options_required for an explicitly empty options list`
- `Campaign survey create: the option rule › is a 400 options_not_allowed for options on a TEXT question`
- `Campaign survey create: the option rule › is a 400 invalid_question_type for an Object.prototype key`

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- The full `pnpm test:e2e` was not run. The packet's filter is `dialer-route`, and the full suite belongs to the join layer.
- `pnpm test:e2e campaign-survey` was not run: it selects no tests (see above).
- `pnpm test:e2e:determinism` was not run — see "What this layer does not prove".

**Post-run state:** `dialer_campaigns`, `dialer_survey_questions` and `dialer_survey_options` hold zero rows after both the gated run and the manual probe.

**Scope note:** this story record sits at
`_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-5-survey-builder-api.md`,
which the packet's ALLOWED SCOPE does not list (the schema and server layers both list it;
the api layer's entry in `.hedgehog/core.yaml` omits it). `hedgehog verify` therefore needs
the path granted before it runs:

```bash
hedgehog override add STORY-1-5-SURVEY-BUILDER-API \
  --scope '_bmad-output/initiative-folk-hkmc/tickets/**' \
  --reason 'api layer records its story beside the code, as every prior layer did'
```

### 1-5-survey-builder-server.md

```yaml
title: 'Survey builder service layer'
type: 'feature'
created: '2026-10-26'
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

**Problem:** `dialer_survey_questions` and `dialer_survey_options` exist, but nothing in the server layer can read, create, edit, order, retire or delete a campaign's survey. Without that service, the survey routes and the builder page would each re-implement the same program filter, the choice/option rules, the retire-not-delete rule, and the response-count read that decides which of Retire and Delete a question offers — and Story 2.3's response table does not exist yet, so the count has to answer honestly before the relation is created.

**Approach:** Add one server-only module, `lib/dialer/surveys.ts`, with six operations: list a campaign's questions with their ordered options and response counts, create a question with its options, update a question and replace its option set, reorder the live questions, retire a question, and delete a question that has no responses. Every operation opens with `requireCampaignAdmin`, resolves the campaign through the campaign service so a missing or foreign campaign keeps its `404 campaign_not_found` shape, filters every read and write by `program_id` and `campaign_id`, and returns camelCase DTOs. No question is seeded, and no route, page or disposition write is added.

##### Boundaries & Constraints

**Always:**
- Every operation calls `requireCampaignAdmin(staff)` first, so a Volunteer is refused before any read or write, including for a malformed id.
- The campaign is resolved with `getCampaign(staff, campaignId)` from `lib/dialer/campaigns.ts`, so a malformed id, a missing campaign and another program's campaign are all `404 campaign_not_found` with the existing message. A survey read failure of that campaign stays `500 campaign_read_failed`.
- Every question read and write is filtered by `program_id` and `campaign_id`; every option read and write is filtered by `program_id` and the question id. The service-role client bypasses RLS, so the predicate is the enforcement.
- `listCampaignQuestions` orders by `sort_order`, then `created_at`, then `id`; options are ordered by `sort_order`, then `id`. List reads page through `lib/supabase/paging.ts` (AD-16) and throw rather than return a short list.
- `createQuestion` inserts `sort_order = max(sort_order) + 1` across the whole campaign, including retired rows, so a new question lands at the end of the live order.
- `questionTitle` is trimmed, 1–200 characters. `isRequired` defaults to `true` only when the key is absent; `null` is invalid. `questionType` is one of exactly `TEXT`, `DROPDOWN`, `RADIO`, `MULTI_SELECT`, `DATE`, checked with an own-key test so `"constructor"` is a `400`, not a `500`.
- `DROPDOWN`, `RADIO` and `MULTI_SELECT` require at least one option; a zero-option choice question is `400 options_required`. `TEXT` and `DATE` accept no options. An empty array is "no options".
- Each option label is trimmed, 1–120 characters, unique within the question. Each option value is trimmed, 1–120 characters, unique within the question, derived from the label by a lowercase slug unless supplied.
- `updateQuestion` replaces the option set by id: matched ids are updated, unknown ids are inserted, stored ids missing from the list are deleted. `reorderQuestions` takes the exact live question set as a permutation and writes `sort_order` 0..n-1.
- A type change is allowed only while `responseCount === 0`; after the first response it is `409 question_type_locked`. A retired question is read-only: `updateQuestion` is `409 question_retired`.
- `retireQuestion` sets `retired_at` and never deletes. `deleteQuestion` is allowed only at `responseCount === 0`; otherwise `409 question_has_responses`. A deleted question's options go with it through `ON DELETE CASCADE`, and the remaining live questions are renumbered 0..n-1.
- The module is `import "server-only"`, uses double quotes, `@/*` alias imports, the service-role client, and `Database` row aliases.

**Never:**
- Do not seed a status question. The 13-chip disposition is the only status; the builder owns free-form questions only.
- Do not write a disposition, a response, or any `dialer_survey_responses` row. Story 2.3 owns that table and the RPC.
- Do not add an `/api` route, a page, a component, or a migration. No `dialer_survey_responses` table is created here.
- Do not invent a campaign-status gate. `DRAFT`/`ACTIVE` editability is a positive rule; no text says what `COMPLETED`/`CANCELLED` must do.
- Do not delete a campaign or a question that has responses. There is no hard-delete path for either.
- Do not return `null` for a response count. Absent relation and zero responses both mean `0`.
- Do not edit `apps/**`, `e2e/**`, `components/**`, `package.json` or `playwright.config.ts`.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| List, no questions | Admin in a program, campaign with zero rows | `[]` | — |
| List, mixed order | Questions with duplicate/absent `sort_order` values | Ordered by `sort_order`, then `created_at`, then `id` | — |
| List, retired present | One live, one retired question | Retired row omitted by default | — |
| List, history requested | `{ includeRetired: true }` | Both rows, each with options and `responseCount` | — |
| List, options | Choice question with three options | Options in `sort_order`, then id; labels may contain commas | — |
| List as a Volunteer | Active staff session, role `Volunteer` | No read attempted | `403 forbidden` |
| List a missing, foreign or malformed campaign | Unknown id, another program's id, `"abc"` | No survey read issued | `404 campaign_not_found` |
| List a campaign that vanished mid-read | PostgREST read error | No partial list | `500 campaign_read_failed` |
| List more than one page | More than 1,000 questions or options | Pages concatenated; a full final page at the budget throws | `500 survey_list_truncated`, `500 question_read_failed`, `500 option_read_failed` |
| Create, TEXT | `{ questionTitle, questionType: "TEXT" }` | Row with `is_required = true`, `sort_order = max + 1`, no options | — |
| Create, DATE, optional | `isRequired: false`, no options | Row with `is_required = false`, no options | — |
| Create, choice with options | `RADIO` + two labels | Question and both options in one save; values are slugs | — |
| Create, choice with no options | `DROPDOWN` with absent or `[]` options | No insert attempted | `400 options_required` |
| Create, TEXT with options | `TEXT` + one option | No insert attempted | `400 options_not_allowed` |
| Create, blank or long title | `""`, `"   "`, 201 characters, non-string | No insert attempted | `400 invalid_question_title` |
| Create, unknown type | `"CHOICE"`, `"constructor"`, non-string | No insert attempted | `400 invalid_question_type` |
| Create, bad required flag | `"true"`, `null`, `1` | No insert attempted | `400 invalid_is_required` |
| Create, options not a list | `"a,b"`, `{}` | No insert attempted | `400 invalid_options` |
| Create, blank or long label | `""`, 121 characters, non-string | No insert attempted | `400 invalid_option_label` |
| Create, blank or long value | `""`, 121 characters | No insert attempted | `400 invalid_option_value` |
| Create, duplicate label | `"Yes"` twice | No insert attempted | `400 duplicate_option_label` |
| Create, slug collision | `"Yes!"` then `"Yes?"` (both `yes`) | No insert attempted; the value is named | `400 duplicate_option_value` |
| Create, option carries an id | `{ id, label }` | No insert attempted | `400 invalid_option_id` |
| Create, question insert rejected | Any question write error | No row returned | `500 question_write_failed` |
| Create, option insert rejected | Any option write error, compensation succeeds | Question and options removed | `500 question_write_rolled_back` |
| Create, compensation also fails | Question delete rejected | The message names the leftover question id | `500 question_write_rollback_failed` |
| Update, title and required | New title, `isRequired: false` | Row updated; type and options unchanged | — |
| Update, rename an option | Existing id, new label, no value | Label changes; stored value survives | — |
| Update, replace the set | Two stored ids kept, one removed, one new | Matched updated, new inserted, removed deleted, order 0..n-1 | — |
| Update, change a stored value | Existing id with a different `value` | No write | `409 option_value_locked` |
| Update, foreign option id | An id from another question | No write | `400 invalid_option_id` |
| Update, choice to zero options | `options: []` on `RADIO` | No write | `400 options_required` |
| Update, choice to TEXT | `questionType: "TEXT"`, `options: []` | Type and options written; options removed | — |
| Update, choice to TEXT without options | `questionType: "TEXT"`, options absent, stored options exist | No write; the empty list is required explicitly | `400 options_not_allowed` |
| Update, TEXT with options | `options` non-empty | No write | `400 options_not_allowed` |
| Update, type change before any response | `responseCount = 0`, new type | Type written once the option set matches | — |
| Update, type change after a response | `responseCount > 0`, new type | No write | `409 question_type_locked` |
| Update, retired question | `retired_at` set | No write | `409 question_retired` |
| Update, vanished question | Read succeeds, row deleted before the update | The final read answers | `404 question_not_found` |
| Update, option write rejected | Any option write error | No retry | `500 option_write_failed`, message says the question may be partially updated |
| Reorder, full live set | Every live id exactly once | `sort_order` 0..n-1; the reordered DTO list | — |
| Reorder, missing or extra id | A subset, an unknown id, a retired id | No write | `400 invalid_question_order` |
| Reorder, duplicate id | The same id twice | No write | `400 invalid_question_order` |
| Reorder, write rejected | Any order update error | No retry | `500 question_reorder_failed`, message says the order may be partial |
| Retire a live question | `responseCount` any value | `retired_at` set; options and history stay; not listed by default | — |
| Retire an already-retired question | `retired_at` already set | The row returned unchanged, no write | — |
| Retire a missing question | Unknown or malformed id | No write | `404 question_not_found` |
| Delete with zero responses | `responseCount = 0` | Row and options deleted; live questions renumbered | — |
| Delete with responses | `responseCount > 0` | No delete; message names the count and Retire | `409 question_has_responses` |
| Delete a retired question with zero responses | `retired_at` set, no responses | Allowed | — |
| Delete, row vanished | Row deleted between read and delete | Nothing to renumber | `404 question_not_found` |
| Delete, renumber fails | Delete succeeds, an order write fails | Question stays deleted | `500 question_reorder_failed`, message says the deletion stands |
| Count with the response relation absent | PostgREST `PGRST205` or Postgres `42P01` | `0` for every question | — |
| Count with the relation present | Response rows per question | Exact `responseCount` per question | — |
| Count read fails otherwise | Any other PostgREST error | No question list returned | `500 response_count_read_failed` |
| Count read truncated | A full final page at the page budget | No short count returned | `500 response_count_truncated` |

##### Human Decisions

1. **Retire is idempotent, not a conflict.** Retiring an already-retired question returns the row unchanged instead of `409`; a double-clicked Retire control is not an error, and the read-only rule is still enforced by `updateQuestion`'s `409 question_retired`. The alternative — `409` on the second call — is what this layer would have to do to make Retire look like a state transition, and nothing in the story asks for that.
2. **Reorder requires the exact live set, not a subset.** A partial list cannot produce contiguous `sort_order` without inventing where the omitted questions go. The builder holds the whole list, so it sends the whole list; anything else is `400 invalid_question_order`.
3. **An option's `value` is immutable once stored.** A rename that omits `value` inherits the stored value, which is what makes "rename the label, keep the answers" true. Supplying a different value for an existing id is `409 option_value_locked` rather than a silent write that would orphan recorded answers.
4. **Slug collisions are refused, not suffixed.** Two labels that slug to the same value (`"Yes!"`, `"Yes?"`) are `400 duplicate_option_value`; the message names the value. An automatic `-2` suffix would make the stable key depend on sibling order, which is exactly what the child table exists to avoid. The client can supply explicit values.
5. **Only `undefined` takes the `isRequired` default.** A clear of the required flag is `false`; a malformed value (`null`, `"true"`) is `400`. This mirrors the campaign service's default rule.
6. **Changing a question to `TEXT`/`DATE` requires an explicit empty options list.** The options are deleted only when the request says so, instead of inferring a destructive write from a type change. `TEXT`/`DATE` with stored options and no `options` key is `400 options_not_allowed` with the fix in the message.
7. **Delete is gated by responses, not by retirement.** A retired question with zero responses is still deletable; UX-DR13 offers Delete only for a question with no responses, and retirement does not create history by itself.
8. **Delete renumbers the live questions only.** Retired rows keep the `sort_order` they had when retired; they are outside the live order and are listed separately with `includeRetired`. When a retired row is included, it may interleave with live rows and is ordered by `sort_order`, then `created_at`.
9. **Campaign status is not consulted.** The story says survey edits remain allowed in `DRAFT` and `ACTIVE`; it does not say `COMPLETED`/`CANCELLED` must refuse them. This layer does not invent that gate — the API and UI layers own the decision whether to render the builder for a terminal campaign, and this limitation is reported below.
10. **The response count is honest before the table exists.** `PGRST205`/`42P01` means the relation is absent; no response row can exist, so `0` is a true count. The table is not created here; Story 2.3 creates it with the disposition RPC.

</frozen-after-approval>

##### Code Map

- `lib/dialer/surveys.ts` — the six operations, the question/option DTOs, the input types, the type guards, the slug/value rule, the response-count helper, the compensating delete and the order writer.
- `lib/dialer/campaigns.ts` — `getCampaign`, reused as the campaign existence and program-scope check (read-only here).
- `lib/dialer/scope.ts` — `requireCampaignAdmin`, the gate every operation applies (read-only here).
- `lib/supabase/paging.ts` — `collectPagedRows`, AD-16's shared pager, used by every list and count read (read-only here).
- `lib/supabase/admin.ts` — `createSupabaseAdminClient`, the service-role client (read-only here).
- `lib/supabase/types.ts` — the generated `dialer_survey_questions` and `dialer_survey_options` row aliases (read-only here).
- `lib/authz.ts` — `AuthzError` and `StaffContext` (read-only here).
- `supabase/migrations/20261025000000_create_dialer_tables.sql` — the column set, the `question_type` CHECK and the two `ON DELETE` rules this layer writes against (read-only here).
- `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-5-survey-builder-server.md` — this record.

##### Tasks & Acceptance

**Execution:**
- [x] `lib/dialer/surveys.ts` — `listCampaignQuestions`, `createQuestion`, `updateQuestion`, `reorderQuestions`, `retireQuestion`, `deleteQuestion`.
- [x] `lib/dialer/surveys.ts` — field and option validation, slug-derived values, and the type × options rule.
- [x] `lib/dialer/surveys.ts` — the response-count helper with the absent-relation answer.
- [x] `lib/dialer/surveys.ts` — the compensating delete for a failed option insert, and the renumber writer.
- [x] `_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/stories/1-5-survey-builder-server.md` — this record.

**Acceptance Criteria:**
- Given an admin, when they list a campaign's survey, then live questions come back in order with their ordered options and an exact `responseCount`, and retired questions appear only when asked for.
- Given a missing, foreign or malformed campaign id, when any survey operation runs, then the answer is `404 campaign_not_found`.
- Given a choice question with zero options, when it is created or updated, then the request is refused with `400 options_required` and nothing is written.
- Given a question with responses, when its type is changed, then `409 question_type_locked` and no write; before any response the change is allowed once the option set matches.
- Given a question with responses, when Delete is attempted, then `409 question_has_responses`; Retire sets `retired_at` and keeps the row, its options and its answers.
- Given a question with zero responses, when Delete is attempted, then the row and its options are removed and the live order is renumbered.
- Given a Volunteer, when any operation runs, then `403 forbidden` before a read or write.

##### Implementation Notes

###### Exported surface

| Export | Signature |
|---|---|
| `SurveyQuestionType` | `"TEXT" \| "DROPDOWN" \| "RADIO" \| "MULTI_SELECT" \| "DATE"` |
| `SurveyQuestionRow` | `Database["public"]["Tables"]["dialer_survey_questions"]["Row"]` |
| `SurveyOptionRow` | `Database["public"]["Tables"]["dialer_survey_options"]["Row"]` |
| `SurveyOption` | `{ id; label; value; sortOrder }` |
| `SurveyQuestion` | `{ id; campaignId; questionTitle; questionType; sortOrder; isRequired; retiredAt; responseCount; options; createdAt; updatedAt }` |
| `SurveyOptionInput` | `{ id?; label; value? }` |
| `CreateQuestionInput` | `{ questionTitle; questionType; isRequired?; options? }` |
| `UpdateQuestionInput` | `{ questionTitle?; questionType?; isRequired?; options? }` |
| `ListCampaignQuestionsOptions` | `{ includeRetired? }` |
| `listCampaignQuestions` | `(staff, campaignId, options?) => Promise<SurveyQuestion[]>` |
| `createQuestion` | `(staff, campaignId, input) => Promise<SurveyQuestion>` |
| `updateQuestion` | `(staff, campaignId, questionId, input) => Promise<SurveyQuestion>` |
| `reorderQuestions` | `(staff, campaignId, orderedIds: string[]) => Promise<SurveyQuestion[]>` |
| `retireQuestion` | `(staff, campaignId, questionId) => Promise<SurveyQuestion>` |
| `deleteQuestion` | `(staff, campaignId, questionId) => Promise<void>` |

###### Validation matrix

| Effective type | Options in the request | Stored options | Create | Update |
|---|---|---|---|---|
| `TEXT`, `DATE` | absent | 0 | accepted | accepted |
| `TEXT`, `DATE` | absent | > 0 | — | `400 options_not_allowed` "send an empty list" |
| `TEXT`, `DATE` | `[]` | any | accepted | accepted; stored options deleted |
| `TEXT`, `DATE` | ≥ 1 | any | `400 options_not_allowed` | `400 options_not_allowed` |
| `DROPDOWN`, `RADIO`, `MULTI_SELECT` | absent | 0 | `400 options_required` | `400 options_required` |
| `DROPDOWN`, `RADIO`, `MULTI_SELECT` | absent | ≥ 1 | — | accepted; stored options kept |
| `DROPDOWN`, `RADIO`, `MULTI_SELECT` | `[]` | any | `400 options_required` | `400 options_required` |
| `DROPDOWN`, `RADIO`, `MULTI_SELECT` | ≥ 1 | any | accepted | accepted; set replaced |

`isRequired` is `true` when the key is absent on create, unchanged when absent on update, and must be a boolean otherwise. Each option is `{ label, value? , id? }`; `id` is accepted only on update and must belong to the question.

A type change is a separate refusal: if `responseCount > 0` and the requested type differs from the stored type, the answer is `409 question_type_locked` (checked before the option-set rule). If the question is retired, the first refusal is `409 question_retired`.

###### Error codes

| Code | HTTP | Raised by | Trigger |
|---|---|---|---|
| `forbidden` | 403 | all six | `requireRole` refuses a Volunteer |
| `campaign_not_found` | 404 | all six | malformed campaign id, or no campaign in this program |
| `question_not_found` | 404 | update, retire, delete | malformed question id, no row in this campaign, or the row vanished |
| `invalid_question_title` | 400 | create, update | empty after trim, over 200 characters, or not a string |
| `invalid_question_type` | 400 | create, update | not one of the five DB values, including prototype keys |
| `invalid_is_required` | 400 | create, update | present and not a boolean |
| `invalid_options` | 400 | create, update | `options` present and not a list |
| `options_required` | 400 | create, update | a choice question would end with zero options |
| `options_not_allowed` | 400 | create, update | a `TEXT`/`DATE` question would have options |
| `invalid_option_id` | 400 | create, update | an id on create; a non-uuid or foreign id on update |
| `invalid_option_label` | 400 | create, update | empty after trim, over 120 characters, or not a string |
| `invalid_option_value` | 400 | create, update | empty after trim, over 120 characters, or not a string |
| `duplicate_option_label` | 400 | create, update | the same trimmed label twice |
| `duplicate_option_value` | 400 | create, update | two labels resolve to one value |
| `option_value_locked` | 409 | update | a supplied value differs from the stored value for an existing option |
| `question_retired` | 409 | update | the question has `retired_at` |
| `question_type_locked` | 409 | update | a type change on a question with at least one response |
| `question_has_responses` | 409 | delete | `responseCount > 0` |
| `invalid_question_order` | 400 | reorder | not a list, not a permutation of the campaign's live question ids |
| `campaign_read_failed` | 500 | all six | `getCampaign` cannot read the campaign |
| `question_read_failed` | 500 | list, create, update, reorder, retire, delete | PostgREST question read error, or a stored type outside the CHECK |
| `option_read_failed` | 500 | list, update, retire | PostgREST option read error |
| `survey_list_truncated` | 500 | list | the page budget ran out on a full final question or option page |
| `response_count_read_failed` | 500 | list, update, retire, delete | the response relation exists but the count read failed |
| `response_count_truncated` | 500 | list, update, retire, delete | the count read hit the page budget |
| `question_write_failed` | 500 | create, update, retire, delete | question insert/update/delete error |
| `option_write_failed` | 500 | update | option delete/update/insert error; the message says the question may be partially updated |
| `question_write_rolled_back` | 500 | create | the option insert failed and both compensating deletes succeeded |
| `question_write_rollback_failed` | 500 | create | the option insert failed and the leftover question could not be removed; the message carries its id |
| `question_reorder_failed` | 500 | reorder, delete | an order write failed; the message says the order (or the deletion's renumber) is partial |

###### The absent response table

`dialer_survey_responses` is not created by Story 1.1 and is not created here. Story 2.3 adds it beside the disposition RPC, then regenerates `lib/supabase/types.ts`. The count helper therefore reaches the relation through one explicitly cast read, and treats PostgREST's `PGRST205` ("table not found in the schema cache") and Postgres's `42P01` (`undefined_table`) as "the relation is absent". In that state `0` is not a default — no response row can exist, so `0` is the exact count. A count the layer cannot compute (any other error, or a truncated read) throws instead of returning `0`.

###### The compensating delete

There is no transaction across two PostgREST statements. `createQuestion` inserts the question, then its options; if the option insert fails, it deletes that question's options and then the question itself. If both compensating deletes succeed, the caller gets `500 question_write_rolled_back`; if either fails, `500 question_write_rollback_failed` names the leftover question id. `updateQuestion` cannot replay a transaction either: a failed option write is reported as `500 option_write_failed` with a message saying the question may be partially updated, rather than pretending the set is consistent.

###### The type lock and the option contract

A recorded answer's shape is its question's type plus its option values. The type is locked once `responseCount > 0`; before that, a type change is allowed only if the resulting option set matches the new type. An option's `value` is locked once stored, while its label stays editable — that is what lets a rename keep historical answers resolvable. Option rows are a child table, never a delimited string, so a label may contain a comma.

###### What this layer does not prove

There is no unit runner in this repo, no `/api/dialer/**` survey route calls these functions yet, and `dialer_survey_responses` does not exist, so `pnpm test:static` proves types, import boundaries and lint only. No question, option or count was exercised against a database by an automated check. The runtime behaviour described above is unproven until the API layer's route sweep and the UI layer's `campaign-survey` spec reach it.

The story's `pnpm test:e2e campaign-survey` scope belongs to the UI layer; this layer has no route or page and ran no e2e command.

Two things this layer deliberately cannot account for:

- **Option deletion after responses.** The type lock protects an answer's shape, but the option set can still be replaced on a question with responses. Renaming is safe because `value` is stable; removing an option that already has answers would leave the stored `answer`/`answer_values` with no label to resolve. No rule in the story settles this, and the response table does not exist yet; Story 2.3 should decide whether option removal is locked once responses exist.
- **Campaign status.** No gate is applied, by Decision 9. The API/UI layers must decide whether the builder is offered for a `COMPLETED` or `CANCELLED` campaign.

Two smaller limits are recorded as debt candidates in the layer report: `sort_order = max + 1` has no race guard across concurrent creates (PostgREST cannot serialize it), and PostgREST's `PGRST205` also covers a stale schema cache after Story 2.3's migration — a transient that would report `0` until the cache reloads.

##### Spec Change Log

##### Review Triage Log

##### Verification

**Commands run:**
- `pnpm test:static` — **PASS**, exit 0, at `9dc79af`.
  - `pnpm guardrails` — "Monorepo guardrails passed." with the four pre-existing type-import warnings in `lib/auth-context.tsx`, `components/auth-hash-callback.tsx`, `components/invite-user-form.tsx` and `components/staff-auth-shell.tsx`, and `[verify-dialer-route-coverage] All 3 route(s) covered by denial sweep.`
  - `pnpm typecheck:workspace` — all six workspace projects `Done`.
  - `pnpm lint` — "✖ 16 problems (0 errors, 16 warnings)"; all sixteen warnings are pre-existing and in files this layer did not touch.
- `pnpm exec eslint lib/dialer/surveys.ts` — no output, exit 0 (a targeted check before the full gate).

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- No e2e command was run. This layer has no route or page, and the story's `pnpm test:e2e campaign-survey` scope belongs to the UI layer.
- No runtime smoke test was possible: the module is `server-only`, has no route, the response table does not exist, and the repo has no unit runner. See "What this layer does not prove".

**Post-run state:** no database was contacted, so no row was created or changed.
