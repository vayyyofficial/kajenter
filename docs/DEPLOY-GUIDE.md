# Vercel deployment guide

Kajenter uses Vercel for the frontend and Express API. The repository's `vercel.json` sets `npm run build`, publishes `dist`, rewrites `/api/*` to `api/index.ts`, then applies the SPA fallback to `/index.html`.

## Required project checks

Before a preview is enabled, verify that the Vercel project is linked to `vayyyofficial/kajenter`, uses `main` as Production Branch, and builds from the repository root. The dashboard recently showed `Project Link not found`; the Git integration must be repaired before relying on automatic previews.

## Environment variables

Variables used by the current code:

- Server: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLISHABLE_KEY` (or legacy `SUPABASE_ANON_KEY`), `SUPABASE_STORAGE_BUCKET` (defaults to `uploads`), `ADMIN_EMAILS`, `CORS_ORIGINS`, `NODE_ENV`, `PORT`.
- Browser build: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and optional `VITE_API_URL`.
- `ADMIN_INITIAL_PASSWORD` is only for legacy local SQLite bootstrap. `JWT_SECRET` is no longer used by the Supabase Auth flow.

Never expose the service-role key through a `VITE_` variable. Do not configure Preview to write to Production. A separate staging project/database is required before Preview persistence tests; no staging project has been verified.

## Admin authentication

The browser uses Supabase Auth. The API independently validates the bearer token and checks the server-owned `ADMIN_EMAILS` allowlist. Configure exact Supabase Auth Site URL and recovery redirect URLs for the verified Vercel domain. Do not claim recovery delivery is ready until an end-to-end email has been received and tested.

## Current readiness blockers

- Vercel Git settings showed `Project Link not found` for the connected repository.
- Vercel currently has backend values scoped only to Production; Preview frontend variables and `ADMIN_EMAILS` were not present in the inspected list.
- Supabase currently shows no Auth users, custom SMTP disabled, and a localhost Site URL from the prior URL configuration inspection.
- No isolated staging database or verified recoverable Production backup is available.

Do not run database migrations or persistence tests against Production until the database backup and recovery path are verified. Do not push or deploy as part of local preparation.
