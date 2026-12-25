import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { WebSocket } from '../supervisor/node_modules/ws/wrapper.mjs';
import { createNode } from '../pc/server.mjs';
import { createSupervisor } from '../supervisor/index.mjs';
import { pairWithComputer, remoteSocketClass } from '../mobile/pc-client.js';
import { SupervisorClient } from '../mobile/supervisor-client.js';

const selection = { model: 'test', reasoningEffort: 'low' };
const model = { ...selection, provider: 'codex', displayName: 'Teste', efforts: ['low'], defaultEffort: 'low' };
const pause = ms => new Promise(done => setTimeout(done, ms));
async function until(check, what, ms = 20000) { const end = Date.now() + ms; while (Date.now() < end) { const value = await check(); if (value) return value; await pause(25); } assert.fail('Não aconteceu: ' + what); }

/** One tool call of the bot, as its IA makes it on the computer. */
async function useTool(tools, name, args) {
  const post = async (body, session) => { const answer = await fetch(tools.endpoint + '/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + tools.token, 'Content-Type': 'application/json', ...(session ? { 'Mcp-Session-Id': session } : {}) }, body: JSON.stringify(body) }); return { session: answer.headers.get('mcp-session-id'), body: await answer.text() }; };
  const { session } = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'teste', version: '1' } } });
  return (await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } }, session)).body;
}

test('bot do MyBots do PC usa o celular pareado, com a permissão, o Parar e o Assumir do celular', { timeout: 90000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-celular-pc-'));
  let script = async () => {}, phone = null, client = null, polling = true; const ops = [], answers = [];
  const node = await createNode({ directory: join(directory, 'pc'), projects: join(directory, 'projetos'), port: 0, uiPort: 0, host: '127.0.0.1', advertise: () => ['127.0.0.1'], discoveryPort: 0, relay: null,
    execute: async (bot, prompt, { tools }) => { await script((name, args = {}) => useTool(tools, name, args).then(text => { answers.push(text); return text; })); return { text: 'Pronto', ...selection }; },
    status: async () => ({ connections: { codex: { available: true, loggedIn: true, message: '' } }, models: [model] }),
    desktop: { indicate: async () => async () => {}, command: async () => ({}) }, browser: { command: async () => ({}), configure() {}, stop() {}, close: async () => {} }, local: { port: 0, env: { PATH: '/nonexistent' } }, log: () => {} });
  t.after(async () => { polling = false; client?.close(); await phone?.close().catch(() => {}); await node.close().catch(() => {}); await rm(directory, { recursive: true, force: true }); });
  await node.local().ready();
  phone = await createSupervisor({ directory: join(directory, 'celular'), port: 0, codex: { status: async () => ({ available: false, loggedIn: false, message: '' }), models: async () => [], limits: async () => null } });
  // The phone app's native side: takes the commands and answers like MyBotsAccess.
  const headers = { Authorization: 'Bearer ' + phone.token, 'Content-Type': 'application/json' }, url = `http://127.0.0.1:${phone.port}/device/`;
  (async () => { while (polling) { try {
    for (const command of (await (await fetch(url + 'browser', { headers })).json()).commands) {
      if (command.op.startsWith('phone')) ops.push({ op: command.op, ...command.args });
      const value = command.op === 'phoneFrame' ? { own: true, image: 'aaaa', app: 'YouTube' } : { ownScreen: true, app: 'YouTube', package: 'yt' };
      await fetch(url + 'browser/result', { method: 'POST', headers, body: JSON.stringify({ id: command.id, ok: true, value }) });
    }
  } catch { await pause(50); } } })();
  await phone.rpc('computer.pair', { link: node.pairing().link }); await until(() => phone.state().computer.state === 'online', 'celular conectado');

  // The phone app using the computer's MyBots, like the owner's in "No computador".
  const seat = { id: 'app-1', name: 'Celular' }, { target } = await pairWithComputer(WebSocket, node.pairing().link, seat);
  client = new SupervisorClient({ WebSocketClass: remoteSocketClass(WebSocket, () => ({ target, phone: seat })) }); await client.connect({ port: 0, token: 'canal' });
  const bot = await client.call('bot.create', { name: 'Pipo', home: 'pc', ...selection });
  await client.call('bot.phoneControl', { botId: bot.id, on: true });
  await until(() => phone.db.bots().find(item => item.id === bot.id)?.phoneControl === true, 'bot sincronizado');
  const send = text => client.call('chat.send', { botId: bot.id, requestId: randomUUID(), text });
  const idle = () => until(async () => !(await client.call('state.get')).tasks?.some(task => ['queued', 'running'].includes(task.state)), 'fim do turno');

  // Works, and the live view and the card say so on both sides.
  let open; const gate = () => new Promise(done => { open = done; });
  let held = gate(); script = async use => { await use('phone_open_app', { app: 'YouTube' }); await held; };
  await send('abra o YouTube'); await until(() => answers.length === 1, 'resposta do celular');
  assert.match(answers[0], /YouTube/); assert.doesNotMatch(answers[0], /não está ativo/);
  assert.deepEqual([ops[0].op, ops[0].app, ops[0].phoneControl], ['phoneOpenApp', 'YouTube', true]);
  const during = (await client.call('state.get')).phone; assert.equal(during.controller.botId, bot.id); assert.equal(during.own, true);
  assert.equal(phone.state().phone.controller.botId, bot.id); assert.match(phone.state().phone.caption, /YouTube/);
  assert.equal((await client.call('phone.frame', { botId: bot.id })).image, 'aaaa');

  // Assumir on the phone's own bar: the bot waits; Devolver lets it go on.
  const native = event => fetch(url + 'phone', { method: 'POST', headers, body: JSON.stringify({ event, source: 'overlay' }) });
  await native('take'); await until(async () => (await client.call('state.get')).phone.control === 'person', 'o PC saber que a pessoa assumiu');
  await native('return'); await until(async () => (await client.call('state.get')).phone.control === 'bot', 'o PC saber que devolveu');
  // And from the app that uses the computer's MyBots.
  await client.call('phone.control', { who: 'person' }); await until(() => ops.some(item => item.op === 'phoneControl' && item.person === true), 'o celular receber o Assumir'); await client.call('phone.control', { who: 'bot' });
  open(); await idle(); await until(() => phone.state().phone.controller === null, 'o celular ficar livre no fim');

  // Parar on the phone's bar ends the turn on the computer.
  held = gate(); const before = answers.length; await send('de novo'); await until(() => answers.length === before + 1, 'segundo comando');
  await native('stop'); await until(async () => (await client.call('state.get')).phone.controller === null, 'Parar valer no PC'); await idle(); open();

  // Turned off on the phone: refused there, whatever the computer thinks.
  const row = phone.db.requireBot(bot.id); phone.db.putBot({ ...row, phoneControl: false }); const touched = ops.filter(item => item.op === 'phoneOpenApp').length;
  script = use => use('phone_open_app', { app: 'YouTube' }); let count = answers.length; await send('mais uma'); await until(() => answers.length === count + 1, 'recusa');
  assert.match(answers.at(-1), /está desligado para este bot/); assert.equal(ops.filter(item => item.op === 'phoneOpenApp').length, touched); await idle();

  // Phone off: says where it is, not "open the app".
  polling = false; await phone.close(); phone = null; count = answers.length; await pause(300); await send('e agora?'); await until(() => answers.length === count + 1, 'aviso de celular fora');
  assert.match(answers.at(-1), /fora de alcance/);
});
