#!/usr/bin/env python3
"""Exercise release manifest generation with and without earlier platform archives."""
import json
from pathlib import Path
import random
import subprocess
import tarfile
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / "nsh.json").read_text())["version"]
BASE_URL = "https://example.com/releases/download/v" + VERSION


class UpdateManifestTest(unittest.TestCase):
    def test_deltas_and_full_archive_fallback(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            release = root / "release"
            previous = root / "previous"
            release.mkdir()
            previous.mkdir()
            payload = random.Random(42).randbytes(100_000)
            platforms = ("linux-x86_64", "linux-aarch64", "macos-aarch64", "macos-x86_64", "windows-x86_64", "windows-aarch64")

            def archive(directory, version, platform):
                is_windows = platform.startswith("windows")
                filename = f"Cozydict-{version}-{platform}.{'zip' if is_windows else 'tar.gz'}"
                root_name = "Cozydict.app/Contents/MacOS/Cozydict" if platform.startswith("macos") else ("Cozydict/Cozydict.exe" if is_windows else "Cozydict/Cozydict")
                data = payload + version.encode()
                if is_windows:
                    with zipfile.ZipFile(directory / filename, "w", zipfile.ZIP_DEFLATED) as output:
                        output.writestr(root_name, data)
                else:
                    source = root / "payload"
                    source.write_bytes(data)
                    with tarfile.open(directory / filename, "w:gz") as output:
                        output.add(source, arcname=root_name)

            for platform in platforms:
                archive(release, VERSION, platform)
                if platform not in ("linux-aarch64", "windows-aarch64"):
                    archive(previous, "1.0.0", platform)

            def generate():
                subprocess.run(["bash", "scripts/generate-update-manifest.sh", str(release), str(previous), BASE_URL], cwd=ROOT, check=True)
                return json.loads((release / "latest.json").read_text())

            manifest = generate()
            self.assertEqual(set(manifest["platforms"]), set(platforms))
            for platform, asset in manifest["platforms"].items():
                self.assertTrue(asset["url"].startswith(BASE_URL + "/"))
                deltas = asset.get("deltas", [])
                if platform in ("linux-aarch64", "windows-aarch64"):
                    self.assertEqual(deltas, [])
                else:
                    self.assertEqual(len(deltas), 1)
                    self.assertEqual(deltas[0]["from"], "1.0.0")
                    self.assertTrue(deltas[0]["url"].startswith(BASE_URL + "/"))
                    self.assertTrue((release / deltas[0]["url"].rsplit("/", 1)[-1]).is_file())
                    self.assertLess(deltas[0]["size"], asset["size"])

            archive(previous, "1.0.0", "windows-aarch64")
            manifest = generate()
            arm_delta = manifest["platforms"]["windows-aarch64"]["deltas"]
            self.assertEqual(len(arm_delta), 1)
            self.assertEqual(arm_delta[0]["from"], "1.0.0")
            self.assertTrue((release / arm_delta[0]["url"].rsplit("/", 1)[-1]).is_file())

            for file in previous.iterdir():
                file.unlink()
            manifest = generate()
            self.assertTrue(all(not asset.get("deltas") for asset in manifest["platforms"].values()))


if __name__ == "__main__":
    unittest.main()
