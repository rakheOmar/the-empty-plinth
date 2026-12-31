# Cloudflare Worker + D1 Tracker Deployment

This Worker serves the built `dist/` app on your custom subdomain **and** handles opt-in tracker ingestion at same-origin `/track`, enriching events with free Cloudflare edge location (`request.cf.country`, `region`, `city`).

## One-time setup

1. Create the D1 database and copy the returned `database_id` into [wrangler.jsonc](../wrangler.jsonc):
   ```powershell
   npx wrangler d1 create plinth-analytics
   ```
2. Apply the schema:
   ```powershell
   npx wrangler d1 execute plinth-analytics --remote --file=worker/schema.sql
   ```
3. Set a private token to protect `GET /stats`:
   ```powershell
   npx wrangler secret put STATS_TOKEN
   ```

## Build & deploy

```powershell
$env:VITE_TRACKING_ENDPOINT = "/track"
bun run build
npx wrangler deploy
```

Attach your custom subdomain (e.g. `plinth.<yourdomain>`) in Cloudflare Dashboard → **Workers & Pages** → **the-empty-plinth** → **Settings** → **Domains & Routes**.

## View stats

```powershell
curl.exe -H "Authorization: Bearer YOUR_STATS_TOKEN" https://plinth.<yourdomain>/stats
```

## Notes
- Only players who click **Allow tracking** in the startup overlay emit events.
- Questions and witness testimony are never sent to `/track`.
