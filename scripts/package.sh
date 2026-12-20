#!/bin/sh
# Builds the download packages for a release into dist/ (for maintainers, needs zip and tar).
#   Windows: mplus-mirror-<version>-windows.zip   (start.cmd, bench.cmd)
#   macOS:   mplus-mirror-<version>-macos.zip     (start.command, start.sh)
#   Linux:   mplus-mirror-<version>-linux.tar.gz  (start.sh)
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
NAME="mplus-mirror-$VERSION"
COMMON="server.mjs bench.mjs package.json LICENSE README.md CHANGELOG.md src public"
rm -rf dist && mkdir -p dist/tmp

build() { # $1 = os, $2 = extra files
  dir="dist/tmp/$1/$NAME"
  mkdir -p "$dir"
  # shellcheck disable=SC2086
  cp -R $COMMON $2 "$dir/"
  chmod +x "$dir"/*.sh "$dir"/*.command 2>/dev/null || true
}

build windows "start.cmd bench.cmd"
build macos   "start.command start.sh"
build linux   "start.sh"

(cd dist/tmp/windows && zip -qrX "../../$NAME-windows.zip" "$NAME")
(cd dist/tmp/macos   && zip -qrX "../../$NAME-macos.zip" "$NAME")
(cd dist/tmp/linux   && tar -czf "../../$NAME-linux.tar.gz" --owner=0 --group=0 "$NAME")
rm -rf dist/tmp
(cd dist && sha256sum *.zip *.tar.gz > SHA256SUMS.txt)
ls -l dist
