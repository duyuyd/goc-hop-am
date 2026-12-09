# Production deploy — Góc Hợp Âm

Workflow: [Deploy Production](.github/workflows/deploy-production.yml)

## Required GitHub Actions Secrets

Open **Settings → Secrets and variables → Actions → Secrets** and add:

- `CLOUDFLARE_API_TOKEN`: Cloudflare API token with D1 Edit and Workers Scripts Edit permissions for the account.
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare account ID.
- `D1_DATABASE_ID`: exact ID of the production D1 database to use.
- `D1_DATABASE_NAME`: exact name of that same D1 database.

Do not paste API tokens into the repository, workflow logs, artifacts, or chat. The workflow uses `secrets.D1_DATABASE_ID` and `secrets.D1_DATABASE_NAME`.

## What the workflow does

On every push to `main`, it installs locked dependencies, validates the D1 secrets, creates a temporary Wrangler configuration using the supplied D1 ID/name, checks the target database, runs baseline counts, backs up the current `songs` table, applies additive migrations, imports the existing 3,886-entry catalogue with `INSERT OR IGNORE`, imports 1,683 metadata-only hymns with `INSERT OR IGNORE`, verifies remote counts, builds and deploys the Cloudflare Worker, then smoke-tests the Pages gateway.

The sheet catalogue import is stored in the existing `songs` table. The hymn metadata import is stored in `hymns`. The workflow logs separate SQL COUNT results for both tables. It does not expect a table named `sheets`.

This repository builds a Vinext Cloudflare Worker (`dist/server/wrangler.json`); it does not produce a static `./out` directory. The deployment step therefore deploys the Worker and retains the public Pages gateway smoke test.

## Run

A push to `main` starts the workflow. Manual dispatch requires the exact input `DEPLOY`. Configure the GitHub Environment named `production` and its approval rules if required.

The workflow's proof artifact contains baseline, backup and post-import remote count JSON outputs. The expected values are at least 3,886 rows in `songs` and exactly 1,683 source metadata rows in `hymns`. The 1,683 rows are metadata references only; no lyrics, chords, PDF files or recordings are copied.
