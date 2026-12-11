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
resume = run("resume")
assert resume.returncode == 0
verb = resume.stdout.index("\nv.  UK /rɪˈzjuːm/")
noun = resume.stdout.index("\nn.  UK /ˈrezjuːmeɪ/")
first = resume.stdout.index("\n  1. 恢复, 继续")
second = resume.stdout.index("\n  2. 重新占用")
assert verb < first < second < noun < resume.stdout.index("\n  1. 简历, 履历")
assert "\n\n  2. 重新占用" in resume.stdout
assert "\n     The game resumed after the rain stopped." in resume.stdout
assert "\n     雨停后比赛继续进行。" in resume.stdout
assert "  US /" not in resume.stdout
assert resume.stdout.count("\nv.") == 1 and resume.stdout.count("\nn.") == 1
reverse = run("软件")
assert reverse.returncode == 0 and "software" in reverse.stdout
structured = run("--json", "software")
assert structured.returncode == 0 and json.loads(structured.stdout)[0]["word"] == "software"
resume_json = run("--json", "resume")
resume_senses = json.loads(resume_json.stdout)[0]["senses"]
assert resume_json.returncode == 0 and resume_senses[0]["ipaUs"] == "rɪˈzum" and resume_senses[-1]["ipaUs"] == "ˈrɛzəmeɪ"
missing = run("cozydict-word-does-not-exist")
assert missing.returncode == 1 and "No results" in missing.stderr
invalid = run("--unknown")
assert invalid.returncode == 2 and "Unknown option" in invalid.stderr
for output in (entry.stdout, reverse.stdout, structured.stdout, missing.stderr, invalid.stderr):
    assert "\x1b[" not in output, "Redirected output must be plain text"

# Pseudo-terminals exercise actual TTY detection; Windows CI still tests pipes.
if os.name != "nt":
    import errno
    import pty

    def terminal(*args, env=None):
        master, slave = pty.openpty()
        settings = os.environ.copy()
        settings.update({"TERM": "xterm-256color"})
        for key in ("NO_COLOR", "CLICOLOR", "CLICOLOR_FORCE"):
            settings.pop(key, None)
        settings.update(env or {})
        try:
            child = subprocess.Popen([str(binary), *args], stdin=subprocess.DEVNULL, stdout=slave, stderr=slave, env=settings)
        finally:
            os.close(slave)
        chunks = []
        try:
            while True:
                try:
                    chunk = os.read(master, 65536)
                except OSError as error:
                    if error.errno == errno.EIO:
                        break
                    raise
                if not chunk:
                    break
                chunks.append(chunk)
        finally:
            os.close(master)
        return child.wait(), b"".join(chunks).decode("utf-8")

    status, colored = terminal("software")
    assert status == 0 and "\x1b[1;96msoftware\x1b[0m" in colored
    assert "\x1b[33mn.\x1b[0m" in colored and "\x1b[32m软件" in colored
    assert "\x1b[38;5;208mprograms used by a computer\x1b[0m" in colored
    status, colored_resume = terminal("resume")
    assert status == 0 and "\n\x1b[33mv.\x1b[0m  UK /rɪˈzjuːm/" in colored_resume
    assert "\n\x1b[33mn.\x1b[0m  UK /ˈrezjuːmeɪ/" in colored_resume
    assert "  US /" not in colored_resume
    status, reverse_color = terminal("软件")
    assert status == 0 and "\x1b[1;96msoftware\x1b[0m" in reverse_color
    status, error_color = terminal("--unknown")
    assert status == 2 and "\x1b[31mcozydict: Unknown option" in error_color
    status, missing_color = terminal("cozydict-word-does-not-exist")
    assert status == 1 and "\x1b[31mNo results for:" in missing_color
    status, error_plain = terminal("--unknown", env={"NO_COLOR": "1"})
    assert status == 2 and "Unknown option" in error_plain and "\x1b[" not in error_plain
    for env in ({"NO_COLOR": "1"}, {"TERM": "dumb"}):
        status, plain = terminal("software", env=env)
        assert status == 0 and "software" in plain and "\x1b[" not in plain
    status, terminal_json = terminal("--json", "software")
    assert status == 0 and "\x1b[" not in terminal_json and json.loads(terminal_json)[0]["word"] == "software"
    status, json_error = terminal("--json", "--unknown")
    assert status == 2 and "Unknown option" in json_error and "\x1b[" not in json_error

forced_env = os.environ.copy()
forced_env["CLICOLOR_FORCE"] = "1"
forced = subprocess.run([str(binary), "software"], capture_output=True, text=True, encoding="utf-8", env=forced_env)
assert forced.returncode == 0 and "software" in forced.stdout and "\x1b[" not in forced.stdout
print("CLI: English, phrases, Chinese, JSON, colors and errors passed")
