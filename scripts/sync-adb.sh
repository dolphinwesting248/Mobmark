#!/bin/bash
# ADB auto-sync — pull Mobmark files from device every N seconds
# Usage: bash sync-adb.sh [interval_seconds] [output_dir]

INTERVAL=${1:-5}
OUTPUT=${2:-./mobmark-files}
PACKAGE="com.westing271831.Mobmark"
SRC="files/mobmark"
TMP="/sdcard/mobmark-sync"

echo "Mobmark ADB sync — every ${INTERVAL}s"
echo "  Package:  ${PACKAGE}"
echo "  Output:   ${OUTPUT}"
echo "  Ctrl+C to stop"
echo ""

mkdir -p "$OUTPUT"

while true; do
  # Step 1: Copy from app sandbox to public storage
  adb shell "run-as ${PACKAGE} cp -r ${SRC}/. ${TMP}/" 2>/dev/null

  # Step 2: Pull from device to computer
  if adb pull "${TMP}/" "$OUTPUT/" 2>/dev/null | grep -qv "0 files pulled"; then
    echo "[$(date +%H:%M:%S)] Synced"
  fi

  # Step 3: Clean up temp files on device
  adb shell "rm -rf ${TMP}" 2>/dev/null

  sleep "$INTERVAL"
done
