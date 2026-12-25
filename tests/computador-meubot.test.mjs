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
import { PHONE_PALETTES } from '../mobile/palettes.js';
import { FACE_COLORS, botColor } from '../lib/mimo.mjs';
import { createSupervisor } from '../supervisor/index.mjs';
import { APP_VERSION } from '../mobile/changelog.js';
import * as aiAccounts from '../mobile/ai-accounts.js';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const React = require('react');
const babel = require('@babel/core');
const { renderToStaticMarkup } = require('react-dom/server');
const run = promisify(execFile);
const hasChrome = existsSync('/usr/bin/google-chrome-stable');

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

test('Computador e Meu bot seguem regras de português, sem referências soltas e listas com bichinho parado', () => {
  const parser = require('@babel/parser');
  const traverse = require('@babel/traverse').default;
  const globals = new Set(['undefined', 'require', 'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Promise', 'Date', 'Math', 'Number', 'Boolean', 'String', 'Array', 'Object', 'Intl', 'Set', 'Map', 'globalThis']);
  const ENGLISH = /\b(Loading|Cancel|Save|Settings|Search|Delete|Close|Back|Next|Send|Edit|Profile|Wallet|Activity|Message|Actions|Overlay|Approval|Transaction|Command Bar|Online|Offline|Submit|Remove|Add|Skip|Welcome|Finish)\b/;

  for (const file of ['screens/Computer.js', 'components/ComputerViews.js', 'screens/MyBot.js', 'components/MyBotViews.js']) {
    const code = readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8');
    const ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
    const missing = new Set();
    traverse(ast, {
      ReferencedIdentifier(path) {
        if (!path.scope.hasBinding(path.node.name) && !globals.has(path.node.name)) missing.add(path.node.name);
      }
    });
    assert.deepEqual([...missing], [], `${file} sem identificadores soltos`);
    const shown = [...code.matchAll(/>([^<>{}=]*[A-Za-zÀ-ú][^<>{}=]*)</g)].map(match => match[1].trim()).filter(Boolean)
      .concat([...code.matchAll(/(?:label|title|placeholder|accessibilityLabel|subtitle)="([^"]+)"/g)].map(match => match[1]));
    for (const text of shown) assert.ok(!ENGLISH.test(text), `${file}: texto em inglês "${text}"`);
    assert.ok(!/textTransform:\s*'uppercase'/.test(code), `${file}: uppercase`);
    assert.ok(![...code.matchAll(/letterSpacing:\s*(-?[\d.]+)/g)].some(m => Number(m[1]) >= 0.5), `${file}: letterSpacing`);
    assert.ok(!/LinearGradient|RadialGradient/.test(code), `${file}: gradiente`);
  }

  const myBotSrc = readFileSync(new URL('../mobile/screens/MyBot.js', import.meta.url), 'utf8');
  assert.match(myBotSrc, /botStateInfo\(chief, data\)/);
  assert.match(myBotSrc, /status\.label/);
  assert.match(myBotSrc, /<Avatar bot=\{chief\}[^>]*animated/);
  const computerSrc = readFileSync(new URL('../mobile/screens/Computer.js', import.meta.url), 'utf8');
  assert.match(computerSrc, /<Avatar bot=\{bot\} size=\{40\} animated=\{false\}/);
});

test('supervisor expõe jobs.list, jobs.log e jobs.stop para a tela Trabalhos', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mybots-jobs-rpc-'));
  const app = await createSupervisor({
    directory: dir,
    port: 0,
    codex: { status: async () => ({ available: true, loggedIn: true }), models: async () => [{ provider: 'codex', model: 'test', displayName: 'Test', isDefault: true, efforts: ['low'], defaultEffort: 'low' }] }
  });
  t.after(async () => { await app.close(); await rm(dir, { recursive: true, force: true }); });

  const bot = await app.rpc('bot.create', { name: 'Pipo', isChief: true });
  const started = await app.tools.jobs.start({ botId: bot.id, lane: 'phone' }, { command: 'echo ola-trabalho && sleep 30', label: 'Teste de fundo' });
  assert.equal(started.state, 'running');

  const listed = await app.rpc('jobs.list', {});
  assert.equal(listed.jobs.length, 1);
  assert.equal(listed.jobs[0].label, 'Teste de fundo');
  assert.equal(listed.jobs[0].botName, 'Pipo');
  assert.equal(listed.jobs[0].state, 'running');

  const stopped = await app.rpc('jobs.stop', { botId: bot.id, id: started.id });
  assert.match(stopped.message, /parar/i);
  const log = await app.rpc('jobs.log', { botId: bot.id, id: started.id });
  assert.equal(log.id, started.id);
});

function createHarness({ themeName = 'dark', desktopMode = false, nativeVault = true, data = {}, calls = {}, diary = null } = {}) {
  const presses = {}, inputs = {}, switches = {}, rpcCalls = [];
  const buckets = new Map();
  let activeBucket = { states: [], cursor: 0 };
  const host = tag => ({ children, accessibilityRole, accessibilityLabel, accessibilityState, style, contentContainerStyle, onPress, onChangeText, onValueChange, value, disabled, ...rest }) => {
    if (onPress && accessibilityLabel && !disabled) presses[accessibilityLabel] = onPress;
    if (onChangeText && accessibilityLabel) inputs[accessibilityLabel] = onChangeText;
    if (onValueChange && accessibilityLabel && !disabled) switches[accessibilityLabel] = onValueChange;
    const flat = [].concat(style || [], contentContainerStyle || []).filter(Boolean).reduce((all, one) => ({ ...all, ...one }), {});
    const attrs = {
      role: accessibilityRole,
      'aria-label': accessibilityLabel,
      'aria-selected': accessibilityState?.selected,
      'aria-checked': accessibilityState?.checked,
      value,
      disabled
    };
    if (flat.backgroundColor) attrs['data-bg'] = flat.backgroundColor;
    return React.createElement(tag, attrs, children);
  };
  const C = { ...PHONE_PALETTES[themeName], chrome: themeName === 'dark' ? '#08090A' : '#EFEDE8' };
  const themeMod = {
    C,
    F: { r: 'r', m: 'm', s: 's', b: 'b', x: 'x' },
    HUES: { green: '#34C9A8' },
    themed: factory => new Proxy({}, { get: (_, key) => factory()[key] }),
    Icon: ({ name }) => React.createElement('i', { 'data-icon': name }),
    hueOf: () => '#34c9a8'
  };
  const desktopMod = { desktop: desktopMode ? { port: 1, token: 'tok' } : null, native: null, pwa: false };
  const rn = {
    View: host('div'),
    Text: host('span'),
    Pressable: host('button'),
    ScrollView: host('main'),
    TextInput: host('input'),
    ActivityIndicator: () => React.createElement('span', { 'data-spinner': '1' }),
    Modal: ({ visible, children }) => (visible ? React.createElement('dialog', null, children) : null),
    Switch: ({ accessibilityLabel, value, disabled, onValueChange }) => {
      if (onValueChange && accessibilityLabel && !disabled) switches[accessibilityLabel] = onValueChange;
      return React.createElement('input', { type: 'checkbox', 'aria-label': accessibilityLabel, checked: Boolean(value), readOnly: true });
    },
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    StyleSheet: { create: x => x }
  };
  const hookReact = {
    ...React,
    useState(init) {
      const bucket = activeBucket;
      const idx = bucket.cursor++;
      if (!(idx in bucket.states)) bucket.states[idx] = typeof init === 'function' ? init() : init;
      return [bucket.states[idx], v => { bucket.states[idx] = typeof v === 'function' ? v(bucket.states[idx]) : v; }];
    },
    useMemo(fn) { return fn(); },
    useEffect() {}
  };

  const sharedMod = {
    Avatar: ({ bot, state, mood, size, animated = false }) => React.createElement('span', {
      'data-avatar': bot?.name || 'Bot',
      'data-color': botColor(bot),
      'data-state': state || 'idle',
      'data-mood': mood || '',
      'data-size': size,
      'data-animated': String(Boolean(animated))
    }),
    offline: (d, id) => d?.presence?.[id]?.online === false,
    seenText: () => 'há 2 h',
    claudeName: id => ({ sonnet: 'Claude Sonnet', opus: 'Claude Opus', haiku: 'Claude Haiku' }[id] || id),
    EFFORT_NAMES: { low: 'Baixo', medium: 'Médio', high: 'Alto' },
    PROVIDER_NAMES: { codex: 'Codex', claude: 'Claude', agy: 'Antigravity', opencode: 'opencode' },
    findModel: (models, sel) => models.find(m => m.model === sel?.model && (m.provider || 'codex') === (sel?.provider || 'codex')) || models.find(m => m.model === sel?.model) || null,
    providerOf: item => item?.provider || 'codex',
    resetLabel: () => 'renova às 15:00',
    tokensLabel: n => String(n),
    DesktopPair: () => React.createElement('div', { 'data-desktop-pair': '1' }, 'QR para parear celular')
  };

  const call = async (method, params = {}) => {
    rpcCalls.push([method, params]);
    if (calls[method]) return calls[method](params);
    return {};
  };

  const cache = new Map();
  const phoneTab = { PhoneTab: React.createContext(null), PageTitle: ({ children }) => React.createElement('h1', null, children) };
  const motionKit = { './PhoneTop': phoneTab, './Motion': { PressScale: rn.Pressable },
    './ScreenFade': { useEdgeBack() {} }, './MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) } };
  const load = (file, extra = {}) => {
    if (cache.has(file)) return cache.get(file);
    const exp = {};
    const deps = {
      react: hookReact,
      'react/jsx-runtime': require('react/jsx-runtime'),
      'react-native': rn,
      '../theme': themeMod,
      '../components/ScreenFade': { ScreenFade: ({ children }) => children },
      '../components/PhoneTop': phoneTab,
      './BottomSheet': { BottomSheet: rn.Modal },
      './UsageMeter': { UsageMeter: ({ used }) => React.createElement('span', null, `${used}% usado`) },
      '../desktop': desktopMod,
      '../ai-accounts': aiAccounts,
      '../native': { nativeAvailable: nativeVault },
      '../state/useStore': { useStore: sel => sel({ data }) },
      '../state/store': { selectHome: s => s.data },
      '../mascot-state': (() => { const e = {}; runInNewContext(compile('mascot-state.js'), { exports: e, require: () => ({}) }); return e; })(),
      '../../lib/mimo.mjs': { FACE_COLORS, botColor },
      '../RichMessage': { formatSize: n => `${Math.round(n / 1024)} KB`, RichText: ({ text }) => React.createElement('div', null, text) },
      '../BotBrowserPanel': { __esModule: true, default: ({ bot }) => React.createElement('div', { 'data-browser-live': bot.name }, `Navegador ao vivo de ${bot.name}`) },
      './Setup': { QrScanner: ({ visible }) => visible ? React.createElement('div', null, 'Scanner') : null },
      './shared': sharedMod,
      './Character': { CharacterTab: ({ bot }) => React.createElement('div', null, `Personagem de ${bot.name}`) },
      './FilePreview': { FilePreview: ({ file: f }) => React.createElement('div', { 'data-file-preview': f.name }, `Prévia de ${f.name}`) },
      './Passwords': { PasswordsScreen: ({ bots }) => React.createElement('div', { 'data-passwords': bots.length }, 'Lista de senhas') },
      './PcUpdate': { PcUpdate: () => React.createElement('div', null, 'Atualização do PC') },
      './Usage': { UsageChartCard: () => React.createElement('div', null, 'Gráfico de uso'), BotSpendCard: () => React.createElement('div', null, 'Gasto por bot'), usd: v => `US$ ${v.toFixed(2)}` },
      ...extra
    };
    const kitExp = cache.get('components/kit.js') || (() => {
      const k = {};
      runInNewContext(compile('components/kit.js'), { exports: k, require: name => ({ react: hookReact, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn, '../theme': themeMod, '../styles': { TOP: 0 }, '../desktop': desktopMod, ...motionKit }[name]), setTimeout, clearTimeout, globalThis: {} });
      cache.set('components/kit.js', k);
      return k;
    })();
    deps['./kit'] = kitExp;
    deps['../components/kit'] = kitExp;
    deps['../components/shared'] = sharedMod;
    deps['../components/PcUpdate'] = { PcUpdate: () => React.createElement('div', null, 'Atualização do PC') };
    if (file === 'screens/Computer.js') deps['../components/ComputerViews'] = load('components/ComputerViews.js');
    if (file === 'screens/MyBot.js') deps['../components/MyBotViews'] = load('components/MyBotViews.js');
    runInNewContext(compile(file), { exports: exp, require: name => deps[name], setTimeout, clearTimeout, globalThis: {} });
    for (const [key, val] of Object.entries(exp)) {
      if (typeof val === 'function' && /^[A-Z]/.test(key)) {
        const orig = val;
        exp[key] = props => {
          const prev = activeBucket;
          let bucket = buckets.get(file + ':' + key);
          if (!bucket) { bucket = { states: [], cursor: 0 }; buckets.set(file + ':' + key, bucket); }
          bucket.cursor = 0;
          activeBucket = bucket;
          try { return orig(props); } finally { activeBucket = prev; }
        };
      }
    }
    cache.set(file, exp);
    return exp;
  };

  const render = (Comp, props) => {
    for (const k of Object.keys(presses)) delete presses[k];
    for (const k of Object.keys(inputs)) delete inputs[k];
    for (const k of Object.keys(switches)) delete switches[k];
    return renderToStaticMarkup(React.createElement(Comp, props));
  };

  return { load, render, call, presses, inputs, switches, rpcCalls, diary };
}

test('Computador renderiza visão geral, estados vazios, tema claro, PC e navega por todas as áreas', () => {
  // 1. Unpaired phone (empty state)
  const emptyH = createHarness({ themeName: 'light', data: { bots: [], nodes: [], computer: { paired: false, state: 'offline' } } });
  const { ComputerScreen } = emptyH.load('screens/Computer.js');
  let html = emptyH.render(ComputerScreen, { onMenu: () => {}, call: emptyH.call, reload: async () => {}, onAsk: () => {}, onOpenBot: () => {} });
  assert.match(html, /data-bg="#F7F6F2"/, 'tema claro usa fundo F7F6F2');
  assert.match(html, /Nenhum computador/);
  assert.match(html, /não conectado/);
  assert.match(html, /Conectar computador/);

  // 2. Paired online phone with bots and subviews
  const data = {
    bots: [
      { id: 'c1', name: 'Pipo', isChief: true, home: 'any', color: 'green', updatedAt: '2026-12-10T10:00:00Z' },
      { id: 'b2', name: 'Bia', isChief: false, home: 'pc', color: 'purple', updatedAt: '2026-12-10T09:00:00Z' }
    ],
    computer: { paired: true, id: 'pc1', name: 'Computador de casa', state: 'online' },
    nodes: [{ id: 'pc1', name: 'Computador de casa', online: true }],
    browser: { pages: { c1: { url: 'https://sig.exemplo.br', where: 'pc' } }, control: {} },
    tasks: [],
    active: []
  };
  const asked = [];
  const h = createHarness({ themeName: 'dark', data });
  const Comp = h.load('screens/Computer.js').ComputerScreen;
  const props = { onMenu: () => {}, call: h.call, reload: async () => {}, onAsk: txt => asked.push(txt), onOpenBot: () => {} };

  html = h.render(Comp, props);
  assert.match(html, /data-bg="#0C0D0E"/, 'tema escuro usa fundo 0C0D0E');
  assert.match(html, /Computador de casa/);
  assert.match(html, /ligado/);
  assert.match(html, /Ver navegador ao vivo/);
  assert.doesNotMatch(html, /Assumir controle/);
  assert.doesNotMatch(html, />Agora</);
  assert.match(html, /1 aba do bot/);
  assert.match(html, /Bloquear a tela/);
  assert.match(html, /data-avatar="Bia"[^>]*data-animated="false"/, 'bichinho na lista fica parado');

  // Navigate to Ver navegador ao vivo -> voltar
  h.presses['Ver navegador ao vivo']();
  html = h.render(Comp, props);
  assert.match(html, /Navegador ao vivo de Pipo/);
  assert.match(html, /Eu faço o login/);
  h.presses['Voltar']();

  // Navigate to Arquivos -> empty state -> Pedir ao Pipo -> Voltar
  h.render(Comp, props);
  h.presses['Arquivos. Buscar e enviar']();
  html = h.render(Comp, props);
  assert.match(html, /Documentos/);
  assert.match(html, /Pedir ao Pipo para achar algo/);
  h.presses['Voltar']();

  // Navigate to Navegador
  h.render(Comp, props);
  h.presses['Navegador. 1 aba do bot']();
  html = h.render(Comp, props);
  assert.match(html, /Navegador ao vivo de Pipo/);
  assert.match(html, /Você digita a senha\. O Pipo não vê\./);
  assert.match(html, /Eu faço o login/);
  h.presses['Voltar']();

  // Navigate to Trabalhos
  h.render(Comp, props);
  h.presses['Trabalhos. Nenhum rodando']();
  html = h.render(Comp, props);
  assert.match(html, /Trabalhos/);
  assert.match(html, /Quando um trabalho termina, o Pipo volta na conversa para te contar\./);
  h.presses['Voltar']();

  // Navigate to Senhas
  h.render(Comp, props);
  h.presses['Senhas. Protegidas']();
  html = h.render(Comp, props);
  assert.match(html, /Lista de senhas/);
  h.presses['Voltar']();

  // Navigate to Parear (phone)
  h.render(Comp, props);
  h.presses['Parear computador']();
  html = h.render(Comp, props);
  assert.match(html, /Aponte para o código no PC/);
  assert.match(html, /Ler o código/);
  assert.match(html, /Digitar o código/);

  // 3. Desktop PC mode shows Este computador and DesktopPair
  const pcH = createHarness({ desktopMode: true, data: { ...data, deviceKind: 'computer' } });
  const PcComp = pcH.load('screens/Computer.js').ComputerScreen;
  html = pcH.render(PcComp, { onMenu: () => {}, call: pcH.call, reload: async () => {}, onAsk: () => {}, onOpenBot: () => {} });
  assert.match(html, /Computador de casa/);
  pcH.presses['Conectar celular']();
  html = pcH.render(PcComp, { onMenu: () => {}, call: pcH.call, reload: async () => {}, onAsk: () => {}, onOpenBot: () => {} });
  assert.match(html, /QR para parear celular/);
});

test('Computador subviews rendem dados reais: Documentos + Documento aberto e Trabalhos rodando/terminados', () => {
  const h = createHarness({
    data: {
      bots: [{ id: 'c1', name: 'Pipo', isChief: true }],
      tasks: []
    }
  });
  const { FilesView, DocumentOpenView, JobsView } = h.load('components/ComputerViews.js');

  const doc = { id: 'f1', name: 'Relatório de Física.pdf', size: 2048000, createdAt: '2026-12-10T12:00:00Z', botName: 'Pipo', available: true };
  let asked = '';
  const docHtml = h.render(DocumentOpenView, { file: doc, call: h.call, onBack: () => {}, onAsk: t => { asked = t; } });
  assert.match(docHtml, /Relatório de Física\.pdf/);
  assert.match(docHtml, /Prévia de Relatório de Física\.pdf/);
  h.inputs['Peça uma mudança']('resuma a conclusão');
  h.render(DocumentOpenView, { file: doc, call: h.call, onBack: () => {}, onAsk: t => { asked = t; } });
  h.presses['Enviar pedido sobre o arquivo']();
  assert.equal(asked, 'Sobre o arquivo “Relatório de Física.pdf”: resuma a conclusão');

  const hFiles = createHarness({ data: { bots: [{ id: 'c1', name: 'Pipo', isChief: true }], tasks: [] } });
  const { FilesView: FilesView2 } = hFiles.load('components/ComputerViews.js');
  const filesHtml = hFiles.render(FilesView2, { computerName: 'PC Casa', chiefName: 'Pipo', call: hFiles.call, onBack: () => {}, onOpenFile: () => {}, onAsk: () => {} });
  assert.match(filesHtml, /Carregando arquivos…/);

  const hJobs = createHarness({ data: { bots: [{ id: 'c1', name: 'Pipo' }], tasks: [{ id: 't1', bot_id: 'c1', state: 'running', step: 'Lendo pasta' }] } });
  const { JobsView: JobsView2 } = hJobs.load('components/ComputerViews.js');
  const jobsHtml = hJobs.render(JobsView2, {
    data: { bots: [{ id: 'c1', name: 'Pipo' }], tasks: [{ id: 't1', bot_id: 'c1', state: 'running', step: 'Lendo pasta' }] },
    chiefName: 'Pipo', call: hJobs.call, reload: async () => {}, onBack: () => {}
  });
  assert.match(jobsHtml, /Rodando/);
  assert.match(jobsHtml, /Lendo pasta/);
});

test('Meu bot renderiza estado vazio, bichinho animado com botStateInfo e todas as sub-telas no claro e escuro', () => {
  // 1. Sem Chefe
  const emptyH = createHarness({ data: { bots: [], models: [{ provider: 'claude', model: 'sonnet', displayName: 'Claude Sonnet' }] } });
  const EmptyMyBot = emptyH.load('screens/MyBot.js').MyBotScreen;
  let html = emptyH.render(EmptyMyBot, { onMenu: () => {}, onCreateChief: () => {} });
  assert.match(html, /Seu bot principal/);
  assert.match(html, /Criar o meu bot/);

  // 2. Com Chefe esperando você -> bichinho animado acenando + todas as áreas
  const data = {
    bots: [
      { id: 'c1', name: 'Pipo', isChief: true, color: 'green', face: { seed: 'Pipo', color: '#34C9A8' }, provider: 'claude', model: 'sonnet', reasoningEffort: 'medium', home: 'any', soul: 'Direto e gentil', createdAt: new Date(Date.now() - 5 * 86400000).toISOString(), updatedAt: '2026-12-10T10:00:00Z' },
      { id: 'b2', name: 'Bia', isChief: false, color: 'blue', createdAt: '2026-12-08T10:00:00Z', updatedAt: '2026-12-10T09:00:00Z' }
    ],
    approvals: [{ id: 'a1', botId: 'c1', title: 'Enviar e-mail' }],
    decisions: [],
    active: [],
    models: [
      { provider: 'claude', model: 'sonnet', displayName: 'Claude Sonnet', isDefault: true, efforts: ['low', 'medium', 'high'], defaultEffort: 'medium' },
      { provider: 'codex', model: 'gpt-6-luna', displayName: 'GPT-6-Luna', isDefault: true, efforts: ['medium'], defaultEffort: 'medium' }
    ],
    connections: { claude: { loggedIn: true }, codex: { loggedIn: true } },
    initiative: { morningOn: true, morning: '08:00', roundsOn: true, rounds: ['11:00', '15:00', '19:00'], diaryOn: true, diary: '21:30', quietOn: true, quiet: ['22:00', '07:00'] },
    style: ['Fala curto e sem rodeios'],
    aiAccounts: { here: { accounts: { claude: [{ id: 'default', label: 'Conta principal', loggedIn: true }, { id: 'trabalho', label: 'Trabalho', loggedIn: true }] } } },
    computer: { paired: true, name: 'Computador de casa', state: 'online' },
    usage: { days: [{ date: '2026-12-10', input: 1000, cached: 500, output: 200, cost: 0.02 }], limits: { claude: { windows: [{ key: 'five_hour', used: 42, resetsAt: '2026-12-10T18:00:00Z' }] } }, bots: { c1: { today: { input: 1000, output: 200 }, week: { input: 1000, cached: 500, output: 200, turns: 2 }, cost: { today: 0.02, week: 0.02 } } } }
  };

  const h = createHarness({ themeName: 'light', data });
  const MyBot = h.load('screens/MyBot.js').MyBotScreen;
  let memOpened = 0, mapOpened = 0;
  const props = {
    onStyleSave: async () => {},
    loadDiary: async () => ({ day: '2026-12-09', body: '## Ajudou\nResumos curtos.\n## Para amanhã\n- Lembrar da prova' }),
    onMenu: () => {},
    onProfile: () => {},
    onMemory: () => { memOpened++; },
    onOpenMap: () => { mapOpened++; },
    onTeam: () => {},
    onUsage: () => {},
    onSettings: () => {},
    call: h.call,
    reload: async () => {},
    onAsk: () => {},
    onRefreshLimits: async () => {}
  };

  html = h.render(MyBot, props);
  assert.match(html, /data-bg="#F7F6F2"/);
  assert.match(html, /data-avatar="Pipo"[^>]*data-state="waiting"[^>]*data-animated="true"/);
  assert.match(html, /esperando você/);
  assert.match(html, /Visual/);
  assert.match(html, /Jeito de ser/);
  assert.match(html, /Cérebro/);
  assert.match(html, /Memória/);
  assert.match(html, /Diário/);
  assert.match(html, /Quando ele fala primeiro/);
  assert.match(html, /Conectores/);
  assert.match(html, /Uso e limites/);

  // Navigate to Visual -> test colors/name (sem Poses nem promessas futuras) -> back
  h.presses['Visual. Cor Água · nome e função']();
  html = h.render(MyBot, props);
  assert.match(html, /Personagem de Pipo/);
  h.presses['Cores']();
  html = h.render(MyBot, props);
  assert.match(html, /Cores/);
  assert.doesNotMatch(html, /Poses/);
  assert.doesNotMatch(html, /Roupas e acessórios/);
  assert.match(html, /data-avatar="Pipo"[^>]*data-animated="false"/, 'miniaturas de cores ficam paradas');
  h.presses['Cor Violeta']();
  h.presses['Nome']();
  html = h.render(MyBot, props);
  assert.match(html, /O que ele faz/);
  h.presses['Voltar']();

  // Navigate to Jeito de ser -> back
  h.render(MyBot, props);
  h.presses['Jeito de ser. Direto e gentil']();
  html = h.render(MyBot, props);
  assert.match(html, /Fala curto e sem rodeios/);
  h.presses['Voltar']();

  // Navigate to Cérebro -> back
  h.render(MyBot, props);
  h.presses['Cérebro. Claude Sonnet']();
  html = h.render(MyBot, props);
  assert.match(html, /Qual IA usar/);
  assert.match(html, /Se o limite acabar/);
  assert.match(html, /Onde ele roda/);
  assert.match(html, /Computador de casa/);
  // The accounts of the IA in use, which only the old profile offered.
  assert.match(html, /Conta principal/); h.presses.Trabalho();
  assert.ok(h.rpcCalls.some(item => JSON.stringify(item).includes('"aiAccount":"trabalho"')));
  h.presses['Voltar']();

  // Navigate to Memória -> shortcuts to Memória & Mapa dos documentos
  h.render(MyBot, props);
  h.presses['Memória. O que ele lembra de você']();
  html = h.render(MyBot, props);
  assert.match(html, /Abrir tela Memória/);
  assert.match(html, /Mapa dos documentos na Biblioteca/);
  h.presses['Abrir tela Memória']();
  assert.equal(memOpened, 1);
  h.render(MyBot, props);
  h.presses['Memória. O que ele lembra de você']();
  h.render(MyBot, props);
  h.presses['Mapa dos documentos na Biblioteca']();
  assert.equal(mapOpened, 1);

  // Navigate to Diário -> back
  h.render(MyBot, props);
  h.presses['Diário. O que aprendeu e o que prepara']();
  html = h.render(MyBot, props);
  assert.match(html, /Diário/);
  h.presses['Voltar']();

  // Navigate to Quando ele fala primeiro -> back
  h.render(MyBot, props);
  h.presses['Quando ele fala primeiro. Manhã e 3 rondas']();
  html = h.render(MyBot, props);
  assert.match(html, /Resumo da manhã/);
  assert.match(html, /Horário de silêncio/);
  h.presses['Voltar']();

  // Navigate to Uso e limites -> back
  h.render(MyBot, props);
  h.presses['Uso e limites. Quanto as IAs gastaram e limites da conta']();
  html = h.render(MyBot, props);
  assert.match(html, /42% usado/);
  assert.match(html, /Gráfico de uso/);
  assert.match(html, /Gasto por bot/);
});

test('Chromium: navega por todas as abas e sub-telas de Computador e Meu bot nos dois temas', { skip: !hasChrome, timeout: 600000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-comp-meubot-web-'));
  const ui = join(directory, 'ui');
  await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], { cwd: new URL('../mobile', import.meta.url).pathname, timeout: 400000, maxBuffer: 1 << 26 });

  const selection = { model: 'test', reasoningEffort: 'low' };
  const codex = {
    status: async () => ({ available: true, loggedIn: true }),
    models: async () => [
      { provider: 'codex', ...selection, displayName: 'GPT-6-Luna', isDefault: true, efforts: ['low', 'medium'], defaultEffort: 'low' },
      { provider: 'codex', model: 'gpt-6-pro', displayName: 'GPT-6-Pro', efforts: ['low', 'high'], defaultEffort: 'low' }
    ],
    limits: async () => ({ plan: 'plus', windows: [{ key: 'five_hour', used: 24, resetsAt: new Date(Date.now() + 3600000).toISOString() }] })
  };

  const app = await createSupervisor({ directory: join(directory, 'sup'), port: 0, codex, execute: async () => ({ text: 'Oi!', ...selection }) });
  await app.rpc('initiative.set', { quietOn: false });
  let browser, web;
  t.after(async () => {
    if (browser) await browser.close();
    if (web) web.close();
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  const chief = await app.rpc('bot.create', { name: 'Pipo', isChief: true, ...selection, face: { seed: 'Pipo', color: '#34C9A8' } });
  await app.rpc('bot.create', { name: 'Bia', home: 'pc', ...selection });
  await app.rpc('person.update', { name: 'Augusto' });
  await app.rpc('memory.save', { topic: 'about', text: 'Estuda engenharia' });
  await app.rpc('notes.write', { path: 'chefe/diario/2026-12-09.md', text: '## Ajudou\nResumos diretos.\n\n## Para amanhã\n- Revisar provas', create: true });
  await app.rpc('notes.write', { path: 'entregas/resumo.md', text: '# Resumo\nLigado a [[chefe/diario/2026-12-09.md]]', create: true });
  app.db.run('INSERT INTO attachments(id,bot_id,name,mime,size,created_at) VALUES(?,?,?,?,?,?)',
    '11111111-1111-4111-8111-111111111111', chief.id, 'notas.txt', 'text/plain', 12, new Date().toISOString());
  const { writeFileSync, mkdirSync } = await import('node:fs');
  mkdirSync(join(directory, 'sup', 'attachments'), { recursive: true });
  writeFileSync(join(directory, 'sup', 'attachments', '11111111-1111-4111-8111-111111111111'), 'Olá arquivo!');

  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' };
  web = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    let file = normalize(join(ui, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ui) || !existsSync(file) || !statSync(file).isFile()) file = join(ui, 'index.html');
    let body = await readFile(file);
    if (file.endsWith('index.html')) {
      body = Buffer.from(body.toString('utf8').replace('<head>', `<head><script>window.MYBOTS_DESKTOP=${JSON.stringify({ port: app.port, token: app.token })}</script>`));
    }
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }).end(body);
  }).listen(0, '127.0.0.1');
  await new Promise(resolve => web.on('listening', resolve));

  const { chromium } = createRequire(new URL('../pc/package.json', import.meta.url))('playwright-core');
  browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox'] });

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(version => { try { localStorage.setItem('mybots.seenVersion', version); } catch {} }, APP_VERSION);
  await page.goto(`http://127.0.0.1:${web.address().port}/`);
  await page.getByText('Conectado', { exact: true }).first().waitFor({ timeout: 40000 });

  // --- COMPUTADOR ---
  await page.getByRole('button', { name: 'Computador' }).click();
  await page.getByText('Ver navegador ao vivo', { exact: true }).first().waitFor();
  assert.equal(await page.getByText('Assumir controle', { exact: true }).count(), 0);

  // Ver navegador ao vivo -> voltar
  await page.getByRole('button', { name: 'Ver navegador ao vivo' }).click();
  await page.getByText('Você digita a senha. O Pipo não vê.', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Voltar' }).click();

  // Arquivos -> abrir documento -> voltar
  await page.getByRole('button', { name: /Arquivos/ }).click();
  await page.getByText('notas.txt', { exact: true }).first().waitFor({ timeout: 10000 });
  await page.getByText('notas.txt', { exact: true }).first().click();
  await page.getByText('Olá arquivo!', { exact: false }).first().waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Voltar' }).click();
  await page.getByRole('button', { name: 'Voltar' }).click();

  // Navegador
  await page.getByRole('button', { name: /Navegador/ }).click();
  await page.getByText('Você digita a senha. O Pipo não vê.', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Voltar' }).click();

  // Trabalhos
  await page.getByRole('button', { name: /Trabalhos/ }).click();
  await page.getByText(/Nenhum trabalho rodando|Rodando/).first().waitFor();
  await page.getByRole('button', { name: 'Voltar' }).click();

  // Senhas
  await page.getByRole('button', { name: /Senhas/ }).click();
  await page.getByText('Protegidas', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Voltar' }).click();

  // --- MEU BOT ---
  await page.getByRole('button', { name: 'Meu bot' }).click();
  await page.getByText(/com você há 1 dia/).first().waitFor();
  const bigMascot = page.locator('[data-mascot-animated="true"]').first();
  await bigMascot.waitFor();

  // Visual -> trocar cor e salvar
  await page.getByRole('button', { name: /Visual/ }).click();
  await page.getByRole('tab', { name: 'Cores' }).click();
  await page.getByRole('radio', { name: 'Cor Violeta' }).click();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByText(/Cor Violeta/).first().waitFor({ timeout: 10000 });

  // Jeito de ser -> voltar
  await page.getByRole('button', { name: /Jeito de ser/ }).click();
  await page.getByLabel('Jeito e limites do bot').waitFor();
  await page.getByRole('button', { name: 'Voltar' }).click();

  // Cérebro -> voltar
  await page.getByRole('button', { name: /Cérebro/ }).click();
  await page.getByText('Qual IA usar', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Voltar' }).click();

  // Memória -> tópico + atalho Mapa dos documentos na Biblioteca
  await page.getByRole('button', { name: /^Memória\./ }).click();
  await page.getByText('Estuda engenharia', { exact: true }).first().waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Mapa dos documentos na Biblioteca' }).click();
  await page.getByRole('button', { name: 'Ver como grafo' }).waitFor({ timeout: 10000 });

  // Volta para Meu bot -> Diário -> Uso e limites -> Tema claro
  await page.getByRole('button', { name: 'Meu bot' }).click();
  await page.getByRole('button', { name: /^Diário\./ }).click();
  await page.getByText('Resumos diretos.', { exact: true }).first().waitFor({ timeout: 10000 });
  await page.getByText('Revisar provas', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Voltar' }).click();

  await page.getByRole('button', { name: /^Uso e limites\./ }).click();
  await page.locator('[role=progressbar][aria-valuenow="24"]').first().waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Voltar' }).click();

  // Tema claro
  await app.rpc('person.update', { theme: 'light' });
  await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(247, 246, 242)', { timeout: 10000 });
  await page.getByRole('button', { name: 'Computador' }).click();
  await page.getByText('Ver navegador ao vivo', { exact: true }).first().waitFor();

  assert.deepEqual(errors, [], 'nenhum erro no console ou página');
});
