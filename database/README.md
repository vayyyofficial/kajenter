# Database change index

## Active application data

The running website uses the public schema tables `members`, `gallery`, `social_media`, `website_settings`, and `activity_logs`; Storage bucket `uploads` is used for public site imagery. Admin CRUD flows call the Express API, which uses the server-side Supabase client when production configuration is present. Public member responses use an explicit field whitelist.

Supabase Auth is the intended Admin identity provider. `admin_auth_state` remains in local/legacy adapters until Supabase Auth login, recovery, password change, and API authorization have been tested end to end; it must not be dropped yet.

## Legacy Class Rolling migrations

Class Rolling source code has been removed from active routes and builds. The live Supabase Production database was verified as project `kajenter` (`xazyuolaeqigtttpjzdw`) and still contains Rolling objects, including `saved_class_groups`. No database migration has been run. A verified recoverable backup and staging database were not available, so Production cleanup is blocked.

Legacy scripts, historical migrations, and un-applied drafts are retained under [`archive/`](archive/) as non-active records. Do not run them as current setup migrations. The retained numbered migration records are:

| File | Purpose/status |
| --- | --- |
| `archive/migrations/001-archive-retired-portal.sql` | Historical website migration; archived so it cannot be mistaken for an active setup script. |
| `archive/migrations/002-restrict-public-api.sql` | Historical access migration that alters grants and policies; archived and not to be rerun. |
| `archive/migrations/007-restrict-public-member-data.sql` | Unapplied draft that revokes table grants and drops member policies; archived and must not be applied without an explicit database change review. |
| `archive/migrations/009-remove-class-rolling.sql` | Destructive Class Rolling cleanup draft; archived per the decision to retain all Production tables and data. Do not apply. |

Supabase Dashboard previously showed no migration-history entries. That does not prove whether SQL was applied manually. Inspect each object and preserve migration records before applying any cleanup.

## Safety

- Do not use broad `CASCADE` drops.
- Never remove `members`, `gallery`, `social_media`, `website_settings`, `activity_logs`, or `uploads` as part of Rolling cleanup.
- Do not remove `admin_auth_state` until the replacement authentication flow is verified.
- Do not test writes against Production; use isolated staging.
- All current table records and data, including Class Rolling objects, must be preserved.
