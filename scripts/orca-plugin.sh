#!/usr/bin/env bash
# Checks the Orca plugin (integrations/orca): format, types, manifest and tests. It needs the
# frontend's dependencies and Orca's command line; it never touches the Orca you have open.
set -euo pipefail

cd "$(dirname "$0")/../integrations/orca"
bin=../../frontend/node_modules/.bin

if ! command -v orca >/dev/null; then
  echo "Install Orca and its command line first: the plugin's types and tests come with it." >&2
  exit 1
fi

orca plugin types . >/dev/null
"$bin/prettier" --config ../../frontend/.prettierrc.json --check .
"$bin/tsc" -p .
orca plugin validate .
orca plugin test .
