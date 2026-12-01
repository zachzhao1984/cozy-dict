#!/usr/bin/env python3
"""Restore the pinned, unmodified dictionary release used by the native module."""

import hashlib
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZipFile

VERSION = "1.0.0"
FILENAME = f"open-learner-dict-{VERSION}-sqlite.zip"
URL = f"https://github.com/greypapl/open-learner-dict/releases/download/v{VERSION}/{FILENAME}"
ARCHIVE_SHA256 = "b7a22ea35e8e41177ae5831d3fca9d7a03621500c23d1c7414a64b31d05af45c"
DATABASE_SHA256 = "ff27f5e08305f6dee8625dae5b71b017acdb5f92671d09988efefe509319afba"
DATA = Path(__file__).resolve().parents[1] / "ext" / "cozydict-native" / "data"


def archive_hash(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def main():
    DATA.mkdir(parents=True, exist_ok=True)
    archive_path = DATA / FILENAME
    with TemporaryDirectory(dir=DATA) as temporary:
        download = Path(temporary) / FILENAME
        if not archive_path.exists() or archive_hash(archive_path) != ARCHIVE_SHA256:
            with urlopen(URL, timeout=60) as response, download.open("wb") as file:
                shutil.copyfileobj(response, file)
            if archive_hash(download) != ARCHIVE_SHA256:
                raise SystemExit("Dictionary archive SHA-256 mismatch")
            source = download
        else:
            source = archive_path

        with ZipFile(source) as archive:
            with archive.open("open-learner-dict.sqlite") as database:
                if hashlib.file_digest(database, "sha256").hexdigest() != DATABASE_SHA256:
                    raise SystemExit("Dictionary SQLite SHA-256 mismatch")
            for name in ("LICENSE-DATA", "NOTICE.md"):
                target = DATA / name
                content = archive.read(name)
                if not target.exists() or target.read_bytes() != content:
                    staged = Path(temporary) / name
                    staged.write_bytes(content)
                    staged.replace(target)
        if source == download:
            download.replace(archive_path)
    print(f"Verified {FILENAME}")


if __name__ == "__main__":
    main()
