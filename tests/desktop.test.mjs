import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID, generateKeyPairSync, randomBytes, publicEncrypt, createCipheriv } from 'node:crypto';
import { createConnection } from 'node:net';
import { createSupervisor } from '../supervisor/index.mjs';
import { createNode, sandboxFor } from '../pc/server.mjs';
import { Desktop } from '../pc/desktop.mjs';
import { BrowserSession } from '../pc/browser-worker.mjs';
import { toolArguments } from '../supervisor/tool-policy.mjs';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const selection = { model: 'test', reasoningEffort: 'low' };
const codex = { status: async () => ({ available: true, loggedIn: true }), models: async () => [{ ...selection, efforts: ['low'], defaultEffort: 'low' }] };
async function until(check) { for (let i = 0; i < 800; i++) { if (check()) return; await new Promise(r => setTimeout(r, 5)); } assert.fail('Estado esperado não chegou.'); }

async function setup(t, { desktopIdleMs } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-desktop-'));
  const app = await createSupervisor({ directory: join(directory, 'phone'), port: 0, codex, approvalMs: 2000 });
  let release = null;
  const actions = []; let steps = []; let results = []; let listed = []; let visible = 0; let stopped = 0;
  const execute = async (bot, prompt, { tools, signal }) => {
    const call = async (body, session) => {
      const r = await fetch(tools.endpoint + '/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + tools.token, 'Content-Type': 'application/json', ...(session ? { 'Mcp-Session-Id': session } : {}) }, body: JSON.stringify(body) });
      return { session: r.headers.get('mcp-session-id'), body: await r.json() };
    };
    const init = await call({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
    listed = (await call({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, init.session)).body.result.tools.map(item => item.name);
    results = [];
    for (const [name, args = {}] of steps) results.push((await call({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name, arguments: args } }, init.session)).body.result);
    if (prompt.includes('segurar a tela')) await new Promise(resolve => { release = resolve; signal.addEventListener('abort', resolve, { once: true }); });
    if (prompt.includes('esperar pânico')) await new Promise((resolve, reject) => {
      if (signal.aborted) reject(new Error('interrompido'));
      else signal.addEventListener('abort', () => reject(new Error('interrompido')), { once: true });
    });
    return { text: 'feito', ...selection, codexSessionId: randomUUID() };
  };
  const node = await createNode({ ...(desktopIdleMs ? { desktopIdleMs } : {}), directory: join(directory, 'pc'), projects: join(directory, 'projects'), port: 0, uiPort: 0, host: '127.0.0.1', advertise: () => ['127.0.0.1'], execute, status: async () => ({ connections: { codex: { loggedIn: true } }, models: [] }),
    desktop: { indicate: async () => { visible++; return async () => { visible--; }; }, command: async (op, args, signal) => { signal.throwIfAborted(); actions.push({ op, args }); return op === 'desktop.screenshot' ? { image: 'aW1hZ2U=' } : { done: true }; } },
    browser: { command: async (botId, op, args) => { actions.push({ botId, op, args }); return op === 'inspect' ? { kind: 'submit', label: 'Enviar', url: 'https://example.com' } : op === 'thumb' ? { image: '/9j/2wBD', width: 480, height: 300 } : { url: 'https://example.com', title: 'Exemplo' }; }, stop: () => { stopped++; }, close: () => {} } });
  t.after(async () => { await app.close(); await node.close(); await rm(directory, { recursive: true, force: true }); });
  await app.rpc('computer.pair', { link: node.pairing().link }); await until(() => app.state().computer.state === 'online');
  const bot = await app.rpc('bot.create', { name: 'Tela', home: 'pc', access: 'full', ...selection });
  const start = async (script, text = 'executar') => { steps = script; const sent = await app.rpc('chat.send', { botId: bot.id, requestId: randomUUID(), text }); return sent.taskId; };
  const finish = async id => { await until(() => ['done','failed','cancelled'].includes(app.db.task(id).state)); return results; };
  const approve = async (approved = true, always = false) => { await until(() => app.state().approvals.length); const card = app.state().approvals[0]; await app.rpc('approval.respond', { approvalId: card.id, actionHash: card.actionHash, approved, always }); return card; };
  return { app, node, bot, directory, actions, start, finish, approve, release: () => release?.(), setSteps: value => { steps = value; }, get results() { return results; }, get listed() { return listed; }, get visible() { return visible; }, get stopped() { return stopped; } };
}

// The person's real screen is off unless turned on for the bot (13/11/2026): the bots work in their own browsers.
test('desktop control is off by default, works once turned on for the bot, and a phone-only run cannot invoke a PC executor', async t => {
  const f = await setup(t);
  const off = await f.start([['desktop_screenshot']]);
  await f.finish(off);
  assert.ok(!f.listed.includes('desktop_click') && !f.listed.includes('desktop_screenshot')); assert.equal(f.actions.length, 0);
  assert.equal(f.app.tools.grants(f.bot.id).find(item => item.name === 'desktop').allowed, false);
  f.app.tools.grant(f.bot.id, 'desktop', true);
  const id = await f.start([['desktop_screenshot'], ['desktop_click', { x: 10, y: 20 }]]);
  const result = await f.finish(id);
  assert.equal(result[0].content[1].type, 'image'); assert.equal(result[1].isError, undefined);
  assert.ok(f.listed.includes('desktop_click')); assert.equal(f.app.state().approvals.length, 0);
  const task = f.app.db.start(f.app.db.enqueue(f.bot.id, randomUUID(), 'local', selection).id);
  const cap = f.app.tools.open(task); const bridgeId = randomUUID(); f.app.tools.context(cap.token, bridgeId, true);
  await assert.rejects(f.app.tools.callMcp(cap.token, { bridgeId, callId: randomUUID(), name: 'desktop_windows', args: {} }), /só existe.*computador/); cap.close();
});

test('PC desktop: visible indicator lasts through the turn; panic on the local socket aborts immediately and stops browser work', async t => {
  const f = await setup(t); f.app.tools.grant(f.bot.id, 'desktop', true);
  const id = await f.start([['desktop_windows']], 'esperar pânico');
  await until(() => f.visible === 1 && f.actions.length === 1);
  await new Promise((resolve, reject) => { const socket = createConnection(join(f.directory, 'pc', 'panic.sock')); socket.on('connect', () => socket.write('panic')); socket.on('data', () => { socket.end(); resolve(); }); socket.on('error', reject); });
  await f.finish(id); await until(() => f.visible === 0);
  assert.equal(f.app.db.task(id).state, 'failed'); assert.match(f.app.db.task(id).error, /tecla de pânico/); assert.ok(f.stopped > 0);
});

test('PC browser previews and rechecks a submission the person approves', async t => {
  const f = await setup(t); await f.app.rpc('bot.update', { botId: f.bot.id, access: 'ask' });
  f.app.tools.grant(f.bot.id, 'browser', true);
  const id = await f.start([['browser_open', { url: 'https://example.com' }], ['browser_click', { id: 1 }]]);
  await until(() => f.app.state().approvals.length === 1);
  const [approval] = f.app.state().approvals;
  assert.equal(approval.tool, 'browser/submit');
  assert.equal(f.actions.some(action => action.op === 'click'), false);
  await f.app.rpc('approval.respond', { approvalId: approval.id, actionHash: approval.actionHash, approved: true });
  const results = await f.finish(id);
  assert.equal(results[1].isError, undefined);
  assert.deepEqual(f.actions.map(a => a.op), ['open','thumb','inspect','inspect','click','thumb']);
  assert.ok(f.actions.every(a => a.botId === f.bot.id));
  assert.equal(f.app.tools.browser.pages.get(f.bot.id).where, 'pc');
  // The timeline: each step in words with its picture, for the phone and the computer's window.
  const { steps } = await f.app.rpc('browser.steps', { botId: f.bot.id });
  assert.deepEqual(steps.map(step => step.caption), ['Abrindo example.com', 'Clicando em ‘Enviar’']);
  assert.ok(steps.every(step => step.image && step.url === 'https://example.com'));
  assert.equal((await f.app.rpc('browser.stepImage', { id: steps[1].id })).image, '/9j/2wBD');
  // A file downloaded by the bot's Chrome on the computer is listed, opened once on the phone and sent to the bot.
  const { mkdirSync, writeFileSync } = await import('node:fs');
  mkdirSync(join(f.directory, 'pc', 'downloads', f.bot.id), { recursive: true }); writeFileSync(join(f.directory, 'pc', 'downloads', f.bot.id, 'boleto.pdf'), '%PDF-1.4');
  const listed = await f.app.rpc('browser.downloads', { botId: f.bot.id });
  assert.deepEqual(listed.files.map(file => [file.id, file.where, file.size]), [['pc:boleto.pdf', 'pc', 8]]);
  const opened = await f.app.rpc('browser.download.open', { botId: f.bot.id, id: 'pc:boleto.pdf' });
  assert.equal(opened.mime, 'application/pdf'); assert.deepEqual(await f.app.rpc('browser.download.open', { botId: f.bot.id, id: 'pc:boleto.pdf' }), opened);
  const sent = await f.app.rpc('browser.download.send', { botId: f.bot.id, id: 'pc:boleto.pdf' });
  assert.equal(f.app.db.message(sent.messageId).attachments[0].id, opened.id);
  await assert.rejects(f.app.rpc('browser.download.open', { botId: f.bot.id, id: 'pc:../x' }), /não encontrado/);
});

test('desktop executables get argv without shell; malformed commands refused; cancelled keys are released; custom PC home hidden', async () => {
  assert.throws(() => toolArguments('desktop.launch', { app: 'foot; touch /tmp/ruim' }));
  assert.throws(() => toolArguments('desktop.focus', { address: 'address:0x1' }));
  assert.throws(() => toolArguments('desktop.key', { keys: ['CTRL', 'SHELL'] }));
  const calls = []; const controller = new AbortController();
  const desktop = new Desktop({ run: async (bin, argv, opts) => { calls.push({ bin, argv }); if (argv[0] === 'key' && argv.some(a => a.endsWith(':1'))) { controller.abort(); throw new Error(); } return { stdout: '' }; } });
  await desktop.command('desktop.type', { text: 'TESTE V44' });
  assert.deepEqual(calls[0].argv, ['type','--key-delay','0','--','TESTE V44']);
  await assert.rejects(desktop.command('desktop.key', { keys: ['CTRL','A'] }, controller.signal));
  assert.deepEqual(calls.at(-1).argv, ['key','30:0','29:0']);
  const focused = [];
  const focus = new Desktop({ run: async (bin, argv) => { focused.push(argv); return { stdout: argv.includes('clients') ? JSON.stringify([{ address: '0xabc', at: [1920, 100], size: [800, 600] }]) : 'ok' }; } });
  await focus.command('desktop.focus', { address: '0xabc' });
  assert.deepEqual(focused[2], ['dispatch', 'movecursor', '2320 400']);
  assert.deepEqual(focused.at(-1), ['dispatch','focuswindow','address:0xabc']);
  const pasted = [];
  const unicode = new Desktop({ run: async (bin, argv, options) => {
    pasted.push({ bin, argv, input: options?.input });
    return { stdout: argv.includes('activewindow') ? '{}' : argv[0] === '--list-types' ? 'text/plain;charset=utf-8\ntext/plain\nUTF8_STRING\n' : argv.includes('--type') && bin === 'wl-paste' ? Buffer.from('texto anterior') : 'Olá, ação!' };
  } });
  await unicode.command('desktop.type', { text: 'Olá, ação!' });
  assert.ok(pasted.some(c => c.bin === 'ydotool' && c.argv.includes('47:1')));
  assert.equal(pasted.at(-1).bin, 'wl-copy'); assert.equal(pasted.at(-1).input.toString(), 'texto anterior');
  assert.ok(sandboxFor('codex', tmpdir(), '/usr/bin/bwrap', tmpdir()).includes(tmpdir()));
});

test('PC sandbox: browser profiles, host processes and desktop sockets cannot be reached by native terminal tools', { skip: !existsSync('/usr/bin/bwrap') }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-pc-hidden-')); t.after(() => rm(directory, { recursive: true, force: true }));
  const { writeFileSync } = await import('node:fs'); writeFileSync(join(directory, 'secret'), 'não pode sair');
  const wrap = sandboxFor('codex', undefined, '/usr/bin/bwrap', directory);
  const result = JSON.parse(execFileSync(wrap[0], [...wrap.slice(1), process.execPath, '-e', `const fs=require('fs'); console.log(JSON.stringify({ hidden: !fs.existsSync(${JSON.stringify(join(directory, 'secret'))}), input: fs.existsSync('/dev/uinput'), pids: fs.readdirSync('/proc').filter(x=>/^\\d+$/.test(x)).length, runtime: ${JSON.stringify(process.env.XDG_RUNTIME_DIR || '')} ? fs.readdirSync(${JSON.stringify(process.env.XDG_RUNTIME_DIR || '/tmp')}) : [] }));`], { encoding: 'utf8' }));
  assert.equal(result.hidden, true); assert.equal(result.input, false); assert.ok(result.pids < 10); assert.deepEqual(result.runtime, []);
});

test('saved PC login: one-use RSA-OAEP/AES-GCM envelope, URL and challenge checked, plaintext never returned', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const url = 'https://example.com/login'; const challenge = randomBytes(24).toString('base64url');
  const key = randomBytes(32), iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', key, iv); cipher.setAAD(Buffer.from(challenge));
  const data = Buffer.concat([cipher.update(JSON.stringify({ url, challenge, username: 'pessoa', password: 'senha-só-no-navegador' })), cipher.final()]);
  const envelope = { key: publicEncrypt({ key: publicKey, oaepHash: 'sha256' }, key).toString('base64'), iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
  const session = new BrowserSession('/unused'); let received;
  session.context = {}; session.page = { isClosed: () => false, url: () => url, frames: () => [], title: async () => 'senha-só-no-navegador', evaluate: async (fn, values) => { received = values; } };
  session.login = { privateKey, url, challenge, until: Date.now() + 10000 };
  const result = await session.command('login_fill', envelope);
  assert.equal(received.password, 'senha-só-no-navegador'); assert.equal(result.title, '[senha protegida]'); assert.doesNotMatch(JSON.stringify(result), /senha-só|pessoa|privateKey/);
  await assert.rejects(session.command('login_fill', envelope), /venceu/);
  session.login = { privateKey, url: url + '/outro', challenge, until: Date.now() + 10000 };
  await assert.rejects(session.command('login_fill', envelope), /página mudou/);
  session.login = { privateKey, url, challenge: 'outro', until: Date.now() + 10000 };
  await assert.rejects(session.command('login_fill', envelope), /login protegido/);
});

test('system Chrome: bot profiles keep their own cookies; real reads hide passwords, typing refuses them and screenshots return images', { skip: !existsSync('/usr/bin/google-chrome-stable') }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-chrome-'));
  const sessions = [];
  t.after(async () => { for (const session of sessions) await session.close(); await rm(directory, { recursive: true, force: true }); });
  const open = async name => {
    const session = new BrowserSession(join(directory, name), { headless: true }); sessions.push(session);
    await session.start();
    await session.context.route('https://mybots.example/**', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<title>Teste MyBots</title><form><input name="usuario" aria-label="Usuário"><input type="password" value="senha-que-nao-pode-sair"><button>Enviar</button></form>' }));
    await session.page.goto('https://mybots.example/login');
    return session;
  };
  const a = await open('bot-a');
  await a.context.addCookies([{ name: 'dono', value: 'a', domain: 'mybots.example', path: '/', expires: Date.now() / 1000 + 3600 }]);
  const page = await a.command('read');
  assert.equal(page.title, 'Teste MyBots'); assert.doesNotMatch(JSON.stringify(page), /senha-que-nao-pode-sair/);
  const pw = page.elements.find(el => el.kind === 'password'); const field = page.elements.find(el => el.label === 'Usuário');
  await assert.rejects(a.command('type', { id: pw.id, text: 'não' }), /Senhas só/);
  await a.command('type', { id: field.id, text: 'Olá, João' });
  assert.equal(await a.target(field.id).inputValue(), 'Olá, João');
  assert.ok((await a.command('screenshot')).image.length > 100);
  const b = await open('bot-b'); assert.equal((await b.context.cookies()).length, 0);
  await a.close();
  const again = await open('bot-a'); assert.equal((await again.context.cookies()).find(c => c.name === 'dono').value, 'a');
});

test('browser coordinate actions: clicks and drag run directly, and taking over still blocks bot actions', async t => {
  const f = await setup(t); f.app.tools.grant(f.bot.id, 'browser', true);
  await f.app.rpc('bot.update', { botId: f.bot.id, access: 'ask' });
  let id = await f.start([['browser_act', { action: 'hover', x: 10, y: 20 }], ['browser_act', { action: 'scroll', x: 10, y: 20, dy: 400 }], ['browser_find', { query: 'enviar' }], ['browser_tabs', { action: 'list' }]]);
  await f.finish(id); assert.equal(f.app.state().approvals.length, 0);
  id = await f.start([['browser_act', { action: 'click', x: 10, y: 20 }]]);
  await f.finish(id);
  assert.equal(f.app.state().approvals.length, 0);
  id = await f.start([['browser_act', { action: 'drag', x: 1, y: 2, toX: 100, toY: 200 }]]);
  await f.finish(id); assert.equal(f.app.state().approvals.length, 0);
  await f.app.rpc('bot.update', { botId: f.bot.id, access: 'full' });
  id = await f.start([['browser_act', { action: 'click', x: 10, y: 20 }]]); await f.finish(id); assert.equal(f.app.state().approvals.length, 0);
  await f.app.rpc('bot.update', { botId: f.bot.id, access: 'basic' });
  id = await f.start([['browser_tabs', { action: 'list' }]]); assert.equal((await f.finish(id))[0].isError, undefined); assert.ok(f.listed.includes('browser_act'));
  await f.app.rpc('bot.update', { botId: f.bot.id, access: 'full' });
  f.app.tools.browser.setControl(f.bot.id, 'person');
  const count = f.actions.length;
  id = await f.start([['browser_act', { action: 'hover', x: 1, y: 2 }], ['browser_find', { query: 'enviar' }], ['browser_tabs', { action: 'list' }]]);
  assert.ok((await f.finish(id)).every(result => result.isError)); assert.equal(f.actions.length, count);
});

test('retired browser choices normalize to the shared browser; taking over one bot preserves the other bot tabs', async t => {
  const f = await setup(t);
  await f.app.rpc('bot.update', { botId: f.bot.id, browserMode: 'mine' });
  assert.equal(f.app.db.requireBot(f.bot.id).browserMode, 'shared');
  const other = await f.app.rpc('bot.create', { name: 'Outro', ...selection });
  await f.app.rpc('browser.control', { botId: other.id, who: 'person' });
  const id = await f.start([['browser_read']]);
  assert.equal((await f.finish(id))[0].isError, undefined);
});

test('each bot has its own browser on the computer: a bot using it does not block another; the screen and mouse still have one pilot', async t => {
  const f = await setup(t);
  const other = await f.app.rpc('bot.create', { name: 'Outro', home: 'pc', access: 'full', ...selection });
  f.app.tools.grant(f.bot.id, 'computer', true); f.app.tools.grant(f.bot.id, 'desktop', true); f.app.tools.grant(other.id, 'desktop', true);
  // The first bot opens a page and keeps its turn open (waits for the panic key); the second one works meanwhile.
  const first = await f.start([['browser_open', { url: 'https://example.com' }]], 'esperar pânico');
  await until(() => f.actions.some(a => a.op === 'open' && a.botId === f.bot.id));
  const sent = await f.app.rpc('chat.send', { botId: other.id, requestId: randomUUID(), text: 'executar' });
  await until(() => f.actions.some(a => a.op === 'open' && a.botId === other.id));
  assert.equal(f.app.db.task(first).state, 'running');
  await until(() => f.app.db.task(sent.taskId).state === 'done');
  assert.equal(f.actions.filter(a => a.op === 'open').length, 2);
  await f.app.queue.cancel(first);
});

test('the system programs of the desktop tools run without the libraries of the installed app (its old libnotify broke notify-send)', async () => {
  const { systemEnv } = await import('../pc/desktop.mjs');
  const env = systemEnv({ HOME: '/h', PATH: '/home/a/.local/bin:/tmp/.mount_MyBotsX:/tmp/.mount_MyBotsX/usr/sbin:/usr/bin', LD_LIBRARY_PATH: '/tmp/.mount_MyBotsX/usr/lib:/tmp/.mount_MyBotsY/usr/lib', XDG_DATA_DIRS: '/tmp/.mount_MyBotsX/usr/share/:/usr/share', GSETTINGS_SCHEMA_DIR: '/tmp/.mount_MyBotsX/usr/share/glib-2.0/schemas' });
  assert.deepEqual(env, { HOME: '/h', PATH: '/home/a/.local/bin:/usr/bin', XDG_DATA_DIRS: '/usr/share' });
  assert.deepEqual(systemEnv({ LD_LIBRARY_PATH: '/opt/lib:/usr/lib', PATH: '/usr/bin' }), { LD_LIBRARY_PATH: '/opt/lib:/usr/lib', PATH: '/usr/bin' });
});

// 13/11/2026: a bot that clicked once held the screen for its whole turn, and the others were told only "outro bot".
test('PC desktop: the screen is free again after a while without use, and a refusal names the bot that has it', async t => {
  const f = await setup(t, { desktopIdleMs: 300 });
  f.app.tools.grant(f.bot.id, 'desktop', true);
  const first = await f.start([['desktop_windows']], 'segurar a tela');
  await until(() => f.actions.length === 1);
  const other = await f.app.rpc('bot.create', { name: 'Outro', home: 'pc', access: 'full', ...selection }); f.app.tools.grant(other.id, 'desktop', true);
  f.setSteps([['desktop_click', { x: 1, y: 2 }]]);
  const refused = await f.app.rpc('chat.send', { botId: other.id, requestId: randomUUID(), text: 'clicar' });
  await until(() => ['done','failed'].includes(f.app.db.task(refused.taskId).state));
  assert.match(f.results[0].content[0].text, /Tela está controlando o computador \(usou a tela há \d+ s\)/);
  await new Promise(resolve => setTimeout(resolve, 350));
  const freed = await f.app.rpc('chat.send', { botId: other.id, requestId: randomUUID(), text: 'clicar de novo' });
  await until(() => ['done','failed'].includes(f.app.db.task(freed.taskId).state));
  assert.equal(f.results[0].isError, undefined, 'a minute (here 300 ms) without use frees the screen');
  assert.deepEqual(f.actions.map(item => item.op), ['desktop.windows', 'desktop.click']);
  f.release(); await f.finish(first);
});
