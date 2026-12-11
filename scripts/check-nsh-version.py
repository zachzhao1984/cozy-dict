#!/usr/bin/env python3
"""Keep the stable NSH CLI and the app's native dependency in sync."""
import os
import sys
import tomllib
from pathlib import Path

root = Path(__file__).resolve().parent.parent
with (root / "ext/cozydict-native/Cargo.toml").open("rb") as f:
    requirement = tomllib.load(f)["dependencies"]["nsh-core"]
if not isinstance(requirement, str) or not requirement.startswith("="):
    sys.exit("nsh-core must have an exact version requirement")
expected = requirement[1:]
actual = os.environ.get("RESOLVED_NSH_VERSION", "").removeprefix("v")
if actual != expected:
    sys.exit(f"Stable NSH is {actual or 'unknown'}, but this app requires {expected}; update and test the app before releasing")
print(f"Stable NSH {actual} matches the app's native dependency")
