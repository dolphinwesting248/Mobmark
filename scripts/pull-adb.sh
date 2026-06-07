#!/bin/bash
# Pull Mobmark files from device via tar stream
OUTPUT=${1:-./mobmark-files}
PACKAGE="com.westing271831.Mobmark"
mkdir -p "$OUTPUT"
adb exec-out "run-as $PACKAGE tar -cf - files/mobmark" | tar -xf - --strip-components=2 -C "$OUTPUT" 2>/dev/null
echo "Done → $OUTPUT"
ls -la "$OUTPUT"
