#!/bin/bash
# One-shot: pull all Mobmark files from device
# Usage: bash pull-adb.sh [output_dir]

OUTPUT=${1:-./mobmark-files}
PACKAGE="com.westing271831.Mobmark"
SRC="files/mobmark"
TMP="/sdcard/mobmark-pull"

echo "Pulling from ${PACKAGE}/${SRC} ..."

adb shell "run-as ${PACKAGE} cp -r ${SRC}/. ${TMP}/" 2>/dev/null
mkdir -p "$OUTPUT"
adb pull "${TMP}/" "$OUTPUT/"
adb shell "rm -rf ${TMP}" 2>/dev/null

echo "Done → ${OUTPUT}"
ls -la "$OUTPUT"
