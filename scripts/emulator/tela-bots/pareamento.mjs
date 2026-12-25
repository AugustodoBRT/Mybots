// Uso: node pareamento.mjs <pasta com os APKs> <saída>, depois de roteiro.mjs. Liga a tela dos bots como a pessoa liga, sem computador: abre a
// depuração sem fio do Android, lê o código na tela e o digita na notificação do MyBots.
import { ask, bridge, finish, picture, say, screen, sh, until, wait } from './base.mjs';

const nodes = () => [...sh('rm -f /sdcard/t.xml; uiautomator dump /sdcard/t.xml >/dev/null 2>&1; cat /sdcard/t.xml').matchAll(/<node [^>]*>/g)].map(([node]) => {
  const get = key => node.match(new RegExp(` ${key}="([^"]*)"`))?.[1] || ''; const box = get('bounds').match(/\d+/g)?.map(Number) || [0, 0, 0, 0];
  return { text: get('text'), about: get('content-desc'), id: get('resource-id'), kind: get('class'), x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, seen: box[3] > box[1] };
});
const look = (words, seconds = 12) => until(() => nodes().find(node => node.seen && (words.test(node.text) || words.test(node.about))), seconds);
const tap = async (words, seconds) => { const node = await look(words, seconds); if (!node) throw new Error(`não achei na tela: ${words}`); sh(`input tap ${node.x} ${node.y}`); await wait(1200); return node; };
const pairing = async op => { const answer = await ask({ parear: op }); if (answer.erro) throw new Error(answer.erro); return answer.valor; };

/** As configurações do Android até a janela com os seis números. */
async function code() {
  sh('am start -W -a android.settings.APPLICATION_DEVELOPMENT_SETTINGS --activity-clear-task'); await wait(1500);
  for (let i = 0; i < 8 && !await look(/^Wireless debugging$/, 1); i++) sh('input swipe 540 1700 540 700 300');
  await tap(/^Wireless debugging$/); await tap(/^Pair device with pairing code$/);
  return (await until(() => nodes().find(node => /^\d{6}$/.test(node.text)), 10))?.text;
}
/** Desce o painel e responde à notificação, por cima da janela do código. */
async function type(digits) {
  sh('cmd statusbar expand-notifications');
  // Recolhido, o aviso esconde o botão: abre pela setinha dele, como a pessoa.
  for (let i = 0; i < 3 && !await look(/^Digitar código$/i, 3); i++) { const all = nodes(); const title = all.find(node => /^Digite aqui o código/.test(node.text)); if (!title) throw new Error('o aviso do código não apareceu');
    const arrow = all.filter(node => /^Expand$/i.test(node.about)).sort((a, b) => Math.abs(a.y - title.y) - Math.abs(b.y - title.y))[0]; sh(`input tap ${arrow.x} ${arrow.y}`); await wait(800); }
  await tap(/^Digitar código$/i, 6); sh(`input text ${digits}`); await wait(800); picture(`p-digitou-${digits === '000000' ? 'errado' : 'certo'}`);
  const send = nodes().find(node => /remote_input_send/.test(node.id)); if (send) sh(`input tap ${send.x} ${send.y}`); else sh('input keyevent ENTER'); await wait(500);
}

try {
  sh('am force-stop com.mybots.app; pkill -f "^com.mybots.app:tela"; pm revoke com.mybots.app android.permission.WRITE_SECURE_SETTINGS; settings put global development_settings_enabled 0; ime reset; svc wifi enable; cmd wifi connect-network AndroidWifi open');
  await bridge();
  say(await until(async () => (await pairing('estado')).wifi, 30), 'o celular está no Wi-Fi');
  // Passo 1, como a pessoa: sete toques no número da versão.
  sh('am start -W -a android.settings.DEVICE_INFO_SETTINGS --activity-clear-task'); await wait(1500);
  // Esta página mostra o tempo ligado, que muda a cada segundo, e o uiautomator só lê tela parada: o número da versão é a última linha.
  for (let i = 0; i < 5; i++) sh('input swipe 540 1700 540 500 200'); await wait(1500); picture('p-versao'); sh(Array(8).fill('input tap 300 2170').join('; '));
  say(await until(async () => (await pairing('estado')).developer, 8), 'sete toques liberam as Opções do desenvolvedor'); sh('input keyevent HOME'); await wait(1000);
  // Passo 2: ligar a depuração sem fio e permitir sempre nesta rede.
  sh('settings put global adb_wifi_enabled 1'); await tap(/^Always allow/, 10); picture('p-pergunta'); await tap(/^Allow$/i, 5);
  say(await until(async () => (await pairing('estado')).wireless, 10), 'a depuração sem fio liga');
  say(!(await pairing('estado')).paired, 'começa sem pareamento');

  await pairing('comeca'); const first = await code(); picture('p-codigo'); say(first, 'o Android mostra os seis números');
  await type('000000');
  const wrong = await until(async () => { const state = await pairing('estado'); return state.message && !state.pairing ? state : null; }, 25); say(/código está errado/.test(wrong?.message) && !wrong.paired, 'código errado é explicado', wrong?.message);
  sh('cmd statusbar collapse');

  await pairing('comeca'); const second = await code(); await type(second);
  const right = await until(async () => { const state = await pairing('estado'); return state.running ? state : null; }, 40); const now = right || await pairing('estado');
  say(now.paired, 'o código certo pareia', now.message); say(now.running, 'a tela dos bots liga sozinha depois do código', now.message); picture('p-pronto');
  say((await screen('estado')).permissao, 'a permissão para religar foi dada');

  // O celular reiniciou: o ajudante morreu e o Android desligou a depuração sem fio.
  sh('pkill -f "^com.mybots.app:tela"; settings put global adb_wifi_enabled 0'); await until(async () => !(await screen('estado')).ligada, 10); await wait(1500);
  let failure = ''; try { await screen('liga'); } catch (error) { failure = error.message; }
  say((await screen('estado')).ligada, 'religa sozinha, sem código, depois de o Android desligar tudo', failure);
  await screen('desliga');
} catch (error) { say(false, 'o roteiro parou no meio', error.message); picture('p-erro'); }
finish('pareamento');
