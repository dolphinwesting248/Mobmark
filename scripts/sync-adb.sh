#!/bin/bash
# ADB auto-sync — pull Mobmark files from device via tar stream
# Usage: bash sync-adb.sh [interval_seconds] [output_dir]

INTERVAL=${1:-5}
OUTPUT=${2:-./mobmark-files}
PACKAGE="com.westing271831.Mobmark"
SRC="files/mobmark"

echo "Mobmark ADB sync — every ${INTERVAL}s"
echo "  Package:  ${PACKAGE}"
echo "  Output:   ${OUTPUT}"
echo "  Ctrl+C to stop"
echo ""

mkdir -p "$OUTPUT"

while true; do
  adb exec-out "run-as ${PACKAGE} tar -cf - ${SRC}" 2>/dev/null | tar -xf - --strip-components=2 -C "$OUTPUT" 2>/dev/null
  echo "[$(date +%H:%M:%S)] Synced"
  sleep "$INTERVAL"
done
