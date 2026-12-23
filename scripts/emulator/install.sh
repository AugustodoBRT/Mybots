#!/bin/bash
# Builds the x86_64 APK for the emulator only (debuggable, so adb run-as reads the app's Linux) and installs it over the current one.
# --build or --install does only that half; MYBOTS_ONLINE=1 lets Gradle download what is missing (a clean machine).
set -e
source "$(dirname "$0")/env.sh"
offline=--offline; [ -n "${MYBOTS_ONLINE:-}" ] && offline=
if [ "${1:-}" != --install ]; then
node "$ROOT/scripts/package-connectors.mjs" >/dev/null; node "$ROOT/scripts/package-supervisor.mjs"
"$ROOT/scripts/runtime/stage.sh" x86_64
(cd "$ROOT/mobile/android" && ./gradlew :app:assembleRelease -PreactNativeArchitectures=x86_64 -PmybotsEmulator=true $offline --console=plain > "$STATE/build-x86.log" 2>&1) || { tail -30 "$STATE/build-x86.log"; exit 1; }
fi
[ "${1:-}" = --build ] && exit 0
"$ADB" install -r -d "$ROOT/mobile/android/app/build/outputs/apk/release/app-release.apk"
"$ADB" shell cmd notification allow_listener com.mybots.app/expo.modules.termuxbridge.MyBotsNotificationListener || true
"$ADB" shell am start -n com.mybots.app/.MainActivity >/dev/null
echo "Instalado. Rode wait-supervisor.sh."
