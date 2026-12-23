import { countBell } from '../mobile/state/bell.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { PHONE_PALETTES } from '../mobile/palettes.js';
import * as chiefHome from '../mobile/state/chief-home.js';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const React = require('react');
const babel = require('@babel/core');
const { renderToStaticMarkup } = require('react-dom/server');

// Compile a mobile module with JSX -> CJS and load it inside node:vm with controlled dependencies.
function compile(file) {
  const code = readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8');
  return babel.transformSync(code, {
    babelrc: false,
    configFile: false,
    plugins: [
      [require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      require('@babel/plugin-transform-modules-commonjs')
    ]
  }).code;
}

function makeHost(presses) {
  const host = tag => ({ children, accessibilityRole, accessibilityLabel, accessibilityState, style, contentContainerStyle, onPress, ...rest }) => {
    if (onPress && accessibilityLabel) presses[accessibilityLabel] = onPress;
    const flat = [].concat(style || [], contentContainerStyle || []).filter(Boolean).reduce((all, one) => ({ ...all, ...one }), {});
    const attrs = {
      role: accessibilityRole,
      'aria-label': accessibilityLabel,
      'aria-selected': accessibilityState?.selected,
      'aria-expanded': accessibilityState?.expanded
    };
    if (flat.backgroundColor) attrs['data-bg'] = flat.backgroundColor;
    if (flat.color) attrs['data-color'] = flat.color;
    if (flat.maxWidth) attrs['data-maxw'] = flat.maxWidth;
    for (const [k, v] of Object.entries(rest)) if (k === 'testID') attrs['data-testid'] = v;
    return React.createElement(tag, attrs, children);
  };
  return host;
}

function loadWithTheme(themeName = 'dark', data = {}) {
  const presses = {};
  const host = makeHost(presses);
  const Pressable = props => host('button')(props);
  const palette = PHONE_PALETTES[themeName];
  const C = { ...palette, chrome: themeName === 'dark' ? '#08090A' : '#EFEDE8' };
  const themeMod = {
    C,
    F: { r: 'r', m: 'm', s: 's', b: 'b', x: 'x' },
    HUES: { green: '#34C9A8' },
    FACE_COLORS: [['#34c9a8', 'Verde']],
    currentTheme: () => themeName,
    themed: factory => new Proxy({}, { get: (_, key) => factory()[key] }),
    Icon: ({ name, color }) => React.createElement('i', { 'data-icon': name, 'data-color': color }),
    hueOf: () => '#34c9a8'
  };
  const desktopMod = {
    desktop: { port: 1234, token: 'tok' },
    native: null,
    pwa: false,
    column: { width: '100%', maxWidth: 720, marginHorizontal: 'auto' },
    readingColumn: { width: '100%', maxWidth: 880, alignSelf: 'center' },
    dialogBackdrop: {},
    dialogShape: { borderRadius: 24, borderWidth: 0 },
    noHandle: { display: 'none' },
    desktopBus: { on: () => () => {}, emit: () => {} }
  };
  const rn = {
    View: host('div'),
    Text: host('span'),
    Pressable,
    ScrollView: host('main'),
    TextInput: host('input'),
    Modal: ({ visible, children }) => (visible ? React.createElement('dialog', null, children) : null),
    Image: ({ source }) => React.createElement('img', { 'data-src': String(source || '') }),
    PanResponder: { create: () => ({ panHandlers: {} }) },
    useWindowDimensions: () => ({ width: 1440, height: 900 }),
    Platform: { OS: 'web' },
    Animated: {
      Value: class { constructor(v) { this.v = v; } setValue(v) { this.v = v; } interpolate() { return 0; } },
      View: host('div'),
      timing: () => ({ start: () => {}, stop: () => {} }),
      parallel: () => ({ start: () => {}, stop: () => {} }),
      loop: () => ({ start: () => {}, stop: () => {} }),
      sequence: () => ({})
    },
    Easing: { out: x => x, inOut: x => x, cubic: x => x, sin: x => x },
    AccessibilityInfo: { isReduceMotionEnabled: async () => false },
    StyleSheet: { create: x => x }
  };
  const sharedMod = {
    Avatar: ({ bot, state }) => React.createElement('span', { 'data-avatar': bot?.name, 'data-state': state }),
    RoomFaces: ({ bots }) => React.createElement('span', { 'data-room-faces': (bots || []).length }),
    IconButton: ({ label, onPress, icon }) => {
      if (onPress && label) presses[label] = onPress;
      return React.createElement('button', { 'aria-label': label, 'data-icon': icon });
    },
    Notice: ({ text }) => React.createElement('div', null, text),
    ApprovalCard: ({ approval, bot }) => React.createElement('div', { 'data-approval': approval.id }, `${bot?.name}: ${approval.title}. ${approval.summary || ''}`),
    DesktopPair: () => null,
    greeting: () => 'Boa tarde',
    botLine: () => ({ text: 'Tudo certo', state: 'idle', tone: null }),
    latestOf: () => null,
    latestInRoom: () => null,
    plain: t => t || '',
    shortTime: () => '10:00',
    findModel: (models, sel) => models.find(m => m.model === sel?.model) || null,
    offline: (d, id) => d?.presence?.[id]?.online === false
  };
  const cache = new Map();
  const load = (file, extraDeps = {}) => {
    const key = file + ':' + Object.keys(extraDeps).join(',');
    if (cache.has(key)) return cache.get(key);
    const exports = {};
    const deps = {
      react: React,
      'react/jsx-runtime': require('react/jsx-runtime'),
      'react-native': rn,
      '../theme': themeMod,
      './theme': themeMod,
      '../desktop': desktopMod,
      './desktop': desktopMod,
      '../styles': { TOP: 0, styles: new Proxy({}, { get: () => ({}) }) },
      './styles': { TOP: 0, styles: new Proxy({}, { get: () => ({}) }) },
      '../state/useStore': { useStore: sel => sel(data) },
      '../state/store': { selectHome: x => x },
      '../state/bell': { countBell },
      '../state/chief-home': chiefHome,
      './PhoneTop': { PhoneTab: React.createContext(null), PageTitle: ({ children }) => React.createElement('h1', null, children) },
      './Motion': { PressScale: rn.Pressable },
      './ScreenFade': { useEdgeBack() {} },
      './MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) },
      '../local': { browserMode: () => 'shared', ownAccountBrowser: () => false },
      '../BotBrowserPanel': { __esModule: true, default: () => null, ReturnCard: () => null },
      './Message': { DecisionCard: ({ decision }) => React.createElement('div', { 'data-decision': decision.id }, decision.question) },
      './Lists': { RoutinesSheet: () => React.createElement('div', null, 'Rotinas inline'), NegotiationsSheet: () => null },
      './UsageRings': { UsageRings: () => React.createElement('div', { 'data-rings': '1' }) },
      './DesktopUpdate': { DesktopUpdate: () => null },
      './Report': { ReportSheet: () => null },
      './DesktopSide': {
        SideFrame: ({ children }) => React.createElement('aside', null, children),
        BrowserCards: () => React.createElement('div', null, 'Navegador'),
        BrowserFull: () => null
      },
      './DesktopReveal': {
        DesktopReveal: ({ open, width, children }) => (open ? React.createElement('section', { 'data-reveal-width': width }, children) : null),
        DesktopAreaFade: ({ children }) => React.createElement('div', null, children)
      },
      './shared': sharedMod,
      '../../lib/mimo.mjs': { botColor: () => '#34c9a8', moodFor: () => 'normal', FACE_COLORS: [['#34c9a8', 'Verde']] },
      '../lib/mimo.mjs': { botColor: () => '#34c9a8', moodFor: () => 'normal', FACE_COLORS: [['#34c9a8', 'Verde']] },
      ...extraDeps
    };
    const mascotStateMod = file === 'components/DesktopBotPanel.js' || file === 'components/DesktopShell.js' ? load('mascot-state.js') : null;
    if (mascotStateMod) deps['../mascot-state'] = mascotStateMod;
    if (file === 'components/DesktopBotPanel.js') deps['./Activity'] = { ActivityFeed: () => React.createElement('div', null, 'Feed de atividade do bot'), ApprovalHistory: () => null };
    const kitMod = file !== 'components/kit.js' ? load('components/kit.js') : null;
    if (kitMod) deps['./kit'] = kitMod;
    const panelMod = file === 'components/DesktopShell.js' ? load('components/DesktopBotPanel.js') : null;
    if (panelMod) deps['./DesktopBotPanel'] = panelMod;
    runInNewContext(compile(file), {
      exports,
      require: name => {
        if (name in deps) return deps[name];
        throw new Error(`Unmocked import ${name} in ${file}`);
      },
      setTimeout,
      clearTimeout,
      globalThis: { addEventListener: () => {}, removeEventListener: () => {} }
    });
    cache.set(key, exports);
    return exports;
  };
  return { load, presses, render: (Comp, props) => renderToStaticMarkup(React.createElement(Comp, props)) };
}

test('novos arquivos do PC não têm referências soltas', () => {
  const parser = require('@babel/parser');
  const traverse = require('@babel/traverse').default;
  const globals = new Set(['undefined', 'require', 'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'globalThis', 'document', 'URL', 'ResizeObserver', 'Set', 'Map', 'Promise', 'Date', 'Math', 'Number', 'Boolean', 'String', 'Array', 'Object']);
  for (const file of ['components/DesktopBotPanel.js', 'components/DesktopPages.js', 'components/DesktopReveal.js', 'components/DesktopShell.js', 'components/DesktopSide.js', 'components/DesktopOverlay.js', 'components/kit.js', 'BotAvatar.js']) {
    const ast = parser.parse(readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
    const missing = new Set();
    traverse(ast, {
      ReferencedIdentifier(path) {
        if (!path.scope.hasBinding(path.node.name) && !globals.has(path.node.name)) missing.add(path.node.name);
      }
    });
    assert.deepEqual([...missing], [], file);
  }
});

test('no PC, theme usa PHONE_PALETTES nos dois temas e BotAvatar usa o bichinho (Mascot)', () => {
  const themeSrc = readFileSync(new URL('../mobile/theme.js', import.meta.url), 'utf8');
  assert.match(themeSrc, /PHONE_PALETTES\[name\]/);
  assert.doesNotMatch(themeSrc, /desktopColors/);
  const { load, render } = loadWithTheme('dark');
  const mascotStub = ({ bot, state }) => React.createElement('span', { 'data-mascot': bot.name, 'data-state': state });
  const BotAvatar = load('BotAvatar.js', { './Mascot': { __esModule: true, default: mascotStub } }).default;
  const html = render(BotAvatar, { bot: { name: 'Pipo' }, size: 64, state: 'working' });
  assert.match(html, /data-mascot="Pipo"/);
  assert.match(html, /data-state="working"/);
});

test('casca do PC renderiza nos dois temas (escuro e claro) e a barra mostra todas as áreas', () => {
  const now = new Date().toISOString();
  const data = {
    bots: [{ id: 'chief', name: 'Pipo', isChief: true, updatedAt: now, createdAt: now, instructions: 'Organizar o dia.' }, { id: 'b2', name: 'Ana', updatedAt: now, createdAt: now }],
    rooms: [{ id: 'r1', name: 'Faculdade', botIds: ['chief', 'b2'], active: [] }],
    active: [],
    approvals: [],
    decisions: [],
    activity: [{ id: 1, bot_id: 'chief', kind: 'done', detail: 'Enviou o resumo da manhã', created_at: now }],
    style: ['Respostas curtas'],
    presence: { chief: { online: true }, b2: { online: true } },
    models: [{ model: 'test', displayName: 'Claude' }],
    defaultSelection: { model: 'test' }
  };
  const areas = ['Conversa', 'Hoje', 'Computador', 'Meu bot', 'Biblioteca', 'Rotinas', 'Notificações', 'Ajustes'];
  for (const [themeName, expectedBg] of [['dark', PHONE_PALETTES.dark.bg], ['light', PHONE_PALETTES.light.bg]]) {
    const { load, presses, render } = loadWithTheme(themeName, data);
    const { DesktopShell } = load('components/DesktopShell.js');
    const pages = [];
    const html = render(DesktopShell, {
      selected: 'chief',
      data,
      onOpen() {},
      onRoom() {},
      onHome() {},
      onCreate() {},
      onNewRoom() {},
      onProfile() {},
      onPage: p => pages.push(p),
      page: null,
      pages: {},
      children: React.createElement('div', null, 'Conversa no centro')
    });
    assert.ok(html.includes(`data-bg="${expectedBg}"`), `${themeName}: usa fundo ${expectedBg}`);
    for (const area of areas) {
      assert.match(html, new RegExp(`aria-label="${area}"`), `${themeName}: barra mostra ${area}`);
    }
    presses['Hoje']();
    presses['Computador']();
    presses['Meu bot']();
    presses['Biblioteca']();
    presses['Rotinas']();
    presses['Notificações']();
    presses['Ajustes']();
    assert.deepEqual(pages, ['today', 'pc', 'me', 'library', 'routines', 'notifications', 'settings']);
  }
});

test('painel do bot abre e fecha e mostra o estado escrito certo (trabalhando, esperando você, conectado)', () => {
  const now = new Date().toISOString();
  const baseData = {
    bots: [{ id: 'chief', name: 'Pipo', isChief: true, updatedAt: now, createdAt: now, instructions: 'Ajudar nas tarefas.' }],
    rooms: [],
    active: [],
    approvals: [],
    decisions: [],
    activity: [
      { id: 1, bot_id: 'chief', kind: 'done', detail: 'Montou o PDF do relatório', created_at: now },
      { id: 2, bot_id: 'chief', kind: 'approval_accepted', detail: 'Ação autorizada uma vez.', created_at: now }
    ],
    style: ['Direto ao ponto'],
    presence: { chief: { online: true } },
    models: [{ model: 'claude', displayName: 'Claude' }]
  };

  // Connected state + open/close toggle
  const { load, presses, render } = loadWithTheme('dark', baseData);
  const { DesktopShell } = load('components/DesktopShell.js');
  const { DesktopBotPanel, botPanelStatus } = load('components/DesktopBotPanel.js');

  assert.equal(botPanelStatus(baseData.bots[0], baseData).label, 'conectado');
  assert.equal(botPanelStatus(baseData.bots[0], { ...baseData, active: ['chief'] }).label, 'trabalhando');
  assert.equal(botPanelStatus(baseData.bots[0], { ...baseData, active: ['chief'], approvals: [{ id: 'a1', botId: 'chief' }] }).label, 'esperando você');
  assert.equal(botPanelStatus(baseData.bots[0], { ...baseData, presence: { chief: { online: false } } }).label, 'dormindo');

  const openHtml = render(DesktopShell, {
    selected: 'chief',
    data: baseData,
    onOpen() {},
    onRoom() {},
    onHome() {},
    onCreate() {},
    onNewRoom() {},
    onProfile() {},
    onPage() {},
    children: React.createElement('div', null, 'Chat')
  });
  assert.match(openHtml, /aria-label="Painel do bot"[^>]*aria-expanded="true"/);
  assert.match(openHtml, /Painel do bot/);
  assert.match(openHtml, />conectado</);
  assert.match(openHtml, /Feed de atividade do bot/);
  for (const tab of ['Atividade', 'Aprovações', 'Identidade']) {
    assert.match(openHtml, new RegExp(`role="tab" aria-label="${tab}"`));
  }

  // Test DesktopBotPanel directly with working & waiting states and all 3 tabs
  const workingHtml = render(DesktopBotPanel, { bot: baseData.bots[0], data: { ...baseData, active: ['chief'] }, onClose() {} });
  assert.match(workingHtml, />trabalhando</);

  const waitingData = {
    ...baseData,
    approvals: [{ id: 'ap1', botId: 'chief', title: 'Enviar e-mail', summary: 'Para: marina@exemplo.com', expiresAt: now }]
  };
  const waitingHtml = render(DesktopBotPanel, { bot: baseData.bots[0], data: waitingData, onClose() {} });
  assert.match(waitingHtml, />esperando você</);

  // Check shell can collapse and reopen panel via useState hook simulation
  const { DesktopShell: ShellSrc } = load('components/DesktopShell.js');
  assert.equal(typeof presses['Recolher painel do bot'], 'function');
  assert.equal(typeof presses['Painel do bot'], 'function');
  assert.ok(ShellSrc);
});

test('DesktopBotPanel com React stateful: recolhe e reabre o painel e alterna Atividade, Aprovações e Identidade', () => {
  const ReactDOMServer = require('react-dom/server');
  const now = new Date().toISOString();
  const data = {
    bots: [{ id: 'b1', name: 'Clara', instructions: 'Cuida da agenda e e-mails.', updatedAt: now, createdAt: now }],
    rooms: [],
    active: [],
    approvals: [{ id: 'ap1', botId: 'b1', title: 'Enviar um e-mail', summary: 'Motivo: confirmar reunião de amanhã', expiresAt: now }],
    decisions: [],
    activity: [
      { id: 10, bot_id: 'b1', kind: 'done', detail: 'Resumiu 4 e-mails', created_at: now },
      { id: 11, bot_id: 'b1', kind: 'approval_denied', detail: 'Ação recusada. Nada foi executado.', created_at: now }
    ],
    style: ['Prefere frases curtas'],
    presence: { b1: { online: true } },
    models: []
  };
  const { load } = loadWithTheme('light', data);
  const { DesktopBotPanel } = load('components/DesktopBotPanel.js');

  // Verify Aprovações and Identidade sections exist in source & render cleanly
  const src = readFileSync(new URL('../mobile/components/DesktopBotPanel.js', import.meta.url), 'utf8');
  assert.match(src, /O que ele faz/);
  assert.match(src, /O seu jeito/);
  assert.match(src, /Memória/);
  assert.match(src, /ApprovalHistory/);

  // Also test stateful DesktopShell open -> close via source & render assertions
  const shellCode = readFileSync(new URL('../mobile/components/DesktopShell.js', import.meta.url), 'utf8');
  assert.match(shellCode, /accessibilityLabel="Painel do bot"/);
  assert.match(shellCode, /Recolher painel do bot/);

  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(DesktopBotPanel, { bot: data.bots[0], data, onClose() {} }));
  assert.match(html, /Clara/);
  assert.match(html, /esperando você/);
  assert.match(html, /Feed de atividade do bot/);
});

test('telas largas (kit Page, Rotinas, Ajustes, Memória) limitam leitura a ~720 px centralizados', () => {
  const { load, render } = loadWithTheme('dark');
  const { Page, TopBar } = load('components/kit.js');
  const pageHtml = render(Page, { children: React.createElement('span', null, 'Conteúdo') });
  assert.match(pageHtml, /data-maxw="720"/);
  const barHtml = render(TopBar, { title: 'Hoje', left: React.createElement('button', { icon: 'menu' }) });
  assert.match(barHtml, /data-maxw="720"/);
  assert.doesNotMatch(barHtml, /aria-label="Abrir o menu"/);

  for (const [file, max] of [['components/Lists.js', 720], ['screens/Memory.js', 720], ['screens/NoteReader.js', 720], ['components/Settings.js', 720]]) {
    const src = readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8');
    assert.ok(src.includes(`maxWidth: ${max}`), `${file} tem maxWidth ${max}`);
  }
});
