# Chalkwise: Deployment and Setup Guide

This guide takes you from the downloaded folder to a live Chalkwise site on Vercel. It uses only free plans. Allow about 30–45 minutes the first time. Most of that is creating accounts.

Before deploying the draft-privacy update, read [AI_REVIEW.md](AI_REVIEW.md): deploy web/API together, verify model access and account terms, review legacy stored drafts, and check hosting timeouts and provider spend controls. The API now requires `draft_privacy_acknowledged: true` for a non-empty student draft. The existing daily counter is not a hard spending limit, and provider free-tier access must be verified for your account.

You will create four free accounts: **GitHub** (stores the code), **Supabase** (sign-in and saved materials), **Google AI Studio** and **Groq** (the two writing assistants), and **Vercel** (hosts the site). You will also need an email-sending account for sign-in emails (step 2.4).

---

## 1. Put the code on GitHub (5 minutes)

1. Create a free account at github.com and click **New repository**. Name it `chalkwise` and make it **Private**.
2. On the new repository page, click **uploading an existing file**. Drag in the *contents* of the `chalkwise` folder: `api`, `web`, `supabase`, `vercel.json`, `package.json`, `requirements.txt`, and the rest. Do **not** upload any `node_modules` or `.next` folders.
3. Click **Commit changes**.

If you use git on the command line instead:

```bash
cd chalkwise
git init && git add . && git commit -m "Chalkwise first version"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/chalkwise.git
git push -u origin main
```

---

## 2. Supabase: sign-in and saved materials (10 minutes)

### 2.1 Create the project
1. Go to supabase.com, sign up, and click **New project**.
2. Choose a name, set a database password (save it somewhere safe), and pick the region closest to your users.
3. Wait about 2 minutes for the project to start.

### 2.2 Create the tables
1. Left menu: **SQL Editor** → **New query**.
2. Open `supabase/schema.sql` from this folder, copy everything, paste it in, and click **Run**. You should see "Success". The script is safe to run again.

This creates:
- `materials`: each professor's saved materials. Row-level security means professors can only see and change their own.
- `generation_usage`: the per-professor daily counter that protects your shared free AI keys.

### 2.3 Copy your two Supabase settings
**Project Settings → API** (in newer dashboards: **Project Settings → API Keys** and **Data API**). Copy:
- the **Project URL** (e.g. `https://abcd1234.supabase.co`)
- the **anon public** key, or the **publishable** key (`sb_publishable_…`). Either works.

Never use the `service_role` or secret key anywhere in Chalkwise. It isn't needed.

### 2.4 Set up sign-in emails (required before real professors can sign in)
Supabase's built-in email sender is for testing only. It delivers only to members of your Supabase team and has a very low hourly limit. Professors outside your team will see "Email address not authorized" until you connect your own email-sending service:

1. Create a free account with a transactional email service that offers SMTP (for example Resend, Brevo, Postmark or Mailtrap) and verify your sending domain with them.
2. In Supabase: **Authentication → Emails → SMTP Settings** → enable **Custom SMTP** and enter the host, port, username and password that service gives you, plus a sender address on your verified domain.
3. **Authentication → Rate Limits**: raise the hourly email limit to suit your number of professors.

### 2.5 Allow your website address
**Authentication → URL Configuration**:
- **Site URL**: your Vercel address, e.g. `https://chalkwise.vercel.app` (update this after step 5 if you don't know it yet).
- **Redirect URLs**: add `https://chalkwise.vercel.app/**` and `http://localhost:3000/**`.

### 2.6 Show the sign-in code in the email (recommended)
Chalkwise lets professors type a code from the email, which helps when they read email on a phone but use Chalkwise on a laptop.
Supabase sends links by default. To also offer a code, go to **Authentication → Emails → Templates** and add this line to **Magic Link** and **Confirm sign up** (for new users when email confirmation is enabled). Keep the existing link in each template:

```html
<p>Or type this code in Chalkwise: <strong>{{ .Token }}</strong></p>
```

### 2.7 (Optional) Google sign-in
**Authentication → Sign In / Providers → Google**: follow Supabase's on-screen steps to create a Google OAuth client and paste its Client ID and Secret. Then set `NEXT_PUBLIC_ENABLE_GOOGLE_SIGNIN=true` in Vercel (step 5). If you skip this, the Google button stays hidden and email sign-in works on its own.

---

## 3. Free Google Gemini key (3 minutes)

1. Go to **aistudio.google.com** and sign in with a Google account.
2. Click **Get API key** → **Create API key**. Copy it.
3. Chalkwise tries `gemini-3.5-flash`, then `gemini-3.5-flash-lite`. If your AI Studio account lists different models, set `GEMINI_MODELS` to the models you want to use in order, separated by commas.

## 4. Free Groq key, the backup assistant (3 minutes)

1. Go to **console.groq.com**, sign up, open **API Keys** → **Create API Key**, and copy it (it starts with `gsk_`).
2. Model note: Groq retired `llama-3.3-70b-versatile` for free accounts on 16 August 2026. Chalkwise uses Groq's recommended replacements: `openai/gpt-oss-120b`, then `qwen/qwen3.6-27b`. You can change these with `GROQ_MODELS`.

If one assistant is busy or fails, Chalkwise automatically tries the next model, then the other service. Professors never see which one answered.

---

## 5. Deploy on Vercel (5 minutes)

1. Go to vercel.com, sign up with GitHub, and click **Add New → Project**. Import your `chalkwise` repository.
2. Leave **Root Directory** as the repository root. Vercel reads `vercel.json`, which defines two services:
   - `web`: the Next.js site (folder `web/`), which receives every page request
   - `api`: the FastAPI Python service (folder `api/`, entry point `index:app`), which receives every request to `/api/*`

   If Vercel asks for a framework preset, choose **Services**.
3. Open **Environment Variables** and add:

| Name | Value | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | your Project URL | from step 2.3 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | your anon or publishable key | from step 2.3 |
| `SUPABASE_URL` | same Project URL | read by the Python service |
| `SUPABASE_ANON_KEY` | same anon/publishable key | read by the Python service |
| `GEMINI_API_KEY` | your Gemini key | server-only. Never prefix with `NEXT_PUBLIC_` |
| `GROQ_API_KEY` | your Groq key | server-only |
| `DAILY_GENERATION_LIMIT` | `25` | free creations per professor per day on your shared keys |
| `NEXT_PUBLIC_ENABLE_GOOGLE_SIGNIN` | `false` or `true` | `true` only after step 2.7 |

Optional: `GEMINI_MODELS`, `GROQ_MODELS`, `PROVIDER_ORDER` (default `gemini,groq`), `AI_TOTAL_TIME_BUDGET_SECONDS` (default 55), `AI_PER_CALL_TIMEOUT_SECONDS` (default 40), `MAX_UPLOAD_MB` (default 4; Vercel rejects request bodies above 4.5 MB).

4. Click **Deploy**. When it finishes, copy your site address and, if needed, update the Site URL and Redirect URLs from step 2.5.

> **If the deploy fails on the `services` setting:** Vercel Services is a newer Vercel feature, and I couldn't confirm from Vercel's documentation whether every plan, including the free Hobby plan, supports it. If Vercel rejects the `services` key for your account, the code itself doesn't need to change, but the folder layout does: the site moves to the repository root and the Python code becomes a classic `/api/index.py` function. Keep the exact error message from the Vercel build log and pass it to your developer (or to Claude) to make that switch. It can't be tested here without a Vercel account.

---

## 6. Check that it works (5 minutes)

1. Open `https://YOUR-SITE/api/health`. You should see JSON with `"sign_in_ready": true` and `"writing_assistant_ready": true`. `"backup_assistant_ready": true` means both AI keys are set.
2. Open your site, enter your email, click the link in the email (or type the code), and you'll see the 4 cards and a short tour.
3. Click **Clear Rules for My Class** in the yellow sample box, then press **Write my class AI policy**. You should get results in about 15–40 seconds.
4. Try **Download Word**, **Print or save as PDF**, **Copy this part** (paste into your LMS), and **Save to My Materials**.

---

## 7. Troubleshooting

| What you see | What to do |
|---|---|
| "Email address not authorized", or no email arrives | Set up custom SMTP (step 2.4). Check spam folders. |
| The sign-in link opens the wrong site or shows an error | Fix the Site URL and Redirect URLs (step 2.5). |
| "Almost ready" page | The `NEXT_PUBLIC_SUPABASE_*` variables are missing. Add them and **redeploy** (Next.js reads them at build time). |
| "The writing assistant isn't connected yet" | Add `GEMINI_API_KEY` and/or `GROQ_API_KEY`, then redeploy. |
| "The free writing assistants are very busy" | Free-tier limit reached on both services. Wait a minute, or professors can add their own free key in **Settings**. |
| "We couldn't finish this one" repeatedly | Open Vercel → your project → **Logs** and filter for `chalkwise.ai`. Each failed attempt is logged with its model and reason (`not_found` = retired model, so update `GEMINI_MODELS`/`GROQ_MODELS`; `auth` = wrong key; `rate_limit` = quota). |
| "Chalkwise is not fully set up yet (saved materials table)" | Run `supabase/schema.sql` again (step 2.2). |
| Upload says "couldn't find any text" | The PDF is a scanned image. Paste the text instead. |

---

## 8. Running on your own computer (for developers)

Requirements: Node.js 20.9+ and Python 3.12+.

```bash
cd chalkwise
cp .env.example web/.env.local          # fill in the NEXT_PUBLIC_* values
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
npm --prefix web install

# Terminal 1: Python API on port 8000 (export the server-side variables first)
export SUPABASE_URL=... SUPABASE_ANON_KEY=... GEMINI_API_KEY=... GROQ_API_KEY=...
cd api && uvicorn index:app --reload --port 8000

# Terminal 2: website on port 3000 (forwards /api/* to port 8000 in development)
npm --prefix web run dev
```

Open http://localhost:3000. Alternatively, with a recent Vercel CLI, `vercel dev` at the repository root runs both services together.

For local development, load all settings from `web/.env.local` by starting the API
from the repository root with:

```powershell
python -m uvicorn index:app --app-dir api --env-file web/.env.local --host 127.0.0.1 --port 8000
```

This loads model order and timeout settings as well as keys. Restart the API after
editing the file. Existing process environment variables take precedence over
the file; remove stale overrides before starting. Keep `.env.local` untracked.
The health endpoint confirms configuration presence, not provider availability.
An `ai_unavailable` response means all attempted models failed with service or
timeout errors. Check `chalkwise.ai` logs; HTTP 503/504 from a provider cannot be
resolved by refreshing the page. No extra retries or providers are enabled by
this error handling.
