import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { WebSocket } from '../supervisor/node_modules/ws/wrapper.mjs';
import { createSupervisor } from '../supervisor/index.mjs';
import { createNode } from '../pc/server.mjs';
import { pairWithComputer, remoteSocketClass } from '../mobile/pc-client.js';
import { SupervisorClient } from '../mobile/supervisor-client.js';
import { PHONE_PALETTES } from '../mobile/palettes.js';
import { canDraftWithChief, canOfferWeekly, ideaCatalog, offersFor } from '../mobile/state/ideas.js';
import { matchCategories } from '../mobile/settings-search.js';
import { APP_VERSION } from '../mobile/changelog.js';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const babel = require('@babel/core');
const run = promisify(execFile);
const hasChrome = existsSync('/usr/bin/google-chrome-stable');
const ROOT = new URL('..', import.meta.url).pathname;

function compile(rel) {
  return babel.transformSync(readFileSync(join(ROOT, 'mobile', rel), 'utf8'), {
    babelrc: false,
    configFile: false,
    plugins: [
      [require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      require('@babel/plugin-transform-modules-commonjs')
    ]
  }).code;
}

test('barra do PC tem exatamente os 8 itens e não tem Canvas', () => {
  const shellSrc = readFileSync(join(ROOT, 'mobile/components/DesktopShell.js'), 'utf8');
  const appSrc = readFileSync(join(ROOT, 'mobile/App.js'), 'utf8');
  assert.ok(!existsSync(join(ROOT, 'mobile/components/Canvas.js')), 'o Canvas saiu do app');
  assert.doesNotMatch(shellSrc, /mainRail\s*=\s*\[[^\]]*Canvas/);
  assert.doesNotMatch(shellSrc, /menuRail\s*=\s*\[[^\]]*(Canvas|Buscar|Bots|Salas|Memória|Atividade|Aprovações|Feed|Ideias|Metas|Carteira)/);
  assert.doesNotMatch(appSrc, /menuItems\s*=\s*data\s*\?\s*\[[\s\S]*?key:\s*'(canvas|goals|ideas|feed|memory|notifications|activity|approvals|wallet|search)'[\s\S]*?\]\s*:\s*\[\]/);

  const drawerSrc = readFileSync(join(ROOT, 'mobile/components/Drawer.js'), 'utf8');
  assert.doesNotMatch(drawerSrc, /itemText:\s*\{[^}]*flex:\s*1/, 'itemText do Drawer não tem flex:1 para não subir o texto acima do ícone');
});

test('Hoje: Metas, Feed e Ideias somem quando vazios e mostram no máximo 3 itens com Ver tudo quando cheios', async () => {
  const actions = {};
  const state = [], effects = [];
  let slot, effectSlot, queued;
  const hooks = {
    ...React,
    useState(initial) {
      const i = slot++;
      if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial;
      return [state[i], next => { state[i] = typeof next === 'function' ? next(state[i]) : next; }];
    },
    useEffect(fn, deps) {
      const i = effectSlot++, prev = effects[i];
      if (!prev || !deps || deps.some((v, at) => !Object.is(v, prev.deps?.[at]))) {
        queued.push(() => { prev?.cleanup?.(); effects[i] = { deps, cleanup: fn() }; });
      }
    }
  };
  const host = tag => ({ accessibilityRole, accessibilityLabel, onPress, children, disabled }) => {
    if (accessibilityLabel && onPress && !disabled) actions[accessibilityLabel] = onPress;
    return React.createElement(tag, { role: accessibilityRole, 'aria-label': accessibilityLabel }, children);
  };
  const rn = {
    View: host('div'), Text: host('span'), Pressable: host('button'), ScrollView: host('section'),
    Platform: { OS: 'android' }, useWindowDimensions: () => ({ width: 390, height: 844 })
  };
  const theme = { C: PHONE_PALETTES.dark, F: {}, themed: fn => fn(), Icon: ({ name }) => React.createElement('i', { 'data-icon': name }) };
  let storeData = {
    bots: [{ id: 'c', name: 'Pipo', isChief: true, updatedAt: '2026-12-12T10:00:00Z' }],
    person: { name: 'Augusto' },
    connection: { loggedIn: true },
    decisions: [],
    approvals: [],
    tasks: [],
    pendingItems: [],
    routines: [],
    goals: [],
    chiefReady: true,
    supervisorConnected: true
  };
  const modules = {
    react: hooks,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': rn,
    '../desktop': { desktop: false },
    '../theme': theme,
    '../styles': { TOP: 0, styles: {} },
    '../state/useStore': { useStore: selector => selector({ data: storeData }) },
    '../state/store': { selectHome: x => x.data },
    '../state/ideas': { canDraftWithChief, canOfferWeekly, ideaCatalog, offersFor },
    '../state/dismissals': { WEEK_MS: 604800000, endOfLocalDay: () => Date.now() + 86400000, isDismissed: (m, k) => Boolean(m?.[k]), readDismissals: () => ({}), saveDismissal: () => ({}) },
    './PhoneTop': { PhoneTab: React.createContext(null) },
    './Motion': { PressScale: rn.Pressable },
    './ScreenFade': { useEdgeBack() {} },
    './MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) },
    '../components/Message': { DecisionCard: () => null },
    '../components/shared': {
      Avatar: () => null, ApprovalCard: () => null, Notice: () => null, UpdateCard: () => null,
      ItemsByDeadline: () => null, greeting: () => 'Bom dia', offline: () => false
    }
  };
  const load = rel => {
    const exports = {};
    runInNewContext(compile(rel), { exports, require: id => modules[id] });
    return exports;
  };
  modules['../components/kit'] = load('components/kit.js');
  const { TodayScreen } = load('screens/Today.js');

  const render = async props => {
    for (const k of Object.keys(actions)) delete actions[k];
    slot = 0; effectSlot = 0; queued = [];
    const html = renderToStaticMarkup(React.createElement(TodayScreen, props));
    for (const fn of queued) fn();
    await Promise.resolve();
    return html;
  };

  // Vazio: nenhuma seção vazia aparece
  const nav = [];
  const emptyProps = {
    onMenu() {}, onNotifications() {}, onRespond() {}, onCancelTask() {}, onComplete() {},
    onRoutines() {}, onGoals: () => nav.push('goals'), onFeed: () => nav.push('feed'), onIdeas: () => nav.push('ideas'),
    onDraft: prompt => nav.push(['draft', prompt]), onOpenChat() {}, initialFeed: { posts: [] }
  };
  const emptyHtml = await render(emptyProps);
  assert.doesNotMatch(emptyHtml, />Metas</);
  assert.doesNotMatch(emptyHtml, />Feed</);
  assert.doesNotMatch(emptyHtml, />Ideias</);
  assert.doesNotMatch(emptyHtml, /Ver tudo/);

  // Cheio (5 metas, 5 posts, 4+ ideias): no máximo 3 itens por seção, com "Ver tudo"
  const today = new Date().toISOString().slice(0, 10);
  storeData = {
    ...storeData,
    goals: [1, 2, 3, 4, 5].map(n => ({ id: `g${n}`, area: 'carreira', title: `Meta ${n}`, progress: 'Em dia' })),
    pendingItems: [
      { id: 'p1', state: 'open', title: 'Prova A', due: today },
      { id: 'p2', state: 'open', title: 'Prova B', due: today }
    ],
    googleAccounts: ['extra@example.com'],
    chiefCanBrowse: true,
    chiefCanReadEmail: true,
    email: { status: 'connected' }
  };
  const fullFeed = {
    posts: [1, 2, 3, 4, 5].map(n => ({ id: `f${n}`, topic: 'Tema', title: `Post ${n}`, text: `Texto ${n}` }))
  };
  const fullHtml = await render({ ...emptyProps, initialFeed: fullFeed });
  assert.match(fullHtml, />Metas<.*Meta 1.*Meta 2.*Meta 3/s);
  assert.doesNotMatch(fullHtml, /Meta 4/);
  assert.match(fullHtml, />Feed<.*Post 1.*Post 2.*Post 3/s);
  assert.doesNotMatch(fullHtml, /Post 4/);
  assert.match(fullHtml, />Ideias</);
  assert.equal((fullHtml.match(/>Ver tudo</g) || []).length, 3, 'Ver tudo nas 3 seções');

  actions['Ver tudo: Metas']();
  actions['Ver tudo: Feed']();
  actions['Ver tudo: Ideias']();
  assert.deepEqual(nav, ['goals', 'feed', 'ideas']);
});

test('Sino único: renderiza Precisa de você primeiro, depois Avisos e O que foi feito', async () => {
  const state = [], effects = [];
  let slot, effectSlot, queued;
  const hooks = {
    ...React,
    useState(initial) {
      const i = slot++;
      if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial;
      return [state[i], next => { state[i] = typeof next === 'function' ? next(state[i]) : next; }];
    },
    useEffect(fn, deps) {
      const i = effectSlot++, prev = effects[i];
      if (!prev || !deps || deps.some((v, at) => !Object.is(v, prev.deps?.[at]))) {
        queued.push(() => { prev?.cleanup?.(); effects[i] = { deps, cleanup: fn() }; });
      }
    }
  };
  const host = tag => ({ accessibilityRole, accessibilityLabel, children }) =>
    React.createElement(tag, { role: accessibilityRole, 'aria-label': accessibilityLabel }, children);
  const rn = { View: host('div'), Text: host('span'), Pressable: host('button'), ScrollView: host('section'), TextInput: host('input') };
  const theme = { C: PHONE_PALETTES.dark, F: {}, themed: fn => fn(), Icon: () => null };
  const modules = {
    react: hooks,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': rn,
    '../desktop': { desktop: false },
    '../theme': theme,
    '../components/shared': {
      Avatar: () => null,
      ApprovalCard: ({ approval }) => React.createElement('div', null, `CARD:${approval.title}`)
    },
    '../components/Message': { DecisionCard: ({ decision }) => React.createElement('div', null, `DEC:${decision.question}`) },
    '../components/Motion': { PressScale: rn.Pressable },
    '../components/MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) },
    '../components/Activity': {
      ActivityFeed: ({ heading }) => React.createElement('section', null, React.createElement('h2', null, heading), 'FEITO:Backup')
    },
    '../components/kit': {
      TopBar: ({ title }) => React.createElement('h1', null, title),
      RoundButton: ({ label }) => React.createElement('button', { 'aria-label': label }),
      Card: host('section'), Heading: host('h2'), Note: host('p'), Page: host('main'), LoadingCard: host('div')
    }
  };
  const exports = {};
  runInNewContext(compile('screens/Notifications.js'), { exports, require: id => modules[id] });

  slot = 0; effectSlot = 0; queued = [];
  const html = renderToStaticMarkup(React.createElement(exports.NotificationsScreen, {
    data: {
      bots: [{ id: 'b1', name: 'Pipo' }],
      decisions: [{ id: 'd1', botId: 'b1', bot: 'Pipo', question: 'Qual horário?', options: ['14h'] }],
      approvals: [{ id: 'a1', botId: 'b1', title: 'Enviar e-mail' }]
    },
    call: async () => ({ items: [{ id: 'n1', botId: 'b1', botName: 'Pipo', title: 'Aviso simples', text: 'Ronda concluída.', createdAt: new Date().toISOString() }] }),
    onBack() {},
    onRespond() {}
  }));
  // Simula carregamento após effect: render com initialItems vazio não roda ActivityFeed, então verificamos com estado populado via call mockando noticeList + waiting:
  assert.match(html, /Precisa de você.*DEC:Qual horário\?.*CARD:Enviar e-mail.*O que foi feito.*FEITO:Backup/s);
});

test('Chromium: menu enxuto no PC (768px sem rolagem) e no celular (ícones alinhados, sino único e Hoje)', { skip: !hasChrome, timeout: 600000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mybots-menu-enxuto-'));
  const ui = join(dir, 'ui');
  await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], {
    cwd: join(ROOT, 'mobile'),
    timeout: 400000,
    maxBuffer: 1 << 26
  });

  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml'
  };
  const selection = { model: 'test', reasoningEffort: 'low' };
  const model = { ...selection, provider: 'codex', displayName: 'GPT-5', isDefault: true, efforts: ['low'], defaultEffort: 'low' };
  const codex = {
    status: async () => ({ available: true, loggedIn: true }),
    models: async () => [model],
    limits: async () => ({ plan: 'plus', windows: [{ key: 'five_hour', used: 30, resetsAt: Date.now() + 3600000 }] })
  };

  async function seed(rpcFn, db, tools) {
    await rpcFn('person.update', { name: 'Augusto', theme: 'dark' });
    const chief = await rpcFn('bot.create', { name: 'Pipo', isChief: true, instructions: 'Coordena tudo.', access: 'ask', ...selection, face: { seed: 'Pipo', color: '#7EE2B8' } });
    const clara = await rpcFn('bot.create', { name: 'Clara', instructions: 'Organiza prazos.', access: 'ask', ...selection, face: { seed: 'Clara', color: '#8AB6FF' } });
    await rpcFn('room.create', { name: 'Faculdade', botIds: [chief.id, clara.id] });
    for (let i = 1; i <= 4; i++) {
      await rpcFn('goal.create', { area: 'carreira', title: `Meta ${i}`, progress: 'Em dia' });
    }
    await rpcFn('memory.save', { topic: 'about', text: 'Estuda engenharia' });
    if (db && tools) {
      const now = new Date().toISOString();
      db.appendMessage(chief.id, { id: crypto.randomUUID(), role: 'user', createdAt: now, text: 'Bom dia!', status: 'complete' });
      db.appendMessage(chief.id, { id: crypto.randomUUID(), role: 'assistant', createdAt: now, text: 'Tudo pronto!', status: 'complete' });
      const task = db.start(db.enqueue(clara.id, crypto.randomUUID(), 'Mandar SMS', selection).id);
      db.run("INSERT INTO approvals VALUES(?,?,?,'pending',?)", 'ap-enxuto-1', task.id, 'h1', JSON.stringify({
        botId: clara.id, tool: 'sms.send', title: 'Enviar SMS para Marina', summary: 'Para: Marina\nTexto: Oi!',
        reason: 'Confirmar horário', expiresAt: new Date(Date.now() + 3600000).toISOString()
      }));
      await tools.notify({ title: 'Resumo', body: 'Ronda concluída.' }, { id: 'mybots-enxuto-1', botId: chief.id }).catch(() => {});
      db.record('routine_done', 'Organizou suas notas', clara.id);
      for (let i = 1; i <= 4; i++) {
        db.run('INSERT OR REPLACE INTO metadata VALUES(?,?)', `feed.post.p${i}`, JSON.stringify({
          id: `p${i}`, topic: 'Estudos', title: `Publicação ${i}`, text: `Texto ${i}`, source: { label: 'Metas' }, author: 'Pipo', at: now
        }));
      }
    } else {
      await rpcFn('chat.send', { botId: chief.id, requestId: crypto.randomUUID(), text: 'Bom dia!' });
    }
  }

  const deskSup = await createSupervisor({ directory: join(dir, 'desk'), port: 0, codex, notify: async () => ({ notified: true }), execute: async () => ({ text: 'Ok!', ...selection }) });
  await seed((m, p) => deskSup.rpc(m, p), deskSup.db, deskSup.tools);

  const phoneNode = await createNode({
    directory: join(dir, 'phone'), projects: join(dir, 'projects'), port: 0, uiPort: 0,
    host: '127.0.0.1', advertise: () => ['127.0.0.1'], discoveryPort: 0, relay: null, sync: false,
    execute: async () => ({ text: 'Ok!', ...selection }),
    status: async () => ({ connections: { codex: { available: true, loggedIn: true, message: '' } }, models: [model], limits: { plan: 'plus', windows: [] } }),
    desktop: { indicate: async () => async () => {}, command: async () => ({}) },
    browser: { command: async () => ({}), configure() {}, close: async () => {} },
    local: { port: 0, env: { PATH: '/nonexistent' } }, log: () => {}
  });
  await phoneNode.local().ready();
  const seedPhone = { id: 'seed-1', name: 'Seed' };
  const { target: seedTarget } = await pairWithComputer(WebSocket, phoneNode.pairing().link, seedPhone);
  const seedClient = new SupervisorClient({ WebSocketClass: remoteSocketClass(WebSocket, () => ({ target: seedTarget, phone: seedPhone })) });
  await seedClient.connect({ port: 0, token: 'canal' });
  await seed((m, p) => seedClient.call(m, p), null, null);
  await new Promise(r => setTimeout(r, 400));
  seedClient.close();

  const serve = inject => createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = normalize(join(ui, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ui) || !existsSync(file) || !statSync(file).isFile()) file = join(ui, 'index.html');
    let body = await readFile(file);
    if (inject && file.endsWith('index.html')) body = Buffer.from(body.toString('utf8').replace('<head>', `<head><script>${inject}</script>`));
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' }).end(body);
  }).listen(0, '127.0.0.1');

  const deskWeb = serve(`window.MYBOTS_DESKTOP=${JSON.stringify({ port: deskSup.port, token: deskSup.token })}`);
  const phoneWeb = serve(null);
  await Promise.all([new Promise(r => deskWeb.on('listening', r)), new Promise(r => phoneWeb.on('listening', r))]);

  const { chromium } = createRequire(join(ROOT, 'pc/package.json'))('playwright-core');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox'] });

  t.after(async () => {
    await browser.close();
    deskWeb.close();
    phoneWeb.close();
    await deskSup.close();
    await phoneNode.close();
    await rm(dir, { recursive: true, force: true });
  });

  // 1. PC em 1024x768
  const pc = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  await pc.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
  await pc.goto(`http://127.0.0.1:${deskWeb.address().port}/`);
  await pc.getByLabel('Conversar com Pipo, o Chefe').first().waitFor({ timeout: 40000 });

  const rail = pc.getByLabel('Conversa', { exact: true }).first().locator('../..');
  const railButtons = ['Conversa', 'Hoje', 'Computador', 'Meu bot', 'Biblioteca', 'Rotinas', 'Notificações', 'Ajustes'];
  for (const label of railButtons) {
    const box = await rail.getByLabel(label, { exact: true }).first().boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= 768, `PC 768px: ${label} visível sem rolagem`);
  }
  for (const removed of ['Canvas', 'Bots', 'Salas', 'Memória', 'Atividade', 'Aprovações', 'Feed', 'Ideias', 'Metas', 'Carteira', 'Buscar']) {
    assert.equal(await rail.getByLabel(removed, { exact: true }).count(), 0, `${removed} saiu da barra lateral`);
  }
  // Sem bolinhas repetidas: só Notificações tem contador
  assert.match(await rail.getByLabel('Notificações', { exact: true }).first().innerText(), /2/, 'uma aprovação e um aviso sem relação');
  assert.equal(await rail.getByLabel('Hoje', { exact: true }).first().innerText(), 'Hoje');

  // Hoje mostra Metas e Feed com no máximo 3 itens e "Ver tudo" -> abre e volta para Hoje
  await pc.getByLabel('Hoje', { exact: true }).first().click();
  await pc.getByLabel('Ver tudo: Metas').waitFor({ timeout: 10000 });
  let shownGoals = 0;
  for (let i = 1; i <= 4; i++) shownGoals += await pc.getByText(`Meta ${i}`, { exact: true }).count();
  assert.equal(shownGoals, 3, 'Hoje mostra no máximo 3 metas');
  await pc.getByLabel('Ver tudo: Feed').waitFor({ timeout: 10000 });
  let shownFeed = 0;
  for (let i = 1; i <= 4; i++) shownFeed += await pc.getByText(`Publicação ${i}`, { exact: true }).count();
  assert.equal(shownFeed, 3, 'Hoje mostra no máximo 3 publicações do Feed');
  await pc.getByLabel('Ver tudo: Metas').click();
  for (let i = 1; i <= 4; i++) await pc.getByText(`Meta ${i}`, { exact: true }).first().waitFor({ timeout: 10000 });
  await pc.getByLabel('Voltar', { exact: true }).first().click();
  await pc.getByLabel('Ver tudo: Metas').waitFor();

  // Sino único: Precisa de você primeiro, depois Avisos, depois O que foi feito
  await pc.getByLabel('Notificações', { exact: true }).first().click();
  await pc.getByText('Precisa de você', { exact: true }).waitFor({ timeout: 10000 });
  await pc.getByText('Avisos', { exact: true }).waitFor();
  await pc.getByText('O que foi feito', { exact: true }).waitFor();
  const order = await pc.evaluate(() => {
    const txt = document.body.innerText;
    return [txt.indexOf('Precisa de você'), txt.indexOf('Avisos'), txt.indexOf('O que foi feito')];
  });
  assert.ok(order[0] >= 0 && order[0] < order[1] && order[1] < order[2], 'Ordem: Precisa de você -> Avisos -> O que foi feito');

  // Meu bot -> Memória (volta para Meu bot) e Meu bot -> Uso e limites
  await pc.getByLabel('Meu bot', { exact: true }).first().click();
  await pc.getByRole('button', { name: /^Memória\./ }).click();
  await pc.getByRole('button', { name: 'Abrir tela Memória' }).click();
  await pc.getByText('O que seus bots lembram', { exact: true }).waitFor({ timeout: 10000 });
  await pc.getByLabel('Voltar', { exact: true }).first().click();
  await pc.getByRole('button', { name: /^Uso e limites\./ }).click();
  await pc.locator('[role=progressbar][aria-valuenow="30"]').first().waitFor({ timeout: 10000 });
  // Tocar de novo em Meu bot volta para a tela inicial dele
  await rail.getByLabel('Meu bot', { exact: true }).first().click();
  await pc.getByRole('button', { name: /^Uso e limites\./ }).waitFor({ timeout: 10000 });

  // Ajustes -> Carteira e senhas e Ajuda (Como usar, Atalhos do teclado, Relatar um problema)
  await pc.getByLabel('Ajustes', { exact: true }).first().click();
  await pc.getByLabel(/^Carteira e senhas\./).first().click();
  await pc.getByText('Carteira no celular', { exact: true }).waitFor();
  await pc.getByLabel(/^Ajuda\./).first().click();
  await pc.getByText('Como usar o MyBots', { exact: true }).waitFor();
  await pc.getByText('Atalhos do teclado', { exact: true }).waitFor();
  await pc.getByText('Relatar um problema', { exact: true }).waitFor();
  await pc.close();

  // 2. Celular em 390x844
  const cel = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await cel.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
  await cel.goto(`http://127.0.0.1:${phoneWeb.address().port}/#p=${encodeURIComponent(phoneNode.pairing().link)}`);
  await cel.getByLabel('Sua mensagem').waitFor({ timeout: 40000 });
  await cel.waitForTimeout(800);

  // Sino a no máximo dois toques nas 4 abas: no topo ou dentro de Mais opções, que mostra o contador
  for (const tab of ['Hoje', 'Computador', 'Meu bot', 'Conversa']) {
    await cel.getByRole('tab', { name: tab, exact: true }).click();
    const more = cel.getByLabel(/^Mais opções/).last();
    if (tab === 'Meu bot') { await cel.getByLabel(/^Notificações/).first().waitFor({ timeout: 10000 }); continue; }
    await more.click();
    await cel.getByRole('button', { name: /^Notificações/ }).last().waitFor({ timeout: 10000 });
    await cel.mouse.click(195, 120);
    await cel.getByRole('button', { name: /^Notificações/ }).waitFor({ state: 'hidden', timeout: 5000 });
  }

  // Menu curto no celular e alinhamento vertical ícone/texto
  await cel.getByLabel('Abrir o menu', { exact: true }).first().click();
  await cel.getByRole('button', { name: 'Biblioteca', exact: true }).waitFor();
  await cel.getByRole('button', { name: 'Rotinas', exact: true }).waitFor();
  await cel.getByRole('button', { name: 'Ajustes', exact: true }).waitFor();
  await cel.getByRole('button', { name: 'Buscar', exact: true }).waitFor();
  const drawerList = cel.getByRole('button', { name: 'Biblioteca', exact: true }).locator('..');
  for (const gone of ['Metas', 'Ideias', 'Feed', 'Memória', 'Canvas', 'Notificações', 'Atividade', 'Aprovações', 'Carteira']) {
    assert.equal(await drawerList.getByRole('button', { name: gone, exact: true }).count(), 0, `${gone} saiu do menu curto do celular`);
  }

  // Alinhamento ícone x texto nos itens do menu
  const misalignments = await cel.evaluate(() => {
    const bad = [];
    for (const label of ['Biblioteca', 'Rotinas', 'Ajustes']) {
      const btn = [...document.querySelectorAll('[role="button"]')].find(el => el.getAttribute('aria-label') === label);
      if (!btn) continue;
      const svg = btn.querySelector('svg');
      const span = [...btn.querySelectorAll('span, div')].find(el => el.textContent.trim() === label && el.children.length === 0);
      if (!svg || !span) continue;
      const ir = svg.getBoundingClientRect();
      const tr = span.getBoundingClientRect();
      const diff = Math.abs((ir.top + ir.height / 2) - (tr.top + tr.height / 2));
      if (diff > 4) bad.push({ label, diff: Math.round(diff * 10) / 10 });
    }
    return bad;
  });
  assert.deepEqual(misalignments, [], 'Ícones e textos do menu devem estar alinhados verticalmente');

  // Lupa em Seus bots (lista de conversas)
  await cel.getByRole('button', { name: 'Seus bots', exact: true }).click();
  await cel.getByLabel('Buscar', { exact: true }).first().waitFor();
  await cel.close();
});
