# Phase 3 redesign

## Editor and findings

Implemented the reading sheet and separated evidence, wording, and decisions. Accept is primary. Existing review availability and revision approval rules are preserved. Verification in progress.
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
