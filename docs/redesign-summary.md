# Faculty Reading Room redesign: summary

## What changed

- Phases 1 to 3 applied the Faculty Reading Room design system ([design-system.md](design-system.md)) to every surface: sign-in, setup, Home, Courses, Materials, Account, the assignment, rubric and review editor, previews, the Super Admin portal and the 404 page.
- Phase 4 also stopped the loading sheet's top margin from pushing the workspace down 27px when it arrives (the editor start screen at 390px had an intermittent layout shift of 0.45; it is now about 0.1, the same as before the redesign).
- Phase 4 made `/design-preview` return 404 in production, deleted the unused `Dialog` component and added three Playwright specs: axe accessibility scan, long-content stress, and keyboard, reduced-motion and zoom checks.
- `@axe-core/playwright` is the only new dependency (dev only).
- Nothing changed in `web/lib/api.js`, backend or Python code, or Supabase and auth logic. The only auth-related file touched in the redesign is `SignIn.js`, and only its markup and classes.

## Verified, and how

| Check | Result |
|---|---|
| Production build | Passes |
| Unit tests (`npm --prefix web test`) | 6 pass |
| Playwright (`npm --prefix web run test:browser`) | 16 pass, 0 fail, 3 skip |
| axe WCAG 2.0 to 2.2 A/AA, 29 states at 390 and 1440px | No violations |
| Long names, titles and quotations, plus slow and failed generation | No overflow, no clipped text; full-page screenshots reviewed at 390px |
| Tab-only sign-in, open a course, review, Show source, Accept and Dismiss | Works; every control was reached with Tab |
| `prefers-reduced-motion` | No transitions or animations remain |
| 200% (720px) and 400% (320px) reflow | No horizontal scroll on Home, Courses, Materials, Account, Rubric, review findings |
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

- Editor start screen at 390px has a layout shift of about 0.1. It is the same on the pre-redesign build.
- Signed-in Home at 1440px has a layout shift of about 0.02 to 0.03 against 0.007 before; well under the 0.1 threshold. A header and content shift of about 13px happens with the fonts blocked too, so it comes from the page loading, not the fonts.
- LCP on the sign-in page was 3.0 s against 2.5 s before in one simulated-throttling run each. I did not repeat the runs, so treat it as unconfirmed.
- Lighthouse was fetched on demand with `npx` and is not in `package.json`.

## Manual flows for the skipped database tests

Run these with a real or disposable database. Each matches a skipped test.

1. **Professor path (stack test 1).** Sign in as a professor. Create the course BUS 101, term Fall. Design an assignment ("Compare local pricing"), then Create rubric (expect "80 of 100 allocated"). Open Review: Approve revision must be disabled. Set Passing rule to "50 points" and the first Points to 40, run Review again, tick the acknowledgement, then Approve revision ("Approved revision"). Open Preview: the student copy must not show private notes. Download Word: a .docx file arrives. Reload, reopen the material from the list ("Approved · Saved"), open History, open Revision 1, Restore as draft ("Draft · Saved").
2. **Admin (stack test 2).** Sign in as an admin. Controls: change Daily budget to 55, Preview changes, Apply changes ("Operation completed."). Audit shows the settings change. No faculty course or material (such as BUS 101) appears anywhere in the portal.
3. **Two tabs (stack test 3).** Open the same material in two tabs. Edit the title in tab 1 and wait for "Revision 2 · Draft · Saved". Edit the title in tab 2: it must show Reload and refuse to overwrite. Save as copy: the title becomes "... copy".
4. **Basic flow (`test_flow`).** A professor cannot open the admin API or another professor's material. Create a course and a material, review it, approve it, then save twice with the same revision: the second save must say it conflicts. History marks the revision as approved, and the review is marked stale after the edit. Delete the course, and the account export still lists the material.
5. **Registration (`test_registration`).** An email that an admin has not invited cannot create an account. After an admin invites it, it can.
6. **Daily limits (`test_reservations`).** With a daily quota of 1, two generations at once give one success and one "limit reached". A cancelled request cannot be generated later. Drafting feedback is refused once the admin policy version has changed.
7. **MFA and keys (`test_mfa_and_rotation`).** An admin without MFA is refused the portal and shown as unverified. Rotating a provider key shows only its last four characters; the full key is never shown or stored in plain text. Disabling it shows it as disabled.
8. **Course changes and templates (`test_term_and_stale`).** Edit a course after a review: the review becomes stale and approving is refused. Copy a course using a material as a template: the copy has no private feedback bank.
9. **Suspension and recovery (`test_recovery_and_suspension`).** A second verified admin can deactivate and reactivate another admin and a professor; deactivated accounts are refused.
10. **Private feedback fallback (`test_unapproved_fallback`).** If the approved provider times out on student-draft feedback, the app must not send the draft to an unapproved second provider; the user sees an unavailable message and the admin report shows an uncertain call without the draft text.
11. **Last admin (`test_z_last_admin`).** Two admins disabling each other at once: exactly one succeeds, and one active admin remains.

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
