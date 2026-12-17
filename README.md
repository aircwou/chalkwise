# Chalkwise 1.1

A single-institution assessment workspace. Professors can design an assignment, create a rubric or review an assessment without setting up a course. The separate Super Admin portal controls invitations, provider access, institutional policy and service health.

## Local setup

Use Node 22, Python 3.13 and an isolated Supabase project. Follow [the database and access runbook](DEPLOYMENT.md) first. The earlier Word deployment guide and v1.0 AI review describe the old release.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm --prefix web ci
if (-not (Test-Path web/.env.local)) { Copy-Item web/.env.example web/.env.local }
# Configure web/.env.local using DEPLOYMENT.md before starting.
.\start-local.ps1
```

Alternatively run the following in two terminals with the virtual environment active.

```sh
python -m uvicorn index:app --app-dir api --env-file web/.env.local --host 127.0.0.1 --port 8000
npm --prefix web run dev
```

Open http://localhost:3000. The development server proxies /api to FastAPI. Vercel routing remains in vercel.json.

## How it works

- The Next.js App Router authenticates with Supabase. Home mounts a role-specific workspace. Each editor retains its own unsaved state in the open tab. Closing a tab discards offline edits.
- FastAPI verifies the access token and active role. The server connects directly to the private PostgreSQL schema through psycopg. Row policies restrict academic records to the professor. Server secrets never belong in NEXT_PUBLIC variables.
- Course defaults apply to new work. Change switches workspaces. Attach keeps the text. Updating outcomes requires a separate choice. A new semester can copy selected templates.
- Open a saved brief to create a rubric in the same assessment or start a separate linked rubric. Reviews track exact revisions. Restoring creates another draft and leaves approval history intact.
- Choose Preview before printing or sharing. Use the instructor switch to export older class plans and policies. Private feedback stays in memory and requires quotation review before copying.

## API changes

All paths below use /api. Health is public. Other requests require a Supabase bearer token.

| Area | Routes |
| --- | --- |
| Profile | GET and PATCH /me, GET /me/export |
| Courses | GET and POST /courses, DELETE /courses/{id}?rev=N |
| Materials | GET /materials?q=&status=&offset=, POST /materials, GET and PATCH /materials/{id}, GET /materials/{id}/history |
| Review | POST /materials/{id}/review and /decision |
| Generation | POST /generate, /cancel/{request_id}, /extract-text, /export-docx and GET /usage |
| Administration | GET /admin?days=7 and POST /admin/{invite,access,test,rotate,disable,settings} |

Material bodies contain data, optional course ID and the expected rev for edits. Use PATCH with status trash or archived. Old clients must reload. The old direct database writes, hard-delete route and personal key check are retired. A 409 requires a fresh comparison or a copy. Generation uses a client request UUID and configuration version. Student feedback uses its own action and explicit consent.

## Verification

```sh
python -m unittest discover tests
npm --prefix web test
npm run build
cd web
npx playwright install chromium
npm run test:browser
```

For database and browser integration set CW_TEST_DB to a **disposable local** PostgreSQL superuser URL such as postgresql://tester@127.0.0.1:5432/postgres. Run the Python suite again and run `python tests/browser_stack.py` from the root. These tests create temporary databases and cluster roles. The browser harness uses a local FastAPI instance with simulated Auth and provider responses. Use only synthetic data. See [verification and pilot](DEPLOYMENT.md#verification-and-pilot).
