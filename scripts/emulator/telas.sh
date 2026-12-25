#!/bin/bash
# Usage: telas.sh <folder> — walks the main screens of the app on the running emulator, saves a screenshot of each and fails when the
# top bar or the tab bar is out of place. The preview in the browser does not run the phone's own React Native: 0.94.52 looked right there
# and had the top bar in the middle of the screen on Android. Run install.sh first (a fresh emulator starts at the welcome).
set -u
source "$(dirname "$0")/env.sh"
out=${1:?pasta}; mkdir -p "$out"; here=$(dirname "$0"); failed=0
shot() { sleep "${2:-2}"; "$ADB" exec-out screencap -p > "$out/$1.png"; echo "tela: $1"; }
height=$("$ADB" shell wm size | sed -n 's/.*x\([0-9]*\).*/\1/p' | tail -1)
# Reduced motion while looking for elements: uiautomator only answers when the screen is still.
motion() { "$ADB" shell settings put global transition_animation_scale "$1"; "$ADB" shell settings put global animator_duration_scale "$1"; }
# "x1 y1 x2 y2" of the first element whose text or description matches.
bounds() {
  for i in $(seq 1 "${2:-8}"); do
    "$ADB" shell uiautomator dump /sdcard/tela.xml >/dev/null 2>&1; "$ADB" shell cat /sdcard/tela.xml > "$STATE/tela.xml" 2>/dev/null
    found=$(node -e 'const xml=require("fs").readFileSync(process.argv[1],"utf8"),want=new RegExp(process.argv[2]);for(const [node] of xml.matchAll(/<node [^>]*>/g)){const get=k=>(node.match(new RegExp(` ${k}="([^"]*)"`))||[])[1]||"";if(want.test(get("text"))||want.test(get("content-desc"))){const b=get("bounds").match(/\d+/g);if(b&&+b[3]>+b[1]){console.log(b.join(" "));break}}}' "$STATE/tela.xml" "$1")
    [ -n "$found" ] && { echo "$found"; return 0; }; sleep 2
  done
  return 1
}
tap() { local b; b=$(bounds "$1" "${2:-8}") || { echo "não achei: $1" >&2; return 1; }; set -- $b; "$ADB" shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); }
# place <name> <pattern> <top|bottom>: the element must be in the first or last fifth of the screen.
place() {
  local b; b=$(bounds "$2") || { echo "FALHA: $1 não apareceu"; failed=1; return; }
  local name=$1 where=$3; set -- $b; local middle=$((($2 + $4) * 50 / height))
  if { [ "$where" = top ] && [ $middle -gt 20 ]; } || { [ "$where" = bottom ] && [ $middle -lt 80 ]; }; then echo "FALHA: $name está a $middle% da altura"; failed=1; else echo "ok: $name a $middle%"; fi
}
# The system's own question would cover every screen.
"$ADB" shell pm grant $APP android.permission.POST_NOTIFICATIONS
motion 0; "$ADB" shell am force-stop $APP; "$ADB" shell am start -n $APP/.MainActivity >/dev/null
shot 01-abertura 12
tap '^Usar neste celular$' 20 && { "$here/wait-supervisor.sh" || failed=1; }
shot 02-primeiro-uso 6
# The Chefe, whose conversation is the first screen, with some messages.
node "$here/rpc.mjs" bot.create '{"name":"Histórico longo","isChief":true}' > "$STATE/chefe.json" || { cat "$STATE/chefe.json"; failed=1; }
node "$here/seed-long.mjs" 24 6 || failed=1
"$ADB" shell am force-stop $APP; "$ADB" shell am start -n $APP/.MainActivity >/dev/null; "$here/wait-supervisor.sh"; bounds '^(Conversa|Pular|Fechar.*)$' 30 >/dev/null
# The first-use guide opens once over the conversation.
for i in 1 2 3; do bounds '^Abrir o menu$' 2 >/dev/null && break; tap '^(Pular|Voltar|Fechar.*|Agora não|Depois)$' 1 || "$ADB" shell input keyevent BACK; sleep 2; done
shot 03-conversa
place 'botão do menu' '^Abrir o menu$' top
place 'aba Conversa' '^Conversa$' bottom
tap '^Mais opções' && { shot 04-mais-opcoes; "$ADB" shell input keyevent BACK; sleep 1; }
tap '^Abrir o menu$' && { shot 05-menu; "$ADB" shell input keyevent BACK; sleep 1; }
# The bot's panel (0.94.56): one sheet with Atividade, Aprovações and Perfil; back closes one layer at a time, and the keyboard leaves the field in sight.
if tap '^Abrir perfil de ' && bounds '^Aprovações$' >/dev/null && shot 05-perfil && tap '^Nome e função' && tap '^Ex\.: Coordena os bots'; then
  shot 05-perfil-teclado 3; "$ADB" shell dumpsys input_method | grep -q 'mInputShown=true' || { echo 'FALHA: o teclado não abriu no perfil'; failed=1; }
  # The keyboard takes about the last 40% of the screen.
  field=$(bounds '^Ex\.: Coordena os bots') && { set -- $field; low=$(($4 * 100 / height)); echo "campo do perfil vai até $low%"; [ $low -le 62 ] || { echo 'FALHA: o teclado cobre o campo do perfil'; failed=1; }; }
  "$ADB" shell input keyevent BACK; sleep 1; "$ADB" shell input keyevent BACK
  bounds '^Aprovações$' >/dev/null || { echo 'FALHA: voltar da página não abriu o perfil'; failed=1; }
  "$ADB" shell input keyevent BACK; sleep 1; bounds '^Conversa$' >/dev/null || failed=1
else echo 'FALHA: o painel do bot não abriu'; failed=1; fi
for page in Hoje Computador 'Meu bot'; do
  tap "^$page\$" || { failed=1; continue; }
  shot "06-${page// /-}" 3; place "botão do menu em $page" '^Abrir o menu$' top
done
# The bots' own screen: Meu bot → Ajustes → Permissões, down to its row, then the first step.
if tap '^Meu bot$' && sleep 2 && for i in 1 2 3 4; do bounds '^Ajustes($|\.)' 1 >/dev/null && break; "$ADB" shell input swipe 540 1700 540 900 300; sleep 1; done && tap '^Ajustes($|\.)' && tap '^Permissões($|\.)'; then
  for i in 1 2 3 4 5; do bounds '^Tela só dos bots($|\.)' 1 >/dev/null && break; "$ADB" shell input swipe 540 1700 540 800 300; sleep 1; done
  shot 07-permissoes 1; tap '^Tela só dos bots($|\.)' 3 && shot 07-tela-dos-bots || failed=1
  "$ADB" shell am force-stop $APP; "$ADB" shell am start -n $APP/.MainActivity >/dev/null; "$here/wait-supervisor.sh"; bounds '^Conversa$' 30 >/dev/null
else failed=1; fi
tap '^Conversa$' && tap '^(Peça qualquer coisa|Mensagem)' && { shot 07-teclado 3
  # The field follows a long message instead of hiding what was written (0.94.55).
  tall() { local b; b=$(bounds "$1") || { echo 0; return; }; set -- $b; echo $(($4 - $2)); }
  short=$(tall '^(Peça qualquer coisa|Mensagem)'); "$ADB" shell input text 'esta%smensagem%se%scomprida%spara%socupar%svarias%slinhas%sdo%scampo%se%scontinuar%stoda%sa%svista%sde%squem%sescreve%sfim'
  shot 07-mensagem-longa 3; long=$(tall 'mensagem e comprida.*fim$'); echo "campo: $short -> $long"; [ "$long" -gt $((short * 2)) ] || { echo "FALHA: o campo não cresceu com a mensagem"; failed=1; }
  "$ADB" shell input keyevent BACK; }
motion 1; "$ADB" shell am force-stop $APP; "$ADB" shell am start -n $APP/.MainActivity >/dev/null; shot 08-com-animacao 12
"$ADB" logcat -d -b crash > "$out/crash.txt" 2>/dev/null; "$ADB" logcat -d ReactNativeJS:V '*:S' | tail -200 > "$out/js.txt"
exit $failed
