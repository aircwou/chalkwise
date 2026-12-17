# Chalkwise 1.1 setup and recovery

Use a separate Supabase project for testing. This migration assumes one institution and a dedicated Auth tenant. Registration enforcement affects **every new user in this Auth tenant**. Do not install in a tenant shared with unrelated apps. No production change is part of this branch.

## Before migration

1. Compare the actual catalog to supabase/schema.sql, including Auth users, public.materials and public.generation_usage, functions, policies and foreign keys. Check whether another trigger already controls registrations.
2. Pause legacy writes. Take an encrypted database backup including Auth, roles, grants and schema. Test a restore in an isolated environment with outgoing email and provider traffic blocked. Verify ownership, record counts, stable IDs, timestamps and hashes. Review historical input keys, individual feedback and possible quotations with the authorized data custodian. Keep content out of reports and logs.
3. The following inventory returns counts only. Resolve unexpected types, missing owners, raw drafts and sensitive text in ordinary sections before migration.

```sql
select tool, count(*) as total,
 count(*) filter (where inputs ? 'student_draft') as draft_fields,
 count(*) filter (where sections @> '[{"id":"draft_feedback"}]') as feedback_fields,
 count(*) filter (where u.id is null) as orphaned
from public.materials m left join auth.users u on u.id=m.user_id group by tool;
```

## Install

- For a new project run supabase/schema.sql once, then supabase/v11.sql immediately. Existing installations matching the baseline run only v11.sql. Use a migration owner permitted to create a group role and install an Auth trigger. Keep cw out of exposed PostgREST schemas.
- The migration retains the original tables and revokes legacy client writes and reads. Version one of each item keeps its original ID, timestamps, owner and section order. The workspace omits historical inputs and dedicated individual feedback. Originals remain protected for retention review. Labels stay available under No course. Repeating the migration does not recreate edited items or reapprove accounts.
- Create a separate database login with a strong secret supplied through the database administration interface. Grant only the cw_backend group. The login must be a member that can SET ROLE, with no ownership, superuser or BYPASSRLS privileges. Use SSL and the provider's pooler or direct database URI for CW_DATABASE_URL. Never ship this URI to the browser.

```sql
-- Substitute the provisioned login.
grant cw_backend to chalkwise_api;
-- Both counts must be zero immediately after initial migration.
select count(*) from public.materials m left join cw.items i on i.id=m.id
 where i.id is null or i.owner<>m.user_id or i.created<>m.created_at or i.updated<>m.updated_at;
select count(*) from auth.users u left join cw.accounts a on a.id=u.id where a.id is null;
```

Verify legacy section equality against the reviewed source after excluding the two private section IDs. Check archived and old policy documents by opening and exporting them. Validate direct authenticated reads and writes are denied. Stop the cutover on any mismatch.

## Auth and administration

Enable Supabase email OTP, configure SMTP and allow the local sign-in redirect. Optionally configure Google and set NEXT_PUBLIC_ENABLE_GOOGLE_SIGNIN. Enable TOTP factors. Keep email verification enabled. The public URL and public key go into the NEXT_PUBLIC_SUPABASE variables in web/.env.local. Configure matching SUPABASE_URL and SUPABASE_ANON_KEY for FastAPI.

Existing accounts are Professors, including accounts without materials. Active bans at cutover stay inactive until reinstated. For a fresh installation insert a controlled invitation first, then let the designated operator sign in. Verify the exact UUID through Auth before promotion.

```sql
insert into cw.invitations(email) values ('replace-with-approved-address@example.invalid');
-- After address verification, substitute the operator's UUID.
begin;
with promoted as (
 update cw.accounts set role='admin' where id='REPLACE_UUID' and active
 returning id
)
insert into cw.audit(actor,action,target,outcome)
 select id,'bootstrap',id::text,'ok' from promoted;
commit;
```

Verify exactly one intended promotion. Sign out, sign back in and enroll a TOTP authenticator before using the portal. Use separate administrative accounts. Promotion removes access to personal course content while preserving it. Add a second verified administrator. Invitations authorize the specified address to sign in. Distribute the site URL separately. An empty domain list is invitation-only.

**Recovery drill** — With a second administrator present, verify the person through the institution's recovery process, suspend the affected account, invalidate its sessions and remove the lost factor through the trusted Auth operator. Restore access only after identity verification. Reenroll TOTP under supervision. Check that a single-factor session still cannot call /api/admin, test the new code and document the outcome without recovery secrets. If the only administrator is locked out, bootstrap a second verified operator first. Rehearse on isolated Auth before enabling service.

**Deletion requests** — Review the timestamp in Accounts. Verify identity and the institution's retention obligations. Provide the owner export, review legacy and backup copies, and record disposition through the approved privacy process. Do not delete Auth first. Retained account foreign keys deliberately prevent cascades. This release records requests and does not automatically purge data.

## Providers and privacy

Generate CW_KEY_SECRET once with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. Keep it in server secrets and store its recovery copy separately. Changing it without re-encrypting active provider credentials makes those credentials unreadable. Optional initial GEMINI_API_KEY and GROQ_API_KEY values are server-only. A disabled or rotated database entry takes precedence. Configure approved model lists through GEMINI_MODELS and GROQ_MODELS. Use the portal to test and rotate keys with a fixed request. A key test can incur a provider charge.

Start paused. Set per-user and institution daily limits, a conservative per-attempt estimate and budget in the same currency, IANA time zone and escalation contact. Estimates include unsuccessful and uncertain shared attempts. They are not invoices. Check uncertain attempts against provider statements before adjusting budgets. Test credentials and personal credentials are reported separately from shared spend. Personal keys remain off by default.

Choose feature routes in fallback order. Use only approved processors. Before enabling real draft processing, obtain written approval for providers, allowed data, retention, deletion, backup expiry and contacts. Match the feedback route to the approved list. Until then use synthetic documents only. Suppress sensitive request bodies, headers, query parameters and provider payloads in reverse proxy and monitoring logs. Keep ingress below the host request limit. Use no more than 4 MB for uploads.

## Rollback

Pause generation and stop writes. Snapshot the current database including new revisions, approvals and encrypted credentials. Keep it intact. Roll back the application to a compatible build or restore the pre-migration backup in isolation and reconcile subsequent writes under owner review. A v1.0 application pointed at the frozen public tables cannot serve the new records. Never restore the legacy grants over an active v1.1 installation. Recheck registration, isolation, totals, document hashes and approval history before any traffic change. A configuration rollback does not restore disabled or rotated keys.

## Verification and pilot

### Local results, 17 December 2026

| Check | Result |
| --- | --- |
| Python including PostgreSQL integration | 38 passed |
| Node privacy and scoring tests | 6 passed |
| Chromium through Playwright | 9 passed |
| Next.js production build | Passed |
| Git whitespace check | Passed |

The integrated browser harness ran Next.js and FastAPI against a temporary PostgreSQL 17 database. It simulated the Auth identity and AI replies. The professor workflow covered course creation, redesign, rubric correction, approval, Word download, reopen and restore. A separate two-tab test recovered conflicting changes as a copy. The administrator workflow changed a budget and checked the audit record. No live database, provider key or real student submission was used.

### Feature verification

| Area | Implementation and evidence | Further verification |
| --- | --- | --- |
| Navigation | Three Home actions, example, recent work, one editor, optional course and options. Browser tests exercise creation through export. | Time first use with faculty. Check terminology and discoverability. |
| Course profiles | Profile defaults, optional offerings, name and term required, separate workspaces. Account identifiers stay out of the normal generation payload. | Check offering labels with repeated sections and actual faculty preferences. |
| Syllabus import | FileUpload, page and table warnings, editable preview, confirmable syllabus excerpts and course switch. Extraction uses text patterns, without OCR. | Exercise real course formats, scans and damaged tables with synthetic documents. Verify ambiguous matches manually. |
| AI rules | Four AI modes, editable wording, examples, disclosure, explicit institution constraints and advisory prose review. | Institution must confirm wording and permitted exceptions. Ambiguous prose needs a human decision. |
| New semester | Atomic term copy for selected templates, archive and detach. Database tests check stale reviews, copying without feedback and recovery. | Compare retained wording to the original after changing defaults. |
| Assignment design | Goal or source, three approaches, constraints, exact phrase locks and instructor notes. Saved redesign uses comparison. | Evaluate feasibility, change rationale and quality with approved provider models. Locks check explicit text, not semantic equivalence. |
| Scoring and feedback | Editable row controls, outcome links, percentages, points, letter bands, pass/fail, comment bank and isolated feedback. Python and JS check exact decimal totals and band coverage. | Validate local grading conventions. Confirm imported rows before approval. Unrecognized layouts require manual rows. |
| Review and approval | Versioned findings, quotes, suggestions, independent scoring and rule checks, decisions, acknowledged gaps and transactional approval. Integration tests exercise invalid and corrected totals. | Check shortcut quality and coverage against representative assignments. Unavailable AI is reported explicitly. |
| Section editing | Section comparisons, explicit apply or discard and stale-source rejection. | Verify a late response after an intervening edit with a slow provider. |
| Saving and recovery | Server revisions, two-second autosave, open-tab recovery, copies, archive, trash, history and restore. Browser tests exercise two competing tabs. | Offline edits survive only while that tab stays open. |
| Export | Student allowlist, explicit instructor switch, formatted copy, Word and browser print. Tests inspect DOCX XML and the student preview. | Visually check multi-page output and paste fidelity in the intended editor. |
| Student drafts | Configured policy gate, per-change consent, temporary draft and feedback, quotation review before copy or download. Tests cover upload and paste and inspect local persistence. | Check provider contracts, proxy logging and deletion rules before any real draft. |
| Access | Active identity checks, invitation trigger, isolated portal, assurance level check, suspension and serialized last-admin protection. Database tests cover owner isolation and concurrent changes. | Exercise OTP, Google, factor enrollment, recovery and suspension against staging Auth. |
| Administration | Masked encrypted key rotation, model allowlists, feature routing, rollback, budgets, controls, metadata and audit. Browser test changes controls. Python tests use simulated key verification. | Verify credential revocation and rollback with non-production keys. |
| Generation | Provider attempts reserved under a transaction lock, deduplication, declared routing, overall timeout budget and cancellation. Tests race two requests for one remaining slot. | Compare attempt estimates with provider invoices. Cancellation cannot recall content already transmitted. |
| Migration | Local PostgreSQL tests build legacy fixtures, clone and restore a database snapshot and replay v11 twice. Compare originals and ownership. | Actual project schema, sensitive legacy records, backup expiry and production-sized restore remain unverified. |
| Privacy and spending | Shared generation starts paused and student draft processing starts disabled. | Record written approvals and configure limits, data types, retention, deletion, expiry, recipients and contacts. |
| Faculty pilot | Protocol below. Browser automation includes a 360 px viewport. | Pilot, manual assistive-technology checks and comparative ratings are pending. |

### Moderated pilot

Recruit twelve professors from at least three disciplines. Include six occasional AI users and six experienced users. Alternate equivalent tasks between Chalkwise and each participant’s normal workflow. Start signed in. Include generation time. Count any moderator intervention as assisted.

Record only a participant code, experience group, discipline, task order, completion, elapsed time, errors, retries, help and categorical failure reasons. Do not capture teaching content or student data in telemetry. Use synthetic tasks and independent faculty reviewers blinded to product for ratings.

1. Start from an existing brief. At least ten participants, including five per experience group, must draft independently in three minutes.
2. Repair an 80/100 allocation and explain what requires judgment. At least eleven must succeed. Nobody may approve an invalid total.
3. Change one section, recognize a stale rubric and restore the previous wording unassisted. At least ten must succeed.
4. All twelve must export only the intended student material. At least ten must reopen their work in under 30 seconds.
5. Compare median time to a usable package against the usual workflow. Require at least 20% improvement and no decline in blind accuracy, alignment or feasibility ratings.

### Hold criteria

Exercise keyboard-only operation, visible focus, screen-reader announcements, reduced motion, text and control contrast, 200% zoom, 360 px width, 48 px primary controls and table navigation. Check long documents, network interruption, duplicate submissions, failed providers, forbidden fallback, role changes, quota races, recovery and both export audiences.

Hold rollout on any unresolved data-loss, privacy, authorization or scoring blocker or missed pilot target. Review failures by group, correct them and repeat affected tasks. Report the small pilot as directional evidence only.
