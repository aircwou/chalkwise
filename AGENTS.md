# Repository Guidelines

## Project structure

Chalkwise runs a Next.js frontend and a FastAPI backend backed by Supabase Auth and PostgreSQL. Routes, global styles and the app icon live in `web/app/`. Shared React components and icons live in `web/components/`. Use `web/lib/` for browser API calls and utilities such as rubric scoring and export formatting.

`api/index.py` assembles the API. Put workspace operations, permissions, generation and document processing in the corresponding modules under `api/core/`. For database changes, check both the historical baseline in `supabase/schema.sql` and the upgrade in `supabase/v11.sql`. Follow [DEPLOYMENT.md](DEPLOYMENT.md) for migration order and recovery.

## Development and build commands

Use Node 22 and Python 3.13. From the repository root, activate `.venv`, run `python -m pip install -r requirements.txt` and install frontend dependencies with `npm --prefix web ci`. Configure `web/.env.local` as described in [README.md](README.md). Keep database credentials and provider keys in server variables.

- `.\start-local.ps1` starts the web app on port 3000 and the API on port 8000 on Windows.
- `npm run build` builds the frontend for production.

## Coding conventions

Use two spaces for JavaScript and JSX and four for Python. Name React component files in PascalCase, JavaScript functions in camelCase and Python functions and modules in snake_case. Match nearby Prettier and Ruff formatting. Before editing frontend code, follow [web/AGENTS.md](web/AGENTS.md) and consult the installed Next.js documentation.

## Testing

- `python -m unittest discover tests` runs Python tests named `tests/test_*.py`.
- `npm --prefix web test` runs Node tests in `web/tests/*.test.mjs`.
- `npm --prefix web run test:browser` runs Playwright specs in `web/tests/browser/*.spec.mjs`.

For database coverage, set `CW_TEST_DB` to a disposable local PostgreSQL superuser URL, rerun the Python tests and run `python tests/browser_stack.py`. Use synthetic records. Cover ownership, revision conflicts and student export privacy when changing those paths.

## Commits and pull requests

Use a short imperative commit subject, as in “Improve rubric generation and clarify email sign-in.” In a pull request, describe the user-visible change, list checks run and link any related issue. Include screenshots for interface changes and migration or recovery notes for schema changes.

## Chalkwise UI redesign rules
- Stack: Next.js App Router, React, JavaScript/JSX (no TypeScript), Tailwind 4 via PostCSS.
- All colors, fonts, radii, spacing and shadows must come from tokens in web/app/globals.css. No hardcoded hex values in components.
- ui-ux-pro-max decides design direction (style, palette, type, spacing, UX rules). Build Web Apps handles implementation and browser verification.
- Do not touch auth, Supabase, web/lib/api.js, or /api calls. UI only.
- Keep component props, routes and data flow unchanged unless asked.
- After each change: run the app, check the affected route with Playwright at 390px and 1440px, run existing tests.
- Small, reviewable commits: one route or component group per commit.
- Use [the approved design system](docs/design-system.md) as the source of truth for Chalkwise UI design.
