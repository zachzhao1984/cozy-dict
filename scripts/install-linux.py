#!/usr/bin/env python3
"""Install the latest Cozydict Linux release for the current user."""

import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
import shutil
import sys
import tarfile
import tempfile
from urllib.request import Request, urlopen

REPOSITORY = "zachzhao1984/cozy-dict"
APP_ID = "io.github.zachzhao1984.cozydict"
API = f"https://api.github.com/repos/{REPOSITORY}/releases/latest"


def request(url):
    return urlopen(Request(url, headers={"User-Agent": "Cozydict-installer", "Accept": "application/vnd.github+json"}), timeout=60)


def release_asset(release, arch):
    tag = release.get("tag_name", "")
    if not re.fullmatch(r"v\d+\.\d+\.\d+", tag):
        raise ValueError("Latest release has an unsupported version tag")
    name = f"Cozydict-{tag[1:]}-linux-{arch}.tar.gz"
    matches = [a for a in release.get("assets", []) if a.get("name") == name]
    if len(matches) != 1:
        raise ValueError(f"Release does not contain {name}")
    asset = matches[0]
    digest = asset.get("digest") or ""
    expected_url = f"https://github.com/{REPOSITORY}/releases/download/{tag}/{name}"
    if asset.get("browser_download_url") != expected_url or not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
        raise ValueError("Release asset URL or SHA-256 is invalid")
    return expected_url, digest[7:]


def extract(archive, target):
    with tarfile.open(archive, "r:gz") as source:
        members = source.getmembers()
        if not members or sum(m.size for m in members) > 512 * 1024 * 1024:
            raise ValueError("Unexpected archive size")
        for member in members:
            path = PurePosixPath(member.name)
            if path.is_absolute() or not path.parts or path.parts[0] != "Cozydict" or ".." in path.parts:
                raise ValueError(f"Unsafe archive path: {member.name}")
            if not (member.isfile() or member.isdir()):
                raise ValueError(f"Unsupported archive entry: {member.name}")
        source.extractall(target, members=members)


def main():
    if sys.platform != "linux":
        raise SystemExit("This installer requires Linux")
    arch = {"x86_64": "x86_64", "amd64": "x86_64", "aarch64": "aarch64", "arm64": "aarch64"}.get(platform.machine().lower())
    if not arch:
        raise SystemExit(f"Unsupported Linux architecture: {platform.machine()}")
    home = Path.home()
    data_home = Path(os.environ.get("XDG_DATA_HOME") or home / ".local/share")
    if not data_home.is_absolute():
        raise SystemExit("XDG_DATA_HOME must be an absolute path")
    app_parent = home / ".local/opt"
    destination = app_parent / "Cozydict"
    desktop_dir = data_home / "applications"
    desktop = desktop_dir / f"{APP_ID}.desktop"
    for path in (destination, desktop):
        if os.path.lexists(path):
            raise SystemExit(f"Already exists: {path}. Remove or rename it before installing.")
    if any(ord(c) < 32 for c in str(destination)):
        raise SystemExit("Installation path contains unsupported control characters")
    with request(API) as response:
        release = json.load(response)
    url, digest = release_asset(release, arch)
    app_parent.mkdir(parents=True, exist_ok=True)
    desktop_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".cozydict-install-", dir=app_parent) as work:
        work = Path(work)
        archive = work / "release.tar.gz"
        print(f"Downloading Cozydict {release['tag_name']} ({arch})...")
        with request(url) as source, archive.open("wb") as target:
            shutil.copyfileobj(source, target)
        with archive.open("rb") as source:
            if hashlib.file_digest(source, "sha256").hexdigest() != digest:
                raise ValueError("Downloaded archive SHA-256 mismatch")
        extract(archive, work)
        app = work / "Cozydict"
        executable = app / "Cozydict"
        icon = app / f"{APP_ID}.png"
        if not executable.is_file() or not os.access(executable, os.X_OK) or not icon.is_file() or not (app / "nsh/app.json").is_file():
            raise ValueError("Release archive is missing application files")
        quoted = str(destination / "Cozydict").replace("\\", "\\\\").replace('"', '\\"').replace("`", "\\`").replace("$", "\\$").replace("%", "%%")
        icon_value = str(destination / icon.name).replace("\\", "\\\\")
        entry = (f"[Desktop Entry]\nType=Application\nName=Cozydict\nExec=\"{quoted}\"\n"
                 f"Icon={icon_value}\nStartupWMClass={APP_ID}\nTerminal=false\nCategories=Utility;\n")
        app.rename(destination)
        try:
            with desktop.open("x", encoding="utf-8") as file:
                file.write(entry)
        except Exception:
            shutil.rmtree(destination)
            raise
    print(f"Installed: {destination}\nApplication menu: {desktop}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, tarfile.TarError) as error:
        raise SystemExit(f"Installation failed: {error}") from error
