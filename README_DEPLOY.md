# Production deployment — Góc Hợp Âm

Workflow: [Deploy Production](.github/workflows/deploy-production.yml)

## GitHub Actions secrets

Open **Settings → Secrets and variables → Actions → Secrets** and add:

- `CLOUDFLARE_API_TOKEN`: Cloudflare API token limited to the account that owns the existing D1 and Pages project. Grant **D1 Edit** and **Cloudflare Pages Edit**. Do not grant broader permissions unless your Cloudflare account UI requires them.
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare Account ID.
- `D1_DATABASE_ID`: exact ID of the existing production D1 database used by the live app.
- `D1_DATABASE_NAME`: exact name belonging to that same database ID.

Never commit the token or paste it in chat, logs, or artifacts.

## Optional GitHub Actions variable

Under **Settings → Secrets and variables → Actions → Variables**, add:

- `CLOUDFLARE_PAGES_PROJECT`: existing Pages project name. The default is `gochopam`, matching the public hostname `gochopam.pages.dev`.

## What the workflow does

A push to `main` starts the workflow. A manual run requires the input `confirm_production=DEPLOY`. It uses only the existing D1 database; it does not create an empty replacement database.

Before any D1 write, the workflow checks that the existing `songs` table has exactly 3,886 rows and saves a backup of its schema and rows. In this repository the legacy catalogue table is named `songs`, not `sheets`; the 3,886-entry source index is `public/ban-pho/catalog.json`. The importer adds source metadata with `INSERT OR IGNORE`; it does not replace existing song rows or download/copy PDFs and score files.

The workflow applies the additive hymn migration, imports 1,683 Catholic hymn *metadata-only* entries with `INSERT OR IGNORE`, then checks that the legacy `songs` count has not fallen below 3,886 and that `hymns` contains exactly 1,683 entries. The hymn catalogue contains title, author, and source reference only; it does not contain lyrics, chords, PDF scores, audio, or YouTube videos.

Finally, it publishes the existing Cloudflare Pages gateway using `wrangler pages deploy ./public` and runs the public Pages smoke test. The Pages project contains `functions/_middleware.js`, which forwards requests to the existing Sites backend at `goc-hop-am.onwardcrust.chatgpt.site`. Publishing Pages updates that gateway/proxy; it does not independently redeploy the separate Sites backend. The app backend's release remains governed by the connected Sites deployment process.

## Wrangler configuration

The root `wrangler.toml` configures only the Pages gateway and its `./public` output. The workflow writes a temporary `wrangler.production.toml` from the supplied D1 secrets for remote D1 commands. No production database ID or credential is stored in Git.
