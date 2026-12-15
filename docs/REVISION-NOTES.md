# Kajenter revision notes

## Current local branch work

- Vercel-first build and routing configuration is present; Netlify function/config files have been removed.
- Public member API responses use a whitelist, with admin reads separated behind server authorization.
- Admin authentication has been migrated in source to Supabase Auth with backend token verification and an `ADMIN_EMAILS` allowlist.
- Class Rolling pages, components, services, route, and support utilities have been removed from the active source tree.
- Legacy Rolling migrations and original bootstrap SQL are preserved in `database/archive/` because live application status cannot be inferred from the empty Dashboard migration history.
- Gallery upload now uses the configured existing Storage bucket and does not create buckets implicitly.

## External state and verification limits

No SQL migration, Production write, deployment, commit, or push was performed. The verified Supabase Production project still contains Rolling database objects; a restorable backup and staging environment were not available. Supabase Auth currently has no users, custom SMTP is disabled, and the Vercel Git page reports `Project Link not found`.

See [`docs/DEPLOY-GUIDE.md`](DEPLOY-GUIDE.md) and [`database/README.md`](../database/README.md) for current blockers and next verification steps.
