#!/usr/bin/env bash
# Remove the current user's Cozydict installation and menu entry, keeping user data.
set -euo pipefail

app_id='io.github.zachzhao1984.cozydict'
fail() { printf 'Uninstall failed: %s\n' "$*" >&2; exit 1; }
[[ $(uname -s) == Linux ]] || fail 'This uninstaller requires Linux'
command -v jq >/dev/null || fail 'Missing required command: jq'
: "${HOME:?HOME is required}"
data_home=${XDG_DATA_HOME:-"$HOME/.local/share"}
[[ $HOME == /* && $data_home == /* ]] || fail 'HOME and XDG_DATA_HOME must be absolute paths'
destination="$HOME/.local/opt/Cozydict"
desktop="$data_home/applications/$app_id.desktop"

if [[ ! -e $destination && ! -L $destination ]]; then
  fail "Installation not found: $destination"
fi
[[ -d $destination && ! -L $destination && -f $destination/nsh/app.json && ! -L $destination/nsh/app.json ]] || fail 'Installation is not a normal Cozydict directory'
jq -e --arg id "$app_id" '.id == $id and .name == "Cozydict"' "$destination/nsh/app.json" >/dev/null || fail 'Installation metadata does not match Cozydict'

# Delete a menu entry only if it is the one made by the installer.
if [[ -e $desktop || -L $desktop ]]; then
  [[ -f $desktop && ! -L $desktop ]] || fail "Menu entry is not a regular file: $desktop"
  quoted="$destination/Cozydict"
  quoted=${quoted//\\/\\\\}
  quoted=${quoted//\"/\\\"}
  quoted=${quoted//\`/\\\`}
  quoted=${quoted//\$/\\\$}
  quoted=${quoted//%/%%}
  if ! grep -Fxq -- "Exec=\"$quoted\"" "$desktop" || ! grep -Fxq -- "StartupWMClass=$app_id" "$desktop"; then
    fail "Menu entry does not match this installation: $desktop"
  fi
  rm -- "$desktop"
fi
rm -rf -- "$destination"
printf 'Removed: %s\nUser data and history were kept.\n' "$destination"
