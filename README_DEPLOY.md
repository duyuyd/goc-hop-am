# Production deploy — Góc Hợp Âm

Workflow: [Deploy Production](.github/workflows/deploy-production.yml)

## GitHub Actions Secrets

Open **Settings → Secrets and variables → Actions → Secrets** and add:

- `CLOUDFLARE_API_TOKEN`: Cloudflare API token with the D1 Edit and Workers Scripts Edit permissions required by this deployment.
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare account ID.
- `D1_DATABASE_ID`: exact database ID copied from the target D1 database in Cloudflare Dashboard.
- `D1_DATABASE_NAME`: exact name of that same D1 database.

The workflow reads `D1_DATABASE_ID` and `D1_DATABASE_NAME` from `secrets.*`, not Actions Variables. Never commit or paste the API token into files, logs, or chat.

## Workflow

A push to `main` starts this workflow. A manual run requires `confirm_production=DEPLOY`.

The job writes a temporary Wrangler config with the provided D1 name and ID, checks the database, captures baseline counts and backup files, applies the additive Drizzle migrations, imports the catalogue JSON to `songs` using `INSERT OR IGNORE`, imports the 1,683 metadata-only hymn records to `hymns` using `INSERT OR IGNORE`, verifies both counts against remote D1, builds the Vinext Worker output and deploys it. The final smoke test checks the public Pages gateway.

The verified table names in this repository are:
- Sheet/song catalogue: `songs` (not `sheets`).
- Catholic hymn metadata: `hymns`.

Expected post-import counts: `songs >= 3886` and `hymns = 1683`. The hymn data is source-attributed metadata only; it does not copy lyrics, chords, scores, PDFs, or recordings.

The repository build emits a Cloudflare Worker bundle at `dist/server/wrangler.json`; it does not emit a static `./out` directory. The workflow therefore uses the Worker deployment command followed by the Pages gateway smoke test.
