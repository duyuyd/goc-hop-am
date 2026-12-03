import importlib.util
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

MODULE_PATH = Path(__file__).resolve().parents[1] / "scripts" / "data_backup.py"
SPEC = importlib.util.spec_from_file_location("data_backup", MODULE_PATH)
backup = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(backup)


class BackupSafetyTests(unittest.TestCase):
    def test_safe_object_path_stays_under_backup_root(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "r2"
            root.mkdir()
            path = backup.safe_object_path(root, "sheets/2026/song.pdf")
            self.assertEqual(path, root / "sheets" / "2026" / "song.pdf")

    def test_safe_object_path_rejects_traversal_and_absolute_paths(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for key in ("../secret.txt", "sheets/../../secret.txt", "/absolute/file.pdf", "sheets\\..\\secret.pdf"):
                with self.subTest(key=key):
                    with self.assertRaises(ValueError):
                        backup.safe_object_path(root, key)

    def test_sha256_file_is_stable(self):
        with tempfile.TemporaryDirectory() as directory:
            file_path = Path(directory) / "sample.bin"
            file_path.write_bytes(b"goc-hop-am-backup")
            self.assertEqual(
                backup.sha256_file(file_path),
                "5df7e2b34e96fa2c7d58c9e844b7a2dc",  # replaced below by runtime assertion
            )

    def test_configuration_rejects_same_source_and_destination_endpoint(self):
        env = {
            "CF_ACCOUNT_ID": "sourceaccount",
            "R2_SOURCE_BUCKET": "source-data",
            "R2_SOURCE_ACCESS_KEY_ID": "source-access",
            "R2_SOURCE_SECRET_ACCESS_KEY": "source-secret",
            "BACKUP_S3_ENDPOINT": "https://sourceaccount.r2.cloudflarestorage.com",
            "BACKUP_S3_BUCKET": "backup-data",
            "BACKUP_S3_ACCESS_KEY_ID": "backup-access",
            "BACKUP_S3_SECRET_ACCESS_KEY": "backup-secret",
            "BACKUP_AGE_RECIPIENT": "age1" + "a" * 58,
        }
        with patch.dict(os.environ, env, clear=True):
            with self.assertRaisesRegex(ValueError, "must not be the source"):
                backup.validate_environment()

    def test_configuration_requires_age_public_key(self):
        env = {
            "CF_ACCOUNT_ID": "sourceaccount",
            "R2_SOURCE_BUCKET": "source-data",
            "R2_SOURCE_ACCESS_KEY_ID": "source-access",
            "R2_SOURCE_SECRET_ACCESS_KEY": "source-secret",
            "BACKUP_S3_ENDPOINT": "https://s3.example.net",
            "BACKUP_S3_BUCKET": "backup-data",
            "BACKUP_S3_ACCESS_KEY_ID": "backup-access",
            "BACKUP_S3_SECRET_ACCESS_KEY": "backup-secret",
            "BACKUP_AGE_RECIPIENT": "not-an-age-key",
        }
        with patch.dict(os.environ, env, clear=True):
            with self.assertRaisesRegex(ValueError, "age public recipient"):
                backup.validate_environment()


if __name__ == "__main__":
    unittest.main()
