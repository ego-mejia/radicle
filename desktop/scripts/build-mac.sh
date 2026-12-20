#!/usr/bin/env bash
# Builds Gumball Factory.app and its .dmg (ADR 0048): the SPA, PostgreSQL with pgvector,
# the frozen server and the Tauri shell. Needs Xcode's command line tools, Rust (rustup),
# uv and Node. The result lands in desktop/src-tauri/target/release/bundle/.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
DESKTOP=$ROOT/desktop
PNPM=(npx -y pnpm@9.15.9)
if ! command -v cargo > /dev/null; then
  export PATH="/opt/homebrew/opt/rustup/bin:$HOME/.cargo/bin:$PATH"
fi

echo "1/4 SPA"
(cd "$ROOT/frontend" && "${PNPM[@]}" install --frozen-lockfile && "${PNPM[@]}" build)

echo "2/4 PostgreSQL with pgvector"
"$DESKTOP/scripts/build-postgres.sh"

echo "3/4 Server"
(cd "$ROOT/backend" && uv run --with "pyinstaller>=6.11,<7" pyinstaller --noconfirm \
  --log-level WARN --distpath "$DESKTOP/build" --workpath "$DESKTOP/build/pyinstaller" \
  "$DESKTOP/server/gumball-factory-server.spec")

echo "4/4 App"
# CI=true skips the AppleScript that styles the .dmg window, which needs Finder automation.
(cd "$DESKTOP" && "${PNPM[@]}" install --frozen-lockfile && CI=true "${PNPM[@]}" tauri build)

bundle=$DESKTOP/src-tauri/target/release/bundle
codesign --verify --deep --strict "$bundle/macos/Gumball Factory.app"
du -sh "$bundle/macos/Gumball Factory.app" "$bundle"/dmg/*.dmg
