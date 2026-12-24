#!/bin/bash
# Uso: montar.sh <android.jar> <pasta build-tools> <saída>. Monta os dois apps de teste e o ajudante, sem Gradle.
set -euo pipefail
jar=$1 bt=$2 out=$3; cd "$(dirname "$0")"; mkdir -p "$out/classes" "$out/ajudante"
[ -f "$out/chave" ] || keytool -genkeypair -keystore "$out/chave" -storepass android -keypass android -alias teste -keyalg RSA -validity 2 -dname CN=teste 2>/dev/null
javac -encoding UTF-8 -nowarn --release 11 -cp "$jar" -d "$out/classes" app/teste/*.java; javac -encoding UTF-8 -nowarn --release 11 -cp "$jar" -d "$out/ajudante" ajudante/teste/*.java
"$bt/d8" --lib "$jar" --min-api 30 --output "$out" $(find "$out/classes" -name '*.class'); "$bt/d8" --lib "$jar" --min-api 30 --output "$out/ajudante.jar" $(find "$out/ajudante" -name '*.class')
"$bt/aapt2" compile --dir res -o "$out/res.zip"
for app in pessoa alvo; do
  "$bt/aapt2" link -I "$jar" --manifest $app.xml -o "$out/$app.zip" "$out/res.zip"; (cd "$out" && jar uf $app.zip classes.dex)
  "$bt/zipalign" -f 4 "$out/$app.zip" "$out/$app.apk"; "$bt/apksigner" sign --ks "$out/chave" --ks-pass pass:android "$out/$app.apk"
done
ls -la "$out"/*.apk "$out"/ajudante.jar
