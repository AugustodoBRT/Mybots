import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';

import { createSupervisor } from '../supervisor/index.mjs';
import { formatNotification, listNotices, markNoticeRead, recordNotice } from '../supervisor/notifications.mjs';
import { noticeCommand } from '../pc/platform.mjs';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const ROOT = new URL('..', import.meta.url).pathname;

const selection = { model: 'test', reasoningEffort: 'low' };
const codex = {
  status: async () => ({ available: true, loggedIn: true }),
  models: async () => [{ ...selection, displayName: 'Test', isDefault: true, efforts: ['low'], defaultEffort: 'low' }]
};

async function until(check) {
  for (let i = 0; i < 600; i++) {
    if (check()) return;
    await new Promise(r => setTimeout(r, 5));
  }
  assert.fail('Estado esperado não chegou.');
}

async function setupSupervisor(t, { clock, execute, approvalMs = 5000 } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-notif-'));
  const sentFallback = [];
  const app = await createSupervisor({
    directory,
    port: 0,
    codex,
    approvalMs,
    routineTickMs: 3600000,
    ...(clock ? { clock } : {}),
    notify: async (args, options, formatted) => {
      sentFallback.push({ args, options, formatted });
      return { notified: true };
    },
    execute: execute || (async () => ({ text: 'Tudo certo.', ...selection }))
  });
  t.after(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  await app.rpc('state.get');
  app.routines.setTimeZone('America/Sao_Paulo');
  return { app, sentFallback };
}

test('formatNotification gera títulos com o nome do bot, frases claras, agrupamento e ícone do bichinho para os eventos comuns', () => {
  const pipo = { id: '11111111-1111-4111-8111-111111111111', name: 'Pipo', face: { color: '#FFB27A' } };
  const lua = { id: '22222222-2222-4222-8222-222222222222', name: 'Lua', color: 'blue' };

  const approval = formatNotification(
    { title: 'Enviar um SMS', body: 'Para: Marina\nTexto: Chego às 18h' },
    { id: 'mybots-approval-1', botId: pipo.id, botName: pipo.name, approval: { id: 'a1', hash: 'h1' }, expiresAt: '2026-12-10T17:30:00.000Z' },
    pipo,
    { timeZone: 'America/Sao_Paulo' }
  );
  assert.equal(approval.title, 'Pipo quer enviar um SMS');
  assert.match(approval.text, /Para: Marina/);
  assert.match(approval.text, /Expira às 14:30\./);
  assert.equal(approval.groupKey, `bot:${pipo.id}`);
  assert.deepEqual(approval.mascot, { color: 'ffb27a', pose: 'acenando' });
  assert.equal(approval.approvalId, 'a1');
  assert.equal(approval.actionHash, 'h1');

  const routine = formatNotification(
    { title: 'Resumo da manhã', body: '**Hoje** você tem aula às 08:45.' },
    { id: 'mybots-initiative-morning', botId: pipo.id },
    pipo
  );
  assert.equal(routine.title, 'Pipo · Resumo da manhã');
  assert.equal(routine.text, 'Hoje você tem aula às 08:45.');
  assert.equal(routine.groupKey, `bot:${pipo.id}`);
  assert.equal(routine.canReply, true);

  const reminder = formatNotification(
    { title: 'Cálculo: Lista 3', body: 'Prazo amanhã às 23:59.' },
    { id: 'mybots-item-1', botId: lua.id },
    lua
  );
  assert.equal(reminder.title, 'Lua · Cálculo: Lista 3');
  assert.equal(reminder.groupKey, `bot:${lua.id}`);
  assert.deepEqual(reminder.mascot, { color: '8fa6ff', pose: 'parado' });

  const failed = formatNotification(
    { title: 'Rotina falhou: Backup', body: 'Lua: sem conexão.' },
    { id: 'mybots-routine-2', botId: lua.id, kind: 'routine_failed' },
    lua
  );
  assert.equal(failed.title, 'Lua · Rotina falhou: Backup');
  assert.deepEqual(failed.mascot, { color: '8fa6ff', pose: 'pensando' });

  const notifyTool = formatNotification(
    { title: 'Prova', body: 'Cálculo sexta' },
    { id: 'mybots-t1', botId: lua.id, botName: lua.name, source: 'notify_user' },
    lua
  );
  assert.equal(notifyTool.title, 'Lua');
  assert.equal(notifyTool.text, 'Prova: Cálculo sexta');
});

test('notificações respeitam o horário de silêncio e as preferências, e registram o histórico no supervisor', async t => {
  let time = Date.parse('2026-12-10T23:15:00-03:00');
  const { app } = await setupSupervisor(t, { clock: () => time });
  const chief = app.db.create({ name: 'Pipo', isChief: true, face: { seed: 'Pipo', color: '#34C9A8' } }, selection);
  const bot = app.db.create({ name: 'Sol', face: { seed: 'Sol', color: '#F2C14E' } }, selection);

  const url = path => `http://127.0.0.1:${app.port}${path}`;
  const auth = { Authorization: 'Bearer ' + app.token, 'Content-Type': 'application/json' };
  const pollOnce = async () => {
    const res = await fetch(url('/device/outbox'), { headers: auth }).then(r => r.json());
    if (res.items.length) {
      await fetch(url('/device/outbox/ack'), { method: 'POST', headers: auth, body: JSON.stringify({ ids: res.items.map(i => i.id) }) });
    }
    return res.items;
  };

  // Durante o silêncio (23:15, padrão 22:00–07:00), notificações chegam com silent=true.
  const waitingQuiet = pollOnce();
  await new Promise(r => setTimeout(r, 30));
  const r1 = await app.tools.notify({ title: 'Ronda', body: 'Nada urgente.' }, { id: 'mybots-routine-1', botId: chief.id });
  assert.equal(r1.notified, true);
  const [quietItem] = await waitingQuiet;
  assert.equal(quietItem.silent, true);
  assert.equal(quietItem.groupKey, `bot:${chief.id}`);

  // Resumo da manhã (ignoreQuiet) nunca é silenciado mesmo dentro da janela.
  const waitingMorning = pollOnce();
  await new Promise(r => setTimeout(r, 30));
  await app.tools.notify({ title: 'Pipo · Resumo da manhã', body: 'Bom dia!' }, { id: 'mybots-initiative-morning', botId: chief.id, ignoreQuiet: true });
  const [morningItem] = await waitingMorning;
  assert.equal(morningItem.silent, false);

  // Modo quietBehavior='suppress' silencia rotinas durante o horário de silêncio, mantendo no histórico.
  await app.rpc('notices.prefs', { quietBehavior: 'suppress' });
  const suppressed = await app.tools.notify({ title: 'Rotina X', body: 'Feito à noite' }, { id: 'mybots-routine-2', botId: bot.id });
  assert.deepEqual(suppressed, { notified: false, silenced: true });

  // Desligar categoria ou notificações gerais impede o envio.
  time = Date.parse('2026-12-11T14:00:00-03:00');
  await app.rpc('notices.prefs', { quietBehavior: 'silent', routines: false });
  const disabledCat = await app.tools.notify({ title: 'Rotina Y', body: 'Dia' }, { id: 'mybots-routine-3', botId: bot.id });
  assert.deepEqual(disabledCat, { notified: false, silenced: false });

  // Fora do silêncio com categoria ligada: silent=false.
  await app.rpc('notices.prefs', { routines: true });
  const waitingDay = pollOnce();
  await new Promise(r => setTimeout(r, 30));
  await app.tools.notify({ title: 'Rotina Z', body: 'Concluída às 14h' }, { id: 'mybots-routine-4', botId: bot.id });
  const [dayItem] = await waitingDay;
  assert.equal(dayItem.silent, false);

  // Histórico com filtro por bot e marcar como lido.
  const all = await app.rpc('notices.list', {});
  assert.equal(all.unreadCount, 4);
  assert.equal(all.byBot.length, 2);
  const onlySol = await app.rpc('notices.list', { botId: bot.id });
  assert.equal(onlySol.items.length, 2);
  assert.ok(onlySol.items.some(item => item.silenced === true));

  const afterOne = await app.rpc('notices.read', { id: onlySol.items[0].id });
  assert.equal(afterOne.unreadCount, 3);
  assert.equal(app.state().unreadNotices, 3);

  const afterBot = await app.rpc('notices.read', { botId: chief.id });
  assert.equal(afterBot.unreadCount, 1);

  const afterAll = await app.rpc('notices.read', { all: true });
  assert.equal(afterAll.unreadCount, 0);
});

test('ações rápidas na notificação (Aprovar, Recusar e Responder) chegam ao supervisor e atualizam o histórico', async t => {
  const { app } = await setupSupervisor(t, { clock: () => Date.parse('2026-12-10T14:00:00-03:00'), approvalMs: 120000 });
  const bot = app.db.create({ name: 'Lua', autonomy: 'ask', access: 'ask', face: { seed: 'Lua', color: '#8FA6FF' } }, selection);
  await app.rpc('grants.set', { botId: bot.id, tool: 'sms.send', allowed: true });

  const url = path => `http://127.0.0.1:${app.port}${path}`;
  const auth = { Authorization: 'Bearer ' + app.token, 'Content-Type': 'application/json' };
  const poll = () => fetch(url('/device/outbox'), { headers: auth }).then(r => r.json());
  const act = body => fetch(url('/device/notification-action'), { method: 'POST', headers: auth, body: JSON.stringify(body) });

  const task = app.db.start(app.db.enqueue(bot.id, randomUUID(), 'Mande SMS', selection).id);
  const cap = app.tools.open(task);
  t.after(cap.close);
  const bridgeId = randomUUID();
  app.tools.context(cap.token, bridgeId, true);
  const run = [...app.tools.runs.values()].at(-1);

  // 1. Aprovação com motivo e validade + Aprovar.
  const waiting1 = poll();
  await new Promise(r => setTimeout(r, 30));
  const ask1 = app.tools.ask(run, 'sms.send', { number: '+5571999990000', text: 'Oi!' }, 'hash-1', null, null);
  const [item1] = (await waiting1).items;
  await fetch(url('/device/outbox/ack'), { method: 'POST', headers: auth, body: JSON.stringify({ ids: [item1.id] }) });

  assert.equal(item1.title, 'Lua quer enviar SMS para +5571999990000');
  assert.match(item1.text, /Oi!/);
  assert.match(item1.text, /Expira às \d{2}:\d{2}\./);
  assert.ok(item1.expiresAt);
  assert.deepEqual(item1.mascot, { color: '8fa6ff', pose: 'acenando' });

  const resApprove = await act({ type: 'approve', approvalId: item1.approvalId, actionHash: item1.actionHash });
  assert.equal(resApprove.status, 200);
  assert.equal(await ask1, true);
  assert.equal(app.state().unreadNotices, 0, 'aprovar pela notificação marca o aviso como lido');

  // 2. Recusar (drenando eventual dismiss do item anterior).
  const ask2 = app.tools.ask(run, 'sms.send', { number: '+5571999990000', text: 'Cancelar' }, 'hash-2', null, null);
  let item2 = null;
  for (let i = 0; i < 6 && !item2; i++) {
    const res = await poll();
    if (res.items.length) {
      await fetch(url('/device/outbox/ack'), { method: 'POST', headers: auth, body: JSON.stringify({ ids: res.items.map(x => x.id) }) });
      item2 = res.items.find(x => x.approvalId) || null;
    }
  }
  assert.ok(item2, 'segunda aprovação chegou na outbox');
  const resReject = await act({ type: 'reject', approvalId: item2.approvalId, actionHash: item2.actionHash });
  assert.equal(resReject.status, 200);
  assert.equal(await ask2, false);

  // 3. Responder direto da notificação cria mensagem do usuário para aquele bot.
  const resReply = await act({ type: 'reply', botId: bot.id, text: 'Pode confirmar às 16h' });
  assert.equal(resReply.status, 200);
  assert.ok(app.db.messages(bot.id).some(msg => msg.role === 'user' && msg.text === 'Pode confirmar às 16h'));
});

test('widgetSummary traz o bichinho do Chefe, estado escrito (Esperando você, Trabalhando em…, Tudo em dia) e acorda o long-poll', async t => {
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const { app } = await setupSupervisor(t, {
    clock: () => Date.parse('2026-12-10T14:00:00-03:00'),
    execute: async () => { await hold; return { text: 'Feito!', ...selection }; }
  });
  const chief = app.db.create({ name: 'Pipo', isChief: true, face: { seed: 'Pipo', color: '#34C9A8' } }, selection);
  const getWidget = v => fetch(`http://127.0.0.1:${app.port}/device/widget${v ? '?v=' + v : ''}`, {
    headers: { Authorization: 'Bearer ' + app.token }
  }).then(r => r.json());

  const idle = await getWidget();
  assert.equal(idle.chief.name, 'Pipo');
  assert.equal(idle.chief.color, '34c9a8');
  assert.equal(idle.chief.pose, 'parado');
  assert.equal(idle.chief.state, 'idle');
  assert.equal(idle.chief.statusText, 'Tudo em dia');

  // Inicia um trabalho -> long-poll acorda imediatamente com "Trabalhando em…".
  const waitWorking = getWidget(idle.version);
  await app.rpc('chat.send', { botId: chief.id, requestId: randomUUID(), text: 'Veja meus e-mails' });
  const working = await waitWorking;
  assert.equal(working.chief.state, 'working');
  assert.equal(working.chief.pose, 'trabalhando');
  assert.match(working.chief.statusText, /^Trabalhando em/);

  // Cria uma aprovação pendente para o Chefe -> estado vira "Esperando você".
  const activeTask = app.db.activeTasks(chief.id)[0];
  const waitApproval = getWidget(working.version);
  app.db.run("INSERT INTO approvals VALUES(?,?,?,'pending',?)", randomUUID(), activeTask.id, 'h', JSON.stringify({ botId: chief.id, tool: 'sms.send' }));
  app.db.notify('activity.new', {});
  const waiting = await waitApproval;
  assert.equal(waiting.chief.state, 'waiting');
  assert.equal(waiting.chief.pose, 'acenando');
  assert.equal(waiting.chief.statusText, 'Esperando você');

  release();
});

test('notificações no PC (desktop-notify.js e pc/platform.mjs) usam bichinho, agrupamento por bot e silêncio', async () => {
  const React = require('react');
  const babel = require('@babel/core');
  const created = [];
  class FakeNotification {
    static permission = 'granted';
    static requestPermission() {}
    constructor(title, opts) {
      this.title = title;
      this.opts = opts;
      created.push(this);
    }
    close() {}
  }

  const transform = rel => babel.transformSync(readFileSync(join(ROOT, rel), 'utf8'), {
    babelrc: false, configFile: false,
    plugins: [[require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], require('@babel/plugin-transform-modules-commonjs')]
  }).code;

  const mascotState = {};
  runInNewContext(transform('mobile/mascot-state.js'), { exports: mascotState, require: () => ({}), globalThis: {} });

  const exports = {};
  const deps = {
    './desktop': { desktop: true },
    './components/shared': { plain: t => String(t || '') },
    './Mascot': { mascotSource: (bot, pose) => `/assets/mascot/${bot?.name || 'bot'}-${pose}.webp` },
    './mascot-state': mascotState
  };
  runInNewContext(transform('mobile/desktop-notify.js'), {
    exports,
    require: id => deps[id],
    globalThis: { Notification: FakeNotification, document: { hasFocus: () => false }, focus: () => {} }
  });

  const snapshot = {
    data: {
      bots: [{ id: 'b1', name: 'Pipo', isChief: true }],
      rooms: [],
      initiative: { quietOn: true, quiet: ['22:00', '07:00'] },
      timeZone: 'America/Sao_Paulo'
    }
  };
  exports.notifyReply(
    { botId: 'b1', message: { id: 'm1', botId: 'b1', role: 'assistant', status: 'complete', text: 'Bom dia!' } },
    { snapshot, openKey: null, open: () => {}, NotificationClass: FakeNotification, now: Date.parse('2026-12-10T10:00:00-03:00') }
  );
  assert.equal(created.length, 1);
  assert.equal(created[0].title, 'Pipo');
  assert.equal(created[0].opts.tag, 'bot:b1');
  assert.equal(created[0].opts.icon, '/assets/mascot/Pipo-parado.webp');
  assert.equal(created[0].opts.silent, false);

  exports.notifyBot(
    { id: 'n1', botId: 'b1', botName: 'Pipo', title: 'Pipo · Ronda', text: 'Você tem um prazo.', groupKey: 'bot:b1', mascot: { color: '34c9a8', pose: 'acenando' } },
    { snapshot, openKey: null, open: () => {}, NotificationClass: FakeNotification, now: Date.parse('2026-12-10T23:30:00-03:00') }
  );
  assert.equal(created.length, 2);
  assert.equal(created[1].opts.silent, true, 'horário de silêncio silencia no PC');
  assert.equal(created[1].opts.icon, '/assets/mascot/Pipo-acenando.webp');

  const linux = noticeCommand('Pipo quer enviar um SMS', 'Para: Marina', { actions: true, openAction: true, silent: true, icon: '/tmp/pipo.webp', groupKey: 'bot:b1' }, 'linux');
  assert.ok(linux.args.includes('--icon=/tmp/pipo.webp'));
  assert.ok(linux.args.includes('--urgency=low'));
  assert.ok(linux.args.includes('--action=approve=Aprovar'));
  assert.ok(linux.args.includes('--action=reject=Recusar'));
  assert.ok(linux.args.includes('--action=open=Abrir'));
});

test('tela de Notificações (NotificationsScreen): sem referências soltas, filtra por bot, marca como lido e dispara ações rápidas', async () => {
  const parser = require('@babel/parser');
  const traverse = require('@babel/traverse').default;
  const source = readFileSync(join(ROOT, 'mobile/screens/Notifications.js'), 'utf8');
  const ast = parser.parse(source, { sourceType: 'module', plugins: ['jsx'] });
  const globals = new Set(['undefined', 'Date', 'Map', 'Set', 'Math', 'Number', 'String', 'Array', 'Boolean', 'globalThis']);
  const missing = new Set();
  traverse(ast, {
    ReferencedIdentifier(path) {
      if (!path.scope.hasBinding(path.node.name) && !globals.has(path.node.name)) missing.add(path.node.name);
    }
  });
  assert.deepEqual([...missing], [], 'Notifications.js não deve ter referências soltas');

  const React = require('react');
  const babel = require('@babel/core');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { code } = babel.transformSync(source, {
    babelrc: false, configFile: false,
    plugins: [[require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], require('@babel/plugin-transform-modules-commonjs')]
  });
  const presses = {};
  const host = tag => ({ children, accessibilityRole, accessibilityLabel, accessibilityState, onPress, ...rest }) => {
    if (onPress && accessibilityLabel) presses[accessibilityLabel] = onPress;
    return React.createElement(tag, { role: accessibilityRole, 'aria-label': accessibilityLabel, 'aria-selected': accessibilityState?.selected }, children);
  };
  const exports = {};
  let filterSetter = null;
  let stateCall = 0;
  const realUseState = React.useState;
  const deps = {
    react: React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { View: host('div'), Text: host('span'), Pressable: host('button'), ScrollView: host('main'), TextInput: host('input') },
    '../desktop': { desktop: null },
    '../theme': { themed: () => new Proxy({}, { get: () => ({}) }), C: new Proxy({}, { get: (_, k) => '#' + String(k) }), F: {}, Icon: () => null },
    '../components/shared': {
      Avatar: ({ bot }) => React.createElement('i', null, bot?.name || ''),
      ApprovalCard: ({ approval }) => React.createElement('div', null, approval?.title || 'Aprovação')
    },
    '../components/Motion': { PressScale: host('button') },
    '../components/MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) },
    '../components/Message': { DecisionCard: () => null },
    '../components/Activity': { ActivityFeed: ({ empty }) => empty || null },
    '../components/kit': {
      TopBar: ({ title, sub, left, right }) => React.createElement('header', null, left, React.createElement('h1', null, title), React.createElement('small', null, sub), right),
      RoundButton: ({ label, onPress }) => { if (label && onPress) presses[label] = onPress; return React.createElement('button', { 'aria-label': label }, label); },
      Card: host('section'),
      Heading: host('h2'),
      Note: host('p'),
      Page: host('main')
    }
  };
  runInNewContext(code, { exports, require: id => deps[id], globalThis: {} });

  const now = Date.now();
  const items = [
    {
      id: 'n1', botId: 'b1', botName: 'Pipo', title: 'Pipo quer enviar um SMS',
      text: 'Para: Marina\nExpira às 14:30.', approvalId: 'ap1', actionHash: 'h1', approvalState: 'pending',
      expiresLabel: 'Expira às 14:30', createdAt: new Date(now - 30_000).toISOString(), readAt: null
    },
    {
      id: 'n2', botId: 'b2', botName: 'Lua', title: 'Lua · Backup',
      text: 'Terminei o backup: 214 fotos guardadas.', canReply: true,
      createdAt: new Date(now - 86_400_000).toISOString(), readAt: null
    }
  ];
  const calls = [];
  const opened = [];
  const responded = [];
  const call = async (method, params) => { calls.push([method, params]); return { unreadCount: 0 }; };
  const props = {
    data: { bots: [{ id: 'b1', name: 'Pipo' }, { id: 'b2', name: 'Lua' }] },
    call,
    initialItems: items,
    onBack: () => {},
    onOpenBot: id => opened.push(id),
    onRespond: (approval, approved) => responded.push([approval.id, approved])
  };
  const htmlAll = renderToStaticMarkup(React.createElement(exports.NotificationsScreen, props));
  assert.match(htmlAll, /Notificações/);
  assert.match(htmlAll, /2 não lidas/);
  assert.match(htmlAll, /Pipo quer enviar um SMS/);
  assert.match(htmlAll, /Expira às 14:30/);
  assert.match(htmlAll, /Terminei o backup: 214 fotos guardadas/);
  assert.match(htmlAll, /aria-label="Filtrar por Pipo"/);
  assert.match(htmlAll, /aria-label="Filtrar por Lua"/);
  assert.match(htmlAll, /aria-label="Aprovar Pipo quer enviar um SMS"/);
  assert.match(htmlAll, /aria-label="Recusar Pipo quer enviar um SMS"/);
  assert.match(htmlAll, /aria-label="Responder Lua"/);

  await presses['Aprovar Pipo quer enviar um SMS']();
  assert.deepEqual(responded, [['ap1', true]]);
  await presses['Abrir Lua']();
  assert.deepEqual(opened, ['b2']);
  assert.ok(calls.some(([m, p]) => m === 'notices.read' && p.id === 'n2'));
  await presses['Marcar tudo como lido']();
  assert.ok(calls.some(([m, p]) => m === 'notices.read' && p.all === true));

  const htmlFiltered = renderToStaticMarkup(React.createElement(exports.NotificationsScreen, { ...props, initialFilter: 'b2' }));
  assert.doesNotMatch(htmlFiltered, /Pipo quer enviar um SMS/);
  assert.match(htmlFiltered, /Terminei o backup: 214 fotos guardadas/);
  await presses['Marcar tudo como lido']();
  assert.ok(calls.some(([m, p]) => m === 'notices.read' && p.botId === 'b2'));

  // Helpers puros
  assert.equal(exports.noticeTimeLabel(new Date(now - 10_000).toISOString(), now), 'agora');
  assert.equal(exports.noticeTimeLabel(new Date(now - 5 * 60_000).toISOString(), now), 'há 5 min');
  assert.equal(exports.noticeTimeLabel(new Date(now - 86_400_000).toISOString(), now), 'ontem');
  assert.equal(exports.filterNotices(items, 'b1').length, 1);
});

test('estático Kotlin/Android: manifesto, plugin, recursos XML, provider do widget e assets do bichinho conferem', () => {
  const androidRoot = join(ROOT, 'mobile/modules/mybots-native/android/src/main');
  const manifest = readFileSync(join(ROOT, 'mobile/android/app/src/main/AndroidManifest.xml'), 'utf8');
  const plugin = readFileSync(join(ROOT, 'mobile/plugins/withMyBotsNative.cjs'), 'utf8');
  const widgetKt = readFileSync(join(androidRoot, 'java/expo/modules/termuxbridge/MyBotsWidget.kt'), 'utf8');
  const listenerKt = readFileSync(join(androidRoot, 'java/expo/modules/termuxbridge/MyBotsNotificationListener.kt'), 'utf8');
  const stillKt = readFileSync(join(androidRoot, 'java/expo/modules/termuxbridge/BotStill.kt'), 'utf8');
  const moduleKt = readFileSync(join(androidRoot, 'java/expo/modules/termuxbridge/MyBotsNativeModule.kt'), 'utf8');
  const widgetInfo = readFileSync(join(androidRoot, 'res/xml/mybots_widget_info.xml'), 'utf8');
  const widgetStrings = readFileSync(join(androidRoot, 'res/values/mybots_widget_strings.xml'), 'utf8');

  // Manifesto e plugin declaram provider do widget, listener e receiver de ações das notificações.
  assert.match(manifest, /android:name="expo\.modules\.termuxbridge\.MyBotsWidget"/);
  assert.match(manifest, /android\.appwidget\.action\.APPWIDGET_UPDATE/);
  assert.match(manifest, /android:resource="@xml\/mybots_widget_info"/);
  assert.match(manifest, /android:name="expo\.modules\.termuxbridge\.NoticeActionReceiver"/);
  assert.match(manifest, /com\.mybots\.app\.NOTICE_APPROVE/);
  assert.match(manifest, /com\.mybots\.app\.NOTICE_REJECT/);
  assert.match(manifest, /com\.mybots\.app\.NOTICE_REPLY/);
  assert.match(manifest, /android:name="expo\.modules\.termuxbridge\.MyBotsNotificationListener"/);
  assert.match(plugin, /NoticeActionReceiver/);
  assert.match(plugin, /MyBotsWidget/);

  // Widget info e strings existem e batem.
  assert.match(widgetInfo, /android:initialLayout="@layout\/mybots_widget"/);
  assert.match(widgetInfo, /android:description="@string\/mybots_widget_description"/);
  assert.match(widgetStrings, /<string name="mybots_widget_label">MyBots<\/string>/);
  assert.match(widgetStrings, /<string name="mybots_widget_description">/);

  // Provider usa AppWidgetProvider e RemoteViews, sem libs externas, com os 3 estados e 2 botões (conversa e voz).
  assert.match(widgetKt, /class MyBotsWidget : AppWidgetProvider\(\)/);
  assert.match(widgetKt, /import android\.widget\.RemoteViews/);
  assert.match(widgetKt, /"Esperando você"/);
  assert.match(widgetKt, /"Trabalhando em…"/);
  assert.match(widgetKt, /"Tudo em dia"/);
  assert.match(widgetKt, /"voice"/);
  assert.match(widgetKt, /mybots_widget_btn_chat/);
  assert.match(widgetKt, /mybots_widget_btn_voice/);

  // MyBotsNativeModule recebe ação de voz e noticeId ao abrir pelo widget/notificação.
  assert.match(moduleKt, /takeLaunchIntent/);
  assert.match(moduleKt, /mybotsAction/);
  assert.match(moduleKt, /mybotsNoticeId/);

  // Notificações no Kotlin têm canais, grupo por bot, RemoteInput, Aprovar/Recusar, Abrir e ícone grande do bichinho.
  assert.match(listenerKt, /setGroup\(groupKey\)/);
  assert.match(listenerKt, /setGroupSummary\(true\)/);
  assert.match(listenerKt, /"Abrir"/);
  assert.match(listenerKt, /"Aprovar"/);
  assert.match(listenerKt, /"Recusar"/);
  assert.match(listenerKt, /"Responder"/);
  assert.match(listenerKt, /BotStill\.mascotHead/);

  // Confere que todo R.layout.*, R.drawable.*, R.id.* referenciado em MyBotsWidget.kt e MyBotsNotificationListener.kt existe nos XMLs.
  const layoutXml = readFileSync(join(androidRoot, 'res/layout/mybots_widget.xml'), 'utf8')
    + '\n' + readFileSync(join(androidRoot, 'res/layout/mybots_widget_small.xml'), 'utf8');

  for (const kt of [widgetKt, listenerKt]) {
    for (const [, layout] of kt.matchAll(/R\.layout\.([a-z0-9_]+)/g)) {
      assert.ok(existsSync(join(androidRoot, `res/layout/${layout}.xml`)), `Layout ausente: ${layout}.xml`);
    }
    for (const [, drawable] of kt.matchAll(/R\.drawable\.([a-z0-9_]+)/g)) {
      const ok = existsSync(join(androidRoot, `res/drawable/${drawable}.xml`))
        || existsSync(join(androidRoot, `res/drawable/${drawable}.png`))
        || existsSync(join(androidRoot, `res/drawable-nodpi/${drawable}.png`));
      assert.ok(ok, `Drawable ausente: ${drawable}`);
    }
  }
  for (const [, id] of widgetKt.matchAll(/R\.id\.([a-z0-9_]+)/g)) {
    assert.match(layoutXml, new RegExp(`@\\+id/${id}`), `ID ausente nos layouts do widget: ${id}`);
  }

  // Todos os 48 assets do bichinho (8 cores × 6 poses) existem para o BotStill carregar do APK.
  assert.match(stillKt, /assets\.open\("mascot\/\$color-\$safePose\.webp"\)/);
  for (const color of ['34c9a8', '8fa6ff', 'b58cff', 'ffb27a', 'ff8fb1', 'b7c86a', 'f2c14e', 'ff7b67']) {
    for (const pose of ['parado', 'trabalhando', 'pensando', 'dormindo', 'acenando', 'comemorando']) {
      assert.ok(existsSync(join(androidRoot, `assets/mascot/${color}-${pose}.webp`)), `Asset ausente: ${color}-${pose}.webp`);
    }
  }
});
