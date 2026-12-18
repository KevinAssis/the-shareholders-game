#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
if [[ $# -eq 2 && $1 == --web-waifly ]]; then
  frontend=$(mktemp -d)
  trap 'rm -rf "$frontend"' EXIT
  destino=$(cd "$2" && pwd)
  (cd ../web && VITE_APK_BANCO= ../node_modules/.bin/vite build --configLoader runner \
    --base ./ --outDir "$frontend")
  bash package-web.sh "$frontend" "$destino"
  exit
fi
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}
tools="$sdk/build-tools/${BANCO_ANDROID_BUILD_TOOLS:-36.0.0}"
platform="$sdk/platforms/android-36/android.jar"
out="$PWD/dist"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$out" "$work"/{classes,assets,dex}
cp web/*.html web/*.css "$work/assets/"
../node_modules/.bin/esbuild web/{ui,monitor}.ts --bundle --target=chrome80 --outdir="$work/assets"
(cd ../web && VITE_APK_BANCO= ../node_modules/.bin/vite build --configLoader runner \
  --base ./ --outDir "$work/assets/game")
bash package-web.sh "$work/assets/game"
"$tools/aapt2" compile --dir res -o "$work/res.zip"
manifest=AndroidManifest.xml
if [[ ${BANCO_ANDROID_DEBUG_WEBVIEW:-0} == 1 ]]; then
  manifest="$work/AndroidManifest.xml"
  sed 's/<application /<application android:debuggable="true" /' AndroidManifest.xml > "$manifest"
fi
"$tools/aapt2" link -I "$platform" --manifest "$manifest" -A "$work/assets" \
  -o "$work/base.apk" "$work/res.zip"
javac --release 11 -classpath "$platform" -d "$work/classes" $(find src -name '*.java')
jar --create --file "$work/classes.jar" -C "$work/classes" .
"$tools/d8" --min-api 26 --lib "$platform" --output "$work/dex" "$work/classes.jar"
jar --update --file "$work/base.apk" -C "$work/dex" classes.dex
"$tools/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
export BANCO_ANDROID_SIGN_PASSWORD=${BANCO_ANDROID_SIGN_PASSWORD:-android}
keystore=${BANCO_ANDROID_KEYSTORE:-"$out/debug.keystore"}
if [[ ! -f "$keystore" ]]; then
  keytool -genkeypair -keystore "$keystore" -storepass android -keypass android \
    -alias androiddebugkey -dname 'CN=The Shareholder’s Game Debug' -keyalg RSA -keysize 2048 -validity 10000
fi
"$tools/apksigner" sign --ks "$keystore" --ks-key-alias "${BANCO_ANDROID_KEY_ALIAS:-androiddebugkey}" \
  --ks-pass "env:BANCO_ANDROID_SIGN_PASSWORD" --out "$out/the-shareholders-game.apk" "$work/aligned.apk"
"$tools/apksigner" verify "$out/the-shareholders-game.apk"
chmod 644 "$out/the-shareholders-game.apk"
printf '%s\n' "$out/the-shareholders-game.apk"
