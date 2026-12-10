#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
cargo build --manifest-path cli/Cargo.toml --release --locked
binary=cli/target/release/cozydict
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) binary="$binary.exe" ;; esac
"$binary" --help >/dev/null
mkdir -p assets
cp "$binary" assets/cozydict-cli.bin
