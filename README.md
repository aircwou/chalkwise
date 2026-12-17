# Chalkwise

**Calm, simple AI help for university professors.**
Pick a task → paste course info (or upload a PDF/Word file) → press one big button → copy, download Word, or print to PDF.

*Why "Chalkwise"?* Chalk is the oldest teaching technology, and *wise* is what good judgement in the classroom looks like. The name promises a quiet helper that respects the professor's expertise, not a tech product to learn.

> Before launching publicly, check that the name is free to use (trademark and domain) in your country.

## The four helpers

| Card | What the professor gets |
|---|---|
| **Make My Assignment AI-Proof** (Assignment Protector & Redesigner) | Redesigned assignment brief · Student process checklist · 3 oral verification questions. Three goals: keep AI out and verify in class / allow AI but grade thinking / make it real-world. |
| **Grade Faster with Fairness** (Instant Rubric & Feedback Helper) | Rubric table (Criteria · Excellent · Good · Needs Work · Points) for 100-point, A–F or Pass/Fail · 5–7 feedback comments · optional suggestions on an anonymised draft. |
| **Clear Rules for My Class** (Syllabus AI Policy Generator) | Syllabus policy statement · 3-line student AI disclosure box · 60-second Day-1 script with slide text. No typing needed: four permission levels × two tones. |
| **Save 2 Hours of Prep** (Class Prep & Engagement Booster) | 10-minute active-learning hook with timing · "What students will walk in saying" (strong / average / flawed ChatGPT answers + follow-up questions) · a tricky-moment rehearsal. |

Also included: a magic-link or 6-digit-code sign-in (Google optional), a skippable 3-step tour, the **BUS 101: Intro to Strategy** sample course on every form, **My Saved Materials** organised by course (edit, rename, move, delete), editable results (including the rubric grid), copying formatted for Canvas, Blackboard and Moodle, Word export from Python, print-ready PDF, a privacy banner on every form, an optional "use your own free key" setting (stored only in the browser), a per-professor daily limit on the shared keys, friendly errors, and a responsive layout built to WCAG AA (18 px base text, keyboard tabs, focus rings, labelled fields, live regions).

## Architecture

```
Browser (Next.js 16, React 19, Tailwind 4, plain JavaScript)
  │  supabase-js: magic link / code / Google sign-in
  │  fetch /api/* with the professor's access token
  ▼
Vercel ── vercel.json "services" ──┬── web  (web/)  every page
                                   └── api  (api/)  /api/*  FastAPI (Python 3.12)
                                          │
                                          ├─ Supabase Auth  /auth/v1/user   verifies the token
                                          ├─ Supabase REST  materials, usage (row-level security, as the professor)
                                          ├─ Gemini (google-genai)  ──fallback──▶  Groq (httpx, OpenAI-compatible)
                                          ├─ pypdf / python-docx  text extraction
                                          └─ python-docx  Word export
```

- **No service-role key anywhere.** The Python service calls Supabase *as the signed-in professor*, so row-level security enforces ownership. Checked against Postgres 16: professors can't read or edit each other's materials, can't insert rows owned by someone else, and can't lower their usage count.
- **Fallback chain:** `GEMINI_MODELS` in order, then `GROQ_MODELS` in order (overridable with `PROVIDER_ORDER`). Duplicate entries are tried once. Rate-limited, retired, slow, or badly shaped answers move on using a 55-second attempt budget; this is not a hard end-to-end request deadline. A bad key or timeout skips that provider.
- **Structured answers:** each tool asks for a fixed set of fields with a small formatting vocabulary (headings, bullets, numbers, checklists, notes, bold, italic). The answer is checked before it is accepted, then rendered by the same rules in the browser (`web/lib/markdown.js`) and in Word (`api/core/documents.py`). All text is escaped before display.
- **Prompt hygiene:** pasted course material is fenced and labelled as content only. The assistant is told never to invent student details or recommend AI-detection software.

## Folder layout

```
chalkwise/
├── vercel.json              two services + /api routing
├── package.json             convenience scripts (dev:web, dev:api, build)
├── requirements.txt         -r api/requirements.txt
├── .env.example
├── DEPLOYMENT.md            step-by-step setup (also provided as a Word file)
├── supabase/schema.sql      tables, row-level security, usage function
├── api/                     Python service (FastAPI)
│   ├── index.py             routes
│   ├── requirements.txt     fastapi, python-multipart, httpx, google-genai, pypdf, python-docx
│   ├── .python-version      3.12
│   └── core/
│       ├── ai.py            Gemini + Groq callers, fallback chain, JSON extraction
│       ├── prompts.py       the four tools: inputs, instructions, answer checks
│       ├── supabase.py      token check, daily usage, saved materials
│       ├── documents.py     PDF/DOCX reading, Word writing
│       ├── config.py        environment settings
│       └── errors.py        friendly errors
└── web/                     Next.js site
    ├── app/                 / (dashboard), /tool/[toolId], /saved, /settings
    ├── components/          AppShell, SignIn, MaterialView, RubricTable, Tour, …
    └── lib/                 api, supabase, tools (+ BUS 101 sample), markdown, clipboard
```

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Setup check (no sign-in) |
| GET | `/api/usage` | Today's creations vs the limit |
| POST | `/api/generate` | `{tool, inputs}` → `{title, course_name, sections}` |
| POST | `/api/extract-text` | multipart `file` (.pdf/.docx/.txt, ≤ 4 MB) → `{text, truncated}` |
| POST | `/api/export-docx` | `{title, course_name, sections}` → .docx download |
| POST | `/api/check-key` | Checks a professor's own key (Settings) |
| GET/POST | `/api/materials` | List / save |
| PATCH/DELETE | `/api/materials/{id}` | Edit / delete |

All routes except `/api/health` need `Authorization: Bearer <Supabase access token>`. Errors always come back as `{"error": "<plain-language message>", "code": "<machine code>"}`.

## Setup

### Run locally on Windows

After installing the project dependencies and configuring `web/.env.local`, run this from the repository root:

```powershell
.\start-local.ps1
```

The script starts the web app and API in separate PowerShell windows, or reuses healthy services already running on their default ports.

See **DEPLOYMENT.md** for the full 30–45 minute guide covering Supabase, the free Gemini and Groq keys, sign-in emails, Vercel environment variables, a smoke test, and troubleshooting.

See [AI_REVIEW.md](AI_REVIEW.md) for the AI flow review, tested optimizations, draft privacy behavior, and outstanding operator checks. Non-empty student drafts (pasted or uploaded) require acknowledgment of provider transmission and possible retention before generation. Raw drafts are excluded from new saved inputs and browser form storage; generated feedback remains saveable and may quote the draft. Existing saved records are not automatically cleaned up.
