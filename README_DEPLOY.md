# Production release for Góc Hợp Âm

Workflow: [deploy-production.yml](.github/workflows/deploy-production.yml)

## Required GitHub secrets

Open **Settings → Secrets and variables → Actions → Secrets** and add:

- `CLOUDFLARE_API_TOKEN`: a scoped Cloudflare API token with Account D1 Edit, Workers Scripts Edit, and Pages permissions required by the existing deployment layout.
- `CLOUDFLARE_ACCOUNT_ID`: account identifier for the Cloudflare account that owns the production database and deployment.

Do not put the token in this repository, in artifacts, or in chat.

## Required GitHub Actions variables

Add these under **Settings → Secrets and variables → Actions → Variables**:

- `D1_DATABASE_ID`: the ID of the existing production database used by the live app's `DB` binding.
- `D1_DATABASE_NAME`: exact Cloudflare D1 database name for that ID.
- `CLOUDFLARE_PAGES_PROJECT`: documented project name for the public Pages gateway (retained for reference; the production build runs as a Worker deployment because this repository's build is a vinext Cloudflare Worker, not a static `out/` Pages site).

The workflow uses the existing D1; it deliberately does not create a new empty database. Confirm the ID against the existing runtime before setting the variable.

## Execution and safety checks

A push to `main` starts the workflow. Manual run requires the exact input `DEPLOY`. Configure a GitHub Environment named `production` and enable required reviewers.

The workflow first asserts `SELECT COUNT(*) FROM sheets` equals 3,886, then records a pre-write snapshot of the current sheet table. It applies additive migrations and inserts the 3,886-entry first-party catalogue into an additive index without overwriting IDs or content. It separately inserts 1,683 *metadata-only* hymns using `INSERT OR IGNORE`; the import does not copy lyrics, chord arrangements, PDFs, or recordings.

The existing `public/ban-pho/catalog.json` is the 3,886-entry catalogue source. It is not a full backup of each asset binary. The actual live `sheets` table remains the authoritative sheet count; the workflow does not create a table called `sheets` on a new empty database.

The D1 backup and count logs are uploaded as a 30-day artifact. Deployment occurs only after the post-import count checks pass. No production count can be claimed until a run with valid Cloudflare credentials and the correct D1 ID completes.
