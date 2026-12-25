// Uso: node roteiro.mjs <pasta com os APKs> <saída>. A tela só dos bots com o código de verdade do app: o bot trabalha na tela dele e a
// pessoa continua usando a dela. O adb faz o papel da depuração sem fio (o pareamento tem o teste dele).
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adb, ask, bridge, finish, install, out, picture, say, screen, sh, until, wait } from './base.mjs';

let task = 'tarefa-1';
const phone = (op, args = {}) => ask({ celular: { op, args: { taskId: task, botId: 'b', botName: 'Pipo', phoneControl: true, ...args } } });
const read = app => { const said = sh(`am broadcast -n teste.${app}/teste.Estado --es op ler`); const at = said.indexOf('data="'); return at < 0 ? {} : JSON.parse(said.slice(at + 6, said.lastIndexOf('"'))); };
const clear = app => sh(`am broadcast -n teste.${app}/teste.Estado --es op zerar`);
const find = (view, word) => (view.valor?.elements || []).find(item => [item.text, item.description].some(text => text?.toLowerCase().includes(word)));
const save = (name, answer) => { const image = answer?.valor?.image || answer?.valor?.thumb?.image; if (image) writeFileSync(join(out, `${name}.jpg`), Buffer.from(image, 'base64')); return Boolean(image); };

/** O que o cliente da depuração sem fio faz no celular: roda o comando como shell e entrega o segredo pela entrada. */
async function helper() {
  const { comando, segredo } = await screen('comando');
  const shell = spawn('adb', ['shell', comando], { stdio: ['pipe', 'inherit', 'inherit'] }); shell.stdin.write(segredo + '\n');
  await until(async () => (await screen('estado')).ligada, 25); shell.stdin.end('\n'); await screen('liga');
}

install();
sh('settings put secure show_ime_with_hard_keyboard 1; settings put system screen_off_timeout 1800000; settings put global stay_on_while_plugged_in 0');
await until(() => { sh('ime enable teste.pessoa/teste.Teclado; ime set teste.pessoa/teste.Teclado'); return sh('settings get secure default_input_method') === 'teste.pessoa/teste.Teclado'; }, 40);
adb('logcat', '-c');
try {
  await bridge();
  await helper();
  const on = await screen('estado');
  say(on.ligada, 'o ajudante liga e se identifica'); say(on.permissao, 'o app recebe a permissão para religar sozinho');
  await wait(1500); say(sh('pgrep -f "^com.mybots.app:tela"') !== '', 'o ajudante continua depois que a depuração fecha');
  say(!sh('ps -A -o ARGS').includes((await screen('comando')).segredo), 'o segredo não aparece na lista de processos');
  say(await until(() => sh('dumpsys accessibility').match(/Bound services:\{[^\n]*MyBots/i), 20), 'o controle por acessibilidade liga junto');

  // A pessoa, no app dela, com o teclado aberto.
  sh('am start -W -n teste.pessoa/teste.Campo'); await until(() => read('pessoa').teclado, 20); await wait(1500);
  const key = () => { const { teclaX, teclaY } = read('pessoa'); sh(`input -d 0 tap ${teclaX} ${teclaY}`); };
  clear('pessoa'); key(); await wait(500); say(read('pessoa').texto === 'a', 'a pessoa digita no app dela', read('pessoa').texto);
  picture('1-pessoa-antes');

  const empty = await phone('phoneScreen'); say(empty.valor?.ownScreen && empty.valor?.empty, 'a tela do bot começa vazia', empty.erro);
  const opened = await phone('phoneOpenApp', { app: 'Teste alvo' }); say(opened.valor?.package === 'teste.alvo' && opened.valor?.ownScreen, 'o bot abre um app na tela dele', opened.erro || opened.valor?.package);
  say(save('2-bot-abriu', opened), 'a foto da tela do bot vem junto');
  let view = await phone('phoneScreen', { image: true }); save('3-bot-numerada', view);
  say(find(view, 'campo') && find(view, 'enviar'), 'o bot vê os elementos', view.erro || `${view.valor?.elements?.length} elementos`);
  const number = (await screen('estado')).display; say(read('alvo').display === number && number > 0, 'o app está na tela do bot', `tela ${number}`);
  await phone('phoneType', { id: find(view, 'campo').id, text: 'olá do bot' }); key();
  say(read('alvo').texto === 'olá do bot', 'o bot escreve com acento', read('alvo').texto);
  view = await phone('phoneScreen'); const tapped = await phone('phoneTap', { id: find(view, 'enviar').id }); say(read('alvo').cliques === 1, 'o bot toca num botão pelo número', tapped.erro);
  const { enviarX, enviarY } = read('alvo'); const at = await phone('phoneTap', { x: enviarX, y: enviarY }); say(read('alvo').cliques === 2, 'o bot toca numa posição', at.erro || `${read('alvo').cliques} toques`);
  key(); await wait(500);
  const person = read('pessoa'); say(person.texto === 'aaa' && person.foco, 'a pessoa digitou o tempo todo sem perder o campo', person.texto);
  say(person.teclado && !/PAUSA|PAROU|SEM_FOCO|SEM_TOPO|TECLADO SOME/.test(person.eventos), 'nada mudou na tela da pessoa', person.eventos);
  picture('4-pessoa-durante');
  const frame = await phone('phoneFrame'); say(save('5-ao-vivo', frame) && frame.valor.own && frame.valor.app === 'Teste alvo', 'a tela do bot ao vivo', frame.valor?.app);

  const settings = await phone('phoneOpenApp', { app: 'Configurações' }); say(/settings/.test(settings.valor?.package), 'o bot abre um app de verdade (Ajustes)', settings.erro || settings.valor?.package);
  view = await phone('phoneScreen'); const texts = seen => (seen.valor?.elements || []).map(item => item.text).filter(Boolean).join(' | '); const before = texts(view); const rolled = await phone('phoneScroll', { direction: 'down' }); save('6-ajustes-rolou', rolled);
  view = await phone('phoneScreen'); say(!rolled.erro && texts(view) !== before, 'o bot rola a lista e lê o que apareceu', rolled.erro || (texts(view) === before ? `igual: ${before.slice(0, 200)}` : ''));
  const back = await phone('phoneBack'); say(!back.erro && read('pessoa').foco, 'voltar mexe só na tela do bot', back.erro || back.valor?.package);
  // Xiaomi: o Android recusa teclas injetadas; o voltar usa o botão do próprio app.
  await phone('phoneOpenApp', { app: 'Configurações' }); view = await phone('phoneScreen'); const main = texts(view);
  const entry = (view.valor?.elements || []).find(item => /^(rede e internet|network|dispositivos conectados|connected devices)/i.test(item.text || '')); await phone('phoneTap', { id: entry?.id }); await wait(1200);
  const inside = texts(await phone('phoneScreen')); await screen('semTeclas'); const up = await phone('phoneBack'); await wait(1200); const again = texts(await phone('phoneScreen'));
  say(!up.erro && inside !== main && again !== inside && again.includes(entry?.text), 'sem teclas, voltar usa o botão do app', up.erro || (inside === main ? 'não entrou na página' : ''));
  await phone('phoneOpenApp', { app: 'Teste alvo' }); say(/não deixa usar o botão voltar/.test((await phone('phoneBack')).erro), 'sem teclas e sem botão no app, explica o que fazer');
  say(/tela inicial/.test((await phone('phoneBack', { home: true })).erro), 'a tela inicial é recusada com explicação');
  say(/usando esse app agora/.test((await phone('phoneOpenApp', { app: 'Teste pessoa' })).erro) && read('pessoa').display === 0, 'o app que a pessoa está usando não é tirado dela');
  say(/ficam sempre com a pessoa/.test((await phone('phoneOpenApp', { app: 'com.mybots.app' })).erro), 'o próprio MyBots continua proibido');

  await phone('phoneOpenApp', { app: 'Teste alvo' });
  await phone('phoneControl', { person: true }); await wait(1500); picture('7-assumiu'); say(read('alvo').display === 0, 'Assumir traz o app para a tela da pessoa', `tela ${read('alvo').display}`);
  say(/assumiu/.test((await phone('phoneScreen')).erro), 'o bot espera enquanto a pessoa está no controle');
  await phone('phoneControl', { person: false }); await wait(1500); say(read('alvo').display === number, 'Devolver leva o app de volta', `tela ${read('alvo').display}`);
  view = await phone('phoneScreen'); say(find(view, 'enviado'), 'o bot continua de onde parou', view.erro || view.valor?.message);

  // Um app já aberto em segundo plano vai para a tela do bot sem abrir outra cópia por cima da pessoa.
  sh('input -d 0 keyevent HOME'); await wait(1000); const moved = await phone('phoneOpenApp', { app: 'Teste pessoa' }); await wait(500);
  say(read('pessoa').display === number, 'app deixado em segundo plano abre na tela do bot', moved.erro || `tela ${read('pessoa').display}`);

  // Outro app batendo na porta sem saber o segredo.
  const { porta } = await screen('estado');
  const knock = sh(`(echo '{"proof":"00","challenge":"x","version":"1"}'; sleep 1) | nc -w 3 127.0.0.1 ${porta}`); say(knock.includes('challenge') && !knock.includes('proof') && (await screen('estado')).ligada, 'quem não sabe o segredo não entra');

  await phone('phoneStop'); say(/Parado/.test((await phone('phoneScreen')).erro), 'Parar vale na hora');
  task = 'tarefa-2'; view = await phone('phoneScreen'); say(view.valor?.ownScreen, 'o próximo pedido volta à tela do bot', view.erro); await phone('phoneEnd');

  // O Android fecha o MyBots: o ajudante espera e reencontra o app.
  sh('am force-stop com.mybots.app'); await wait(1000); await bridge(); await screen('volta');
  say(await until(async () => (await screen('estado')).ligada, 35), 'o ajudante reencontra o MyBots que foi fechado');

  await screen('desliga'); say(await until(() => sh('pgrep -f "^com.mybots.app:tela"') === '', 10), 'desligar encerra o ajudante');
  sh('settings put secure enabled_accessibility_services com.mybots.app/expo.modules.termuxbridge.MyBotsAccess; settings put secure accessibility_enabled 1'); await wait(3000);
  task = 'tarefa-3'; view = await until(async () => { const seen = await phone('phoneScreen'); return seen.valor ? seen : null; }, 15); say(view?.valor && !view.valor.ownScreen, 'sem o ajudante, tudo segue como antes, na tela da pessoa'); await phone('phoneEnd');
} catch (error) { say(false, 'o roteiro parou no meio', error.message); picture('erro'); }
finish('tela');
