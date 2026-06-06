#!/bin/bash
# One-shot: push files from computer to Mobmark on device
# Usage: bash push-adb.sh [input_dir]

INPUT=${1:-./mobmark-files}
PACKAGE="com.westing271831.Mobmark"
DST="files/mobmark"
TMP="/sdcard/mobmark-push"

echo "Pushing files from ${INPUT} ..."

adb push "${INPUT}/." "${TMP}/"
adb shell "run-as ${PACKAGE} cp -r ${TMP}/. ${DST}/"
adb shell "rm -rf ${TMP}" 2>/dev/null

echo "Done → ${PACKAGE}/${DST}"
