#!/usr/bin/env bash
# Builds the Android tablet app on dragon (docs/android.md).
#
#   bash scripts/android-build.sh            # debug APK, installable with adb or by sideloading
#   bash scripts/android-build.sh release    # signed release AAB + APK for Google Play (needs the upload key, below)
#   bash scripts/android-build.sh unsigned   # unsigned release APK for F-Droid (no keys)
#
# Output goes to build/android/. Capacitor 8 needs JDK 21; the runner ships JDK 17, so a pinned,
# checksum-checked Temurin 21 is fetched once into $GRADLE_USER_HOME/jdks/ unless JAVA_HOME is
# already 21 or newer.
#
# Release signing reads the upload key from the environment, never from the repo:
#   KLA_UPLOAD_KEYSTORE (path to the .jks), KLA_UPLOAD_KEYSTORE_PASSWORD,
#   KLA_UPLOAD_KEY_ALIAS, KLA_UPLOAD_KEY_PASSWORD
set -euo pipefail

mode="${1:-debug}"
case "$mode" in debug | release | unsigned) ;; *) echo "usage: $0 [debug|release|unsigned]" >&2; exit 2 ;; esac
# Never use a caller's signing credentials for the F-Droid build.
if [[ "$mode" == unsigned ]]; then
  unset KLA_UPLOAD_KEYSTORE KLA_UPLOAD_KEYSTORE_PASSWORD KLA_UPLOAD_KEY_ALIAS KLA_UPLOAD_KEY_PASSWORD
fi
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

JDK_RELEASE='jdk-21.0.13.1+2'
case "$(uname -m)" in
  x86_64) JDK_ARCH=x64; JDK_SHA=bb8a93f9ae6e7a693b2b721e85dbeff26ae1a77447985a8d7afcdd9c7cf6222e ;;
  aarch64 | arm64) JDK_ARCH=aarch64; JDK_SHA=8c72816a6b308842d5ed1f13e5826b69c567da4784f7238d7e800efa71fe54b1 ;;
  *) echo "unsupported machine $(uname -m)" >&2; exit 1 ;;
esac

java_major() { "$1/bin/java" -XshowSettings:properties -version 2>&1 | sed -n 's/^ *java.specification.version = //p'; }

if [[ -n "${JAVA_HOME:-}" && -x "$JAVA_HOME/bin/java" && "$(java_major "$JAVA_HOME")" -ge 21 ]]; then
  :
else
  jdks="${GRADLE_USER_HOME:-$HOME/.gradle}/jdks"
  jdk="$jdks/temurin-${JDK_RELEASE#jdk-}-$JDK_ARCH"
  if [[ ! -x "$jdk/bin/java" ]]; then
    echo "Fetching Temurin $JDK_RELEASE ($JDK_ARCH) into $jdk"
    mkdir -p "$jdks"
    tmp="$(mktemp -d "$jdks/.dl.XXXXXX")"
    trap 'rm -rf "$tmp"' EXIT
    ver="${JDK_RELEASE#jdk-}"
    url="https://github.com/adoptium/temurin21-binaries/releases/download/${JDK_RELEASE/+/%2B}/OpenJDK21U-jdk_${JDK_ARCH}_linux_hotspot_${ver/+/_}.tar.gz"
    curl -fsSL "$url" -o "$tmp/jdk.tar.gz"
    echo "$JDK_SHA  $tmp/jdk.tar.gz" | sha256sum -c --quiet
    tar -xzf "$tmp/jdk.tar.gz" -C "$tmp"
    rm -rf "$jdk"
    mv "$tmp/$JDK_RELEASE" "$jdk"
  fi
  export JAVA_HOME="$jdk"
fi
echo "JAVA_HOME=$JAVA_HOME ($(java_major "$JAVA_HOME"))"

if [[ "$mode" == release ]]; then
  for v in KLA_UPLOAD_KEYSTORE KLA_UPLOAD_KEYSTORE_PASSWORD KLA_UPLOAD_KEY_ALIAS KLA_UPLOAD_KEY_PASSWORD; do
    [[ -n "${!v:-}" ]] || { echo "release needs $v (docs/android.md, Release signing)" >&2; exit 1; }
  done
fi

npm run build
npx cap sync android
# The app plays single clips; the web install's voice packs are a second copy nothing in it reads.
node scripts/store-web.mjs android/app/src/main/assets/public

out="$root/build/android"
mkdir -p "$out"
cd android
if [[ "$mode" == debug ]]; then
  ./gradlew --no-daemon assembleDebug
  cp app/build/outputs/apk/debug/app-debug.apk "$out/kids-learning-app-debug.apk"
elif [[ "$mode" == unsigned ]]; then
  ./gradlew --no-daemon assembleRelease
  cp app/build/outputs/apk/release/app-release-unsigned.apk "$out/kids-learning-app-release-unsigned.apk"
else
  ./gradlew --no-daemon bundleRelease assembleRelease
  cp app/build/outputs/bundle/release/app-release.aab "$out/kids-learning-app-release.aab"
  cp app/build/outputs/apk/release/app-release.apk "$out/kids-learning-app-release.apk"
fi
ls -l "$out"
