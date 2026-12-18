# Phase 3 redesign

## Editor and findings

Implemented the reading sheet and separated evidence, wording, and decisions. Accept is primary. Existing review availability and revision approval rules are preserved.
Done. Both widths fit the viewport. Unit and browser regressions passed; database-dependent cases skipped throughout unless configured.

## Rubric and previews

Grouped scoring rules and criterion descriptors. The preview puts audience and export controls outside the reading sheet. Kept export filtering intact.
Done. Audience filtering tests passed; both preview widths fit.

## Materials

A ruled list exposes title, course, status, and date. Archive and Trash are quiet actions. The original open and lifecycle handlers are intact.
Done. Synthetic material list verified at both widths; regression suites passed.

## Courses

Lead each course with its teaching action and place editing, semester setup, archiving, and deletion in Manage course. Updated the course capture to expand the disclosure.
Done. Manage course opens with keyboard or pointer. Both width captures and regression checks passed.

## Home

Open tabs and recent work precede new tasks in document and keyboard order. Removed numbered task tiles. Empty recent work leads directly to the available starting actions.
Done. Authoring paths and both responsive captures passed.

## Super Admin

Separate navigation from the active section. Verification uses a focused reading sheet. Credentials and routing have separate sections. Immediate pause and changes affecting all users carry written consequences. Empty audit, credentials, and accounts have explicit messages.
Done. Both widths and the existing metadata-only admin test passed.

## Account and entry states

Account separates the teaching profile from data management. Sign-in leads with the email form; setup identifies the administrator action. The missing-page sheet identifies the 404 and links back to the workspace. Retained sign-in handlers and security boundaries.

Done. All seven surface groups are complete. The preview route remains a Playwright capture target. Dialog has no production importer.

## Final verification

- All 40 original images have a matching after capture. The 14 additional images cover code entry, admin verification, setup, empty courses and materials, loading, and request failure at both widths.
- Chromium checks measured text contrast against rendered backgrounds, checked controls and their associated checkbox labels for 44px targets, walked the keyboard sequence, and checked focus outlines and page width. A navigation color transition briefly failed contrast and was removed.
- Faculty and administrator captures used synthetic data. Database-backed checks require a disposable PostgreSQL instance. No surface was skipped and there are no open design decisions.

## Capture index

Each paired row uses the same filename at the same viewport width. Additional states use synthetic records or an unconfigured local sign-in service.

| View | Before 390 | After 390 | Before 1440 | After 1440 |
|---|---|---|---|---|
| 404 | [390px](../web/design-baseline/before/390/404.png) | [390px](../web/design-baseline/after/390/404.png) | [1440px](../web/design-baseline/before/1440/404.png) | [1440px](../web/design-baseline/after/1440/404.png) |
| Account settings | [390px](../web/design-baseline/before/390/account-settings.png) | [390px](../web/design-baseline/after/390/account-settings.png) | [1440px](../web/design-baseline/before/1440/account-settings.png) | [1440px](../web/design-baseline/after/1440/account-settings.png) |
| Admin accounts | [390px](../web/design-baseline/before/390/admin-accounts.png) | [390px](../web/design-baseline/after/390/admin-accounts.png) | [1440px](../web/design-baseline/before/1440/admin-accounts.png) | [1440px](../web/design-baseline/after/1440/admin-accounts.png) |
| Admin audit | [390px](../web/design-baseline/before/390/admin-audit.png) | [390px](../web/design-baseline/after/390/admin-audit.png) | [1440px](../web/design-baseline/before/1440/admin-audit.png) | [1440px](../web/design-baseline/after/1440/admin-audit.png) |
| Admin controls | [390px](../web/design-baseline/before/390/admin-controls.png) | [390px](../web/design-baseline/after/390/admin-controls.png) | [1440px](../web/design-baseline/before/1440/admin-controls.png) | [1440px](../web/design-baseline/after/1440/admin-controls.png) |
| Admin overview | [390px](../web/design-baseline/before/390/admin-overview.png) | [390px](../web/design-baseline/after/390/admin-overview.png) | [1440px](../web/design-baseline/before/1440/admin-overview.png) | [1440px](../web/design-baseline/after/1440/admin-overview.png) |
| Admin providers | [390px](../web/design-baseline/before/390/admin-providers.png) | [390px](../web/design-baseline/after/390/admin-providers.png) | [1440px](../web/design-baseline/before/1440/admin-providers.png) | [1440px](../web/design-baseline/after/1440/admin-providers.png) |
| Admin verification | — | [390px](../web/design-baseline/after/390/admin-verification.png) | — | [1440px](../web/design-baseline/after/1440/admin-verification.png) |
| Assignment | [390px](../web/design-baseline/before/390/assignment.png) | [390px](../web/design-baseline/after/390/assignment.png) | [1440px](../web/design-baseline/before/1440/assignment.png) | [1440px](../web/design-baseline/after/1440/assignment.png) |
| Course editor | [390px](../web/design-baseline/before/390/course-editor.png) | [390px](../web/design-baseline/after/390/course-editor.png) | [1440px](../web/design-baseline/before/1440/course-editor.png) | [1440px](../web/design-baseline/after/1440/course-editor.png) |
| Courses empty | — | [390px](../web/design-baseline/after/390/courses-empty.png) | — | [1440px](../web/design-baseline/after/1440/courses-empty.png) |
| Courses | [390px](../web/design-baseline/before/390/courses.png) | [390px](../web/design-baseline/after/390/courses.png) | [1440px](../web/design-baseline/before/1440/courses.png) | [1440px](../web/design-baseline/after/1440/courses.png) |
| History | [390px](../web/design-baseline/before/390/history.png) | [390px](../web/design-baseline/after/390/history.png) | [1440px](../web/design-baseline/before/1440/history.png) | [1440px](../web/design-baseline/after/1440/history.png) |
| Home | [390px](../web/design-baseline/before/390/home.png) | [390px](../web/design-baseline/after/390/home.png) | [1440px](../web/design-baseline/before/1440/home.png) | [1440px](../web/design-baseline/after/1440/home.png) |
| Instructor preview | [390px](../web/design-baseline/before/390/instructor-preview.png) | [390px](../web/design-baseline/after/390/instructor-preview.png) | [1440px](../web/design-baseline/before/1440/instructor-preview.png) | [1440px](../web/design-baseline/after/1440/instructor-preview.png) |
| Materials empty | — | [390px](../web/design-baseline/after/390/materials-empty.png) | — | [1440px](../web/design-baseline/after/1440/materials-empty.png) |
| Materials | [390px](../web/design-baseline/before/390/materials.png) | [390px](../web/design-baseline/after/390/materials.png) | [1440px](../web/design-baseline/before/1440/materials.png) | [1440px](../web/design-baseline/after/1440/materials.png) |
| Review finding | [390px](../web/design-baseline/before/390/review-finding.png) | [390px](../web/design-baseline/after/390/review-finding.png) | [1440px](../web/design-baseline/before/1440/review-finding.png) | [1440px](../web/design-baseline/after/1440/review-finding.png) |
| Review start | [390px](../web/design-baseline/before/390/review-start.png) | [390px](../web/design-baseline/after/390/review-start.png) | [1440px](../web/design-baseline/before/1440/review-start.png) | [1440px](../web/design-baseline/after/1440/review-start.png) |
| Rubric start | [390px](../web/design-baseline/before/390/rubric-start.png) | [390px](../web/design-baseline/after/390/rubric-start.png) | [1440px](../web/design-baseline/before/1440/rubric-start.png) | [1440px](../web/design-baseline/after/1440/rubric-start.png) |
| Rubric | [390px](../web/design-baseline/before/390/rubric.png) | [390px](../web/design-baseline/after/390/rubric.png) | [1440px](../web/design-baseline/before/1440/rubric.png) | [1440px](../web/design-baseline/after/1440/rubric.png) |
| Setup | — | [390px](../web/design-baseline/after/390/setup.png) | — | [1440px](../web/design-baseline/after/1440/setup.png) |
| Sign in code | — | [390px](../web/design-baseline/after/390/sign-in-code.png) | — | [1440px](../web/design-baseline/after/1440/sign-in-code.png) |
| Sign in | [390px](../web/design-baseline/before/390/sign-in.png) | [390px](../web/design-baseline/after/390/sign-in.png) | [1440px](../web/design-baseline/before/1440/sign-in.png) | [1440px](../web/design-baseline/after/1440/sign-in.png) |
| Student preview | [390px](../web/design-baseline/before/390/student-preview.png) | [390px](../web/design-baseline/after/390/student-preview.png) | [1440px](../web/design-baseline/before/1440/student-preview.png) | [1440px](../web/design-baseline/after/1440/student-preview.png) |
| Workspace error | — | [390px](../web/design-baseline/after/390/workspace-error.png) | — | [1440px](../web/design-baseline/after/1440/workspace-error.png) |
| Workspace loading | — | [390px](../web/design-baseline/after/390/workspace-loading.png) | — | [1440px](../web/design-baseline/after/1440/workspace-loading.png) |

# Phase 4: cleanup, QA and polish

## Step 1: environment check — BLOCKED (needs `npm ci`)

- Node v24.19.0 (AGENTS.md asks for 22; `engines` allows >=20.9). Python 3.12.10 (AGENTS.md asks for 3.13).
- `web/node_modules` is incomplete (35 entries). `npm run build` fails: `@fontsource-variable/source-sans-3` and `source-serif-4` font files cannot be resolved. Both are in package.json, so `npm --prefix web ci` should fix it.
- No `.venv` at the repo root. No Playwright browsers in `%LOCALAPPDATA%\ms-playwright` (run `npx playwright install chromium`).
- `web/.env.local` defines the Supabase, Google sign-in, provider and limit keys. Names only were checked.
- No Docker and no `psql`, so the skipped database tests (step 6) cannot be run here.

## Step 2: scope audit — STOPPED for confirmation

BASE = a025724 (parent of 98e28fa, the first commit that adds `web/design-baseline`).

- Outside `web/` and `docs/`: only `AGENTS.md` (added).
- `web/lib/api.js`: empty diff.
- No test files under `web/tests` or `tests/` changed, so step 3 has nothing to flag. Capture scripts live in `web/design-baseline/` (`capture.spec.mjs`, `fixture.mjs`, `playwright.config.mjs`).
- Auth-related: `web/components/SignIn.js` changed. It imports `getSupabase`. The diff is markup and class names only: it removes the marketing `FEATURES` block and the `Icon` import, changes h2 to h1, and adds the `entry-sheet`, `reading-field`, `reading-button` and `min-h-target` classes. `sendLink`, `verifyCode`, form attributes and Supabase calls are untouched.
- A grep of every changed line in `web/app` and `web/components` for supabase, session, signIn, verifyOtp, role, redirect, router, fetch and /api found only `role="status"` and `role="alert"` attributes in `app/page.js` and `Admin.js`. No auth logic changed.

Decision: the run stops here because an auth-related file changed. Waiting for the user to confirm that the SignIn.js change is acceptable.

## Phase 4 results (steps 1 to 12)

- Step 1: `npm --prefix web ci` and `playwright install chromium` fixed the environment; the production build passes. Node 24 and Python 3.12 differ from AGENTS.md. No `.venv` was created, so the Python tests were not run.
- Step 2: the user confirmed that the markup-only `SignIn.js` change is fine.
- Step 3: no test file changed between BASE and HEAD, so no assertion was removed or weakened.
- Step 4: `/design-preview` calls `notFound()` when `NODE_ENV` is production; the client page moved to `Preview.js`. Verified 404 with `next start`; the axe scan still loads it in development.
- Step 5: `Dialog.js` had no importer and was deleted; the build passes.
- Step 6: no Docker or PostgreSQL, so the database tests were not run (flows listed in redesign-summary.md).
- Step 7: added `@axe-core/playwright` as a dev dependency. `a11y.spec.mjs` scans 29 states at 390 and 1440 with WCAG 2.0, 2.1 and 2.2 A/AA tags. No violations. Setup is not covered because it needs an unconfigured Supabase server.
- Step 8: `stress.spec.mjs` uses a 136-character unbroken word plus very long sentences in course, material, rubric, finding and preview content. No overflow, so no CSS change.
- Step 9: `settings.spec.mjs` covers keyboard-only sign-in, review and accept, reduced motion, and 200% and 400% zoom reflow. All pass.
- Step 10: JS +6 KB gzip (+2%), CSS +1.5 KB gzip, fonts +80 KB woff2. Sign-in Lighthouse: performance 91 vs 90, accessibility 100, best practices 100, CLS 0 vs 0.143. Measured CLS on signed-in Home and the editor with synthetic data. The 390px editor shows about 0.1 on both BASE and HEAD, so it is not a redesign regression.
- Step 11: 6 unit tests pass. Playwright: 16 pass, 0 fail, 3 skip (database).

Follow-ups after review:

- Fixed a redesign regression: the loading sheet's top margin made the workspace jump 27px when it arrived (editor start screen CLS up to 0.45 at 390px). Added `.entry-flush`; CLS is now 0.08 to 0.11, equal to BASE.
- The Tab-only keyboard test now reaches every control with Tab, including opening a course and Dismiss. The reflow check includes review findings.
- The stress spec now flags clipped text, saves full-page screenshots, and covers slow and failed generation.
- The axe scan also covers the sign-in error and review start states.
- No commit between BASE and HEAD carries a Co-Authored-By trailer.
- This section was written in one batch at the end, not after each step.
