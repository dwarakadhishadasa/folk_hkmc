---
ticket: 2
status: done
type: feature
v6_key: "3-2-csv-export-of-the-same-numbers"
v6_status: "done"
title: 'CSV export of the same numbers'
created: '2026-10-28'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/docs/architecture/testing.md'
---

**Traces:** R2, R3, R4

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The reports screen can show the campaign's result, but there was no way to take the same numbers away. The source app's export header promised a `call_duration` the product never records.

**Approach:** `GET /api/dialer/admin/campaigns/[campaignId]/export` reads `campaign_progress` with the same staff context and scope as the page, renders the same four sections as a CSV, and returns it with a filename. The reports control fetches that route and only saves a file after a successful response.

## Boundaries & Constraints

**Always:**
- The export is the page's one read: `getCampaignProgress` and `buildCampaignReportCsv`.
- The same `getStaffContext()` → `requireCampaignAdmin` → `campaignScope` path applies; a Preacher's or Assistant's file cannot contain another scope's rows.
- The file carries the funnel, all six outcome groups, the caller rollup and the recent-activity rows.
- Values carrying a comma, quote or newline are quoted; a quote doubles.
- A failed export is a named JSON error with no `Content-Disposition`; the control paints the message and saves nothing.
- Paged reads in the feature use `lib/supabase/paging`, which concatenates pages and throws loudly when its budget is exhausted.

**Never:**
- No `call_duration` column, no client-side recomputation, no second progress read.
- No empty file returned as success.
- No new runtime service or scheduled job; the export is request-time.

</frozen-after-approval>

## Code Map

- `apps/folk/app/api/dialer/admin/campaigns/[campaignId]/export/route.ts` — the scoped CSV response.
- `lib/dialer/reports.ts` — `buildCampaignReportCsv`, the section order, escaping and file name.
- `lib/dialer/reports.test.ts` — sections, zero groups, order, escaping, no `call_duration`.
- `lib/supabase/paging.ts` — the shared pager; `lib/dialer/scope.ts` now consumes it instead of a private copy.
- `lib/supabase/paging.test.ts` — full-page concatenation, loud truncation, read-error mapping.
- `components/campaign/reports/report-toolbar.tsx` — fetch, content-type check, blob download and the visible failure.
- `e2e/specs/campaign-export.spec.ts` — Admin file, Preacher scope, unauthenticated refusal, named failure.
- `e2e/specs/dialer-route-sweep.spec.ts` — the export route's denial-sweep row.

## Human Decisions

1. **The CSV is sectioned, not one wide table.** Funnel, outcome mix, rollup and activity answer different questions with different columns. A blank line separates four titled tables; forcing one header would invent columns that mean nothing for two of them.
2. **`campaign_progress` returns one payload.** The export therefore has no PostgREST page to concatenate. The shared pager is still the only paged-read implementation in the feature, and `lib/dialer/scope.ts` was moved onto it so the 1,000-row rule has one home. A 1,000+ row export is covered by the pager's unit tests, not by fabricating a second read path.
3. **The download is a fetch, not a link.** A plain link would save whatever the server returned, including an error body or an empty file. The control reads the status and JSON error first, then creates the blob URL.
4. **The file name is ASCII and derived from the campaign name.** A name that strips to nothing falls back to `campaign-report.csv`; the header is always an attachment.

## Verification

**Commands run:**
- `pnpm test:static` — PASS, exit 0. Guardrails passed (22 dialer routes covered), six typechecks Done, ESLint 0 errors.
- `pnpm test:unit` — PASS. 20 root tests including the CSV and pager suites; package tests 2/2 tasks successful.
- `pnpm test:e2e campaign-export` — PASS, **8 tests**, 32 s.
- `pnpm test:e2e dialer-route` — PASS, **112 tests**, including the new export sweep row.
- `pnpm test:e2e campaign-` — PASS, **92 tests**, 7.3 min.

**Not run:**
- `pnpm test:e2e:determinism` — deferred to Story 4.2.
- No 1,000+ row export fixture: the RPC payload is aggregate and the pager's limit is unit-tested instead.

**Unproven:**
- A real browser download dialog; the spec checks the response contract and the control's error branch, not the OS save dialog.

## Original story (v6)

As an Admin, Preacher or Assistant,
I want to export exactly the funnel, mix and rollup I am looking at,
So that I can take the campaign result away without re-deriving it.

**Requirements:** FR41, FR42, FR43 · AD-3, AD-5, AD-15, AD-16 · NFR5, NFR6

**Design:** [`figcraft://node/790`](figcraft://node/790) (`Export CSV`),
[`figcraft://node/1968`](figcraft://node/1968) (phone control).

**Acceptance Criteria:**

**Given** `Export CSV`
**Then** the file contains the funnel, outcome mix, caller rollup and activity rows shown on screen
**And** no column appears that the product cannot fill (`call_duration` is absent).

**Given** the export request
**Then** it reads `campaign_progress` with the same scope arguments as the screen
**And** a Preacher's or Assistant's file cannot contain another scope's rows.

**Given** a 1,000+ row set
**Then** the export uses the shared pager and throws loudly rather than truncating.

**Given** an unauthenticated or out-of-scope request
**Then** it is refused with no file.

**Given** a transient failure
**Then** the user sees a named error, never an empty file that looks like a successful export.

**Given** a queued disposition
**Then** it is absent until replay.

**Given** a phone
**Then** the Export CSV control is reachable and downloads the same file.

**Test scope:** `pnpm test:static`; `pnpm test:e2e campaign-export`;
`pnpm guardrails` (shared-pager extraction). Do **not** duplicate the reports
rendering assertions.

---

A scoped CSV export that reads campaign_progress with the same arguments as the screen, includes no unfillable column, pages at 1,000+ rows and fails loudly, and is reachable from phone and desktop.

**Dispatch notes (v6):**

DESIGN LINKS (2 frames in campaign.figcraft): figcraft://node/790, figcraft://node/1968
Read SPEC.md CAP-8, ARCHITECTURE-SPINE.md AD-3, AD-5, AD-16, data-model.md Reporting, and epics.md Story 3.2.
ONE SOURCE. The export reads campaign_progress with the same scope arguments as the reports screen. A CSV row and an on-screen number cannot disagree. No call_duration column — the product cannot fill it, and the source app's export header was a lie.
SCOPE: the same predicate as assignment. A Preacher's or Assistant's file cannot contain another scope's rows. Unauthenticated or out-of-scope requests are refused with no file.
PAGING: use the shared pager extracted from collectPagedRows. PostgREST caps at 1,000 and folk holds ~1,030. Throw loudly rather than truncating. A transient failure shows a named error, never an empty file that looks successful.
Frame 790 owns the desktop control, frame 1968 the phone control.
Verify: pnpm test:static; pnpm test:e2e campaign-export; pnpm guardrails. Do NOT duplicate the reports rendering assertions.
