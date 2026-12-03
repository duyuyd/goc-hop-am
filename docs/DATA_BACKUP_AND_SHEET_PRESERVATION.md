# Góc Hợp Âm – data preservation and recovery

This runbook describes the new encrypted backup workflow. It is deliberately separate from the live website and does not modify production D1 or R2.

## What the backup contains

Each backup includes:

- A full SQL export of the currently configured D1 database, including schema and rows.
- Every current object in the configured R2 source bucket, downloaded with object bytes and a manifest of object keys, sizes, SHA-256 hashes, ETags, timestamps, HTTP metadata and user metadata.
- Tracked repository data needed to rebuild the currently published sheet collection: `public/ban-pho`, `data`, `db` and `drizzle`.
- A manifest with repository commit, counts and checksums.

The archive is compressed, encrypted with age, uploaded to an S3-compatible destination whose endpoint must differ from the source R2 endpoint, and read back to verify its SHA-256. The workflow has no delete/prune command. The destination bucket must be created separately and should have versioning/Object Lock or equivalent retention enabled where supported.

## Important coverage boundary

This protects the data that is actually present in D1, the configured R2 bucket and tracked repository directories at backup time. It does **not** turn an external URL into a local sheet file. In the current production audit, the large OpenScore Lieder/Quartets collections still fetch some MusicXML/PDF bytes through `fourscoreandmore.org`, and the Vietnamese chord catalog/reader still references or fetches from `hopamviet.vn`. Those external files are not magically included unless they have already been copied into the backed-up R2 bucket or tracked repository. A separate, rights-aware ingestion process is required before those files can be called independent.

The public static `public/ban-pho/catalog.json` is a small catalog, not the whole UI count. The backup copies the full tracked `public/ban-pho` directory, not just the JSON catalog.

## Why the workflow is disabled by default

The workflow is triggered daily at 04:30 Vietnam time, but the production job requires BOTH GitHub Actions variables `PRODUCTION_BACKUP_SOURCE_VERIFIED=true` and (for scheduled runs) `DATA_BACKUP_ENABLED=true`. Manual runs also require `confirm_backup=true` and the selected ref must be `main`. Pull requests run only local safety tests; they never receive production credentials or run exports.

**Current production-source blocker (2026-12-03):** the Cloudflare Dashboard inspection of the existing `gochopam` Pages project showed no runtime bindings configured; it exposed no D1 database name/UUID or R2 bucket name. The repository's `.openai/hosting.json` and `MAINTENANCE.md` identify the app's actual backend as the existing Sites project, with `DB` and `BUCKET` bindings there, while Pages is only the public front. Therefore the Cloudflare account ID alone is not enough to identify the correct production database/bucket. Do **not** set `PRODUCTION_BACKUP_SOURCE_VERIFIED=true`, do not guess a D1 UUID or R2 bucket, and do not run this Wrangler workflow until the actual Sites backend export mechanism and exact backing resources are verified. The code here is a guarded Cloudflare D1/R2 backup implementation, not proof that the current Sites backend has been backed up.

Cloudflare's D1 export operation can make the database temporarily unavailable while the export is in progress. The selected schedule is outside typical peak hours, but the owner should still review the expected availability impact before enabling it. See Cloudflare's [D1 export API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/export/) and [D1 import/export guide](https://developers.cloudflare.com/d1/best-practices/import-export-data/).

## GitHub Actions variables

Configure these repository variables:

| Variable | Meaning |
|---|---|
| `PRODUCTION_BACKUP_SOURCE_VERIFIED` | Keep unset/false until the existing Sites backend's exact production D1/R2 resources and export route are verified; currently NOT verified |\n| `DATA_BACKUP_ENABLED` | Set to `true` only after a successful manual backup and restore rehearsal |
| `CF_ACCOUNT_ID` | Cloudflare account ID owning the source D1 and R2 |
| `D1_DATABASE_NAME` | Exact Wrangler D1 database name |
| `D1_DATABASE_ID` | UUID of the existing production D1 database |
| `R2_SOURCE_BUCKET` | Exact existing production R2 bucket name |
| `BACKUP_S3_ENDPOINT` | HTTPS endpoint for an independent S3-compatible backup account/provider |
| `BACKUP_S3_BUCKET` | Pre-created backup bucket; must not be the source bucket |
| `BACKUP_S3_REGION` | S3 region (use `auto` for providers that require it) |
| `BACKUP_AGE_RECIPIENT` | Public age recipient (`age1...`); this is not a secret |

## GitHub Actions secrets

Configure these repository secrets:

| Secret | Minimum intended scope |
|---|---|
| `CLOUDFLARE_API_TOKEN` | D1 read/export permission for the existing account/database |
| `R2_SOURCE_ACCESS_KEY_ID` / `R2_SOURCE_SECRET_ACCESS_KEY` | Read/list objects for the source bucket only |
| `BACKUP_S3_ACCESS_KEY_ID` / `BACKUP_S3_SECRET_ACCESS_KEY` | Write, HEAD and read-back access to the independent backup bucket |

Do not reuse production write credentials for the source R2 read operation. Do not place credentials, SQL dumps, object files, private encryption keys or decrypted archives in Git, workflow artifacts, public releases or logs.

## Encryption key handling

Generate an age key pair on a trusted offline device. Put only the public recipient in `BACKUP_AGE_RECIPIENT`. Keep the private identity outside GitHub in at least two separately protected offline locations. A backup encrypted to that recipient cannot be recovered if the private identity is lost. Never paste the private identity into this repository or chat.

## First activation procedure

1. Resolve the existing Sites backend's actual D1/R2 resources first. The current Cloudflare Pages project shows no runtime D1/R2 bindings, so do not infer the backend resources from the Pages project ID or Cloudflare account ID. Do not proceed with this Wrangler workflow until the correct backend export path is known.
2. Create the independent destination bucket in a different provider or account. Enable versioning/retention if supported; do not point the destination at the source account's R2 endpoint.
3. Create least-privilege source read credentials and destination write/read credentials.
4. Configure the variables and secrets listed above. Keep `DATA_BACKUP_ENABLED` unset or false for now.
5. Run the workflow manually on `main` with `confirm_backup=true`. Confirm the final summary says the encrypted destination object was read back and SHA-256 matched.
6. Perform the restore rehearsal below using a separate test D1 database and an empty test R2 bucket. Only after that rehearsal succeeds should the owner set `DATA_BACKUP_ENABLED=true`.

## Restore rehearsal – never target production

1. Download one encrypted object from the independent backup bucket.
2. Decrypt it locally with the offline age private identity: `age -d -i <offline-identity.txt> -o backup.tar.gz <backup-object>.tar.gz.age`.
3. Extract the archive to a private local directory and inspect `backup-manifest.json`. Check the D1 SHA-256 and each R2 object's SHA-256 against the included manifests.
4. Create a **new empty test D1 database**. Configure Wrangler to point at that test database, then run `wrangler d1 execute <TEST_DATABASE_NAME> --remote --file=database/d1-export.sql`.
5. Create a **new empty test R2 bucket**. Configure `RESTORE_S3_ENDPOINT`, `RESTORE_S3_BUCKET`, `RESTORE_S3_ACCESS_KEY_ID`, `RESTORE_S3_SECRET_ACCESS_KEY` and optionally `RESTORE_S3_REGION` for that test bucket, then run:
   
   `python scripts/data_backup.py restore-r2 --payload-root <extracted-folder>/goc-hop-am`

   The restore utility refuses a bucket that is not separate from the source endpoint/bucket and refuses a non-empty target. It restores object metadata and reads every restored object back to verify its byte count and SHA-256.
6. Compare table counts, sample records, sheet catalog IDs and sample PDFs/MusicXML against the manifest and current source. Test application reads against the test D1/R2 only.
7. Do not point production at test resources and do not overwrite the live D1/R2 during a rehearsal.

This pull request provides the backup and isolated R2 restore tooling. It does not claim that production has already been backed up or that a restore has already been rehearsed.
