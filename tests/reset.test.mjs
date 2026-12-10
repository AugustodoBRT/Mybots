import test from 'node:test';
import assert from 'node:assert/strict';
import { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, readFile, mkdir, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { createSupervisor } from '../supervisor/index.mjs';
import { createSync } from '../pc/sync.mjs';
import { createStore } from '../mobile/state/store.js';
import { conversationCache } from '../mobile/local.js';
import { TUNNEL_PATHS } from '../supervisor/link.mjs';
import { PcBrowser } from '../pc/browser.mjs';

const selection = { model: 'teste', reasoningEffort: 'low' };
const codex = {
  status: async () => ({ available: true, loggedIn: true }),
  models: async () => [{ ...selection, displayName: 'Teste', isDefault: true, efforts: ['low'], defaultEffort: 'low' }]
};
const confirmation = { confirmation: 'RESETAR' };

async function fixture(t, kinds, options = {}) {
  const base = await mkdtemp(join(tmpdir(), 'mybots-reset-'));
  const apps = {};
  t.after(async () => {
    for (const app of Object.values(apps)) await app.close();
    await rm(base, { recursive: true, force: true });
  });
  // Test the production RPC and sync loop with real SQLite databases, without requiring a TCP listener.
  const listen = t.mock.method(Server.prototype, 'listen', function (_port, _host, ready) {
    this.address = () => ({ port: 3219 });
    ready();
    return this;
  });
  try {
    for (const kind of kinds) apps[kind] = await createSupervisor({
      directory: join(base, kind), kind, port: 0, codex, execute: async () => ({ text: 'Olá', ...selection }), ...options
    });
  } finally { listen.mock.restore(); }
  return { base, ...apps };
}

function seed(app, name) {
  const { db } = app;
  const bot = db.create({ name, instructions: 'Memória privada', isChief: !db.bots().some(item => item.isChief) }, selection);
  const at = new Date().toISOString();
  db.appendMessage(bot.id, { id: randomUUID(), text: 'palavrairrepetível', role: 'user', status: 'complete', createdAt: at });
  db.session(bot.id, randomUUID());
  const room = randomUUID();
  db.run('INSERT INTO rooms VALUES(?,?,?)', room, JSON.stringify({ id: room, name: 'Sala', botIds: [bot.id] }), at);
  db.appendRoomMessage(room, { id: randomUUID(), botId: bot.id, text: 'Mensagem da sala', role: 'assistant', status: 'complete', createdAt: at });
  db.setRoomSession(room, bot.id, randomUUID());
  const file = app.tools.attachments.store(bot.id, { name: 'arquivo.txt', mime: 'text/plain', bytes: Buffer.from('privado') });
  const id = randomUUID();
  db.run('INSERT OR REPLACE INTO notes VALUES(?,?,?,?,?,?,?)', 'chefe/jeito.md', bot.id, 'chefe', 'O seu jeito', 'Prefere café', at, at);
  db.run('INSERT INTO memory VALUES(?,?,?,?)', id, bot.id, '{"text":"Café"}', at);
  db.run('INSERT INTO pending_items VALUES(?,?,?,?,?)', id, bot.id, '{"title":"Prazo"}', 'open', at);
  db.run('INSERT INTO canvas_items VALUES(?,?,?,?,?,?)', id, 'note', '{}', bot.id, at, at);
  db.run('INSERT INTO shared_rows VALUES(?,?,?,?,?,?)', id, 'planos', '{}', bot.id, at, at);
  db.run('INSERT INTO decisions VALUES(?,?,?,?,?,?)', id, bot.id, '{}', 'open', at, at);
  app.routines.create(bot.id, { title: 'Rotina', trigger: { type: 'daily', time: '08:00', days: [0, 1, 2, 3, 4, 5, 6] }, instructions: 'Resuma' });
  app.initiative.saveConfig({ watch: [{ name: 'Agenda' }] });
  db.run('INSERT OR REPLACE INTO metadata VALUES(?,?)', 'initiative.local', '{}');
  db.run('INSERT INTO metadata VALUES(?,?)', 'team.checklist.' + id, '{}');
  db.record('teste', 'Atividade antiga', bot.id);
  return { bot, file };
}

function assertClean(app) {
  for (const table of ['messages', 'messages_fts', 'rooms', 'room_messages', 'room_messages_fts', 'memory', 'notes', 'routines',
    'pending_items', 'attachments', 'canvas_items', 'codex_sessions', 'room_sessions', 'tasks', 'task_events', 'approvals',
    'activity', 'shared_rows', 'decisions', 'grants', 'events', 'usage']) {
    assert.equal(app.db.get(`SELECT count(*) AS n FROM ${table}`).n, 0, table);
  }
  assert.ok(app.db.bots().every(bot => bot.deletedAt && bot.name === 'Bot apagado' && !bot.codexSessionId));
  assert.deepEqual(app.state().bots, []);
  assert.deepEqual(app.state().goals, []);
  assert.equal(app.db.get("SELECT count(*) AS n FROM metadata WHERE key GLOB 'initiative.*' OR key GLOB 'team.*' OR key='person.chief'").n, 0);
  assert.deepEqual(app.db.all('PRAGMA foreign_key_check'), []);
}

test('reset exige a palavra exata, salva backup, para a fila e mantém contas, pareamento, cofre e preferências', async t => {
  let opened, stopped = false;
  const started = new Promise(resolve => { opened = resolve; });
  const { phone } = await fixture(t, ['phone'], { execute: async (_bot, _prompt, { signal }) => {
    opened();
    await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
    stopped = true;
    return { text: 'Resposta interrompida', ...selection };
  } });
  const { bot, file } = seed(phone, 'Chefe');
  const { db } = phone;
  assert.equal(db.bot(bot.id).isChief, true);
  db.setPerson({ name: 'Ana', theme: 'light', profile: 'Perfil aprendido' });
  db.addGoogleAccount('ana@example.com');
  db.setBudget(bot.id, 12);
  db.setLimits('codex', { windows: [{ key: 'weekly', used: 20 }] });
  for (const key of ['ai.autoUpdate', 'link.phone', 'sync.peer', 'time_zone']) db.run('INSERT OR REPLACE INTO metadata VALUES(?,?)', key, key === 'sync.peer' ? '{"known":true}' : key === 'time_zone' ? 'UTC' : 'preservado');
  db.run('INSERT INTO connector_state VALUES(?,?,?)', 'teste', '{}', new Date().toISOString());
  for (const name of ['secrets', 'wallet', 'workspaces/' + bot.id]) {
    await mkdir(join(db.directory, name), { recursive: true });
    await writeFile(join(db.directory, name, 'teste'), name);
  }
  phone.tools.jobs.procs.start({ botId: bot.id, command: 'node -e "setInterval(() => {}, 1000)"', label: 'Trabalho em fundo', cwd: join(db.directory, 'workspaces', bot.id) });
  await phone.rpc('goal.create', { title: 'Uma meta', area: 'carreira' });
  const task = db.enqueue(bot.id, randomUUID(), 'Trabalho em execução', selection);
  phone.queue.schedule();
  await started;
  db.run('INSERT INTO approvals VALUES(?,?,?,?,?)', randomUUID(), task.id, 'hash', 'pending', '{}');
  for (const invalid of [{}, { confirmation: 'resetar' }, { confirmation: 'RESETAR ' }]) await assert.rejects(phone.rpc('app.reset', invalid), /Digite RESETAR/);
  assert.equal(stopped, false);
  assert.ok(TUNNEL_PATHS.every(path => !path.includes('reset')));
  const run = [...phone.tools.runs.entries()][0];
  if (run) {
    const bridge = randomUUID();
    phone.tools.context(run[0], bridge, true);
    assert.ok(!phone.tools.toolList(run[0], bridge).some(tool => /reset/i.test(tool.name)));
    await assert.rejects(phone.tools.callMcp(run[0], { bridgeId: bridge, callId: randomUUID(), name: 'app_reset', args: confirmation }));
  }
  const result = await phone.rpc('app.reset', confirmation);
  assert.equal(stopped, true);
  assert.equal(phone.queue.running.size, 0);
  assert.equal(phone.tools.runs.size, 0);
  assert.equal(phone.tools.jobs.procs.live.size, 0);
  assert.deepEqual(phone.tools.jobs.procs.list(bot.id), []);
  assertClean(phone);
  assert.equal(db.get("SELECT deleted FROM changes WHERE tbl='messages' LIMIT 1").deleted, 1);
  assert.ok(db.get("SELECT 1 FROM changes WHERE tbl='bots' AND key=?", bot.id));
  const snapshot = JSON.parse(await readFile(result.backup.path, 'utf8'));
  assert.ok(snapshot.bots[0].messages.some(message => message.text === 'palavrairrepetível'));
  assert.equal(snapshot.bots[0].name, 'Chefe');
  assert.equal(phone.tools.attachments.has(file.id), false);
  assert.deepEqual(await readdir(join(db.directory, 'workspaces')), []);
  assert.deepEqual(db.person(), { name: 'Ana', theme: 'light' });
  assert.deepEqual(db.googleAccounts(), ['ana@example.com']);
  assert.deepEqual(db.budgets(), { [bot.id]: 12 });
  assert.equal(db.limits().codex.windows[0].used, 20);
  assert.equal(db.get("SELECT value FROM metadata WHERE key='link.phone'").value, 'preservado');
  assert.equal(db.get("SELECT value FROM metadata WHERE key='ai.autoUpdate'").value, 'preservado');
  assert.equal(db.get("SELECT count(*) AS n FROM connector_state").n, 1);
  assert.equal(await readFile(join(db.directory, 'secrets/teste'), 'utf8'), 'secrets');
  assert.equal(await readFile(join(db.directory, 'wallet/teste'), 'utf8'), 'wallet');
  const fresh = await phone.rpc('bot.create', { name: 'Chefe novo', isChief: true, ...selection });
  assert.equal(db.requireBot(fresh.id).isChief, true);
  assert.equal(db.requireBot(fresh.id).codexSessionId, undefined);
});

test('limpa downloads internos do bot e conserva o perfil do navegador no PC', async t => {
  const { base } = await fixture(t, []);
  const botId = randomUUID();
  const browser = new PcBrowser(base);
  const download = join(browser.downloads, botId);
  const profile = join(base, 'browsers', 'shared');
  await mkdir(download, { recursive: true }); await mkdir(profile, { recursive: true });
  await writeFile(join(download, 'entrega.txt'), 'entrega');
  await writeFile(join(profile, 'Cookies'), 'login');
  await browser.discard(botId);
  await assert.rejects(readdir(download), { code: 'ENOENT' });
  assert.equal(await readFile(join(profile, 'Cookies'), 'utf8'), 'login');
});

for (const source of ['phone', 'computer']) test(`reset pelo ${source === 'phone' ? 'celular' : 'computador'} limpa os dois bancos e mantém arquivos novos sincronizáveis`, async t => {
  const f = await fixture(t, ['phone', 'computer']);
  const dest = source === 'phone' ? 'computer' : 'phone';
  const old = seed(f[source], 'Chefe antigo');
  if (source === 'computer') f[dest].db.setPerson({ name: 'Ana', theme: 'dark' });
  const side = name => ({ online: () => true, call: (method, params) => f[name].rpc(method, params) });
  const sync = createSync({ directory: join(f.base, 'pair'), phone: side('phone'), local: side('computer'), pageSize: 3 });
  t.after(() => sync.close());
  const initial = await sync.now(); assert.equal(initial.state, 'idle', initial.error);
  assert.ok(f[dest].tools.attachments.has(old.file.id));
  // Non-synced state on the receiving device must go too.
  f[dest].db.session(old.bot.id, randomUUID());
  f[dest].db.record('local', 'Registro local');
  const { result: { reset } } = await f[source].link.desktop({ method: 'app.reset', params: confirmation });
  const round = await sync.now(); assert.equal(round.state, 'idle', round.error);
  for (const app of [f.phone, f.computer]) {
    assertClean(app);
    assert.equal(app.db.resetGeneration(), reset);
    assert.equal(app.tools.attachments.has(old.file.id), false);
    assert.equal((await app.rpc('backup.list')).length, 1);
    if (source === 'computer') assert.equal(app.db.person().name, 'Ana');
  }
  assert.equal((await sync.now()).state, 'idle');
  assert.equal((await f[dest].rpc('backup.list')).length, 1);
  const fresh = seed(f[source], 'Novo');
  const next = await sync.now(); assert.equal(next.state, 'idle', next.error);
  assert.deepEqual(f[dest].state().bots.map(bot => bot.name), ['Novo']);
  assert.equal(f[dest].db.get("SELECT body FROM notes WHERE path='chefe/jeito.md'").body, 'Prefere café');
  assert.equal(f[dest].tools.attachments.has(fresh.file.id), true);
});

test('aparelho desligado recebe o reset antes de transmitir conteúdo antigo ou preso numa página anterior', async t => {
  const { base, phone, computer } = await fixture(t, ['phone', 'computer']);
  let online = true;
  const options = { directory: join(base, 'pair'), phone: { online: () => online, call: (...args) => phone.rpc(...args) },
    local: { online: () => true, call: (...args) => computer.rpc(...args) }, pageSize: 2 };
  let sync = createSync(options);
  t.after(() => sync.close());
  seed(computer, 'Original');
  assert.equal((await sync.now()).state, 'idle');
  online = false;
  const offline = seed(phone, 'Criado só no celular');
  const page = await phone.rpc('sync.changes');
  await computer.rpc('app.reset', confirmation);
  await assert.rejects(computer.rpc('sync.apply', { changes: page.changes, reset: page.reset }), /dados mudaram/);
  assert.equal((await sync.now()).state, 'waiting');
  sync.close(); sync = createSync(options);
  const fresh = seed(computer, 'Criado após o reset');
  online = true;
  const result = await sync.now(); assert.equal(result.state, 'idle', result.error);
  for (const app of [phone, computer]) {
    assert.deepEqual(app.state().bots.map(bot => bot.id), [fresh.bot.id]);
    assert.equal(app.db.requireBot(fresh.bot.id).isChief, true);
    assert.equal(app.db.get("SELECT body FROM notes WHERE path='chefe/jeito.md'").body, 'Prefere café');
    assert.equal(app.tools.attachments.has(offline.file.id), false);
    assert.ok(app.tools.attachments.has(fresh.file.id));
  }
});

test('falha ao criar o backup conserva os dados e permite uma nova tentativa', async t => {
  const { phone } = await fixture(t, ['phone']);
  const { bot, file } = seed(phone, 'Origem');
  const backup = t.mock.method(phone.db, 'backup', () => { throw new Error('Sem espaço para o backup.'); });
  await assert.rejects(phone.rpc('app.reset', confirmation), /Sem espaço/);
  assert.equal(phone.db.resetGeneration(), '');
  assert.equal(phone.db.requireBot(bot.id).name, 'Origem');
  assert.ok(phone.tools.attachments.has(file.id));
  backup.mock.restore();
  await phone.rpc('app.reset', confirmation);
  assertClean(phone);
});

test('cache e rascunhos de uma geração anterior saem da interface após o reset', () => {
  const store = createStore();
  const id = randomUUID();
  store.setData({ bots: [{ id }], rooms: [], reset: '', supervisorConnected: true });
  store.page(id, { messages: [{ id: 'msg', text: 'texto anterior' }] });
  store.draft({ botId: id, text: 'redigindo…' });
  const state = { bots: [{ id }], rooms: [], reset: 'novo', supervisorConnected: true };
  store.setData(state);
  assert.deepEqual(store.getSnapshot().chats, {});
  assert.deepEqual(store.getSnapshot().drafts, {});
  assert.deepEqual(conversationCache({ reset: '', backend: 'embedded', bots: [{ id, messages: [{ text: 'antiga' }] }] }, state, {}).bots[0].messages, []);
});

test('folha habilita Resetar agora apenas ao digitar RESETAR, bloqueia durante o envio e mostra erro', async () => {
  const require = createRequire(new URL('../mobile/package.json', import.meta.url));
  const source = await readFile(new URL('../mobile/components/Settings.js', import.meta.url), 'utf8');
  const { code } = require('@babel/core').transformSync(source, { babelrc: false, configFile: false, plugins: [
    require('@babel/plugin-transform-react-jsx'), require('@babel/plugin-transform-modules-commonjs')
  ] });
  let index = 0;
  const memory = [];
  const component = name => name;
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: initial => { const i = index++; if (!(i in memory)) memory[i] = initial; return [memory[i], value => { memory[i] = value; }]; },
    useRef: initial => { const i = index++; return memory[i] ||= { current: initial }; }
  };
  const deps = { react, 'react-native': new Proxy({}, { get: (_, name) => component(name) }), '../styles': { styles: {} },
    '../theme': { themed: () => ({}), C: {}, F: {} }, './kit': { Pill: 'Pill' } };
  const exports = {};
  runInNewContext(code, { exports, React: react, require: name => deps[name] || {} });
  let calls = 0, fail;
  const render = () => {
    index = 0;
    return exports.ResetSheet({ onClose: () => assert.fail('não deve fechar durante o envio'), onReset: word => {
      assert.equal(word, 'RESETAR'); calls++;
      return new Promise((_resolve, reject) => { fail = reject; });
    } });
  };
  const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node?.children ? [node, ...nodes(node.children)] : [];
  const control = (name, title) => nodes(render()).find(node => node.type === name && (!title || node.props.title === title)).props;
  for (const word of ['', 'resetar', 'RESETAR ', 'RESET']) {
    control('TextInput').onChangeText(word);
    assert.equal(control('Pill', 'Resetar agora').disabled, true);
    await control('Pill', 'Resetar agora').onPress();
  }
  assert.equal(calls, 0);
  control('TextInput').onChangeText('RESETAR');
  assert.equal(control('Pill', 'Resetar agora').disabled, false);
  const sending = control('Pill', 'Resetar agora').onPress();
  assert.equal(control('Pill', 'Resetando…').disabled, true);
  control('Modal').onRequestClose();
  assert.equal(calls, 1);
  fail(new Error('Não consegui salvar o backup.'));
  await sending;
  assert.match(JSON.stringify(render()), /Não consegui salvar o backup/);
  assert.equal(control('Pill', 'Resetar agora').disabled, false);
});
