#!/usr/bin/env bash
set -euo pipefail

release_dir=${1:?release directory required}
previous_dir=${2:?previous release directory required}
base_url=${3:?release download URL required}

shopt -s nullglob
archives=("$release_dir"/*.tar.gz "$release_dir"/*.zip)
previous=("$previous_dir"/*.tar.gz "$previous_dir"/*.zip)
if ((${#archives[@]} == 0)); then
  echo "No release archives found in $release_dir" >&2
  exit 1
fi
previous_args=()
for archive in "${previous[@]}"; do
  previous_args+=(--previous "$archive")
done
nsh update-manifest "${archives[@]}" "${previous_args[@]}" --base-url "$base_url" --out "$release_dir"
test -s "$release_dir/latest.json"
