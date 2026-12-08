#!/usr/bin/env bash
# Install the latest Cozydict Linux release for the current user.
set -euo pipefail

repo='zachzhao1984/cozy-dict'
app_id='io.github.zachzhao1984.cozydict'
api="https://api.github.com/repos/$repo/releases/latest"

fail() { printf 'Installation failed: %s\n' "$*" >&2; exit 1; }
for tool in curl jq sha256sum tar mktemp grep awk; do
  command -v "$tool" >/dev/null || fail "Missing required command: $tool"
done
[[ $(uname -s) == Linux ]] || fail 'This installer requires Linux'
case $(uname -m) in
  x86_64|amd64) arch=x86_64 ;;
  aarch64|arm64) arch=aarch64 ;;
  *) fail "Unsupported architecture: $(uname -m)" ;;
esac
: "${HOME:?HOME is required}"
data_home=${XDG_DATA_HOME:-"$HOME/.local/share"}
[[ $HOME == /* && $data_home == /* ]] || fail 'HOME and XDG_DATA_HOME must be absolute paths'
# Desktop entry values cannot contain control characters.
if [[ $HOME =~ [[:cntrl:]] ]]; then
  fail 'HOME contains unsupported control characters'
fi
app_parent="$HOME/.local/opt"
destination="$app_parent/Cozydict"
desktop_dir="$data_home/applications"
desktop="$desktop_dir/$app_id.desktop"
[[ ! -e $destination && ! -L $destination ]] || fail "Already exists: $destination"
[[ ! -e $desktop && ! -L $desktop ]] || fail "Already exists: $desktop"

mkdir -p "$app_parent" "$desktop_dir"
work=$(mktemp -d "$app_parent/.cozydict-install.XXXXXX")
cleanup() { rm -rf -- "$work"; }
trap cleanup EXIT
curl --fail --location --silent --show-error --retry 3 -H 'User-Agent: Cozydict-installer' "$api" -o "$work/release.json"
tag=$(jq -er '.tag_name | select(type == "string" and test("^v[0-9]+\\.[0-9]+\\.[0-9]+$"))' "$work/release.json") || fail 'Invalid latest release tag'
name="Cozydict-${tag#v}-linux-$arch.tar.gz"
url="https://github.com/$repo/releases/download/$tag/$name"
digest=$(jq -er --arg name "$name" --arg url "$url" '
  [.assets[] | select(.name == $name and .browser_download_url == $url
    and (.digest | type == "string" and test("^sha256:[0-9a-f]{64}$"))) | .digest] |
  select(length == 1) | .[0] | ltrimstr("sha256:")' "$work/release.json") || fail "Missing or invalid release asset: $name"
printf 'Downloading Cozydict %s (%s)...\n' "$tag" "$arch"
curl --fail --location --silent --show-error --retry 3 "$url" -o "$work/release.tar.gz"
printf '%s  %s\n' "$digest" "$work/release.tar.gz" | sha256sum -c /dev/stdin >/dev/null || fail 'Downloaded archive SHA-256 mismatch'

# Reject paths and entry types that could escape the staging directory.
tar -tzf "$work/release.tar.gz" > "$work/paths" || fail 'Invalid archive'
[[ -s $work/paths ]] || fail 'Empty archive'
if LC_ALL=C grep -Eqv '^Cozydict(/[-A-Za-z0-9._]+)*/?$' "$work/paths" ||
   LC_ALL=C grep -Eq '(^|/)\.\.(/|$)' "$work/paths"; then
  fail 'Unsafe archive path'
fi
tar -tvzf "$work/release.tar.gz" > "$work/details" || fail 'Invalid archive'
if LC_ALL=C awk 'substr($0, 1, 1) != "-" && substr($0, 1, 1) != "d" { bad = 1 } END { exit !bad }' "$work/details"; then
  fail 'Archive contains unsupported entry types'
fi
tar -xzf "$work/release.tar.gz" -C "$work"
app="$work/Cozydict"
[[ -f $app/Cozydict && -x $app/Cozydict && -f $app/$app_id.png && -f $app/nsh/app.json ]] || fail 'Release archive is missing application files'

# Reserve the destination and desktop entry without overwriting existing files.
mkdir "$destination" || fail "Could not reserve $destination"
if ! cp -pR "$app/." "$destination/"; then
  rm -rf -- "$destination"
  fail 'Could not install application files'
fi
quoted="$destination/Cozydict"
quoted=${quoted//\\/\\\\}
quoted=${quoted//\"/\\\"}
quoted=${quoted//\`/\\\`}
quoted=${quoted//\$/\\\$}
quoted=${quoted//%/%%}
icon="$destination/$app_id.png"
icon=${icon//\\/\\\\}
if ! (set -C; printf '[Desktop Entry]\nType=Application\nName=Cozydict\nExec="%s"\nIcon=%s\nStartupWMClass=%s\nTerminal=false\nCategories=Utility;\n' "$quoted" "$icon" "$app_id" > "$desktop"); then
  rm -rf -- "$destination"
  fail "Could not create application menu entry: $desktop"
fi
printf 'Installed: %s\nApplication menu: %s\n' "$destination" "$desktop"
