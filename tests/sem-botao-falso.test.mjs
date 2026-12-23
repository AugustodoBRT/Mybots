import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSupervisor } from '../supervisor/index.mjs';
import { createNode } from '../pc/server.mjs';
import { pairWithComputer, remoteSocketClass } from '../mobile/pc-client.js';
import { SupervisorClient } from '../mobile/supervisor-client.js';
import { WebSocket } from '../supervisor/node_modules/ws/wrapper.mjs';
import { APP_VERSION } from '../mobile/changelog.js';

const run = promisify(execFile);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE = join(ROOT, 'mobile');
const requireFromMobile = createRequire(join(MOBILE, 'package.json'));
const babel = requireFromMobile('@babel/core');
const React = requireFromMobile('react');
const { renderToStaticMarkup } = requireFromMobile('react-dom/server');

function walkJs(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.expo') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJs(full));
    else if (/\.(js|mjs|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function createHarness({ storageMap = new Map(), platform = 'web', nativeAvailable = false, pwa = false, desktop = null, storeState = null } = {}) {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: key => (storageMap.has(key) ? storageMap.get(key) : null),
    setItem: (key, val) => storageMap.set(key, String(val)),
    removeItem: key => storageMap.delete(key)
  };

  let states = [];
  let stateIdx = 0;
  let effects = [];
  let effectIdx = 0;
  const presses = new Map();

  const FakeReact = {
    ...React,
    useState(init) {
      const idx = stateIdx++;
      if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init;
      return [states[idx], next => { states[idx] = typeof next === 'function' ? next(states[idx]) : next; }];
    },
    useMemo: fn => fn(),
    useRef: init => {
      const idx = stateIdx++;
      if (!(idx in states)) states[idx] = { current: init };
      return states[idx];
    },
    useCallback: fn => fn,
    useEffect(fn, deps) {
      const idx = effectIdx++;
      const prev = effects[idx];
      const changed = !prev || !deps || deps.some((d, i) => d !== prev.deps?.[i]);
      effects[idx] = { deps, fn: changed ? fn : null, cleanup: changed ? prev?.cleanup : prev?.cleanup };
      if (changed && typeof prev?.cleanup === 'function') {
        try { prev.cleanup(); } catch {}
        effects[idx].cleanup = null;
      }
    }
  };

  function el(tag, props, ...children) {
    return React.createElement(tag, props, ...children);
  }
  const stub = tag => {
    const C = props => el(tag, props, props?.children);
    C.displayName = tag;
    return C;
  };
  const extractText = node => {
    if (node == null || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(extractText).join('');
    return extractText(node?.props?.children);
  };
  const recordPress = (label, onPress, disabled) => {
    const key = String(label || '').trim();
    if (key && onPress && !disabled) presses.set(key, onPress);
  };

  const animVal = v => ({
    _v: v,
    interpolate: () => 0,
    setValue: x => x
  });
  const RN = {
    Platform: { OS: platform },
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    PermissionsAndroid: { check: async () => true, request: async () => 'granted', PERMISSIONS: {} },
    AppState: { addEventListener: () => ({ remove() {} }), currentState: 'active' },
    Linking: { openURL: async () => {}, openSettings: async () => {} },
    Alert: { alert: () => {} },
    Animated: {
      Value: class { constructor(v) { return animVal(v); } },
      View: ({ children }) => el('div', {}, children),
      timing: () => ({ start: cb => cb?.({ finished: true }) }),
      loop: () => ({ start() {}, stop() {} }),
      sequence: () => ({ start() {} }),
      spring: () => ({ start: cb => cb?.({ finished: true }), stop() {} }),
      createAnimatedComponent: component => component
    },
    Easing: { linear: x => x, inOut: x => x, ease: x => x, bezier: () => x => x },
    Image: stub('img'),
    useWindowDimensions: () => ({ width: 390, height: 844 }),
    StyleSheet: { create: obj => obj, hairlineWidth: 1 },
    View: ({ children }) => el('div', {}, children),
    Text: ({ children }) => el('span', {}, children),
    ScrollView: ({ children }) => el('div', {}, children),
    Pressable: ({ accessibilityLabel, onPress, disabled, children }) => {
      recordPress(accessibilityLabel || extractText(children), onPress, disabled);
      return el('button', { 'aria-label': accessibilityLabel, disabled: Boolean(disabled) }, children);
    },
    TextInput: ({ placeholder, value }) => el('input', { placeholder, value: value || '', readOnly: true }),
    ActivityIndicator: () => el('span', {}, 'carregando'),
    Modal: ({ visible = true, children }) => (visible ? el('div', {}, children) : null),
    Switch: ({ value }) => el('input', { type: 'checkbox', checked: Boolean(value), readOnly: true })
  };

  const C = new Proxy({ mode: 'dark', bg: '#111', surface: '#222', card: '#222', ink: '#fff', muted: '#aaa', faint: '#666', line: '#333', soft: '#1a1a1a', accent: '#6cf', accentSoft: '#224', green: '#4c4', amber: '#fb4', red: '#f55' }, {
    get: (target, prop) => (prop in target ? target[prop] : '#888')
  });
  const Icon = ({ name }) => el('i', { 'data-icon': name });
  const TopBar = ({ title, left, right }) => el('header', {}, left, el('h1', {}, title), right);
  const RoundButton = ({ label, icon, onPress, disabled }) => {
    recordPress(label || icon, onPress, disabled);
    return el('button', { 'aria-label': label || icon, disabled: Boolean(disabled) });
  };
  const Heading = ({ children }) => el('h2', {}, children);
  const Card = ({ children, error }) => el('section', { 'data-error': error || undefined }, children);
  const Group = ({ rows = [] }) => el('div', {}, rows.filter(Boolean).map(r => {
    recordPress(r.label || r.title, r.onPress, r.disabled);
    return el('div', { key: r.key || r.title, role: 'button', 'aria-label': r.label || r.title },
      el('span', {}, r.title), r.sub ? el('span', {}, r.sub) : null, r.end || null);
  }));
  const LoadingCard = ({ text }) => el('div', {}, text || 'Carregando');
  const Pill = ({ title, onPress, disabled }) => {
    recordPress(title, onPress, disabled);
    return el('button', { 'aria-label': title, disabled: Boolean(disabled) }, title);
  };
  const Chip = ({ label, title, onPress }) => {
    recordPress(label || title, onPress, false);
    return el('button', { 'aria-label': label || title }, label || title);
  };
  const Note = ({ children }) => el('p', {}, children);
  const Page = ({ children, header, bottom }) => el('main', {}, header, children, bottom);
  const Toggle = ({ value, onChange, label }) => {
    recordPress(label, () => onChange?.(!value), false);
    return el('button', { 'aria-label': label });
  };

  const stubs = {
    react: FakeReact,
    'react-native': RN,
    'react-native-svg': new Proxy({}, { get: (_, k) => (k === '__esModule' ? true : stub(String(k))) }),
    'expo-camera': { useCameraPermissions: () => [null, async () => ({ granted: false })], CameraView: stub('div') },
    './BottomSheet': { BottomSheet: ({ visible, children }) => visible ? children : null },
    '../components/ScreenFade': { ScreenFade: ({ children }) => children },
    '../components/PhoneTop': { PhoneTab: React.createContext(null) },
    './ScreenFade': { useEdgeBack() {}, ScreenFade: ({ children }) => children },
    './Motion': { PressScale: RN.Pressable, haptic() {} },
    '../components/Motion': { PressScale: RN.Pressable, haptic() {} },
    './CompletionButton': { CompletionButton: ({ title, onComplete }) => RN.Pressable({ accessibilityLabel: `Concluir ${title}`, onPress: onComplete }) },
    './MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) },
    '../components/MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) },
    './UsageMeter': { UsageMeter: stub('div'), settingsUsage: () => [] },
    './VoiceSheet': { VoiceSheet: stub('div') },
    '../ai-accounts': { accountChoices: () => [], DEFAULT_ACCOUNT: {} },
    'expo-clipboard': { setStringAsync: async () => {} },
    'expo-haptics': { selectionAsync: async () => {}, notificationAsync: async () => {} },
    '../theme': { C, F: {}, Icon, themed: fn => fn(C), hueOf: () => '#6cf' },
    './theme': { C, F: {}, Icon, themed: fn => fn(C), hueOf: () => '#6cf' },
    './kit': { TopBar, RoundButton, Heading, Card, Group, LoadingCard, Pill, Chip, Note, Page, Toggle },
    '../components/kit': { TopBar, RoundButton, Heading, Card, Group, LoadingCard, Pill, Chip, Note, Page, Toggle },
    '../native': { nativeAvailable, embeddedEnabled: () => false, embeddedSupported: () => false, passwordsList: async () => [], prefGet: key => storageMap.get(key) || null, prefSet: (key, val) => storageMap.set(key, String(val)) },
    './native': { nativeAvailable, embeddedEnabled: () => false, embeddedSupported: () => false, passwordsList: async () => [], prefGet: key => storageMap.get(key) || null, prefSet: (key, val) => storageMap.set(key, String(val)) },
    '../desktop': { desktop, desktopBus: { on: () => () => {}, emit() {} }, pwa },
    './desktop': { desktop, desktopBus: { on: () => () => {}, emit() {} }, pwa },
    '../state/useStore': { useStore: selector => selector(storeState || {}) },
    '../state/store': { selectHome: s => ({ ...s, ...(s.data || {}) }) },
    '../styles': { styles: new Proxy({}, { get: () => ({}) }), TOP: 0 },
    '../../lib/mimo.mjs': { FACE_COLORS: ['#6cf'], botColor: () => '#6cf' },
    '../RichMessage': { RichText: ({ text }) => el('span', {}, text), formatSize: n => `${n} B` },
    './Usage': { UsageChartCard: stub('div'), BotSpendCard: stub('div'), usd: n => `$${n}` },
    './Setup': { QrScanner: stub('div'), RemotePanel: stub('div') },
    './FilePreview': { FilePreview: stub('div') },
    '../BotBrowserPanel': { __esModule: true, default: stub('div') },
    './Passwords': { PasswordsScreen: stub('div') },
    './PhoneSetup': { PhoneSetup: stub('div') },
    './GoogleAccounts': { GoogleAccounts: () => el('div', {}, 'Tela GoogleAccounts') },
    './AiAccounts': { AiAccounts: stub('div') },
    './EmbeddedConnect': { EmbeddedConnect: stub('div') },
    './AiRuntimes': { AiRuntimes: stub('div') },
    './DesktopUpdate': { DesktopUpdate: stub('div') },
    './PcUpdate': { PcUpdate: stub('div') },
    '../components/PcUpdate': { PcUpdate: stub('div') },
    './HistoryImport': { HistoryImport: stub('div') },
    './Report': { ReportForm: stub('div') },
    '../diagnostics.js': { showDiagnostics: () => ({}) },
    '../password-groups.js': { passwordSummary: () => ({ count: 0 }) },
    './Message': { DecisionCard: stub('div') },
    '../components/Message': { DecisionCard: stub('div') },
    '../components/Activity': { ActivityFeed: stub('div'), ApprovalHistory: stub('div') },
    '../components/Drawer': { Drawer: stub('div') },
    '../components/CommandBar': { CommandBar: stub('div') },
    '../components/Lists': { NegotiationsSheet: stub('div') },
    './Drawer': { Drawer: stub('div') },
    '../BotAvatar': { __esModule: true, default: stub('div'), BotAvatar: stub('div'), botStateInfo: () => ({ label: 'Livre' }), MASCOT_POSES: [], botFaceProps: () => ({}) },
    './BotAvatar': { __esModule: true, default: stub('div'), BotAvatar: stub('div'), botStateInfo: () => ({ label: 'Livre' }), MASCOT_POSES: [], botFaceProps: () => ({}) },
    '../Mascot': { __esModule: true, default: stub('div'), Mascot: stub('div') },
    './Mascot': { __esModule: true, default: stub('div'), Mascot: stub('div') },
    '../shared-names': { roomName: r => r.name }
  };

  const cache = new Map();
  function load(relPath) {
    const abs = relPath.startsWith('/') ? relPath : resolve(MOBILE, relPath);
    if (cache.has(abs)) return cache.get(abs).exports;
    const mod = { exports: {} };
    cache.set(abs, mod);
    const code = readFileSync(abs, 'utf8');
    const transformed = babel.transformSync(code, {
      babelrc: false,
      configFile: false,
      filename: abs,
      plugins: [
        [requireFromMobile('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
        requireFromMobile('@babel/plugin-transform-modules-commonjs')
      ]
    }).code;
    const localRequire = spec => {
      if (spec in stubs) return stubs[spec];
      if (/\.(png|webp|jpg|jpeg|svg)$/.test(spec)) return 'asset';
      for (const ext of ['', '.js', '.mjs', '/index.js']) {
        const candidate = resolve(dirname(abs), spec + ext);
        if (existsSync(candidate) && statSync(candidate).isFile()) return load(candidate);
      }
      if (spec.endsWith('/shared') || spec === './shared') return load(resolve(MOBILE, 'components/shared.js'));
      if (spec === '../components/shared') return load(resolve(MOBILE, 'components/shared.js'));
      return requireFromMobile(spec);
    };
    const fn = vm.runInThisContext(`(function(exports, require, module, __filename, __dirname){${transformed}\n})`, { filename: abs });
    fn(mod.exports, localRequire, mod, abs, dirname(abs));
    return mod.exports;
  }

  function clearEffects() {
    for (const eff of effects) {
      if (typeof eff?.cleanup === 'function') {
        try { eff.cleanup(); } catch {}
      }
    }
    effects = [];
  }

  function mount() {
    clearEffects();
    states = [];
  }

  async function render(Comp, props) {
    stateIdx = 0;
    effectIdx = 0;
    presses.clear();
    let html = renderToStaticMarkup(React.createElement(Comp, props));
    for (const eff of effects) {
      if (eff.fn) {
        const fn = eff.fn;
        eff.fn = null;
        const res = fn();
        if (typeof res === 'function') eff.cleanup = res;
      }
    }
    await new Promise(r => setTimeout(r, 20));
    stateIdx = 0;
    effectIdx = 0;
    presses.clear();
    html = renderToStaticMarkup(React.createElement(Comp, props));
    return html;
  }

  return {
    load,
    mount,
    render,
    presses,
    cleanup() {
      clearEffects();
      globalThis.localStorage = prevStorage;
    }
  };
}

test('código mobile não contém promessas falsas, poses, QR ilustrativo ou RPC dividido', () => {
  const files = walkJs(MOBILE);
  const badPattern = /Roupas e acessórios chegam|próxima atualização|MASCOT_POSES|QR_PATTERN|Código QR de exemplo|\bem breve\b|\bem construção\b|\bnão implementado\b/i;
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    const match = src.match(badPattern);
    assert.equal(match, null, `Encontrado texto proibido (${match?.[0]}) em ${file}`);
    assert.equal(/\.join\(\s*['"]\.['"]\s*\)/.test(src), false, `Encontrado RPC montado dinamicamente em ${file}`);
  }
  const myBotViews = readFileSync(join(MOBILE, 'components/MyBotViews.js'), 'utf8');
  assert.equal(/['"]poses['"]/.test(myBotViews), false);
  const onboarding = readFileSync(join(MOBILE, 'components/Onboarding.js'), 'utf8');
  assert.equal(/pose|Comemorando/i.test(onboarding), false);
  const computer = readFileSync(join(MOBILE, 'screens/Computer.js'), 'utf8');
  assert.match(computer, /canVault/);
});

test('Hoje, Início e Equipe persistem Agora não / dispensar com validade e evitam botão Criar bot duplicado', async () => {
  const storageMap = new Map();
  let now = new Date(2026, 11, 12, 10, 0, 0).getTime();
  const RealDateNow = Date.now;
  Date.now = () => now;

  const baseData = {
    person: { name: 'Augusto', theme: 'dark' },
    connection: { loggedIn: false, message: 'Entre na sua conta IA' },
    models: [{ model: 'test', provider: 'codex', displayName: 'GPT-5' }],
    bots: [
      { id: 'b1', name: 'Pipo', isChief: true, color: '#6cf' },
      { id: 'b2', name: 'Clara', isChief: false, color: '#f86' }
    ],
    items: [{ id: 'it1', title: 'Revisar prova', completedAt: null, deadline: '2026-12-13T10:00:00Z' }],
    routines: [{ id: 'r1', botId: 'b1', enabled: true, title: 'Manhã' }],
    rooms: [],
    approvals: [],
    decisions: [],
    today: {}
  };

  const storeState = {
    connected: true,
    ready: true,
    supervisorConnected: true,
    chiefReady: true,
    remote: false,
    data: baseData,
    deviceKind: 'phone',
    call: async () => ({}),
    on: () => () => {}
  };

  const h = createHarness({
    storageMap,
    storeState
  });

  try {
    const dismissals = h.load('state/dismissals.js');
    const { TodayScreen } = h.load('screens/Today.js');
    const { HomeScreen, TeamScreen } = h.load('screens/Home.js');

    const todayProps = {
      onBack: () => {}, onOpen: () => {}, onOpenMemory: () => {}, onConnection: () => {},
      onWeekly: () => {}, onItemComplete: () => {}, onApprove: () => {}, onDecide: () => {}
    };

    h.mount();
    let html = await h.render(TodayScreen, todayProps);
    assert.match(html, /Entre na sua conta IA/);
    assert.match(html, /Agora não/);

    assert.ok(h.presses.has('Descartar o aviso'));
    assert.ok(h.presses.has('Agora não'));
    h.presses.get('Descartar o aviso')();
    h.presses.get('Agora não')();

    html = await h.render(TodayScreen, todayProps);
    assert.doesNotMatch(html, /Entre na sua conta IA/);
    assert.doesNotMatch(html, /Agora não/);

    // Remonta TodayScreen simulando reabrir a tela no mesmo dia: ambos continuam ocultos
    h.mount();
    html = await h.render(TodayScreen, todayProps);
    assert.doesNotMatch(html, /Entre na sua conta IA/);
    assert.doesNotMatch(html, /Agora não/);

    // Passa da meia-noite local: login volta, weekly fica oculto até 7 dias
    now += dismissals.DAY_MS;
    h.mount();
    html = await h.render(TodayScreen, todayProps);
    assert.match(html, /Entre na sua conta IA/);
    assert.doesNotMatch(html, /Agora não/);

    now += 7 * dismissals.DAY_MS;
    h.mount();
    html = await h.render(TodayScreen, todayProps);
    assert.match(html, /Agora não/);

    // HomeScreen também persiste avisos
    storageMap.clear();
    storeState.data = { ...baseData, connection: { loggedIn: true }, models: [] };
    const homeProps = {
      call: async () => ({}), connected: true, mode: 'phone',
      onOpen: () => {}, onCreate: () => {}, onRoom: () => {}, onNewRoom: () => {},
      onProfile: () => {}, onWeekly: () => {}, onSettings: () => {},
      onDrawer: () => {}, onCommand: () => {}, onUpdate: () => {}, onUpdateDismiss: () => {}
    };
    h.mount();
    html = await h.render(HomeScreen, homeProps);
    assert.match(html, /Descartar o aviso/);
    h.presses.get('Descartar o aviso')();
    h.mount();
    html = await h.render(HomeScreen, homeProps);
    assert.doesNotMatch(html, /Descartar o aviso/);

    // TeamScreen não repete Criar bot embaixo quando já existe especialista
    storeState.data = baseData;
    h.mount();
    await h.render(TeamScreen, { onOpen: () => {}, onCreate: () => {}, onRoom: () => {}, onNewRoom: () => {}, onProfile: () => {} });
    assert.equal(h.presses.has('Criar bot'), false);

    storeState.data = { ...baseData, bots: [baseData.bots[0]] };
    h.mount();
    await h.render(TeamScreen, { onOpen: () => {}, onCreate: () => {}, onRoom: () => {}, onNewRoom: () => {}, onProfile: () => {} });
    assert.equal(h.presses.has('Criar bot'), true);
  } finally {
    Date.now = RealDateNow;
    h.cleanup();
  }
});

test('Conectores unificados em Settings e Computador na web sem Senhas nem QR falso', async () => {
  const h = createHarness({
    nativeAvailable: false,
    pwa: false,
    storeState: {
      connected: true,
      ready: true,
      remote: false,
      deviceKind: 'phone',
      data: {
        person: { name: 'Augusto', theme: 'dark' },
        bots: [{ id: 'b1', name: 'Pipo', isChief: true }],
        models: [],
        rooms: []
      }
    }
  });

  try {
    const { SettingsSheet } = h.load('components/Settings.js');
    const { ComputerScreen } = h.load('screens/Computer.js');
    const { PairView } = h.load('components/ComputerViews.js');

    h.mount();
    const settingsProps = {
      visible: true, inline: true, onClose: () => {},
      a: { data: { bots: [{ id: 'b1', name: 'Pipo', isChief: true }], person: { name: 'Augusto' } }, call: async () => ({}), remote: false, deviceKind: 'computer' }
    };
    await h.render(SettingsSheet, settingsProps);
    const openConnectors = [...h.presses.entries()].find(([k]) => /Conectores/.test(k))?.[1];
    assert.ok(openConnectors);
    openConnectors();
    const connHtml = await h.render(SettingsSheet, settingsProps);
    assert.match(connHtml, /Contas no navegador do bot/);
    assert.doesNotMatch(connHtml, />Gmail</);
    assert.doesNotMatch(connHtml, />Agenda Google</);
    assert.doesNotMatch(connHtml, />Google Drive</);

    h.mount();
    const compHtml = await h.render(ComputerScreen, { onOpen: () => {} });
    assert.doesNotMatch(compHtml, />Senhas</);
    assert.equal(h.presses.has('Parear computador'), false);

    h.mount();
    const pairProps = {
      computer: { paired: true, known: true, name: 'Meu PC', state: 'offline' },
      sync: { known: true, online: false },
      remote: false,
      call: async method => { if (method === 'computer.retry') throw new Error('PC inacessível na rede'); return {}; },
      reload: async () => {},
      onBack: () => {}
    };
    const pairHtml = await h.render(PairView, pairProps);
    assert.doesNotMatch(pairHtml, /Código QR de exemplo|Aponte para o código no PC/);
    assert.ok(h.presses.has('Tentar agora'));
    await h.presses.get('Tentar agora')();
    const afterRetry = await h.render(PairView, pairProps);
    assert.match(afterRetry, /PC inacessível na rede/);
  } finally {
    h.cleanup();
  }
});

test('RPCs recusados mostram erro na tela em Diário, Sino, Computador e shared (nunca simulam sucesso)', async () => {
  const h = createHarness();

  try {
    const { DiaryView } = h.load('components/MyBotViews.js');
    const { NotificationsScreen } = h.load('screens/Notifications.js');
    const { BrowserView } = h.load('components/ComputerViews.js');
    const { ThemeChoice, DesktopNetwork } = h.load('components/shared.js');

    // 1. DiaryView: notes.list falha -> exibe erro
    const diaryProps = {
      chief: { id: 'b1', name: 'Pipo', isChief: true },
      call: async method => { if (method === 'notes.list') throw new Error('Banco de notas indisponível'); return {}; },
      onBack: () => {}
    };
    h.mount();
    await h.render(DiaryView, diaryProps);
    assert.ok(h.presses.has('Dias anteriores'));
    await h.presses.get('Dias anteriores')();
    const diaryHtml = await h.render(DiaryView, diaryProps);
    assert.match(diaryHtml, /Banco de notas indisponível/);

    // 2. NotificationsScreen: notices.read recusa -> mantém não lido e mostra erro
    const notifProps = {
      data: { bots: [{ id: 'b1', name: 'Pipo', isChief: true }], approvals: [], decisions: [] },
      initialItems: [{ id: 'n1', botId: 'b1', app: 'Gmail', title: 'Boleto', body: 'Vence hoje', read: false, at: '2026-12-12T10:00:00Z' }],
      call: async method => {
        if (method === 'notices.read') throw new Error('Permissão negada no sino');
        return {};
      },
      onBack: () => {}, onOpenBot: () => {}, onRespond: () => {}
    };
    h.mount();
    await h.render(NotificationsScreen, notifProps);
    assert.ok(h.presses.has('Marcar tudo como lido'));
    await h.presses.get('Marcar tudo como lido')();
    const notifAfter = await h.render(NotificationsScreen, notifProps);
    assert.match(notifAfter, /Permissão negada no sino/);
    assert.ok(h.presses.has('Marcar tudo como lido'));

    // 3. BrowserView: task.cancel recusa -> mostra erro
    const browserProps = {
      data: {
        bots: [{ id: 'b1', name: 'Pipo' }],
        browser: { pages: { b1: { url: 'https://exemplo.com' } }, control: {} },
        tasks: [{ id: 't1', bot_id: 'b1', state: 'running', step: 'Pesquisando' }]
      },
      call: async method => { if (method === 'task.cancel') throw new Error('Tarefa já encerrou'); return {}; },
      reload: async () => {},
      onBack: () => {}
    };
    h.mount();
    await h.render(BrowserView, browserProps);
    assert.ok(h.presses.has('Parar'));
    await h.presses.get('Parar')();
    assert.match(await h.render(BrowserView, browserProps), /Tarefa já encerrou/);

    // 4. ThemeChoice e DesktopNetwork mostram erro se RPC / ponte recusar
    const themeProps = {
      value: 'dark',
      onSave: async () => { throw new Error('Não salvou o tema'); }
    };
    h.mount();
    await h.render(ThemeChoice, themeProps);
    assert.ok(h.presses.has('Claro'));
    await h.presses.get('Claro')();
    assert.match(await h.render(ThemeChoice, themeProps), /Não salvou o tema/);

    const netProps = {
      call: async method => {
        if (method === 'desktop.forgetApp') throw new Error('Falha ao esquecer aparelho');
        if (method === 'desktop.status') return { apps: [{ id: 'a1', name: 'Meu Celular', pairedAt: '2026-12-12T10:00:00Z' }], sync: null, localAvailable: false };
        return {};
      }
    };
    h.mount();
    await h.render(DesktopNetwork, netProps);
    assert.ok(h.presses.has('Esquecer Meu Celular'));
    await h.presses.get('Esquecer Meu Celular')();
    assert.match(await h.render(DesktopNetwork, netProps), /Falha ao esquecer aparelho/);
  } finally {
    h.cleanup();
  }
});

test('Chromium E2E: PC abas inteiras, Meu bot sem poses, Ajustes unificado, Computador web sem senhas/QR falso e Hoje persistente', { timeout: 240000 }, async () => {
  const shotDir = process.env.MYBOTS_R12_SHOTS || null;
  if (shotDir) mkdirSync(shotDir, { recursive: true });
  const shot = async (page, name) => { if (shotDir) await page.screenshot({ path: join(shotDir, name) }); };

  const dir = await mkdtemp(join(tmpdir(), 'mybots-r12-e2e-'));
  let browser, deskWeb, emptyWeb, phoneWeb, deskSup, emptySup, phoneNode;
  try {
    const ui = join(dir, 'ui');
    await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], {
      cwd: MOBILE, timeout: 400000, maxBuffer: 1 << 26
    });

    let phoneLoggedIn = true;
    const selection = { model: 'test', reasoningEffort: 'low' };
    const model = { ...selection, provider: 'codex', displayName: 'GPT-5', isDefault: true, efforts: ['low'], defaultEffort: 'low' };
    const codexOnline = { status: async () => ({ available: true, loggedIn: true, message: '' }), models: async () => [model], limits: async () => ({ plan: 'plus', windows: [] }) };

    deskSup = await createSupervisor({ directory: join(dir, 'desk'), port: 0, codex: codexOnline, execute: async () => ({ text: 'Ok!', ...selection }) });
    await deskSup.rpc('person.update', { name: 'Augusto', theme: 'dark' });
    const chief = await deskSup.rpc('bot.create', { name: 'Pipo', isChief: true, ...selection });
    await deskSup.rpc('bot.create', { name: 'Clara', ...selection });
    deskSup.routines.create(chief.id, { title: 'Manhã', instructions: 'Resumir', trigger: { type: 'daily', time: '09:00' }, kind: 'task' });
    for (const title of ['Assunto 1', 'Assunto 2', 'Assunto 3', 'Viagem de julho']) {
      await deskSup.rpc('side.create', { botId: chief.id, title });
    }

    emptySup = await createSupervisor({ directory: join(dir, 'empty'), port: 0, codex: codexOnline });

    phoneNode = await createNode({
      directory: join(dir, 'phone'), projects: join(dir, 'projects'), port: 0, uiPort: 0,
      host: '127.0.0.1', advertise: () => ['127.0.0.1'], discoveryPort: 0, relay: null, sync: false,
      execute: async () => ({ text: 'Ok!', ...selection }),
      status: async () => ({ connections: { codex: { available: true, loggedIn: phoneLoggedIn, message: phoneLoggedIn ? '' : 'Entre na sua conta do Codex' } }, models: [model], limits: { plan: 'plus', windows: [] } }),
      desktop: { indicate: async () => async () => {}, command: async () => ({}) },
      browser: { command: async () => ({}), configure() {}, close: async () => {} },
      local: { port: 0, env: { PATH: '/nonexistent' } }, log: () => {}
    });
    await phoneNode.local().ready();
    const seedPhone = { id: 'seed-1', name: 'Seed' };
    const { target } = await pairWithComputer(WebSocket, phoneNode.pairing().link, seedPhone);
    const seedClient = new SupervisorClient({ WebSocketClass: remoteSocketClass(WebSocket, () => ({ target, phone: seedPhone })) });
    await seedClient.connect({ port: 0, token: 'canal' });
    await seedClient.call('person.update', { name: 'Augusto', theme: 'dark' });
    await seedClient.call('bot.create', { name: 'Pipo', isChief: true, ...selection });
    await new Promise(r => setTimeout(r, 300));
    phoneLoggedIn = false;
    await seedClient.call('connection.refresh');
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

    deskWeb = serve(`window.MYBOTS_DESKTOP=${JSON.stringify({ port: deskSup.port, token: deskSup.token })}`);
    emptyWeb = serve(`window.MYBOTS_DESKTOP=${JSON.stringify({ port: emptySup.port, token: emptySup.token })}`);
    phoneWeb = serve(null);
    await Promise.all([
      new Promise(r => deskWeb.on('listening', r)),
      new Promise(r => emptyWeb.on('listening', r)),
      new Promise(r => phoneWeb.on('listening', r))
    ]);

    const { chromium } = createRequire(join(ROOT, 'pc/package.json'))('playwright-core');
    browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox'] });
    // 1. PC: abas não cortadas + Hoje (Agora não + Descartar o aviso) + Meu bot + Ajustes
    const pc = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await pc.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
    await pc.goto(`http://127.0.0.1:${deskWeb.address().port}/`);
    await pc.getByLabel('Conversar com Pipo, o Chefe').first().waitFor({ timeout: 40000 });
    await pc.getByLabel('Ver todas as conversas de Pipo').click();
    for (const subject of ['Assunto 1', 'Assunto 2', 'Assunto 3', 'Viagem de julho']) {
      await pc.getByLabel(`Abrir assunto ${subject}`).click();
      await pc.getByRole('tab', { name: subject }).waitFor();
    }
    await pc.waitForTimeout(350);

    const tabMetrics = await pc.getByRole('tab', { name: 'Viagem de julho' }).evaluate(el => {
      let scroller = el.parentElement;
      while (scroller && getComputedStyle(scroller).overflowX === 'visible') scroller = scroller.parentElement;
      const sr = scroller.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      return { tabLeft: er.left, tabRight: er.right, tabWidth: er.width, scrollLeft: sr.left, scrollRight: sr.right };
    });
    assert.ok(tabMetrics.tabWidth >= 100, `Aba muito estreita: ${tabMetrics.tabWidth}`);
    assert.ok(tabMetrics.tabLeft >= tabMetrics.scrollLeft - 1, 'Aba ativa cortada à esquerda');
    assert.ok(tabMetrics.tabRight <= tabMetrics.scrollRight + 1, `Aba ativa cortada à direita: ${tabMetrics.tabRight} > ${tabMetrics.scrollRight}`);
    await shot(pc, 'depois-pc-abas-visiveis.png');

    await pc.getByLabel('Hoje', { exact: true }).first().click();
    await pc.getByRole('button', { name: 'Agora não' }).waitFor();
    await pc.getByRole('button', { name: 'Agora não' }).click();
    await pc.waitForTimeout(200);
    await pc.reload();
    await pc.getByLabel('Hoje', { exact: true }).first().waitFor({ timeout: 40000 });
    await pc.getByLabel('Hoje', { exact: true }).first().click();
    await pc.waitForTimeout(300);
    assert.equal(await pc.getByRole('button', { name: 'Agora não' }).count(), 0);
    await shot(pc, 'depois-hoje-pc-dispensado.png');

    await pc.getByLabel('Meu bot', { exact: true }).first().click();
    await pc.getByLabel(/Visual/).click();
    await pc.getByText('Nome', { exact: true }).waitFor();
    assert.equal(await pc.getByText('Poses', { exact: true }).count(), 0);
    assert.equal(await pc.getByText(/Roupas e acessórios/).count(), 0);
    await shot(pc, 'depois-meubot-visual.png');

    await pc.getByLabel('Ajustes', { exact: true }).first().click();
    await pc.getByLabel(/Conectores/).click();
    await pc.getByText('Contas no navegador do bot', { exact: true }).waitFor();
    assert.equal(await pc.getByText('Gmail', { exact: true }).count(), 0);
    assert.equal(await pc.getByText('Agenda Google', { exact: true }).count(), 0);
    assert.equal(await pc.getByText('Google Drive', { exact: true }).count(), 0);
    await shot(pc, 'depois-ajustes-conectores.png');
    await pc.close();

    // 2. Onboarding sem Poses
    const ob = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await ob.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
    await ob.goto(`http://127.0.0.1:${emptyWeb.address().port}/`);
    await ob.getByRole('button', { name: 'Começar' }).waitFor({ timeout: 40000 });
    await ob.getByRole('button', { name: 'Começar' }).click();
    await ob.getByText('Seu bichinho', { exact: true }).waitFor();
    await ob.waitForTimeout(450);
    assert.equal(await ob.getByText('Comemorando', { exact: true }).count(), 0);
    assert.equal(await ob.getByText(/Pose/).count(), 0);
    await shot(ob, 'depois-onboarding-sem-poses.png');
    await ob.close();

    // 3. Celular web: Computador sem Senhas e Parear sem QR falso + Hoje persistente
    const cel = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await cel.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
    await cel.goto(`http://127.0.0.1:${phoneWeb.address().port}/#p=${encodeURIComponent(phoneNode.pairing().link)}`);
    await cel.getByLabel('Sua mensagem').waitFor({ timeout: 40000 });
    await cel.getByRole('tab', { name: 'Computador', exact: true }).click();
    await cel.getByText('Arquivos', { exact: true }).waitFor();
    await cel.waitForTimeout(650);
    assert.equal(await cel.getByText('Senhas', { exact: true }).count(), 0);
    await shot(cel, 'depois-computador-web-sem-senhas.png');

    await cel.getByLabel(/^Mais opções/).last().click();
    await cel.getByRole('button', { name: /Parear computador|Conectar celular/ }).click();
    await cel.getByText('Conecte pelo link do PC', { exact: true }).waitFor();
    await cel.getByRole('button', { name: 'Digitar o código', exact: true }).waitFor();
    assert.equal(await cel.getByText(/Aponte para o código no PC|Código QR de exemplo/).count(), 0);
    await shot(cel, 'depois-computador-parear-sem-qr.png');

    await cel.getByLabel('Voltar').click();
    await cel.getByRole('tab', { name: 'Hoje', exact: true }).click();
    await cel.getByLabel('Descartar o aviso').waitFor();
    await cel.getByLabel('Descartar o aviso').click();
    await cel.waitForTimeout(200);
    assert.equal(await cel.getByLabel('Descartar o aviso').count(), 0);

    await cel.reload();
    await cel.getByLabel('Sua mensagem').waitFor({ timeout: 40000 });
    await cel.getByRole('tab', { name: 'Hoje', exact: true }).click();
    await cel.waitForTimeout(300);
    assert.equal(await cel.getByLabel('Descartar o aviso').count(), 0);
    await shot(cel, 'depois-hoje-dispensado.png');
    await cel.close();
  } finally {
    await Promise.allSettled([
      browser?.close(),
      deskWeb?.close(),
      emptyWeb?.close(),
      phoneWeb?.close(),
      deskSup?.close(),
      emptySup?.close(),
      phoneNode?.close(),
      rm(dir, { recursive: true, force: true })
    ]);
  }
});
