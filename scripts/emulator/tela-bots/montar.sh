#!/bin/bash
# Uso: montar.sh <android.jar> <pasta build-tools> <chave de teste do MyBots> <saída>. Monta os apps de teste, sem Gradle.
set -euo pipefail
jar=$1 bt=$2 key=$(realpath "$3") out=$4; mkdir -p "$out"; out=$(realpath "$out"); cd "$(dirname "$0")"
for group in app ponte; do
  mkdir -p "$out/$group"; javac -encoding UTF-8 -nowarn --release 17 -cp "$jar" -d "$out/$group" $group/teste/*.java
  "$bt/d8" --lib "$jar" --min-api 34 --output "$out/$group" $(find "$out/$group" -name '*.class')
done
"$bt/aapt2" compile --dir res -o "$out/res.zip"
for app in pessoa alvo ponte; do
  "$bt/aapt2" link -I "$jar" --manifest $app.xml -o "$out/$app.zip" "$out/res.zip"; dex=app; [ $app = ponte ] && dex=ponte
  (cd "$out/$dex" && jar uf ../$app.zip classes.dex); "$bt/zipalign" -f 4 "$out/$app.zip" "$out/$app.apk"
  "$bt/apksigner" sign --ks "$key" --ks-pass pass:android --ks-key-alias androiddebugkey --key-pass pass:android "$out/$app.apk"
done
ls -la "$out"/*.apk
