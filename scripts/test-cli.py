#!/usr/bin/env python3
"""Exercise the built, offline Cozydict command."""
import json
import os
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parent.parent
binary = root / "cli" / "target" / "release" / ("cozydict.exe" if os.name == "nt" else "cozydict")

def run(*args):
    return subprocess.run([str(binary), *args], capture_output=True, text=True, encoding="utf-8")

help_result = run("--help")
assert help_result.returncode == 0 and "--json" in help_result.stdout
entry = run("SoFtWaRe")
assert entry.returncode == 0 and "software" in entry.stdout and "软件" in entry.stdout
phrase = run("look", "after")
assert phrase.returncode == 0 and "take care" in phrase.stdout
reverse = run("软件")
assert reverse.returncode == 0 and "software" in reverse.stdout
structured = run("--json", "software")
assert structured.returncode == 0 and json.loads(structured.stdout)[0]["word"] == "software"
missing = run("cozydict-word-does-not-exist")
assert missing.returncode == 1 and "No results" in missing.stderr
invalid = run("--unknown")
assert invalid.returncode == 2 and "Unknown option" in invalid.stderr
print("CLI: English, phrases, Chinese, JSON and error cases passed")
