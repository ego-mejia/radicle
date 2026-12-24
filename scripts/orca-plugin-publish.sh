#!/usr/bin/env bash
# Publishes the Orca plugin: copies integrations/orca, as it is in HEAD, to the root of its own
# repository and tags the version that orca-plugin.json says. Orca's directory lists that tag.
# Run it from a clean checkout; it asks nothing and refuses a version that is already out.
set -euo pipefail

REPO=${REPO:-ego-mejia/radicle-orca}
cd "$(dirname "$0")/.."
plugin=integrations/orca

if [[ -n "$(git status --porcelain -- "$plugin")" ]]; then
  echo "Commit the changes in $plugin first: only what is in HEAD is published." >&2
  exit 1
fi
scripts/orca-plugin.sh

version=$(git show "HEAD:$plugin/orca-plugin.json" |
  python3 -c 'import json, sys; print(json.load(sys.stdin)["version"])')
from=$(git rev-parse --short HEAD)
copy=$(mktemp -d)
trap 'rm -rf "$copy"' EXIT

gh repo clone "$REPO" "$copy" -- --quiet
if git -C "$copy" rev-parse --verify --quiet "refs/tags/v$version" >/dev/null; then
  echo "v$version is already out. Raise the version in $plugin/orca-plugin.json." >&2
  exit 1
fi
git -C "$copy" rm -rq --ignore-unmatch .
git archive "HEAD:$plugin" | tar -x -C "$copy"
git show HEAD:LICENSE >"$copy/LICENSE"
orca plugin validate "$copy"

# The author of the commit is whoever wrote the one it comes from.
name=$(git log -1 --format=%an)
email=$(git log -1 --format=%ae)
git -C "$copy" add -A
git -C "$copy" -c user.name="$name" -c user.email="$email" \
  commit -q -m "Radicle for Orca $version" -m "From ego-mejia/radicle@$from."
git -C "$copy" -c user.name="$name" -c user.email="$email" tag -a "v$version" -m "v$version"
git -C "$copy" push -q origin HEAD:main "v$version"
gh repo edit "$REPO" --add-topic orca-plugin
echo "Published v$version. Its listing: https://www.onorca.dev/plugins/$REPO"
