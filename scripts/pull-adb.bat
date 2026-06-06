@echo off
REM Pull Mobmark files from device
REM Usage: pull-adb.bat [output_dir]
setlocal
set OUTPUT=%~1
if "%OUTPUT%"=="" set OUTPUT=mobmark-files
set PKG=com.westing271831.Mobmark
set SRC=files/mobmark
set TMP=%TEMP%\mobmark-pull.tar

echo Pulling from %PKG%/%SRC% ...
adb exec-out "run-as %PKG% tar -cf - %SRC%" > "%TMP%" 2>nul
if exist "%TMP%" (
  mkdir "%OUTPUT%" 2>nul
  tar -xf "%TMP%" --strip-components=2 -C "%OUTPUT%" 2>nul
  del "%TMP%" 2>nul
  echo Done -^> %OUTPUT%
  dir "%OUTPUT%"
) else (
  echo No files pulled.
)
