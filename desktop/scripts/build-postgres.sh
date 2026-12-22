#!/usr/bin/env bash
# Builds a relocatable PostgreSQL 16 with pgvector for the Mac app (ADR 0048).
# Only macOS system libraries are linked, so the folder can live inside the .app bundle.
# Usage: desktop/scripts/build-postgres.sh [OUT_DIR]   (default desktop/build/postgres)
set -euo pipefail

PG_VERSION=${PG_VERSION:-16.16}
# Same pgvector as the Docker image (docker/postgres/Dockerfile).
PGVECTOR_VERSION=${PGVECTOR_VERSION:-0.8.0}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=${1:-$ROOT/build/postgres}
WORK=$ROOT/build/postgres-src
JOBS=$(sysctl -n hw.ncpu)

# Binaries embed the install prefix, so it is a neutral path and never this machine's home;
# Postgres finds its files relative to its own binary wherever the folder lands.
PREFIX=/opt/radicle/postgres

if [[ -x "$OUT/bin/postgres" ]] && compgen -G "$OUT/lib/vector.*" > /dev/null \
  && "$OUT/bin/postgres" --version | grep -q " $PG_VERSION" \
  && "$OUT/bin/pg_config" --configure | grep -q -- "--prefix=$PREFIX" \
  && ! grep -qaF "$HOME" "$OUT"/lib/vector.*; then
  echo "PostgreSQL $PG_VERSION with pgvector is already in $OUT"
  exit 0
fi

mkdir -p "$WORK"
cd "$WORK"
tarball=postgresql-$PG_VERSION.tar.bz2
if [[ ! -f $tarball ]]; then
  curl -fsSLO "https://ftp.postgresql.org/pub/source/v$PG_VERSION/$tarball"
  curl -fsSLO "https://ftp.postgresql.org/pub/source/v$PG_VERSION/$tarball.sha256"
fi
shasum -a 256 -c "$tarball.sha256"
rm -rf "postgresql-$PG_VERSION" && tar xjf "$tarball"

cd "postgresql-$PG_VERSION"
# No ICU, readline or OpenSSL: the app only talks to Postgres over 127.0.0.1, and these
# would tie the bundle to Homebrew paths. zlib comes from macOS.
./configure --prefix="$PREFIX" --without-icu --without-readline --without-openssl \
  --disable-debug > "$WORK/configure.log"
make -j"$JOBS" world-bin > "$WORK/make.log"
rm -rf "$OUT" "$WORK/stage"
make install-world-bin DESTDIR="$WORK/stage" > "$WORK/install.log"
mkdir -p "$(dirname "$OUT")"
mv "$WORK/stage$PREFIX" "$OUT"

cd "$WORK"
rm -rf pgvector
git clone --quiet --branch "v$PGVECTOR_VERSION" --depth 1 https://github.com/pgvector/pgvector.git
# pgvector includes Postgres headers by their path in $OUT, and their asserts keep it.
nopaths="-ffile-prefix-map=$OUT=$PREFIX -ffile-prefix-map=$WORK=/build"
make -C pgvector PG_CONFIG="$OUT/bin/pg_config" OPTFLAGS="" PG_CFLAGS="$nopaths" with_llvm=no \
  > "$WORK/pgvector.log"
make -C pgvector PG_CONFIG="$OUT/bin/pg_config" PG_CFLAGS="$nopaths" with_llvm=no install \
  >> "$WORK/pgvector.log"

# Tools link libpq by its absolute install path; point them at the bundle instead.
libpq=$(otool -D "$OUT/lib/libpq.5.dylib" | tail -1)
install_name_tool -id "@rpath/libpq.5.dylib" "$OUT/lib/libpq.5.dylib"
for bin in "$OUT"/bin/* "$OUT"/lib/*.dylib; do
  if otool -L "$bin" 2>/dev/null | grep -q "$libpq"; then
    install_name_tool -change "$libpq" "@executable_path/../lib/libpq.5.dylib" "$bin"
  fi
done
# install_name_tool breaks the linker's ad hoc signature; Apple Silicon refuses to run
# unsigned code, so sign everything again.
find "$OUT/bin" "$OUT/lib" -type f \( -perm -u+x -o -name '*.dylib' -o -name '*.so' \) \
  -exec codesign --force --sign - {} \; 2>/dev/null

# Keep only what the server needs at runtime.
rm -rf "$OUT/include" "$OUT/share/doc" "$OUT/lib/pgxs" "$OUT/lib/"*.a
echo "PostgreSQL $PG_VERSION with pgvector $PGVECTOR_VERSION is in $OUT"
otool -L "$OUT/bin/postgres" | tail -n +2
