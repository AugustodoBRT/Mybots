#!/bin/bash
# Uso: roteiro.sh <pasta com o que montar.sh fez> <saída>. Roda o teste da tela virtual no emulador ligado; o adb faz o papel da depuração sem fio.
set -u
in=$1 out=$2; mkdir -p "$out"; a() { timeout 60 adb "$@"; }
a install -r -g "$in/pessoa.apk"; a install -r -g "$in/alvo.apk"; a push "$in/ajudante.jar" /data/local/tmp/ajudante.jar
a shell 'ime enable teste.pessoa/teste.Teclado; ime set teste.pessoa/teste.Teclado; settings put secure show_ime_with_hard_keyboard 1; settings put secure enabled_accessibility_services teste.alvo/teste.Maos; settings put secure accessibility_enabled 1; settings put global stay_on_while_plugged_in 0; settings put system screen_off_timeout 1800000; rm -rf /data/local/tmp/saida'
sleep 3; a logcat -c
timeout 300 adb shell 'CLASSPATH=/data/local/tmp/ajudante.jar app_process / teste.Tela' 2>&1 | tee "$out/resultado.txt"
a pull /data/local/tmp/saida/. "$out/" >/dev/null; a logcat -d > "$out/logcat.txt"
# A depuração sem fio neste Android: liga? em que porta?
a shell 'settings put global adb_wifi_enabled 1; sleep 3; echo "CHECK|$(getprop ro.build.version.sdk)|info|depuração sem fio|ligada=$(settings get global adb_wifi_enabled) porta=$(getprop service.adb.tls.port)"' | tee -a "$out/resultado.txt"
grep -c '|ok|' "$out/resultado.txt"; grep '|FALHOU|' "$out/resultado.txt" || true
grep -q '|fechar\|fechar a tela' "$out/resultado.txt"
