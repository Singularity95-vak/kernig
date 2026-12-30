#!/bin/sh
# Beide Teile gleichzeitig; Argument: Kamera-Video
cd "$(dirname "$0")/.." || exit 1
PART=scan SHOTS="${SHOTS:+$SHOTS/scan}" node tests/e2e.mjs "$1" > /tmp/kernig-scan.log 2>&1 & a=$!
PART=main SHOTS="${SHOTS:+$SHOTS/main}" node tests/e2e.mjs "$1"; r=$?
wait $a || r=1; cat /tmp/kernig-scan.log; exit $r
