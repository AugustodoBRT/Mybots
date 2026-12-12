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
import { createSupervisor } from '../supervisor/index.mjs';
import { createNode } from '../pc/server.mjs';
import { pairWithComputer, remoteSocketClass } from '../mobile/pc-client.js';
import { SupervisorClient } from '../mobile/supervisor-client.js';
import { WebSocket } from '../supervisor/node_modules/ws/wrapper.mjs';
import { PHONE_PALETTES } from '../mobile/palettes.js';
import { APP_VERSION } from '../mobile/changelog.js';
import { appStore } from '../mobile/state/store.js';
import {
  regularRooms,
  sideChatsOf,
  defaultSideTitle,
  sideDeleteCopy,
  createSideChat,
  renameSideChat,
  deleteSideChat,
  sendSimulatedSideMessage,
  resetSimulatedSideChats
} from '../mobile/state/side-chats.js';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const React = require('react');
const babel = require('@babel/core');
const { renderToStaticMarkup } = require('react-dom/server');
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

test('novos arquivos e telas alteradas seguem português, sem referências soltas e sem botões falsos', () => {
  const parser = require('@babel/parser');
  const traverse = require('@babel/traverse').default;
  const globals = new Set([
    'undefined', 'require', 'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
    'Promise', 'Date', 'Math', 'Number', 'Boolean', 'String', 'Array', 'Object', 'Intl', 'Set', 'Map',
    'Error', 'RegExp', 'JSON', 'globalThis', 'document', 'URL', 'ResizeObserver'
  ]);
  const ENGLISH = /\b(Loading|Cancel|Save|Settings|Search|Delete|Close|Back|Next|Send|Edit|Profile|Wallet|Activity|Message|Actions|Overlay|Approval|Transaction|Command Bar|Online|Offline|Submit|Remove|Add|Skip|Welcome|Finish|Side Chat)\b/;

  for (const rel of [
    'state/side-chats.js',
    'components/SideChats.js',
    'components/Drawer.js',
    'components/DesktopShell.js',
    'screens/Room.js',
    'screens/Computer.js',
    'components/ComputerViews.js'
  ]) {
    const code = readFileSync(join(ROOT, 'mobile', rel), 'utf8');
    const ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
    const missing = new Set();
    traverse(ast, {
      ReferencedIdentifier(path) {
        if (!path.scope.hasBinding(path.node.name) && !globals.has(path.node.name)) missing.add(path.node.name);
      }
    });
    assert.deepEqual([...missing], [], `${rel} sem identificadores soltos`);
    const shown = [...code.matchAll(/>([^<>{}=]*[A-Za-zÀ-ú][^<>{}=]*)</g)].map(m => m[1].trim()).filter(Boolean)
      .concat([...code.matchAll(/(?:label|title|placeholder|accessibilityLabel|subtitle)="([^"]+)"/g)].map(m => m[1]));
    for (const text of shown) assert.ok(!ENGLISH.test(text), `${rel}: texto em inglês "${text}"`);
    assert.ok(!/textTransform:\s*'uppercase'/.test(code), `${rel}: uppercase`);
    assert.ok(![...code.matchAll(/letterSpacing:\s*(-?[\d.]+)/g)].some(m => Number(m[1]) >= 0.5), `${rel}: letterSpacing`);
  }

  const computerSrc = readFileSync(join(ROOT, 'mobile/screens/Computer.js'), 'utf8');
  const computerViewsSrc = readFileSync(join(ROOT, 'mobile/components/ComputerViews.js'), 'utf8');
  assert.doesNotMatch(computerSrc, /Assumir controle|ScreenArtwork|ControlView/);
  assert.doesNotMatch(computerViewsSrc, /ScreenArtwork|ControlView|Arraste para mover o mouse/);
});

test('side-chats helper separa laterais de salas, cria/renomeia/apaga em modo simulado e usa RPCs reais quando disponíveis', async () => {
  resetSimulatedSideChats();
  appStore.setData({
    bots: [{ id: 'b1', name: 'Pipo', isChief: true }, { id: 'b2', name: 'Clara' }],
    rooms: [
      { id: 'r1', name: 'Equipe', botIds: ['b1', 'b2'], updatedAt: '2026-12-12T01:00:00Z' },
      { id: 's1', name: 'Viagem', botIds: ['b1'], side: true, updatedAt: '2026-12-12T02:00:00Z' },
      { id: 's2', name: 'Provas', botIds: ['b2'], side: true, updatedAt: '2026-12-12T03:00:00Z' }
    ]
  });

  const data = appStore.getSnapshot().data;
  assert.deepEqual(regularRooms(data.rooms).map(r => r.id), ['r1']);
  assert.deepEqual(sideChatsOf(data.rooms, 'b1').map(r => r.id), ['s1']);
  assert.deepEqual(sideChatsOf(data.rooms, 'b2').map(r => r.id), ['s2']);
  assert.equal(defaultSideTitle('   Planejar   férias de   julho no sul  '), 'Planejar férias de julho no sul');
  assert.equal(defaultSideTitle(''), 'Nova conversa');
  assert.match(sideDeleteCopy('Viagem', 'Pipo'), /todas as mensagens.*sessão da IA.*principal com Pipo continua/s);

  // Fallback simulado quando o supervisor ainda não tem side.*
  const unsupported = async () => { throw new Error('Método desconhecido'); };
  const created = await createSideChat(unsupported, async () => {}, { botId: 'b1', title: '' });
  assert.equal(created.side, true);
  assert.equal(created.name, 'Nova conversa');
  assert.equal(created.simulated, true);

  sendSimulatedSideMessage(created.id, 'Quero organizar a mala para Curitiba', { id: 'b1', name: 'Pipo' });
  const afterSend = appStore.getSnapshot().data.rooms.find(r => r.id === created.id);
  assert.equal(afterSend.name, 'Quero organizar a mala para Curitiba');
  assert.equal(afterSend.messageCount, 2);

  await renameSideChat(unsupported, async () => {}, created.id, 'Mala para Curitiba');
  assert.equal(appStore.getSnapshot().data.rooms.find(r => r.id === created.id).name, 'Mala para Curitiba');

  await deleteSideChat(unsupported, async () => {}, created.id);
  assert.equal(appStore.getSnapshot().data.rooms.some(r => r.id === created.id), false);

  // Quando os RPCs existem no supervisor (após junção com Codex), eles são chamados direto
  const rpcLog = [];
  const realCall = async (method, params) => {
    rpcLog.push([method, params]);
    if (method === 'side.create') return { id: 'real-side-1', name: params.title || 'Assunto', botIds: [params.botId], side: true };
    return { ok: true };
  };
  let reloaded = 0;
  const real = await createSideChat(realCall, async () => { reloaded++; }, { botId: 'b1', title: 'Orçamento' });
  assert.equal(real.id, 'real-side-1');
  await renameSideChat(realCall, async () => { reloaded++; }, 'real-side-1', 'Orçamento 2027');
  await deleteSideChat(realCall, async () => { reloaded++; }, 'real-side-1');
  assert.deepEqual(rpcLog, [
    ['side.create', { botId: 'b1', title: 'Orçamento' }],
    ['side.rename', { id: 'real-side-1', title: 'Orçamento 2027' }],
    ['side.delete', { id: 'real-side-1' }]
  ]);
  assert.equal(reloaded, 3);
  resetSimulatedSideChats();
});

test('RoomScreen renderiza conversa lateral com assunto no topo, Voltar à principal e sem barra de @', () => {
  const presses = {};
  const host = tag => ({ children, accessibilityRole, accessibilityLabel, onPress, style, ...rest }) => {
    if (onPress && accessibilityLabel) presses[accessibilityLabel] = onPress;
    return React.createElement(tag, { role: accessibilityRole, 'aria-label': accessibilityLabel, ...rest }, children);
  };
  const C = PHONE_PALETTES.dark;
  const rn = {
    View: host('div'),
    Text: host('span'),
    Pressable: host('button'),
    ScrollView: host('div'),
    FlatList: ({ data, ListEmptyComponent, ListHeaderComponent, renderItem }) => React.createElement(
      'section',
      null,
      ListHeaderComponent,
      data.length ? data.map((item, i) => React.createElement('div', { key: item.id || i }, renderItem({ item }))) : ListEmptyComponent
    ),
    Platform: { OS: 'web' },
    useWindowDimensions: () => ({ width: 390, height: 844 }),
    StyleSheet: { create: x => x }
  };
  const theme = { C, F: { r: 'r', m: 'm', s: 's', b: 'b', x: 'x' }, themed: fn => fn(), Icon: ({ name }) => React.createElement('i', { 'data-icon': name }) };
  const storeState = {
    data: {
      bots: [{ id: 'b1', name: 'Pipo', isChief: true, color: 'green' }],
      rooms: [{ id: 's1', name: 'Viagem de julho', botIds: ['b1'], side: true, active: [], activeTasks: [] }],
      models: [],
      approvals: [],
      tasks: [],
      active: [],
      presence: {}
    },
    chats: { s1: { messages: [], more: false } },
    drafts: {},
    draftKeys: {}
  };
  const modules = {
    react: { ...React, useState: init => [typeof init === 'function' ? init() : init, () => {}], useMemo: fn => fn(), useEffect() {}, useRef: v => ({ current: v }) },
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': rn,
    '../theme': theme,
    '../styles': { styles: new Proxy({}, { get: () => ({}) }), BOTTOM: 0 },
    '../desktop': { desktop: false, pwa: false, readingColumn: {} },
    '../keyboard': { KeyboardArea: ({ children }) => React.createElement('div', null, children) },
    '../native': { pickFile: async () => null },
    '../next-step': { mergeNextStepDraft: (a, b) => a + b, nextStepDraft: () => '' },
    '../state/conversation-memory': { memoryMenu: () => [], useConversationMemory: () => ({ memoryless: false, canChange: false, busy: false }) },
    '../state/useStore': { useStore: sel => sel(storeState) },
    '../state/store': {
      selectConversation: key => s => ({
        room: { ...s.data.rooms[0], messages: s.chats[key]?.messages || [] },
        data: s.data,
        drafts: s.drafts,
        draftKeys: s.draftKeys,
        more: false
      })
    },
    '../components/Conversation': { ApprovalPrompt: () => null, AttachSheet: () => null },
    '../components/Report': { reportOpen: () => false },
    '../components/Message': { Message: ({ message }) => React.createElement('div', null, message.text) },
    '../RichMessage': { FileChip: () => null },
    '../components/MessageActions': { Actionable: ({ children }) => children, MessageActionSheet: () => null, quoteOf: () => '' },
    '../components/shared': {
      useLiveCallback: fn => fn,
      useStickyScroll: () => ({ scroll: { current: null }, toEnd() {}, away: false, props: {} }),
      nativeMessage: e => String(e),
      IconButton: ({ label, onPress }) => { if (onPress && label) presses[label] = onPress; return React.createElement('button', { 'aria-label': label }); },
      RoomFaces: () => React.createElement('span', { 'data-room-faces': '1' }),
      Dots: () => null,
      EarlierButton: () => null,
      Avatar: ({ bot }) => React.createElement('span', { 'data-avatar': bot?.name }),
      offline: () => false,
      HUE_OF: () => '#34C9A8',
      ToEndButton: () => null,
      Composer: ({ placeholder }) => React.createElement('input', { placeholder })
    }
  };
  const exp = {};
  runInNewContext(compile('screens/Room.js'), { exports: exp, require: id => modules[id], setTimeout, clearTimeout, globalThis: {} });

  let backed = 0, edited = 0;
  const html = renderToStaticMarkup(React.createElement(exp.RoomScreen, {
    room: storeState.data.rooms[0],
    onBack: () => { backed++; },
    onEdit: () => { edited++; },
    onSend: async () => {},
    onCancel() {},
    onRespond() {},
    onPin() {},
    onReact() {},
    onDeleteMessage() {},
    onEarlier: async () => {},
    onFile() {}
  }));

  assert.match(html, /Viagem de julho/);
  assert.match(html, /Pipo · assunto separado/);
  assert.match(html, /aria-label="Voltar à principal \(Pipo\)"/);
  assert.match(html, /Principal/);
  assert.match(html, /aria-label="Opções da conversa"/);
  assert.match(html, /Escreva sobre este assunto…/);
  assert.doesNotMatch(html, /Sem @, todos os bots respondem/);
  assert.doesNotMatch(html, /data-room-faces/);

  presses['Voltar à principal (Pipo)']();
  presses['Opções da conversa']();
  assert.equal(backed, 1);
  assert.equal(edited, 1);
});

test('Chromium: conversas laterais no PC e celular (vazio, criar, 3+Ver todas, recolher, renomear, apagar) e Computador sem botão falso', { skip: !hasChrome, timeout: 600000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mybots-r11-'));
  const ui = join(dir, 'ui');
  await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], {
    cwd: join(ROOT, 'mobile'),
    timeout: 400000,
    maxBuffer: 1 << 26
  });

  const selection = { model: 'test', reasoningEffort: 'low' };
  const model = { ...selection, provider: 'codex', displayName: 'GPT-5', isDefault: true, efforts: ['low'], defaultEffort: 'low' };
  const codex = { status: async () => ({ available: true, loggedIn: true }), models: async () => [model], limits: async () => ({ plan: 'plus', windows: [] }) };

  const deskSup = await createSupervisor({ directory: join(dir, 'desk'), port: 0, codex, execute: async () => ({ text: 'Ok!', ...selection }) });
  await deskSup.rpc('person.update', { name: 'Augusto', theme: 'dark' });
  const deskChief = await deskSup.rpc('bot.create', { name: 'Pipo', isChief: true, ...selection });
  const deskClara = await deskSup.rpc('bot.create', { name: 'Clara', ...selection });
  await deskSup.rpc('room.create', { name: 'Faculdade', botIds: [deskChief.id, deskClara.id] });

  const phoneNode = await createNode({
    directory: join(dir, 'phone'),
    projects: join(dir, 'projects'),
    port: 0, uiPort: 0, host: '127.0.0.1', advertise: () => ['127.0.0.1'], discoveryPort: 0, relay: null, sync: false,
    execute: async () => ({ text: 'Ok!', ...selection }),
    status: async () => ({ connections: { codex: { available: true, loggedIn: true, message: '' } }, models: [model], limits: { plan: 'plus', windows: [] } }),
    desktop: { indicate: async () => async () => {}, command: async () => ({}) },
    browser: { command: async () => ({}), configure() {}, close: async () => {} },
    local: { port: 0, env: { PATH: '/nonexistent' } },
    log: () => {}
  });
  await phoneNode.local().ready();
  const seedPhone = { id: 'seed-1', name: 'Seed' };
  const { target: seedTarget } = await pairWithComputer(WebSocket, phoneNode.pairing().link, seedPhone);
  const seedClient = new SupervisorClient({ WebSocketClass: remoteSocketClass(WebSocket, () => ({ target: seedTarget, phone: seedPhone })) });
  await seedClient.connect({ port: 0, token: 'canal' });
  await seedClient.call('person.update', { name: 'Augusto', theme: 'dark' });
  await seedClient.call('bot.create', { name: 'Pipo', isChief: true, ...selection });
  await seedClient.call('bot.create', { name: 'Clara', ...selection });
  await new Promise(r => setTimeout(r, 300));
  seedClient.close();

  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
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

  const shotsDir = process.env.MYBOTS_R11_SHOTS || '';

  // 1. PC (1440x900): empty state (+ only), creating 4 side chats, max 3 + Ver todas, collapse, rename, delete, and Computador
  const pc = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const pcErrors = [];
  pc.on('pageerror', e => pcErrors.push(e.message));
  pc.on('console', m => { if (m.type() === 'error') pcErrors.push(m.text()); });
  await pc.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
  await pc.goto(`http://127.0.0.1:${deskWeb.address().port}/`);
  await pc.getByLabel('Conversar com Pipo, o Chefe').first().waitFor({ timeout: 40000 });

  // Sem laterais: apenas o + aparece para Pipo e Clara (sem botão de recolher laterais nem Ver todas)
  await pc.getByLabel('Nova conversa sobre um assunto com Pipo').waitFor();
  await pc.getByLabel('Nova conversa sobre um assunto com Clara').waitFor();
  assert.equal(await pc.getByLabel(/Recolher conversas laterais/).count(), 0);
  assert.equal(await pc.getByText(/Ver todas/).count(), 0);

  // Criar 4 conversas laterais com Pipo pelo +
  for (const subject of ['Assunto 1', 'Assunto 2', 'Assunto 3', 'Viagem de julho']) {
    await pc.getByLabel('Nova conversa sobre um assunto com Pipo').click();
    await pc.getByText('Nova conversa sobre um assunto', { exact: true }).waitFor();
    await pc.getByLabel('Assunto da conversa').fill(subject);
    await pc.getByRole('button', { name: 'Criar conversa', exact: true }).click();
    await pc.getByText(subject, { exact: true }).first().waitFor();
    await pc.getByText('Pipo · assunto separado', { exact: true }).first().waitFor();
  }

  // Tela da conversa lateral: assunto no topo + voltar à principal + enviar mensagem simulada
  await pc.getByLabel('Sua mensagem').fill('Vamos planejar os passeios');
  await pc.getByLabel('Enviar mensagem').click();
  await pc.getByText('Vamos planejar os passeios').first().waitFor();
  await pc.getByText('Conversa lateral simulada sobre “Viagem de julho”.').first().waitFor();

  // Máximo 3 à vista + Ver todas (4)
  await pc.getByLabel('Ver todas as conversas de Pipo').waitFor();
  assert.equal(await pc.getByLabel('Abrir assunto Assunto 1').count(), 0, 'a 4a conversa fica oculta até clicar Ver todas');
  if (shotsDir) { await pc.waitForTimeout(250); await pc.screenshot({ path: join(shotsDir, 'depois-pc-lateral.png') }); }

  await pc.getByLabel('Ver todas as conversas de Pipo').click();
  await pc.getByLabel('Abrir assunto Assunto 1').waitFor();
  await pc.getByLabel('Mostrar menos conversas de Pipo').click();
  assert.equal(await pc.getByLabel('Abrir assunto Assunto 1').count(), 0);

  // Recolher e expandir conversas laterais de Pipo
  await pc.getByLabel('Recolher conversas laterais de Pipo').click();
  assert.equal(await pc.getByLabel('Abrir assunto Viagem de julho').count(), 0);
  await pc.getByLabel('Expandir conversas laterais de Pipo').click();
  await pc.getByLabel('Abrir assunto Viagem de julho').waitFor();

  // Renomear pelo menu da conversa lateral
  await pc.getByLabel('Opções da conversa', { exact: true }).click();
  await pc.getByRole('button', { name: 'Renomear assunto', exact: true }).click();
  await pc.getByLabel('Novo assunto').fill('Viagem de agosto');
  await pc.getByRole('button', { name: 'Salvar', exact: true }).click();
  await pc.getByLabel('Abrir assunto Viagem de agosto').waitFor();

  // Voltar à conversa principal pelo botão claro no topo
  await pc.getByLabel('Voltar à principal (Pipo)').click();
  await pc.getByText(/Boa (manhã|tarde|noite|madrugada|dia), Augusto\.|Diga o que precisa/).first().waitFor();

  // Apagar conversa lateral (dizendo o que some)
  await pc.getByLabel('Opções da conversa Viagem de agosto').click();
  await pc.getByRole('button', { name: 'Apagar conversa', exact: true }).last().click();
  await pc.getByText(/todas as mensagens dela e a sessão da IA deste assunto serão apagadas/).first().waitFor();
  await pc.getByText(/A conversa principal com Pipo continua intacta/).first().waitFor();
  await pc.getByRole('button', { name: 'Apagar conversa', exact: true }).last().click();
  assert.equal(await pc.getByLabel('Abrir assunto Viagem de agosto').count(), 0);

  // Computador no PC: sem "Assumir controle", sem "Agora", com "Ver navegador ao vivo"
  await pc.getByLabel('Computador', { exact: true }).first().click();
  await pc.getByRole('button', { name: 'Ver navegador ao vivo', exact: true }).waitFor();
  assert.equal(await pc.getByText('Assumir controle', { exact: true }).count(), 0);
  assert.equal(await pc.getByText('Agora', { exact: true }).count(), 0);
  if (shotsDir) { await pc.waitForTimeout(250); await pc.screenshot({ path: join(shotsDir, 'depois-pc-computador.png') }); }
  await pc.getByRole('button', { name: 'Ver navegador ao vivo', exact: true }).click();
  await pc.getByText('Você digita a senha. O Pipo não vê.', { exact: true }).waitFor();
  assert.deepEqual(pcErrors, [], 'PC sem erros no console');
  await pc.close();

  // 2. Celular (390x844): Drawer -> "Conversas e salas", criar, abrir, voltar à principal, renomear, apagar e Computador
  const cel = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const celErrors = [];
  cel.on('pageerror', e => celErrors.push(e.message));
  cel.on('console', m => { if (m.type() === 'error') celErrors.push(m.text()); });
  await cel.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
  await cel.goto(`http://127.0.0.1:${phoneWeb.address().port}/#p=${encodeURIComponent(phoneNode.pairing().link)}`);
  await cel.getByLabel('Sua mensagem').waitFor({ timeout: 40000 });
  await cel.waitForTimeout(400);

  // Abrir menu e criar 4 conversas laterais para conferir limite de 3 + Ver todas
  await cel.getByLabel('Abrir o menu', { exact: true }).first().click();
  await cel.getByText('Conversas e salas', { exact: true }).last().waitFor();
  await cel.getByLabel('Nova conversa sobre um assunto com Pipo').waitFor();
  assert.equal(await cel.getByText(/Ver todas/).count(), 0);

  for (const subject of ['Item 1', 'Item 2', 'Item 3', 'Orçamento mensal']) {
    await cel.getByLabel('Nova conversa sobre um assunto com Pipo').click();
    await cel.getByLabel('Assunto da conversa').fill(subject);
    await cel.getByRole('button', { name: 'Criar conversa', exact: true }).click();
    await cel.getByText(subject, { exact: true }).first().waitFor();
    await cel.getByText('Pipo · assunto separado', { exact: true }).first().waitFor();
    if (subject !== 'Orçamento mensal') {
      await cel.getByLabel('Voltar à principal (Pipo)').click();
      await cel.getByLabel('Abrir o menu', { exact: true }).first().click();
    }
  }
  if (shotsDir) { await cel.waitForTimeout(250); await cel.screenshot({ path: join(shotsDir, 'depois-celular-lateral.png') }); }

  // Abrir menu novamente e verificar máximo 3 + Ver todas (4)
  await cel.getByLabel('Voltar à principal (Pipo)').click();
  await cel.getByLabel('Abrir o menu', { exact: true }).first().click();
  await cel.getByLabel('Ver todas as conversas de Pipo').waitFor();
  assert.equal(await cel.getByLabel('Item 1', { exact: true }).count(), 0);
  if (shotsDir) { await cel.waitForTimeout(250); await cel.screenshot({ path: join(shotsDir, 'depois-celular-menu.png') }); }
  await cel.getByLabel('Ver todas as conversas de Pipo').click();
  await cel.getByLabel('Item 1', { exact: true }).waitFor();

  // Apagar pelo menu do Drawer
  await cel.getByLabel('Opções da conversa Orçamento mensal').click();
  await cel.getByRole('button', { name: 'Apagar conversa', exact: true }).last().click();
  await cel.getByText(/todas as mensagens dela e a sessão da IA/).first().waitFor();
  await cel.getByRole('button', { name: 'Apagar conversa', exact: true }).last().click();
  await cel.getByLabel('Abrir o menu', { exact: true }).first().click();
  assert.equal(await cel.getByLabel('Orçamento mensal', { exact: true }).count(), 0);
  await cel.getByLabel('Fechar o menu', { exact: true }).click();

  // Computador no celular: sem "Assumir controle" nem "Agora", com "Ver navegador ao vivo"
  await cel.getByRole('tab', { name: 'Computador', exact: true }).click();
  await cel.getByRole('button', { name: 'Ver navegador ao vivo', exact: true }).waitFor();
  assert.equal(await cel.getByText('Assumir controle', { exact: true }).count(), 0);
  assert.equal(await cel.getByText('Agora', { exact: true }).count(), 0);
  if (shotsDir) { await cel.waitForTimeout(250); await cel.screenshot({ path: join(shotsDir, 'depois-celular-computador.png') }); }
  assert.deepEqual(celErrors, [], 'Celular sem erros no console');
  await cel.close();
});
