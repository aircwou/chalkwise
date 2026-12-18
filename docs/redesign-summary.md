# Faculty Reading Room redesign: summary

## What changed

- Phases 1 to 3 applied the Faculty Reading Room design system ([design-system.md](design-system.md)) to every surface: sign-in, setup, Home, Courses, Materials, Account, the assignment, rubric and review editor, previews, the Super Admin portal and the 404 page.
- Phase 4 made `/design-preview` return 404 in production, deleted the unused `Dialog` component and added three Playwright specs: axe accessibility scan, long-content stress, and keyboard, reduced-motion and zoom checks.
- `@axe-core/playwright` is the only new dependency (dev only).
- Nothing changed in `web/lib/api.js`, backend or Python code, or Supabase and auth logic. The only auth-related file touched in the redesign is `SignIn.js`, and only its markup and classes.

## Verified, and how

| Check | Result |
|---|---|
| Production build | Passes |
| Unit tests (`npm --prefix web test`) | 6 pass |
| Playwright (`npm --prefix web run test:browser`) | 14 pass, 0 fail, 3 skip |
| axe WCAG 2.0 to 2.2 A/AA, 27 states at 390 and 1440px | No violations |
| Long names, titles and quotations | No horizontal overflow at either width |
| Keyboard-only sign-in, review, accept | Works |
| `prefers-reduced-motion` | No transitions or animations remain |
| 200% (720px) and 400% (320px) reflow | No horizontal scroll on Home, Courses, Materials, Account, Rubric |
| `/design-preview` in production | 404 |
| Bundle vs BASE | JS +6 KB gzip, CSS +1.5 KB gzip, fonts +80 KB |
| Lighthouse, sign-in page | Performance 91 (BASE 90), accessibility 100, best practices 100, CLS 0 (BASE 0.143) |

Data in all browser checks was synthetic, with mocked API responses.

## Not verified

- The 8 Python database tests (`tests/test_workspace.py`) and the 3 database Playwright tests in `stack.spec.mjs`. There is no Docker or PostgreSQL here. They cover: registration, reservations, MFA and key rotation, term and stale-revision handling, recovery and suspension, unapproved fallback, last-admin protection; and in the browser the full professor path with DOCX export, admin controls without access to faculty documents, and two tabs not overwriting a newer edit.
- The Python test suite as a whole (no `.venv`; Python 3.12 here, 3.13 in AGENTS.md; Node 24 here, 22 in AGENTS.md).
- Lighthouse on signed-in Home and the editor (they need a real session). CLS was measured there instead.
- Real devices, real data, screen readers, and the setup screen under axe.
- Hover and pressed states under axe; colour contrast of those states relies on the design-system matrix.

## Known issues

- Editor start screen at 390px has a layout shift of about 0.1. It is the same on the pre-redesign build, so it is not a regression.
- Signed-in Home at 1440px has a CLS of about 0.02 against 0.007 before. It is well under the 0.1 threshold.
- LCP on sign-in was 3.0 s against 2.5 s before in simulated throttling (the two self-hosted fonts add 80 KB).

## Manual test checklist

- [ ] Sign in with a real email on a real phone; confirm the link and the code path both work.
- [ ] Open a real course, a real material, and the editor with real long titles; look for clipped or overlapping text.
- [ ] Run a real review: read a finding, Show source, Apply suggested wording, Accept and Dismiss, then Approve revision.
- [ ] Export student and instructor copies; confirm the student file has no instructor content.
- [ ] Open the admin portal as a super admin: verification, controls preview and apply, audit.
- [ ] Zoom to 200% on a laptop; turn on reduced motion in the operating system.
- [ ] Use a screen reader on sign-in, a finding row and the rubric table.
- [ ] Ask a real professor to complete: create a course, draft an assignment, make a rubric, review it. Note any hesitation.
- [ ] With a disposable PostgreSQL: set `CW_TEST_DB`, run `python -m unittest discover tests` and `npm --prefix web run test:browser`.
