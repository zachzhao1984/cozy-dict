#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/bin" "$work/package/Cozydict/nsh"
printf '#!/bin/sh\nexit 0\n' > "$work/package/Cozydict/Cozydict"
chmod +x "$work/package/Cozydict/Cozydict"
printf '{"id":"io.github.zachzhao1984.cozydict","name":"Cozydict"}' > "$work/package/Cozydict/nsh/app.json"
printf 'icon' > "$work/package/Cozydict/io.github.zachzhao1984.cozydict.png"
tar -czf "$work/release.tar.gz" -C "$work/package" Cozydict
checksum=$(sha256sum "$work/release.tar.gz" | awk '{print $1}')
cat > "$work/bin/uname" <<'STUB'
#!/usr/bin/env bash
case "$1" in -s) echo Linux ;; -m) echo "${TEST_ARCH:-x86_64}" ;; *) exit 1 ;; esac
STUB
cat > "$work/bin/curl" <<'STUB'
#!/usr/bin/env bash
set -eu
out=
url=
while (($#)); do
  case "$1" in -o) out=$2; shift 2 ;; -H) shift 2 ;; --retry) shift 2 ;; https://*) url=$1; shift ;; *) shift ;; esac
done
case "$url" in
  https://api.github.com/*) cp "$TEST_RELEASE" "$out" ;;
  https://github.com/*) cp "$TEST_ARCHIVE" "$out" ;;
  *) exit 1 ;;
esac
STUB
chmod +x "$work/bin/uname" "$work/bin/curl"
export PATH="$work/bin:$PATH" TEST_RELEASE="$work/release.json" TEST_ARCHIVE="$work/release.tar.gz"
make_release() {
  local digest=$2 name="Cozydict-1.4.1-linux-$1.tar.gz"
  jq -n --arg name "$name" --arg url "https://github.com/zachzhao1984/cozy-dict/releases/download/v1.4.1/$name" --arg digest "sha256:$digest" \
    '{tag_name:"v1.4.1",assets:[{name:$name,browser_download_url:$url,digest:$digest}]}' > "$TEST_RELEASE"
}
make_release x86_64 "$checksum"
HOME="$work/home space" XDG_DATA_HOME="$work/data" bash "$root/scripts/install-linux.sh"
[[ -x "$work/home space/.local/opt/Cozydict/Cozydict" ]]
grep -F 'Exec="' "$work/data/applications/io.github.zachzhao1984.cozydict.desktop" >/dev/null
if HOME="$work/home space" XDG_DATA_HOME="$work/data" bash "$root/scripts/install-linux.sh" >/dev/null 2>&1; then
  echo 'Existing installation was overwritten' >&2; exit 1
fi
mkdir -p "$work/data/io.github.zachzhao1984.cozydict"
printf 'history' > "$work/data/io.github.zachzhao1984.cozydict/history"
HOME="$work/home space" XDG_DATA_HOME="$work/data" bash "$root/scripts/uninstall-linux.sh"
[[ ! -e "$work/home space/.local/opt/Cozydict" ]]
[[ ! -e "$work/data/applications/io.github.zachzhao1984.cozydict.desktop" ]]
[[ $(< "$work/data/io.github.zachzhao1984.cozydict/history") == history ]]
make_release aarch64 "$checksum"
TEST_ARCH=aarch64 HOME="$work/arm" XDG_DATA_HOME="$work/arm-data" bash "$root/scripts/install-linux.sh"
[[ -x "$work/arm/.local/opt/Cozydict/Cozydict" ]]
printf '{"id":"other","name":"Cozydict"}' > "$work/arm/.local/opt/Cozydict/nsh/app.json"
if HOME="$work/arm" XDG_DATA_HOME="$work/arm-data" bash "$root/scripts/uninstall-linux.sh" >/dev/null 2>&1; then
  echo 'Uninstaller accepted mismatched application metadata' >&2; exit 1
fi
[[ -x "$work/arm/.local/opt/Cozydict/Cozydict" ]]
printf '{"id":"io.github.zachzhao1984.cozydict","name":"Cozydict"}' > "$work/arm/.local/opt/Cozydict/nsh/app.json"
printf '[Desktop Entry]\nExec=other\nStartupWMClass=io.github.zachzhao1984.cozydict\n' > "$work/arm-data/applications/io.github.zachzhao1984.cozydict.desktop"
if HOME="$work/arm" XDG_DATA_HOME="$work/arm-data" bash "$root/scripts/uninstall-linux.sh" >/dev/null 2>&1; then
  echo 'Uninstaller accepted an unrelated menu entry' >&2; exit 1
fi
[[ -x "$work/arm/.local/opt/Cozydict/Cozydict" ]]
make_release x86_64 "$(printf '%064d' 0)"
if HOME="$work/bad" XDG_DATA_HOME="$work/bad-data" bash "$root/scripts/install-linux.sh" >/dev/null 2>&1; then
  echo 'Bad digest was accepted' >&2; exit 1
fi
[[ ! -e "$work/bad/.local/opt/Cozydict" ]]
ln -s /tmp "$work/package/Cozydict/escape"
tar -czf "$work/unsafe.tar.gz" -C "$work/package" Cozydict
export TEST_ARCHIVE="$work/unsafe.tar.gz"
make_release x86_64 "$(sha256sum "$TEST_ARCHIVE" | awk '{print $1}')"
if HOME="$work/unsafe" XDG_DATA_HOME="$work/unsafe-data" bash "$root/scripts/install-linux.sh" >/dev/null 2>&1; then
  echo 'Archive containing a symlink was accepted' >&2; exit 1
fi
[[ ! -e "$work/unsafe/.local/opt/Cozydict" ]]
printf 'Linux installer tests passed\n'
