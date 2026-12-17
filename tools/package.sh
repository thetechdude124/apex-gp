#!/bin/sh
# Builds the upload for a games site (CrazyGames): a zip with index.html at its root and only the
# files the game loads. The race engineer's clips travel as one bundle (assets/radio/pack.bin), so
# the 453 separate recordings are left out.
#   tools/package.sh [out.zip]     (default: dist/kerbstone-gp.zip)
set -eu
cd "$(dirname "$0")/.."
OUT=${1:-dist/kerbstone-gp.zip}
mkdir -p "$(dirname "$OUT")"
rm -f "$OUT"
zip -qr "$OUT" index.html version.json src vendor assets sound showroom \
  -x '*.DS_Store' -x '*.map' -x '*.md' -x 'assets/radio/*.mp3' -x 'sound/tools/*' -x 'sound/recordings/*.ogg' -x 'showroom/tools/*' -x 'vendor/three/examples/jsm/*/*.md'
echo "$OUT: $(du -h "$OUT" | cut -f1), $(unzip -l "$OUT" | tail -1 | awk '{print $2}') files"
