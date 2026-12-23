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
import { randomUUID } from 'node:crypto';
import { WebSocket } from '../supervisor/node_modules/ws/wrapper.mjs';
import { createSupervisor } from '../supervisor/index.mjs';
import { createNode } from '../pc/server.mjs';
import { pairWithComputer, remoteSocketClass } from '../mobile/pc-client.js';
import { SupervisorClient } from '../mobile/supervisor-client.js';
import { PHONE_PALETTES } from '../mobile/palettes.js';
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

test('Meu bot agrupa em Identidade, O que ele sabe e Como trabalha sem esconder nenhum item', () => {
  const host = tag => ({ children, accessibilityRole, accessibilityLabel }) =>
    React.createElement(tag, { role: accessibilityRole, 'aria-label': accessibilityLabel }, children);
  const rn = {
    View: host('div'), Text: host('span'), Pressable: host('button'), ScrollView: host('main'),
    BackHandler: { addEventListener: () => ({ remove: () => {} }) },
    Platform: { OS: 'android' }, useWindowDimensions: () => ({ width: 390, height: 844 })
  };
  const theme = { C: PHONE_PALETTES.dark, F: {}, themed: fn => fn(), Icon: () => null };
  const data = {
    bots: [
      { id: 'c1', name: 'Pipo', isChief: true, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-12T10:00:00Z' },
      { id: 'b2', name: 'Clara', createdAt: '2026-12-02T10:00:00Z', updatedAt: '2026-12-12T10:00:00Z' }
    ],
    active: [], approvals: [], decisions: [], routines: [], style: ['Direto'],
    initiative: { morningOn: true, roundsOn: true, rounds: ['11:00'] }
  };
  const modules = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn,
    '../desktop': { desktop: null }, '../theme': theme, '../styles': { TOP: 0 },
    './PhoneTop': { PhoneTab: React.createContext(null), PageTitle: ({ children }) => React.createElement('h1', null, children) },
    './Motion': { PressScale: rn.Pressable },
    './ScreenFade': { useEdgeBack() {} },
    './MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) },
    '../state/useStore': { useStore: sel => sel({ data }) }, '../state/store': { selectHome: x => x.data },
    '../components/shared': { Avatar: () => null, claudeName: () => 'Claude' },
    '../mascot-state': { botStateInfo: () => ({ state: 'idle', label: 'conectado' }) },
    '../components/MyBotViews': { VisualView: () => null, StyleView: () => null, BrainView: () => null, BotMemoryView: () => null, DiaryView: () => null, InitiativeView: () => null, UsageView: () => null },
    '../../lib/mimo.mjs': { FACE_COLORS: [['#34C9A8', 'Água']], botColor: () => '#34C9A8' }
  };
  const load = rel => {
    const exports = {};
    runInNewContext(compile(rel), { exports, require: id => modules[id] });
    return exports;
  };
  modules['../components/kit'] = load('components/kit.js');
  const { MyBotScreen } = load('screens/MyBot.js');
  const html = renderToStaticMarkup(React.createElement(MyBotScreen, {
    loadDiary: async () => null, onMenu() {}, onProfile() {}, onTeam() {}, onSettings() {}
  }));
  assert.match(html, /Identidade.*Visual.*Jeito de ser.*Cérebro.*O que ele sabe.*Memória.*Diário.*Conectores.*Como trabalha.*Quando ele fala primeiro.*Rotinas.*Uso e limites.*Seus bots.*Ajustes/s);
});

test('Sino: cartão abre ao tocar, Responder visível e restante no menu sem 3 botões inline', async () => {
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
  const presses = {};
  const host = tag => ({ children, accessibilityRole, accessibilityLabel, accessibilityState, onPress, disabled }) => {
    if (onPress && accessibilityLabel && !disabled) presses[accessibilityLabel] = onPress;
    return React.createElement(tag, { role: accessibilityRole, 'aria-label': accessibilityLabel, 'aria-expanded': accessibilityState?.expanded }, children);
  };
  const rn = { View: host('div'), Text: host('span'), Pressable: host('button'), ScrollView: host('section'), TextInput: host('input') };
  const theme = { C: PHONE_PALETTES.dark, F: {}, themed: fn => fn(), Icon: ({ name }) => React.createElement('i', { 'data-icon': name }) };
  const modules = {
    react: hooks, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn,
    '../desktop': { desktop: null }, '../theme': theme,
    '../components/shared': { Avatar: () => null, ApprovalCard: () => null },
    '../components/Message': { DecisionCard: () => null },
    '../components/Activity': { ActivityFeed: () => null, ApprovalHistory: () => null },
    '../components/Motion': { PressScale: rn.Pressable }, '../components/MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) },
    '../components/kit': {
      TopBar: ({ title }) => React.createElement('h1', null, title),
      RoundButton: ({ label, onPress }) => { if (label && onPress) presses[label] = onPress; return React.createElement('button', { 'aria-label': label }); },
      Card: host('section'), Heading: host('h2'), Note: host('p'), Page: host('main'), LoadingCard: host('div')
    }
  };
  const exports = {};
  runInNewContext(compile('screens/Notifications.js'), { exports, require: id => modules[id], globalThis: {} });

  const opened = [], reads = [];
  const props = {
    data: { bots: [{ id: 'b1', name: 'Clara' }] },
    call: async (m, p) => { reads.push([m, p]); return {}; },
    initialItems: [{ id: 'n1', botId: 'b1', botName: 'Clara', title: 'Clara', text: 'Terminei a lista.', canReply: true, createdAt: new Date().toISOString(), readAt: null }],
    onBack() {},
    onOpenBot: id => opened.push(id)
  };
  const render = () => { slot = 0; effectSlot = 0; queued = []; return renderToStaticMarkup(React.createElement(exports.NotificationsScreen, props)); };

  const html = render();
  assert.match(html, /aria-label="Abrir Clara"/);
  assert.match(html, /aria-label="Responder Clara"/);
  assert.match(html, /aria-label="Mais opções de Clara"/);
  assert.doesNotMatch(html, /Marcar como lida/, 'Marcar como lida começa escondido no menu');
  assert.doesNotMatch(html, /Abrir conversa/, 'Abrir conversa fica no menu, não em botão solto');

  // Abre menu -> mostra Marcar como lida e Abrir conversa
  presses['Mais opções de Clara']();
  const menuHtml = render();
  assert.match(menuHtml, /Marcar como lida/);
  assert.match(menuHtml, /Abrir conversa/);

  await presses['Abrir Clara']();
  assert.deepEqual(opened, ['b1']);
  assert.ok(reads.some(([m, p]) => m === 'notices.read' && p.id === 'n1'));
});

test('Chromium: conferência visual em celular (390×844) e PC (1024×768 e 1440×900), temas claro e escuro, com dados e vazio', { skip: !hasChrome, timeout: 600000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mybots-r10-conf-'));
  const ui = join(dir, 'ui');
  await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], {
    cwd: join(ROOT, 'mobile'), timeout: 400000, maxBuffer: 1 << 26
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
    limits: async () => ({ plan: 'plus', windows: [{ key: 'five_hour', used: 25, resetsAt: Date.now() + 3600000 }] })
  };

  async function seed(rpcFn, db, tools, withData = true) {
    await rpcFn('person.update', { name: 'Augusto', theme: 'dark' });
    const chief = await rpcFn('bot.create', { name: 'Pipo', isChief: true, instructions: 'Coordena tudo.', access: 'ask', ...selection, face: { seed: 'Pipo', color: '#34C9A8' } });
    if (!withData) return { chief };
    const clara = await rpcFn('bot.create', { name: 'Clara', instructions: 'Organiza prazos.', access: 'ask', ...selection, face: { seed: 'Clara', color: '#8FA6FF' } });
    await rpcFn('room.create', { name: 'Faculdade', botIds: [chief.id, clara.id] });
    await rpcFn('goal.create', { area: 'carreira', title: 'Estudar Cálculo II', progress: 'Em dia', nextStep: 'Resolver lista', nextDate: '2026-12-20' });
    await rpcFn('memory.save', { topic: 'about', text: 'Prefere resumos diretos.' });
    if (db && tools) {
      const now = new Date().toISOString();
      db.appendMessage(chief.id, { id: randomUUID(), role: 'user', createdAt: now, text: 'Bom dia, Pipo!', status: 'complete' });
      db.appendMessage(chief.id, { id: randomUUID(), role: 'assistant', createdAt: now, text: 'Revise o envio pendente.', status: 'complete' });
      tools.routines.create(chief.id, { title: 'Resumo da manhã', instructions: 'Ler agenda.', trigger: { type: 'daily', time: '08:00', days: [1, 2, 3, 4, 5] } });
      const task = db.start(db.enqueue(chief.id, randomUUID(), 'Enviar e-mail para Marina', selection).id);
      db.run("INSERT INTO approvals VALUES(?,?,?,'pending',?)", 'ap-conf-1', task.id, 'h1', JSON.stringify({
        botId: chief.id, tool: 'email.send', title: 'Enviar e-mail para Marina',
        summary: 'Para: marina@exemplo.com\nAssunto: Reunião', reason: 'Confirmar horário',
        expiresAt: new Date(Date.now() + 3600000).toISOString()
      }));
      await tools.notify({ title: 'Clara', body: 'Terminei o resumo da semana.' }, { id: 'mybots-conf-1', botId: clara.id, canReply: true }).catch(() => {});
    } else {
      await rpcFn('chat.send', { botId: chief.id, requestId: randomUUID(), text: 'Bom dia!' });
    }
    return { chief, clara };
  }

  const deskSup = await createSupervisor({ directory: join(dir, 'desk-full'), port: 0, codex, notify: async () => ({ notified: true }), execute: async () => ({ text: 'Ok!', ...selection }) });
  await seed((m, p) => deskSup.rpc(m, p), deskSup.db, deskSup.tools, true);

  const deskEmpty = await createSupervisor({ directory: join(dir, 'desk-empty'), port: 0, codex, notify: async () => ({ notified: true }), execute: async () => ({ text: 'Ok!', ...selection }) });
  await seed((m, p) => deskEmpty.rpc(m, p), deskEmpty.db, deskEmpty.tools, false);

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
  const seedPhone = { id: 'seed-conf', name: 'Seed' };
  const { target } = await pairWithComputer(WebSocket, phoneNode.pairing().link, seedPhone);
  const client = new SupervisorClient({ WebSocketClass: remoteSocketClass(WebSocket, () => ({ target, phone: seedPhone })) });
  await client.connect({ port: 0, token: 'canal' });
  await seed((m, p) => client.call(m, p), null, null, true);
  await new Promise(r => setTimeout(r, 400));
  client.close();

  const serve = inject => createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = normalize(join(ui, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ui) || !existsSync(file) || !statSync(file).isFile()) file = join(ui, 'index.html');
    let body = await readFile(file);
    if (inject && file.endsWith('index.html')) body = Buffer.from(body.toString('utf8').replace('<head>', `<head><script>${inject}</script>`));
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' }).end(body);
  }).listen(0, '127.0.0.1');

  const deskWeb = serve(`window.MYBOTS_DESKTOP=${JSON.stringify({ port: deskSup.port, token: deskSup.token })}`);
  const deskEmptyWeb = serve(`window.MYBOTS_DESKTOP=${JSON.stringify({ port: deskEmpty.port, token: deskEmpty.token })}`);
  const phoneWeb = serve(null);
  await Promise.all([
    new Promise(r => deskWeb.on('listening', r)),
    new Promise(r => deskEmptyWeb.on('listening', r)),
    new Promise(r => phoneWeb.on('listening', r))
  ]);

  const { chromium } = createRequire(join(ROOT, 'pc/package.json'))('playwright-core');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox'] });

  t.after(async () => {
    await browser.close();
    deskWeb.close();
    deskEmptyWeb.close();
    phoneWeb.close();
    await deskSup.close();
    await deskEmpty.close();
    await phoneNode.close();
    await rm(dir, { recursive: true, force: true });
  });

  const checkLayout = async (page, label) => {
    await page.waitForTimeout(260);
    const res = await page.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth
    }));
    assert.equal(res.overflowX, false, `${label}: sem rolagem horizontal (${res.sw} <= ${res.cw})`);
  };

  // 1. PC 1440x900 e 1024x768 (claro e escuro): corte de repetições, abas do painel sem corte, Sino com menu e Ajustes limpo
  for (const [vpName, vp, theme] of [['1440', { width: 1440, height: 900 }, 'dark'], ['1440', { width: 1440, height: 900 }, 'light'], ['1024', { width: 1024, height: 768 }, 'dark']]) {
    await deskSup.rpc('person.update', { theme });
    const page = await browser.newPage({ viewport: vp });
    await page.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
    await page.goto(`http://127.0.0.1:${deskWeb.address().port}/`);
    await page.getByLabel('Conversar com Pipo, o Chefe').first().waitFor({ timeout: 40000 });
    await page.getByLabel('Conversar com Pipo, o Chefe').first().click();
    await page.getByText('Posso enviar e-mail para Marina?', { exact: true }).waitFor();
    await checkLayout(page, `pc-${vpName}-${theme}-conversa`);

    // Sem repetições na Conversa do PC (mantém o sino na barra)
    assert.equal(await page.getByText('Revisar 1 aprovação').count(), 0, `${vpName}: sem banner duplicado Revisar 1 aprovação`);
    assert.equal(await page.getByText(/1 esperando você/).count(), 0, `${vpName}: sem 1 esperando você repetido`);
    assert.equal(await page.getByText('Esperando sua aprovação', { exact: true }).count(), 0, `${vpName}: sem card redundante abaixo da aprovação`);
    assert.equal(await page.getByText(/1 espera você/).count(), 0, `${vpName}: sem contador de pendência na lista de conversas`);
    assert.equal((await page.getByLabel('Painel do bot').first().innerText()).trim(), '', `${vpName}: botão do painel sem contador repetido`);

    // Aba "Aprovações" inteira (sem "Aprova...")
    const tabMetrics = await page.getByRole('tab', { name: 'Aprovações', exact: true }).evaluate(el => {
      const span = [...el.querySelectorAll('span, div')].find(n => n.textContent.trim() === 'Aprovações') || el;
      return { sw: span.scrollWidth, cw: span.clientWidth };
    });
    assert.ok(tabMetrics.sw <= tabMetrics.cw + 2, `${vpName}: aba Aprovações não deve truncar (${tabMetrics.sw} <= ${tabMetrics.cw})`);

    // Compositor em uma linha também em 1024x768
    const composerBox = await page.locator('[data-desktop-composer="true"]').boundingBox();
    assert.ok(composerBox && composerBox.height <= 70, `${vpName}: compositor em uma linha (${Math.round(composerBox?.height || 0)} px)`);

    // Sino: cartão sem 3 botões; Responder visível, resto no menu
    await page.getByLabel('Notificações', { exact: true }).first().click();
    await page.getByText('Terminei o resumo da semana.', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Responder Clara', exact: true }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Marcar aviso de Clara como lido', exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Mais opções de Clara', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Marcar aviso de Clara como lido', exact: true }).waitFor();
    await checkLayout(page, `pc-${vpName}-${theme}-sino`);

    // Meu bot com os 3 grupos
    await page.getByLabel('Meu bot', { exact: true }).first().click();
    for (const h of ['Identidade', 'O que ele sabe', 'Como trabalha']) await page.getByText(h, { exact: true }).first().waitFor();
    await checkLayout(page, `pc-${vpName}-${theme}-meu-bot`);

    // Ajustes em ordem de uso, sem duplicar Novidades/Ajuda nem Senhas/Carteira
    await page.getByLabel('Ajustes', { exact: true }).first().click();
    await page.getByLabel(/^Geral/).first().waitFor();
    assert.equal(await page.getByText('Novidades', { exact: true }).count(), 0);
    assert.equal(await page.getByText('Seu nome', { exact: true }).count(), 1, 'Seu nome aparece uma vez só na tela Geral');
    await checkLayout(page, `pc-${vpName}-${theme}-ajustes`);
    await page.close();
  }

  // 2. PC vazio (1440x900)
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
    await page.goto(`http://127.0.0.1:${deskEmptyWeb.address().port}/`);
    await page.getByLabel('Conversar com Pipo, o Chefe').first().waitFor({ timeout: 40000 });
    await page.getByLabel('Conversar com Pipo, o Chefe').first().click();
    await page.getByText('Criar uma rotina', { exact: true }).waitFor();
    await checkLayout(page, 'pc-1440-vazio-conversa');
    await page.getByLabel('Notificações', { exact: true }).first().click();
    await page.getByText('Tudo em dia por aqui', { exact: true }).waitFor();
    await checkLayout(page, 'pc-1440-vazio-sino');
    await page.close();
  }

  // 3. Celular 390x844 (escuro e claro)
  for (const theme of ['dark', 'light']) {
    const c = new SupervisorClient({ WebSocketClass: remoteSocketClass(WebSocket, () => ({ target, phone: seedPhone })) });
    await c.connect({ port: 0, token: 'canal' });
    await c.call('person.update', { theme });
    c.close();

    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
    await page.goto(`http://127.0.0.1:${phoneWeb.address().port}/#p=${encodeURIComponent(phoneNode.pairing().link)}`);
    await page.getByLabel('Sua mensagem').waitFor({ timeout: 40000 });
    await checkLayout(page, `cel-${theme}-conversa`);

    await page.getByRole('tab', { name: 'Hoje', exact: true }).click();
    await checkLayout(page, `cel-${theme}-hoje`);

    await page.getByRole('tab', { name: 'Meu bot', exact: true }).click();
    for (const h of ['Identidade', 'O que ele sabe', 'Como trabalha']) await page.getByText(h, { exact: true }).first().waitFor();
    await checkLayout(page, `cel-${theme}-meu-bot`);

    await page.getByLabel('Abrir o menu', { exact: true }).first().click();
    await page.getByRole('button', { name: 'Ajustes', exact: true }).last().click();
    await page.getByLabel(/^Geral/).first().waitFor();
    assert.equal(await page.getByText('Novidades', { exact: true }).count(), 0);
    await checkLayout(page, `cel-${theme}-ajustes`);
    await page.close();
  }
});
