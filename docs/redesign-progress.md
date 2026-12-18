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
