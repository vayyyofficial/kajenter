# Kajenter

Official website for class X ICP TKJ, SMK Telkom Malang. The active site includes Beranda, Galeri, Anggota, Contact, and a hidden Admin panel.

## Stack

- React 19, TypeScript, Vite 8, Tailwind CSS
- Express 5 API, served locally with Vite and deployed on Vercel through `api/index.ts`
- Supabase for production database, storage, and Admin authentication
- SQLite fallback for local development only

## Routes

- `/beranda`
- `/galeri`
- `/anggota`
- `/contact`
- `/admin`
- `/admin/reset-password`

Class Rolling has been retired from the active application. Legacy database migration scripts are archived and must not be run as setup scripts.

## Local development

```sh
npm install
cp .env.example .env
npm run dev
```

Local SQLite bootstrap may require `ADMIN_INITIAL_PASSWORD`. Admin login uses Supabase Auth and requires `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and server-side `ADMIN_EMAILS` plus Supabase backend configuration. Never put a service-role key in a `VITE_` variable.

## Validation

```sh
npm test
npm run build
npm run lint
npm ls --depth=0
git diff --check
```

## Deployment

Vercel builds the Vite app into `dist`; `vercel.json` routes `/api/*` to `api/index.ts` before the SPA fallback. See [`docs/DEPLOY-GUIDE.md`](docs/DEPLOY-GUIDE.md) for deployment checks and [`database/README.md`](database/README.md) for database migration status.
