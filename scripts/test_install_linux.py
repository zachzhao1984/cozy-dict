import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("installer", Path(__file__).with_name("install-linux.py"))
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


def archive_with(entries):
    output = io.BytesIO()
    with tarfile.open(fileobj=output, mode="w:gz") as archive:
        for name, content, mode in entries:
            info = tarfile.TarInfo(name)
            info.size = len(content)
            info.mode = mode
            archive.addfile(info, io.BytesIO(content))
    return output.getvalue()


class InstallTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.archive = archive_with([
            ("Cozydict/Cozydict", b"binary", 0o755),
            (f"Cozydict/{installer.APP_ID}.png", b"icon", 0o644),
            ("Cozydict/nsh/app.json", b"{}", 0o644),
        ])
        self.url = f"https://github.com/{installer.REPOSITORY}/releases/download/v1.4.1/Cozydict-1.4.1-linux-x86_64.tar.gz"
        self.release = {"tag_name": "v1.4.1", "assets": [{"name": "Cozydict-1.4.1-linux-x86_64.tar.gz", "browser_download_url": self.url, "digest": "sha256:" + hashlib.sha256(self.archive).hexdigest()}]}

    def run_installer(self):
        def request(url):
            if url == installer.API:
                return io.BytesIO(json.dumps(self.release).encode())
            if url == self.url:
                return io.BytesIO(self.archive)
            raise AssertionError(url)
        with patch.object(installer, "request", side_effect=request), patch.object(installer.sys, "platform", "linux"), patch.object(installer.platform, "machine", return_value="x86_64"), patch.dict(os.environ, {"HOME": str(self.root), "XDG_DATA_HOME": str(self.root / "data")}):
            installer.main()

    def test_installs_and_refuses_overwrite(self):
        self.run_installer()
        app = self.root / ".local/opt/Cozydict/Cozydict"
        self.assertEqual(app.read_bytes(), b"binary")
        self.assertTrue(os.access(app, os.X_OK))
        entry = (self.root / "data/applications" / f"{installer.APP_ID}.desktop").read_text()
        self.assertIn(f'Exec="{app}"', entry)
        with self.assertRaises(SystemExit):
            self.run_installer()
        self.assertEqual(app.read_bytes(), b"binary")

    def test_selects_arm_and_rejects_unsafe_asset(self):
        name = "Cozydict-1.4.1-linux-aarch64.tar.gz"
        url = f"https://github.com/{installer.REPOSITORY}/releases/download/v1.4.1/{name}"
        release = {"tag_name": "v1.4.1", "assets": [{"name": name, "browser_download_url": url, "digest": "sha256:" + "1" * 64}]}
        self.assertEqual(installer.release_asset(release, "aarch64"), (url, "1" * 64))
        release["assets"][0]["browser_download_url"] = "https://example.com/unsafe"
        with self.assertRaisesRegex(ValueError, "URL or SHA-256"):
            installer.release_asset(release, "aarch64")

    def test_rejects_digest_mismatch_and_traversal(self):
        self.release["assets"][0]["digest"] = "sha256:" + "0" * 64
        with self.assertRaisesRegex(ValueError, "SHA-256 mismatch"):
            self.run_installer()
        self.assertFalse((self.root / ".local/opt/Cozydict").exists())
        malicious = self.root / "bad.tar.gz"
        malicious.write_bytes(archive_with([("Cozydict/../../escape", b"bad", 0o644)]))
        with self.assertRaisesRegex(ValueError, "Unsafe archive path"):
            installer.extract(malicious, self.root)
        self.assertFalse((self.root / "escape").exists())


if __name__ == "__main__":
    unittest.main()
