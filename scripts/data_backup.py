#!/usr/bin/env python3
"""Encrypted, read-only backup of Góc Hợp Âm D1, R2 and tracked sheet catalogs.

The script never writes to the source D1/R2. It downloads current R2 objects,
builds a local archive, and uploads only an age-encrypted archive to an
independent S3-compatible destination. It intentionally has no delete/prune
operation.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import sys
import tarfile
import tempfile
from datetime import datetime, timezone
from urllib.parse import urlparse


def required(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise ValueError(f"Missing required configuration: {name}")
    return value


def validate_environment() -> dict[str, str]:
    values = {
        "CF_ACCOUNT_ID": required("CF_ACCOUNT_ID"),
        "R2_SOURCE_BUCKET": required("R2_SOURCE_BUCKET"),
        "R2_SOURCE_ACCESS_KEY_ID": required("R2_SOURCE_ACCESS_KEY_ID"),
        "R2_SOURCE_SECRET_ACCESS_KEY": required("R2_SOURCE_SECRET_ACCESS_KEY"),
        "BACKUP_S3_ENDPOINT": required("BACKUP_S3_ENDPOINT"),
        "BACKUP_S3_BUCKET": required("BACKUP_S3_BUCKET"),
        "BACKUP_S3_ACCESS_KEY_ID": required("BACKUP_S3_ACCESS_KEY_ID"),
        "BACKUP_S3_SECRET_ACCESS_KEY": required("BACKUP_S3_SECRET_ACCESS_KEY"),
        "BACKUP_AGE_RECIPIENT": required("BACKUP_AGE_RECIPIENT"),
    }
    source_endpoint = f"https://{values['CF_ACCOUNT_ID']}.r2.cloudflarestorage.com"
    backup_endpoint = values["BACKUP_S3_ENDPOINT"].rstrip("/")
    parsed = urlparse(backup_endpoint)
    if parsed.scheme != "https" or not parsed.hostname:
        raise ValueError("BACKUP_S3_ENDPOINT must be an HTTPS endpoint.")
    if parsed.hostname.lower() == urlparse(source_endpoint).hostname.lower():
        raise ValueError("Backup destination must not be the source Cloudflare R2 endpoint.")
    if values["BACKUP_S3_BUCKET"] == values["R2_SOURCE_BUCKET"] and parsed.hostname.endswith(".r2.cloudflarestorage.com"):
        raise ValueError("Backup bucket must not be the source R2 bucket.")
    if not values["BACKUP_AGE_RECIPIENT"].startswith("age1"):
        raise ValueError("BACKUP_AGE_RECIPIENT must be an age public recipient (age1...).")
    values["R2_SOURCE_ENDPOINT"] = source_endpoint
    values["BACKUP_S3_ENDPOINT"] = backup_endpoint
    values["BACKUP_S3_REGION"] = os.environ.get("BACKUP_S3_REGION", "auto").strip() or "auto"
    return values


def safe_object_path(root: Path, key: str) -> Path:
    """Resolve an S3 key beneath root and reject traversal/absolute paths."""
    if not key or "\\" in key:
        raise ValueError(f"Unsafe R2 object key: {key!r}")
    posix = PurePosixPath(key)
    if posix.is_absolute() or any(part in ("", ".", "..") for part in posix.parts):
        raise ValueError(f"Unsafe R2 object key: {key!r}")
    target = root.joinpath(*posix.parts)
    resolved_root = root.resolve()
    resolved_target = target.resolve()
    if resolved_root not in resolved_target.parents:
        raise ValueError(f"R2 object key escapes backup folder: {key!r}")
    return target


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def make_s3_client(endpoint: str, access_key: str, secret_key: str, region: str):
    try:
        import boto3
        from botocore.config import Config
    except ImportError as error:
        raise RuntimeError("boto3 is required. Install it with: python -m pip install boto3") from error
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name=region,
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}, retries={"max_attempts": 8, "mode": "standard"}),
    )


def copy_repository_assets(repo: Path, payload: Path) -> dict[str, int]:
    summary: dict[str, int] = {}
    selections = [
        "public/ban-pho",
        "data",
        "db",
        "drizzle",
    ]
    destination = payload / "repository"
    destination.mkdir(parents=True, exist_ok=True)
    for relative in selections:
        source = repo / relative
        if source.exists() and source.is_dir():
            shutil.copytree(source, destination / relative, dirs_exist_ok=True)
            summary[relative] = sum(1 for item in source.rglob("*") if item.is_file())
        elif source.exists() and source.is_file():
            target = destination / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, target)
            summary[relative] = 1
        else:
            summary[relative] = 0
    return summary


def download_r2_bucket(client, bucket: str, destination: Path) -> list[dict]:
    destination.mkdir(parents=True, exist_ok=True)
    manifest: list[dict] = []
    paginator = client.get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=bucket):
        for entry in page.get("Contents", []):
            key = entry["Key"]
            target = safe_object_path(destination, key)
            target.parent.mkdir(parents=True, exist_ok=True)
            response = client.get_object(Bucket=bucket, Key=key)
            digest = hashlib.sha256()
            written = 0
            with target.open("wb") as output:
                body = response["Body"]
                try:
                    for chunk in iter(lambda: body.read(1024 * 1024), b""):
                        output.write(chunk)
                        digest.update(chunk)
                        written += len(chunk)
                finally:
                    body.close()
            expected_size = int(entry.get("Size", written))
            if written != expected_size:
                raise RuntimeError(f"R2 object size mismatch for {key!r}: expected {expected_size}, got {written}")
            metadata = {
                "key": key,
                "size": written,
                "sha256": digest.hexdigest(),
                "etag": entry.get("ETag"),
                "last_modified": entry.get("LastModified").isoformat() if entry.get("LastModified") else None,
                "content_type": response.get("ContentType"),
                "content_encoding": response.get("ContentEncoding"),
                "content_language": response.get("ContentLanguage"),
                "content_disposition": response.get("ContentDisposition"),
                "cache_control": response.get("CacheControl"),
                "expires": response.get("Expires").isoformat() if response.get("Expires") else None,
                "website_redirect_location": response.get("WebsiteRedirectLocation"),
                "user_metadata": response.get("Metadata", {}),
            }
            manifest.append(metadata)
    return manifest


def create_archive(args: argparse.Namespace) -> None:
    values = validate_environment()
    repo = Path(args.repo).resolve()
    d1_export = Path(args.d1_export).resolve()
    output = Path(args.output).resolve()
    if not d1_export.is_file() or d1_export.stat().st_size < 100:
        raise ValueError("D1 export is missing or unexpectedly small; refusing to create a backup.")
    sql_text = d1_export.read_text(encoding="utf-8", errors="replace")
    if "CREATE TABLE" not in sql_text.upper():
        raise ValueError("D1 export does not contain CREATE TABLE statements; refusing to back up an incomplete dump.")

    with tempfile.TemporaryDirectory(prefix="goc-hop-am-backup-") as temporary:
        payload = Path(temporary) / "goc-hop-am"
        (payload / "database").mkdir(parents=True)
        (payload / "storage" / "r2").mkdir(parents=True)
        shutil.copy2(d1_export, payload / "database" / "d1-export.sql")

        source = make_s3_client(
            values["R2_SOURCE_ENDPOINT"],
            values["R2_SOURCE_ACCESS_KEY_ID"],
            values["R2_SOURCE_SECRET_ACCESS_KEY"],
            "auto",
        )
        objects = download_r2_bucket(source, values["R2_SOURCE_BUCKET"], payload / "storage" / "r2")
        (payload / "storage" / "r2-manifest.json").write_text(
            json.dumps(objects, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

        repository_counts = copy_repository_assets(repo, payload)
        catalog_path = repo / "public" / "ban-pho" / "catalog.json"
        catalog_items = None
        if catalog_path.is_file():
            catalog_data = json.loads(catalog_path.read_text(encoding="utf-8"))
            catalog_items = len(catalog_data.get("items", [])) if isinstance(catalog_data, dict) else None

        commit = subprocess.run(
            ["git", "-C", str(repo), "rev-parse", "HEAD"],
            check=True, capture_output=True, text=True,
        ).stdout.strip()
        manifest = {
            "product": "Goc Hop Am",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "repository": "duyuyd/goc-hop-am",
            "commit": commit,
            "d1_export": {
                "file": "database/d1-export.sql",
                "size": d1_export.stat().st_size,
                "sha256": sha256_file(d1_export),
            },
            "r2": {
                "source_bucket": values["R2_SOURCE_BUCKET"],
                "object_count": len(objects),
                "total_bytes": sum(item["size"] for item in objects),
                "manifest": "storage/r2-manifest.json",
            },
            "repository_data": repository_counts,
            "ban_pho_catalog_items": catalog_items,
            "restore_note": "Restore to a separate test D1 and R2 bucket first; never overwrite production during a rehearsal.",
        }
        (payload / "backup-manifest.json").write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

        output.parent.mkdir(parents=True, exist_ok=True)
        with tarfile.open(output, "w:gz", compresslevel=6) as archive:
            archive.add(payload, arcname="goc-hop-am")
    print(json.dumps({
        "archive": str(output),
        "archive_size": output.stat().st_size,
        "archive_sha256": sha256_file(output),
        "r2_objects": len(objects),
        "r2_bytes": sum(item["size"] for item in objects),
        "catalog_items": catalog_items,
        "repository_commit": commit,
    }, ensure_ascii=False))


def upload_archive(args: argparse.Namespace) -> None:
    values = validate_environment()
    source = Path(args.archive).resolve()
    if not source.is_file() or source.stat().st_size < 100:
        raise ValueError("Encrypted archive is missing or unexpectedly small.")
    digest = sha256_file(source)
    now = datetime.now(timezone.utc)
    commit = args.commit or "unknown"
    key = f"goc-hop-am/{now:%Y/%m/%d}/{now:%Y%m%dT%H%M%SZ}-{commit[:12]}.tar.gz.age"
    destination = make_s3_client(
        values["BACKUP_S3_ENDPOINT"],
        values["BACKUP_S3_ACCESS_KEY_ID"],
        values["BACKUP_S3_SECRET_ACCESS_KEY"],
        values["BACKUP_S3_REGION"],
    )
    destination.upload_file(
        str(source), values["BACKUP_S3_BUCKET"], key,
        ExtraArgs={
            "ContentType": "application/octet-stream",
            "Metadata": {"sha256": digest, "repository": "duyuyd-goc-hop-am", "encrypted": "age"},
        },
    )
    head = destination.head_object(Bucket=values["BACKUP_S3_BUCKET"], Key=key)
    if int(head.get("ContentLength", -1)) != source.stat().st_size:
        raise RuntimeError("Backup destination size check failed.")
    if head.get("Metadata", {}).get("sha256") != digest:
        raise RuntimeError("Backup destination SHA-256 metadata check failed.")

    # Read the object back and hash it; HEAD metadata alone is not treated as proof.
    response = destination.get_object(Bucket=values["BACKUP_S3_BUCKET"], Key=key)
    remote_digest = hashlib.sha256()
    remote_bytes = 0
    body = response["Body"]
    try:
        for chunk in iter(lambda: body.read(1024 * 1024), b""):
            remote_digest.update(chunk)
            remote_bytes += len(chunk)
    finally:
        body.close()
    if remote_bytes != source.stat().st_size or remote_digest.hexdigest() != digest:
        raise RuntimeError("Backup destination read-back verification failed.")
    print(json.dumps({
        "status": "verified",
        "destination_bucket": values["BACKUP_S3_BUCKET"],
        "object_key": key,
        "bytes": remote_bytes,
        "sha256": digest,
        "encrypted": True,
        "retention": "No automatic deletion is performed by this workflow.",
    }, ensure_ascii=False))



def restore_r2(args: argparse.Namespace) -> None:
    """Restore into an empty, separately provisioned test bucket only."""
    endpoint = required("RESTORE_S3_ENDPOINT").rstrip("/")
    bucket = required("RESTORE_S3_BUCKET")
    access_key = required("RESTORE_S3_ACCESS_KEY_ID")
    secret_key = required("RESTORE_S3_SECRET_ACCESS_KEY")
    region = os.environ.get("RESTORE_S3_REGION", "auto").strip() or "auto"
    parsed = urlparse(endpoint)
    source_endpoint = f"https://{required('CF_ACCOUNT_ID')}.r2.cloudflarestorage.com"
    source_bucket = required("R2_SOURCE_BUCKET")
    if parsed.scheme != "https" or not parsed.hostname:
        raise ValueError("RESTORE_S3_ENDPOINT must be HTTPS.")
    if parsed.hostname.lower() == urlparse(source_endpoint).hostname.lower() or bucket == source_bucket:
        raise ValueError("Restore target must be a separate test bucket, not the production source bucket.")

    client = make_s3_client(endpoint, access_key, secret_key, region)
    existing = client.list_objects_v2(Bucket=bucket, MaxKeys=1)
    if existing.get("Contents"):
        raise ValueError("Restore target bucket must be empty; refusing to overwrite existing objects.")

    payload = Path(args.payload_root).resolve()
    root = payload / "storage" / "r2"
    manifest_path = payload / "storage" / "r2-manifest.json"
    if not root.is_dir() or not manifest_path.is_file():
        raise ValueError("Extracted backup is missing the R2 object tree or manifest.")
    entries = json.loads(manifest_path.read_text(encoding="utf-8"))
    restored = 0
    for entry in entries:
        key = entry["key"]
        source_file = safe_object_path(root, key)
        if not source_file.is_file() or source_file.stat().st_size != int(entry["size"]):
            raise ValueError(f"Backup object is missing or has the wrong size: {key!r}")
        options = {
            "Bucket": bucket,
            "Key": key,
            "Body": source_file.open("rb"),
            "ContentLength": int(entry["size"]),
            "Metadata": entry.get("user_metadata") or {},
        }
        for field, value in (
            ("ContentType", entry.get("content_type")),
            ("ContentEncoding", entry.get("content_encoding")),
            ("ContentLanguage", entry.get("content_language")),
            ("ContentDisposition", entry.get("content_disposition")),
            ("CacheControl", entry.get("cache_control")),
            ("WebsiteRedirectLocation", entry.get("website_redirect_location")),
        ):
            if value:
                options[field] = value
        if entry.get("expires"):
            options["Expires"] = datetime.fromisoformat(entry["expires"].replace("Z", "+00:00"))
        body = options["Body"]
        try:
            client.put_object(**options)
        finally:
            body.close()

        check = client.get_object(Bucket=bucket, Key=key)
        digest = hashlib.sha256()
        received = 0
        body = check["Body"]
        try:
            for chunk in iter(lambda: body.read(1024 * 1024), b""):
                digest.update(chunk)
                received += len(chunk)
        finally:
            body.close()
        if received != int(entry["size"]) or digest.hexdigest() != entry["sha256"]:
            raise RuntimeError(f"Restored object verification failed: {key!r}")
        restored += 1
    print(json.dumps({
        "status": "verified",
        "restore_target_bucket": bucket,
        "objects_restored": restored,
        "source_objects": len(entries),
        "note": "Only the separately specified empty target bucket was written; production source was not modified.",
    }, ensure_ascii=False))


def main() -> None:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("validate", help="Validate required configuration without reading or writing data.")
    package = sub.add_parser("package", help="Read D1 export and R2 into an archive.")
    package.add_argument("--repo", default=".")
    package.add_argument("--d1-export", required=True)
    package.add_argument("--output", required=True)
    upload = sub.add_parser("upload", help="Upload an age-encrypted archive and read it back for SHA-256 verification.")
    upload.add_argument("--archive", required=True)
    upload.add_argument("--commit", default="unknown")
    restore = sub.add_parser("restore-r2", help="Restore into a separately provisioned empty test bucket.")
    restore.add_argument("--payload-root", required=True, help="Extracted goc-hop-am folder from the decrypted archive.")
    args = parser.parse_args()

    if args.command == "validate":
        validate_environment()
        print("Backup configuration is present; secrets were not displayed.")
    elif args.command == "package":
        create_archive(args)
    elif args.command == "upload":
        upload_archive(args)
    elif args.command == "restore-r2":
        restore_r2(args)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Avoid printing environment values or signed URLs.
        print(f"Backup failed: {type(error).__name__}: {error}", file=sys.stderr)
        raise SystemExit(1)
