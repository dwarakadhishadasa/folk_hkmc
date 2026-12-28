# Component Inventory

## Active Product Components

| Component | Type | Active usage |
| --- | --- | --- |
| `Header` | Navigation/app chrome | Used across public and staff pages |
| `AttendanceForm` | Public feature form | `/attend` attendance marking |
| `DateOfBirthInput` | Public form field | `/register` date of birth: a calendar with a box below it to type into |
| `ClosestCenterField` | Public form field | `/register` without a session link: the center that decides the preacher |
| `ContactForm` | Staff feature form | `/contact` outreach contact creation |
| `SessionsManager` | Staff feature surface | `/sessions` session creation and active-session handoff |
| `LiveAttendanceDashboard` | Staff dashboard | `/dashboard` and active session view inside `/sessions` |
| `InviteUserForm` | Staff/admin form | `/volunteers` and `/admin/invite` |
| `StaffAuthShell` | Auth hydration bridge | Seeds `AuthProvider` with server-validated staff |
| `AuthHashCallback` | Auth callback helper | Mounted globally in `Providers` |
| `AuthErrorContent` | Auth error UI | `/auth/error` |

## Infrastructure Components

| Component | Responsibility |
| --- | --- |
| `Providers` | Root client providers, auth, service worker, offline indicator, navigation feedback |
| `ServiceWorkerRegister` | Registers `/sw.js` in secure contexts |
| `OfflineIndicator` | Shows offline/pending queue state and triggers service worker sync |
| `PWAInstallPrompt` | Staff-only install banner with per-staff daily dismissal |
| `NavigationFeedbackProvider` | Tracks pending internal navigation |
| `RouteProgressBar` | Framer Motion route progress indicator in header |
| `PageTransitionController` | Framer Motion page transition on route changes |
| `ThemeProvider` | Present for `next-themes`; not mounted in current `Providers` |

## Page-Owned UI

Some active UI is implemented directly in pages rather than reusable components:

| File | UI |
| --- | --- |
| `apps/folk/app/(home)/page.tsx` | FOLK landing page hero, topic cards, testimonials, footer |
| `apps/gita-life/app/page.tsx` | Gita Life landing page and program-specific branding |
| `apps/*/app/register/register-page-client.tsx` | Active public registration form and session-backed registration logic |
| `apps/*/app/login/login-page-client.tsx` | Email OTP login and verification form |
| `apps/*/app/manage/page.tsx` | Program Airtable interface redirect fallback UI |
| `apps/*/app/auth/hash-callback/page.tsx` | Minimal callback loading UI |
| `apps/*/app/auth/error/page.tsx` | Auth error page shell |
| `apps/gita-life/app/manifest.ts` | Gita Life web app manifest route |

## UI Primitive Library

`components/ui/` contains 57 shadcn/Radix-style primitives, including:

- Inputs/forms: `input`, `textarea`, `select`, `checkbox`, `radio-group`, `switch`, `form`, `label`
- Layout/display: `card`, `table`, `tabs`, `accordion`, `badge`, `skeleton`, `separator`, `empty`
- Overlay/navigation: `dialog`, `alert-dialog`, `dropdown-menu`, `popover`, `sheet`, `drawer`, `tooltip`, `navigation-menu`
- Feedback: `toast`, `toaster`, `sonner`, `progress`, `spinner`, `alert`

Not all primitives are used by active product flows, but they are available and consistent with the local design-system style.

## Styling Patterns

- Active global CSS is per app: `apps/folk/app/globals.css` and `apps/gita-life/app/globals.css`.
- Fonts are `Inter` and `Poppins` from `next/font/google`.
- FOLK branding uses royal blue `#0F1E54`, saffron `#F98B1C`, ivory `#FFF9F0`, and charcoal `#24324A`; Gita Life uses its program profile colors from `@hkmc/program-config`.
- Many feature components use direct Tailwind utility classes instead of only the `components/ui` primitives.
- Framer Motion drives the route progress bar, the page-enter transition, the session loading skeleton and the dashboard figures. Shared easing curves live in `lib/motion.ts`.

## Active Flow Map

| User flow | Components/pages |
| --- | --- |
| Public registration | `apps/*/app/register/register-page-client.tsx`, `DateOfBirthInput`, `ClosestCenterField` |
| Public attendance | `apps/*/app/attend/page.tsx`, `AttendanceForm` |
| Staff login | `apps/*/app/login/login-page-client.tsx`, `AuthHashCallback`, `AuthProvider` |
| Staff contact creation | `apps/*/app/contact/page.tsx`, `StaffAuthShell`, `ContactForm` |
| Session creation | `apps/folk/app/sessions/(overview)/page.tsx`, `apps/gita-life/app/sessions/page.tsx`, `SessionsManager` |
| Live attendance | `LiveAttendanceDashboard` |
| Staff invite | `InviteUserForm` |
| PWA/offline | `ServiceWorkerRegister`, `OfflineIndicator`, `PWAInstallPrompt` |

## Legacy Or Not Mounted

| File | Status |
| --- | --- |
| `components/registration-form.tsx` | Alternate registration component; active UI is `apps/*/app/register/register-page-client.tsx` |
| `components/offline-sync-provider.tsx` | Not mounted in `Providers` |
| `lib/offline-sync.ts` | Only used by unmounted offline provider |
| `lib/store.ts` | Legacy in-memory store, not used by current route handlers |

Before deleting these, search for references and check planning artifacts; they may be intentionally retained for migration context.
