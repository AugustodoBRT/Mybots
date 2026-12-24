#!/bin/bash
# Uso: roteiro.sh <pasta com o que montar.sh fez> <saída>. Roda o teste da tela virtual no emulador ligado; o adb faz o papel da depuração sem fio.
set -u
in=$1 out=$2; mkdir -p "$out"; a() { timeout 60 adb "$@"; }
a install -r -g "$in/pessoa.apk"; a install -r -g "$in/alvo.apk"; a push "$in/ajudante.jar" /data/local/tmp/ajudante.jar
a shell 'settings put secure show_ime_with_hard_keyboard 1; settings put system screen_off_timeout 1800000; settings put global stay_on_while_plugged_in 0; rm -rf /data/local/tmp/saida'
# Logo depois de instalar, o sistema ainda não conhece o teclado nem o serviço: insiste até os dois estarem valendo.
for i in $(seq 15); do
  a shell 'ime enable teste.pessoa/teste.Teclado; ime set teste.pessoa/teste.Teclado; settings put secure enabled_accessibility_services teste.alvo/teste.Maos; settings put secure accessibility_enabled 1' >/dev/null 2>&1; sleep 2
  [ "$(a shell settings get secure default_input_method | tr -d '\r')" = teste.pessoa/teste.Teclado ] && a shell dumpsys accessibility | grep -iE 'Bound services' | grep -q . && a shell dumpsys activity services teste.alvo | grep -q Maos && { echo "teclado e acessibilidade prontos ($i)"; break; }
done
sleep 3; a logcat -c
timeout 300 adb shell 'CLASSPATH=/data/local/tmp/ajudante.jar app_process / teste.Tela' 2>&1 | tee "$out/resultado.txt"
a pull /data/local/tmp/saida/. "$out/" >/dev/null; a logcat -d > "$out/logcat.txt"
# A depuração sem fio neste Android: liga? o que a pessoa vê?
a shell 'svc wifi enable; cmd wifi connect-network AndroidWifi open' >/dev/null 2>&1; sleep 5; a shell settings put global adb_wifi_enabled 1; sleep 3; a exec-out screencap -p > "$out/sem-fio-pergunta.png"
a shell 'uiautomator dump /sdcard/t.xml >/dev/null 2>&1; cat /sdcard/t.xml' > "$out/sem-fio.xml"
b=$(grep -oE '<node [^>]*text="(ALLOW|Allow)"[^>]*>' "$out/sem-fio.xml" | grep -oE 'bounds="[^"]*"' | grep -oE '[0-9]+' | tr '\n' ' '); [ -n "$b" ] && { set -- $b; a shell input tap $((($1+$3)/2)) $((($2+$4)/2)); sleep 3; }
a shell 'echo "CHECK|$(getprop ro.build.version.sdk)|info|depuração sem fio|ligada=$(settings get global adb_wifi_enabled) porta=$(getprop service.adb.tls.port) wifi=$(dumpsys wifi | grep -m1 -oE "Wi-Fi is [a-z]+")"' | tee -a "$out/resultado.txt"
grep -c '|ok|' "$out/resultado.txt"; grep '|FALHOU|' "$out/resultado.txt" || true
grep -q '|fechar\|fechar a tela' "$out/resultado.txt"
