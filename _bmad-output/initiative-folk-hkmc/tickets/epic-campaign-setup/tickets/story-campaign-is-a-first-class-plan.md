---
ticket: 3
status: done
type: feature
v6_key: "1-3-campaign-is-a-first-class-destination-and-shared-chrome-changes-land-once"
v6_status: "done"
title: 'Campaign surfaces and the shared Campaign sub-nav'
created: '2026-10-26'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-folk-hkmc/archive-v6/specs/spec-autodialer/epics.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/ARCHITECTURE-SPINE.md'
  - '{project-root}/_bmad-output/initiative-folk-hkmc/spec-autodialer/design-coverage.md'
  - '{project-root}/docs/architecture/testing.md'
---

**Traces:** R8, R10, R29, R30

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Campaign had no surfaces. The programme's two entry points — the admin overview and a caller's own queue — had no shells, no role boundaries and no empty states, and the shared Campaign chrome (the sub-nav) had nowhere to live. A Volunteer following a Campaign link into the admin overview would have landed on a refusal with no way back, and a caller with an empty queue would have landed on a blank page.

**Approach:** Build the Campaign section as a shell. One server layout resolves the staff member and renders the shared sub-nav; two server pages own their own boundaries — `requireCampaignAdmin` for the overview, `requireDialerCaller` for the caller's queue — and each renders a title row plus an actionable empty state. Three shared components under `components/campaign/` carry the sub-nav, the title row and the empty state. An e2e spec proves the three role behaviours against the local stack.

## Boundaries & Constraints

**Always:**
- `/campaigns` is a server component. It calls `getStaffContext()` and then `requireCampaignAdmin(staff)`, which admits Admin, Preacher and Assistant and refuses a Volunteer. The title row reads "Overview" over the scope line "Campaigns · folk programme", with a "New campaign" action on the right. The body is an empty state that names "Create campaign" and links to `/campaigns/new`.
- `/campaigns/assignments` is a server component. It calls `getStaffContext()` and then `requireDialerCaller(staff)`, which admits any staff member holding an active `dialer_callers` profile and refuses a missing or deactivated one. The body is an actionable empty state — never a blank page.
- The Campaign sub-nav is a shared component under `components/campaign/`, driven by the staff role and the active-caller flag rather than by the page underneath: Overview `/campaigns`, Callers `/campaigns/callers`, Reports `/campaigns/reports` for Admin, Preacher and Assistant; Assignments `/campaigns/assignments` only for a staff member with an active caller profile; no admin tab for a Volunteer; no tab at all for a Volunteer without a profile.
- The current tab is marked with `aria-current="page"`, resolved by the longest matching href so `/campaigns` and `/campaigns/assignments` never mark two tabs at once.
- The shared components reuse the `components/ui/*` primitives (`Button`, `Empty`) and the shared tab tokens (`--tab-border`, `--tab-active-underline`, `--tab-inactive-text`), so light and dark both hold.
- App and feature code uses double quotes; local modules are imported through the `@/*` alias.
- The e2e spec runs under `pnpm test:e2e campaign-` and selects six real tests.

**Never:**
- Do not render the admin surface to a Volunteer, not even a disabled or empty one. A Volunteer without a caller profile sees no Campaign chrome at all.
- Do not call `campaignScope(staff)` on either page. `campaignScope` refuses an Assistant who has no assigned preacher, and this surface admits one; the scope helpers belong to the story that lists campaigns.
- Do not read `dialer_campaigns` or `dialer_assignments` here. The overview body and the caller's queue are shells; a value that cannot be computed yet is not replaced by a count of `0`.
- Do not edit `components/header.tsx`, `lib/**`, `apps/folk/app/api/**`, `e2e/fixtures/**`, `e2e/auth/**`, `playwright.config.ts` or `package.json`. The header pill, the phone bottom-nav entry, the proxy matchers and the service worker rules are the chrome layer's scope.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Admin, Preacher or Assistant opens `/campaigns` | Active staff session | "Overview" title, "New campaign" action, empty state naming "Create campaign" and linking to `/campaigns/new`; sub-nav shows Overview, Callers, Reports | — |
| A staff member with a caller profile opens `/campaigns` | Active staff session, active `dialer_callers` row | The same overview, plus an Assignments tab second in the strip | — |
| Volunteer opens `/campaigns` | Active staff session, no caller profile | Refused; no heading, no "Create campaign" link, no admin tab | 403 → `/auth/error?code=staff-authorization-failed` |
| Staff member opens `/campaigns/assignments` with no caller profile | Active staff session, no `dialer_callers` row | Refused; no heading, no empty state | 403 → `/auth/error?code=staff-authorization-failed` |
| Staff member opens `/campaigns/assignments` with a deactivated profile | Active staff session, `is_active = false` | Refused, identically to a missing profile | 403 → `/auth/error?code=staff-authorization-failed` |
| Active caller opens `/campaigns/assignments` | Active staff session, active `dialer_callers` row | "Assignments" title, "Your call queue" scope line, actionable empty state; the strip shows Assignments alone | — |
| Unauthenticated visitor opens either route | No session | Redirected to sign in, with the requested path named | 401 → `/login?redirect=/campaigns` or `/login?redirect=/campaigns/assignments` |

## Human Decisions

1. **The page owns the refusal, the layout renders the chrome.** The layout resolves the staff member and renders the sub-nav; it tolerates an unresolved context and lets the page apply its own boundary. A refusal raised in the layout would send every refusal to the section root, so `/campaigns/assignments` would redirect to `/login?redirect=/campaigns` instead of naming the page the reader asked for. A non-`AuthzError` is rethrown rather than swallowed.
2. **The sub-nav sits above the title row.** The Campaign frame (32) places the title above the strip. The shipped order is strip, title, body, because the strip is a property of the shell and the title a property of the page, and reading order that follows the layout's own nesting keeps the two concerns separable without a CSS `order` trick.
3. **The strip is a desktop control.** It is hidden below the `md` breakpoint. The phone frame (1752) carries Campaign in the bottom nav rather than in a tab strip, and five labels wrap onto two rows at 390px.
4. **The Overview body is unconditional.** It renders the empty state without reading `dialer_campaigns`. A count is a value that cannot be computed until the listing story lands, and an unavailable value is surfaced as unavailable rather than replaced with `0`.

</frozen-after-approval>

## Code Map

- `apps/folk/app/campaigns/layout.tsx` — the Campaign shell: `StaffAuthShell`, `Header`, the sub-nav and the page area.
- `apps/folk/app/campaigns/page.tsx` — `/campaigns`, the admin overview.
- `apps/folk/app/campaigns/assignments/page.tsx` — `/campaigns/assignments`, the caller's queue.
- `apps/folk/app/campaigns/staff.ts` — the request-scoped staff context both the layout and the pages read.
- `components/campaign/campaign-sub-nav.tsx` — the role- and profile-gated tab strip.
- `components/campaign/campaign-page-header.tsx` — the title row: title, scope line, primary action.
- `components/campaign/campaign-empty-state.tsx` — the dashed empty state with an optional action link.
- `e2e/specs/campaign-surfaces.spec.ts` — the six role tests.
- `lib/dialer/scope.ts` — `requireCampaignAdmin` and `requireDialerCaller`, the two boundaries these pages apply (read-only here).
- `lib/authz.ts` — `getStaffContext`, `StaffContext.hasActiveCallerProfile` and `AuthzError` (read-only here).
- `components/manage/manage-portal.tsx` — the tab-strip precedent this sub-nav follows.

## Tasks & Acceptance

**Execution:**
- [x] `apps/folk/app/campaigns/staff.ts` — one request-scoped staff resolution shared by the layout and the pages.
- [x] `apps/folk/app/campaigns/layout.tsx` — the Campaign shell with the shared sub-nav.
- [x] `apps/folk/app/campaigns/page.tsx` — the admin overview and its empty state.
- [x] `apps/folk/app/campaigns/assignments/page.tsx` — the caller's queue and its empty state.
- [x] `components/campaign/campaign-sub-nav.tsx` — the role- and profile-gated strip.
- [x] `components/campaign/campaign-page-header.tsx` — the title row.
- [x] `components/campaign/campaign-empty-state.tsx` — the actionable empty state.
- [x] `e2e/specs/campaign-surfaces.spec.ts` — six tests over the three role behaviours.

**Acceptance Criteria:**
- Given an Admin, Preacher or Assistant, when they open `/campaigns`, then the empty state names "Create campaign", links to `/campaigns/new`, and the admin sub-nav shows Overview, Callers and Reports.
- Given a Volunteer with no caller profile, when they open `/campaigns`, then the page refuses them and no admin surface is rendered.
- Given a staff member with no caller profile, when they open `/campaigns/assignments`, then the page refuses them.
- Given an active caller, when they open `/campaigns/assignments`, then the strip shows Assignments and no admin tab, and the queue renders an actionable empty state.
- Given `pnpm test:e2e campaign-`, when it runs, then six real tests are selected and pass.

## Implementation Notes

### Route map

| Route | Renders | Admits | Refusal |
|---|---|---|---|
| `/campaigns` | Campaign shell → sub-nav → "Overview" title row ("Campaigns · folk programme", "New campaign" → `/campaigns/new`) → empty state "No campaigns yet" with a "Create campaign" link to `/campaigns/new` | Admin, Preacher, Assistant | Volunteer → 403 → `/auth/error?code=staff-authorization-failed`; no session → 401 → `/login?redirect=/campaigns` |
| `/campaigns/assignments` | Campaign shell → sub-nav → "Assignments" title row ("Your call queue") → empty state "No calls assigned yet" with the guidance that an Admin or Preacher assigns contacts and the next call appears as soon as one is assigned | Any staff member with an active `dialer_callers` profile | missing or deactivated profile → 403 → `/auth/error?code=staff-authorization-failed`; no session → 401 → `/login?redirect=/campaigns/assignments` |

### The sub-nav rule

| Staff member | Tabs, in order |
|---|---|
| Admin / Preacher / Assistant without a caller profile | Overview, Callers, Reports |
| Admin / Preacher / Assistant with an active caller profile | Overview, Assignments, Callers, Reports |
| Volunteer with an active caller profile | Assignments |
| Volunteer without a caller profile | none — the strip renders nothing |

Assignments sits second because that is the order the phone Campaign menu uses (frame 2217). The active tab is the longest matching href, so `/campaigns/assignments` marks Assignments and not Overview.

### One staff resolution per request

`getStaffContext()` is a session read plus two table reads, and both the layout and the page need it. `apps/folk/app/campaigns/staff.ts` wraps it in React's `cache`, which collapses the two calls into one within a request. The same wrapper is what makes the two refusals agree: the layout tolerates an unresolved context, so the page is the one that redirects, and the redirect names the page the reader asked for.

### The shared components are client components

`components/ui/button` imports `@radix-ui/react-slot`, whose `React.forwardRef` is absent from the react-server build; importing it from a server graph fails at runtime. All three campaign components are therefore `"use client"`, which is also what lets the sub-nav read the current path with `usePathname`. The sub-nav imports `StaffRole` from `@hkmc/data-contracts` rather than from `@/lib/authz`, so the client boundary does not reach into the server-only module.

### The chrome this layer does not own

The desktop Campaign pill and the phone bottom-nav entry are the chrome layer's scope (`components/header.tsx`, `packages/program-config/src/**`), and the proxy matchers and the service-worker rules sit with it too. `/campaigns/new`, `/campaigns/callers` and `/campaigns/reports` belong to later stories; their links are live before their pages, and the admin gate refuses them exactly as it refuses the section root.

### The caller fixture in the e2e spec

The seed creates no `dialer_callers` row, so the caller test provisions one through the service-role PostgREST client, with the credential read at runtime from the app's env file. The target is asserted loopback with `isLocalSupabaseUrl`, and a missing credential throws rather than skipping: a skip would leave the caller's empty state unproven, and a hosted URL would write the fixture to the hosted project while the assertions ran against the local stack.

`service_role` holds SELECT, INSERT and UPDATE on `dialer_callers` and no DELETE — the dialer migration grants it exactly three privileges — so a row the spec creates cannot be removed through PostgREST. The cleanup therefore goes through the local stack's SQL endpoint, which runs as the table owner, and the id is shape-checked as a UUID before it is interpolated into the statement. A row that already existed is reactivated for the test and then restored to its own values; a row the spec created is deleted. Either way the table is left as it was found.

## Spec Change Log

## Review Triage Log

## Verification

**Commands run:**
- `pnpm test:static` — **PASS**, exit 0. Guardrails: "Monorepo guardrails passed." with the same four pre-existing type-import warnings; every workspace typecheck project Done; ESLint "✖ 16 problems (0 errors, 16 warnings)" — the warnings are pre-existing and in files this layer did not touch.
- `pnpm test:e2e:list campaign-` — **PASS**, exit 0. Six tests selected in `campaign-surfaces.spec.ts`, plus the four setup projects.
- `pnpm test:e2e campaign-` — **PASS**, exit 0. "10 passed (44.7s)" — the four role setup projects plus the six spec tests.

**Spec tests:**
- `the Campaign overview — admin › shows the Create campaign empty state and the admin sub-nav`
- `the Campaign overview — preacher › shows the Create campaign empty state and the admin sub-nav`
- `the Campaign overview — assistant › shows the Create campaign empty state and the admin sub-nav`
- `the Campaign overview — a Volunteer with no caller profile › is refused and never shows the admin surface`
- `the Campaign assignments — a staff member with no caller profile › is refused`
- `the Campaign assignments — a Volunteer with an active caller profile › shows the Assignments tab and an actionable empty queue`

**Not run:**
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
- `pnpm test:e2e:determinism` was deliberately not run. It is deferred to Epic 4 (Story 4.2), which owns the release gate over the accumulated suite; this layer touches no fixture or harness file, and running it here would add two full suites for a change the next full run already proves.
- The full `pnpm test:e2e` was not run at this layer. Its scope belongs to the join layer, which is the only layer whose scope is the whole repository.

**Post-run state:** `dialer_callers`, `dialer_campaigns` and `dialer_assignments` hold zero rows, so the caller's fixture left the table as it was found.

## Original story (v6)

As an Admin, Preacher, Assistant or assigned Volunteer,
I want Campaign in the header only when my role or caller profile can actually use it,
So that I never follow a link into a 403 and never lose the item I need.

**Requirements:** FR9 (DRAFT shell), FR11, FR44 (admin), FR45 · AD-1, AD-2, AD-14 · UX-DR11, UX-DR24, UX-DR28 · NFR1, NFR11

**Design:** [`figcraft://node/32`](figcraft://node/32) (desktop Campaign pill and
sub-nav), [`figcraft://node/1752`](figcraft://node/1752) (phone Overview + bottom
nav), [`figcraft://node/2217`](figcraft://node/2217) (phone Campaign menu),
[`figcraft://node/961`](figcraft://node/961) (dark parity). Header chrome
reference: nodes 14 and 29 on the References page.

**Acceptance Criteria:**

**Given** an Admin, Preacher or Assistant
**Then** Campaign appears in the desktop pill and the phone bottom nav with href `/campaigns`, whether or not they hold a caller profile.

**Given** a Volunteer with an active `dialer_callers` profile
**Then** Campaign appears with href `/campaigns/assignments`.

**Given** a Volunteer without an active caller profile
**Then** no Campaign item is rendered — not a disabled item, not a link that lands on 403.

**Given** an active caller
**Then** the Campaign sub-nav includes Assignments
**And** an admin without a caller profile never sees that item.

**Given** `/campaigns` with no campaigns
**Then** the empty state names the next action (`Create campaign`) and links to it.

**Given** a Volunteer who opens `/campaigns`
**Then** the page refuses them
**And** `/campaigns/assignments` without a queue renders an actionable empty state, not a blank page.

**Given** `apps/gita-life`
**Then** no Campaign route exists there, and `modules.dialer: false` hides the shared nav item in both apps.

**Given** `apps/folk/proxy.ts` and `apps/gita-life/proxy.ts`
**Then** both matchers cover `/campaigns/:path*` and `/api/dialer/:path*`
**And** the root `proxy.ts` matcher is kept in sync as the shared source.

**Given** the root `public/sw.js` (served through the symlinked `apps/*/public`)
**Then** `/campaigns` is network-only and `/api/dialer/caller/disposition` is a queued POST.

**Given** a `/manage` contact delete where dialer history is the blocker
**Then** the 409 names dialer history, not attendance
**And** the existing attendance-only message and code still hold.

**Given** the full suite
**Then** it is green, because `components/header.tsx` is a 22-surface shared component and `lib/supabase/manage.ts` changed.

**Test scope:** `pnpm test:static`; **full `pnpm test:e2e` once** (header +
`lib/supabase/*` change; this is the only mid-feature full run). The run
includes `campaign-navigation`, `smoke`, `theme-switch`,
`manage-contacts-row-lifecycle` and the Assistant setup. Do **not** add a
separate theme or nav run, and do **not** re-run the manage suite after the
full run.

---

The role/caller-profile-resolved header item, Campaign sub-nav, /campaigns and /campaigns/assignments shells with actionable empty states, modules.dialer, both app-level proxy matchers, the root sw.js paths, and the /manage delete-mapping fix that the new RESTRICT FK requires.

**Dispatch notes (v6):**

DESIGN LINKS (4 frames in campaign.figcraft): figcraft://node/32, figcraft://node/961, figcraft://node/1752, figcraft://node/2217
Read SPEC.md route/nav/lifecycle constraints, ARCHITECTURE-SPINE.md AD-1, AD-2, AD-12, AD-14, architecture.md §3 and §3a, ux-flows.md §8 and §11, and epics.md Story 1.3. Read AGENTS.md + docs/architecture/testing.md first.
DESIGN: desktop Campaign pill and sub-nav are frame 32; phone Overview and bottom nav are 1752; the phone Campaign menu is 2217; dark parity is 961. Frames 32/1752/2217 show no empty state — the empty states are required omissions (UX-DR24), not optional.
THE THREE TRAPS, VERIFIED IN THIS REPO: 1. Next reads the matcher in apps/folk/proxy.ts and apps/gita-life/proxy.ts,
   NOT the root proxy.ts config export. Add /campaigns/:path* and
   /api/dialer/:path* to both app matchers and keep the root in sync.
2. apps/*/public is a symlink to ../../public. Edit the one root
   public/sw.js; an app-only edit is the same inode. Add /campaigns to
   NETWORK_ONLY_PATH_PREFIXES and /api/dialer/caller/disposition to
   QUEUED_POST_PATHS.
3. modules.dialer does not exist. Add it to
   packages/program-config/src/types.ts and both profiles (true folk, false
   gita-life). It gates rendering only; authorization stays requireRole +
   program_id. This is the first live read of any modules flag.

THE VOLUNTEER MUST NOT GET A DEAD LINK. Without an active caller profile, no Campaign item. With one, the item goes to /campaigns/assignments, which in this story is an actionable no-queue state (Story 2.1 replaces it with the real session). /campaigns itself refuses a Volunteer.
THIS STORY BUNDLES THE /manage DELETE MESSAGE because Story 1.1's RESTRICT FK makes any FK violation read "has attendance". Update lib/supabase/manage.ts to distinguish dialer history from attendance history. Keep the existing attendance code and message intact; three assertions in manage-contacts-row-lifecycle.spec.ts and grid-row-context-menu.spec.ts pin them.
Verify: pnpm test:static; then FULL pnpm test:e2e ONCE. This is one of only two full runs in the feature (components/header.tsx + lib/supabase/*). The full run already includes campaign-navigation, smoke, theme-switch and manage-contacts-row-lifecycle. Do NOT add a separate nav/theme/manage run.

## Prior builds

### 1-3-campaign-chrome-chrome.md

```yaml
title: 'Campaign chrome: the header destination, the module flag, the proxies and the service worker'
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

**Problem:** Campaign had surfaces but no way in. The section was reachable only by typing a URL: the shared header offered no Campaign entry, Gita Life had no flag to withhold one, the two app matchers did not refresh a session on `/campaigns/**` or `/api/dialer/**`, and the service worker would have cached campaign pages and dropped an offline disposition POST on the floor. Each of those is chrome, and each has to land in one place because `components/header.tsx` is a shared component.

**Approach:** Resolve the header item from three inputs already on hand — the staff role, the caller-profile flag the auth context carries, and the program's `modules.dialer` — so the link a staff member sees is the link their role can actually use. Add `modules.dialer` to `packages/program-config` (true for Folk, false for Gita Life). Cover `/campaigns/:path*` and `/api/dialer/:path*` in both app matchers and in the root matcher they mirror. Teach the root `public/sw.js` that `/campaigns` is network-only and that `/api/dialer/caller/disposition` is a queued POST.

##### Boundaries & Constraints

**Always:**
- An Admin, Preacher or Assistant gets the Campaign item whether or not they hold a caller profile, and it points at `/campaigns`.
- A Volunteer with an active `dialer_callers` profile gets the Campaign item pointing at `/campaigns/assignments`.
- A Volunteer without an active profile gets no Campaign item at all — not a disabled one, not a link that lands on a 403.
- `modules.dialer: false` suppresses the item entirely, so the shared header renders no Campaign entry in Gita Life, where the routes do not exist.
- `/campaigns/:path*` and `/api/dialer/:path*` are in `apps/folk/proxy.ts`, `apps/gita-life/proxy.ts` and the root `proxy.ts` matcher the two apps mirror.
- `/campaigns` is network-only in `public/sw.js`; `/api/dialer/caller/disposition` is a queued POST, so an offline disposition is kept and retried rather than lost.
- App and feature code uses double quotes; local modules are imported through the `@/*` alias.

**Never:**
- Do not render the item for a Volunteer whose profile read came back false. A false result is the honest "no profile" answer; the server refuses the request outright when the read itself fails.
- Do not reach into the campaign pages or the sub-nav from the header. The item is a destination; the section's own tabs are the section's.
- Do not edit `apps/*/public/sw.js`: both app directories symlink their `public` to the root one, so the root file is the only copy Next serves.
- Do not weaken `pnpm test:static` or skip the full suite to make the layer green.

##### I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Admin, Preacher or Assistant, dialer enabled | Active staff session | Campaign item in the desktop pill and the phone bottom nav, href `/campaigns`, current on any `/campaigns/**` page | — |
| Volunteer with an active caller profile | `dialer_callers.is_active = true` | Campaign item, href `/campaigns/assignments` | — |
| Volunteer without an active profile | No `dialer_callers` row, or `is_active = false` | No Campaign item in either nav | — |
| Any staff member in Gita Life | `modules.dialer: false` | No Campaign item in either nav, for every role | — |
| Signed-out visitor | No session | No nav at all, so no Campaign item | — |
| A page under `/campaigns` | Session-expiry refresh | The request passes through the app proxy's new matcher | Refreshed by `updateSupabaseSession` |
| Offline navigation to a Campaign page | Service worker active | Network-only: no cache write, the offline fallback answers | — |
| Offline `POST /api/dialer/caller/disposition` | Service worker active | `202 {queued:true}`, the request stored in `folk-offline-db/pending-requests` | Replayed on the next sync |

##### Human Decisions

1. **One item, two placements.** The desktop pill and the phone bottom nav are rendered from the same `navItems` array, so the Campaign entry is written once and appears in both. The design's two placements are the same link, and splitting them would let them drift.
2. **The module flag belongs in program-config, not in each app.** `modules.dialer` is the same kind of switch as `modules.sessions`: it says whether the program has the capability, so the shared header reads it once instead of each app branching around the shared component.
3. **The header reads `hasActiveCallerProfile` off the auth context.** The auth context already carries the whole `StaffContext`, and the server layer put the caller-profile flag there, so the header needs no request of its own. A separate fetch in a 22-surface shared component would put a network read in the header of every page.
4. **`isPreacher` is Admin-or-Preacher in this context.** The auth context defines it as `role === "Admin" || role === "Preacher"`, so the admin surface set is `isPreacher || isAssistant`; the code says so rather than re-testing the role strings.

</frozen-after-approval>

##### Code Map

- `components/header.tsx` — `campaignHrefFor` and the Campaign entry in `navItems`.
- `packages/program-config/src/types.ts` — `modules.dialer`.
- `packages/program-config/src/programs/folk.ts` — `dialer: true`.
- `packages/program-config/src/programs/gita-life.ts` — `dialer: false`.
- `apps/folk/proxy.ts`, `apps/gita-life/proxy.ts` — the two matchers Next reads.
- `proxy.ts` — the matcher both apps mirror, and the handler they delegate to.
- `public/sw.js` — `NETWORK_ONLY_PATH_PREFIXES` and `QUEUED_POST_PATHS`.
- `apps/folk/app/campaigns/**`, `components/campaign/**` — the surfaces this layer links to (read-only here).
- `lib/authz.ts` — `StaffContext.hasActiveCallerProfile` (read-only here).

##### Tasks & Acceptance

**Execution:**
- [x] `packages/program-config/src/types.ts` — `dialer` on the public module map.
- [x] `packages/program-config/src/programs/folk.ts` — dialer enabled.
- [x] `packages/program-config/src/programs/gita-life.ts` — dialer disabled.
- [x] `components/header.tsx` — the role- and profile-resolved Campaign item.
- [x] `apps/folk/proxy.ts`, `apps/gita-life/proxy.ts`, `proxy.ts` — `/campaigns/:path*` and `/api/dialer/:path*` on all three matchers.
- [x] `public/sw.js` — `/campaigns` network-only, `/api/dialer/caller/disposition` queued.

**Acceptance Criteria:**
- Given an Admin, Preacher or Assistant, when the header renders, then Campaign is present in the desktop pill and the phone bottom nav with href `/campaigns`, with or without a caller profile.
- Given a Volunteer with an active caller profile, then Campaign is present with href `/campaigns/assignments`.
- Given a Volunteer without an active caller profile, then no Campaign item is rendered.
- Given Gita Life, then `modules.dialer: false` and no Campaign item is rendered for any role.
- Given either app, then its matcher covers `/campaigns/:path*` and `/api/dialer/:path*`; the root matcher mirrors both.
- Given the root `public/sw.js`, then `/campaigns` is network-only and `/api/dialer/caller/disposition` is a queued POST.
- Given `pnpm test:static`, then it passes.

##### Implementation Notes

###### The rule, in one place

`campaignHrefFor` is a pure function above the component: dialer off → `null`; admin surface → `/campaigns`; otherwise a Volunteer with an active profile → `/campaigns/assignments`; otherwise `null`. Every branch is a role the auth context can produce, so there is no default that quietly grants the item.

###### The root matcher is inert, and still kept in sync

`apps/folk/proxy.ts` and `apps/gita-life/proxy.ts` are the matchers Next actually reads; each declares its own `config.matcher` and delegates the handler to the root `proxy.ts`. The root matcher therefore changes nothing at runtime, but Story 1.3's acceptance criteria keep it in sync as the shared source, and a stale mirror is how a later route gets "added everywhere" and still missed. The root file is outside this layer's compiled scope, so it is covered by a recorded scope override:

```
hedgehog override add STORY-1-3-CAMPAIGN-CHROME-CHROME --scope proxy.ts --reason "..."
```

###### The service worker is one file

`apps/folk/public` and `apps/gita-life/public` are symlinks to `../../public`, and `git ls-files` holds exactly one `public/sw.js`. Editing a per-app path edits the root file through the symlink; there is no second copy to keep in sync. `/api/` is already network-only, but the fetch handler tests `isQueueablePost` before the network-only branch, so adding the disposition path to `QUEUED_POST_PATHS` is what makes an offline disposition queue instead of fail.

###### What this layer does not prove

The chrome layer's verify command is `pnpm test:static`, and its scope holds no `e2e/**` path, so nothing here executes the header. The behaviour above is proven by reading the rule, not by a browser. Story 1.3's test scope names a `campaign-navigation` run that does not exist yet; the join layer, whose scope is the whole repository, is the only remaining task in this intent that can add that spec before the full run. It is declared as debt on this task.

###### The phone Campaign menu is still unbuilt

The sub-nav is hidden below `md`, and frame 2217 ("Campaign (phone) — Menu", Overview / Assignments / Callers / Reports) is opened from the page title in frame 1752, not from the shared header. That menu belongs to `components/campaign/campaign-page-header.tsx`, which this layer does not own, so a phone admin can reach `/campaigns` but cannot switch to Callers or Reports. Declared as debt; it is a gap in the UI layer's surface, not in this one.

##### Spec Change Log

##### Review Triage Log

##### Verification

**Commands run:**
- `pnpm test:static` — **PASS**, exit 0. Guardrails: "Monorepo guardrails passed." with the same four pre-existing type-import warnings; every workspace typecheck project Done; ESLint "✖ 16 problems (0 errors, 16 warnings)", all pre-existing and outside the files this layer touched.

**The full suite — not completed:**
- `pnpm test:e2e` was started once for Story 1.3 (the intent's single full run) and **interrupted at the user's direction** after 90 of 339 tests, so it is not a verdict on the story. Before the interruption it had recorded 7 failures: `bulk-fixtures` cleanup (33 ms), `grid-cell-metrics` metrics 4, `grid-cell-renderers` type 8, and `grid-column-drag-menu` drags 1–4. Six of those are the failures `docs/architecture/testing.md` §6 already records as pre-existing on a clean tree; the `bulk-fixtures` cleanup row is not on that list and may be leftover tagged-contact state from the interrupted run.
- The run booted its own dev server (the stale one on :3000 was stopped first); no runner was left behind.

**Not run:**
- The full suite was therefore never completed for this story. Its OUTCOME line ("the full suite passes once here") is **not satisfied**, and the header routing this layer added is still unproven by a browser test. The join layer carries both the full run and a declared decision to add `e2e/specs/campaign-navigation.spec.ts` first.
- `pnpm test:e2e:determinism` was not run: it is deferred to Epic 4 (Story 4.2), which owns the release gate over the accumulated suite.
- `pnpm test` was not run: it finds no test script in any package and exits 0 without running anything.
