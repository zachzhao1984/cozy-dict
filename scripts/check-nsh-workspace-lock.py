#!/usr/bin/env python3
"""Check the NSH workspace lock before a clean release build."""
import sys
import tomllib
from pathlib import Path

root = Path(__file__).resolve().parent.parent
with (root / "ext/cozydict-native/Cargo.toml").open("rb") as f:
    expected = tomllib.load(f)["dependencies"]["nsh-core"].removeprefix("=")
with (root / "ci/nsh-workspace.lock").open("rb") as f:
    packages = tomllib.load(f)["package"]
cores = {p["version"] for p in packages if p["name"] == "nsh-core"}
if cores != {expected}:
    sys.exit(f"Expected only nsh-core {expected} in workspace lock; found {sorted(cores)}")
for name in ("nsh-icon", "nsh-icon-lucide", "nsh-fonts"):
    matches = [p for p in packages if p["name"] == name]
    if len(matches) != 1 or not any(dep == "nsh-core" or dep == f"nsh-core {expected}" for dep in matches[0].get("dependencies", [])):
        sys.exit(f"{name} is missing or does not depend on the pinned nsh-core")
print(f"NSH workspace uses nsh-core {expected} for the icon and font modules")
