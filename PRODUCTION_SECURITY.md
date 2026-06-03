# Production Security

## Build and Audit

Run before deploying:

```sh
npm run security:check
```

This builds in production mode and runs `npm audit --omit=dev`.

## Supabase

Run `supabase-production.sql` in Supabase SQL Editor before enabling multiplayer/cloud features.

Production builds load Supabase credentials from `/supabase-config.json` at runtime. `npm run build` and `npm run build:prod` generate `public/supabase-config.json` from `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and optional `VITE_SITE_URL`, then Vite copies it into `dist/` beside `index.html`. Supabase's current browser key format is `sb_publishable_...`; legacy JWT anon keys are also accepted.

If Supabase logs show `relation "supabase_migrations.schema_migrations" does not exist`, run `supabase-migrations-repair.sql` once in SQL Editor. That table is Supabase CLI migration metadata, not an app table.

Production rules:

- Keep `public/supabase-config.json` out of git with real credentials.
- When uploading to a static host such as Hostinger, include `dist/supabase-config.json` with the rest of the `dist/` files.
- In Supabase Auth URL Configuration, set Site URL to `https://himecoquest.himecotv.com/` and include `https://himecoquest.himecotv.com/**` in Redirect URLs.
- Remove or avoid `http://localhost:3000` in production Auth URL settings. A `flow_state_already_used` callback usually means an old OAuth callback URL was refreshed, reopened, or consumed on the wrong origin; close that tab and start a fresh Google sign-in after fixing the Site URL.
- Use Supabase Auth for writes. Chat, leaderboards, user data, and past runs are designed for signed-in writes.
- Keep Row Level Security enabled on all app tables.
- Treat leaderboard values as client-reported. The SQL adds limits, but a server-side validator or Edge Function is still the stronger option for competitive play.
- Chat currently has strong client-side checks for links, repeated spam, restricted language, and SQL-injection-looking payloads. For a hostile production environment, mirror these rules in a Supabase Edge Function or database moderation trigger so users cannot bypass them by calling Supabase directly.

## Hosting Headers

The app includes:

- `public/_headers` for Netlify-style static hosts.
- `vercel.json` for Vercel.

If deploying elsewhere, configure equivalent headers:

- `Content-Security-Policy`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`
- `Cross-Origin-Opener-Policy`
- `Cross-Origin-Resource-Policy`

## Debug Mode

Production builds ignore normal `?dev` and `?debug` URL parameters.

Only local/dev builds can persist debug activation. Do not deploy with `VITE_ENABLE_PROD_DEBUG=true` unless you intentionally want emergency debug access in that deployment.
