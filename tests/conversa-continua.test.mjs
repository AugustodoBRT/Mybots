import test from 'node:test';
import { finishedTeam, withTeam } from '../mobile/state/chief-home.js';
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
import { createSupervisor } from '../supervisor/index.mjs';
import { APP_VERSION } from '../mobile/changelog.js';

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

function loadChatHarness({ desktopMode = false, homeData = { bots: [{ id: 'chief-1', isChief: true }], pendingItems: [{ state: 'open' }], chiefReady: true, supervisorConnected: true, active: [], approvals: [], person: { name: 'Augusto' } }, reduceMotion = false } = {}) {
  const presses = {}, rendered = { flatLists: [], chatTops: [], composers: [], avatars: [] };
  const host = tag => ({ children, accessibilityRole, accessibilityLabel, accessibilityState, style, contentContainerStyle, onPress, keyboardShouldPersistTaps, showsVerticalScrollIndicator, numberOfLines, ...rest }) => {
    if (onPress && accessibilityLabel) presses[accessibilityLabel] = onPress;
    return React.createElement(tag, { role: accessibilityRole, 'aria-label': accessibilityLabel, 'aria-selected': accessibilityState?.selected, ...rest }, children);
  };
  const C = { ...PHONE_PALETTES.dark, chrome: '#08090A' };
  const themeMod = {
    C,
    F: { r: 'r', m: 'm', s: 's', b: 'b', x: 'x' },
    HUES: { green: '#34C9A8' },
    themed: factory => new Proxy({}, { get: (_, key) => factory()[key] }),
    Icon: ({ name }) => React.createElement('i', { 'data-icon': name }),
    hueOf: () => '#34c9a8'
  };
  const desktopMod = {
    desktop: desktopMode ? { port: 1, token: 't' } : null,
    native: null,
    pwa: false,
    readingColumn: {},
    pendingBrowser: {},
    desktopBus: { on: () => () => {}, emit: () => {} }
  };
  const FlatList = props => {
    rendered.flatLists.push(props);
    return React.createElement('section', { 'data-flatlist': '1', 'data-inverted': String(Boolean(props.inverted)) },
      props.ListFooterComponent || null,
      props.data?.length ? props.data.map((item, i) => React.createElement('div', { key: props.keyExtractor ? props.keyExtractor(item, i) : i }, props.renderItem({ item, index: i }))) : (props.ListEmptyComponent || null),
      props.ListHeaderComponent || null
    );
  };
  const rn = {
    FlatList,
    View: host('div'),
    Text: host('span'),
    Pressable: host('button'),
    ScrollView: host('main'),
    TextInput: host('input'),
    Animated: {
      View: host('div'),
      Value: class { constructor(v) { this.v = v; } setValue(v) { this.v = v; } interpolate() { return 0; } },
      timing: () => ({ start: cb => cb?.({ finished: true }), stop() {} }),
      spring: () => ({ start() {}, stop() {} }),
      createAnimatedComponent: comp => comp
    },
    Easing: { bezier: () => x => x, out: x => x, in: x => x, quad: x => x },
    AccessibilityInfo: { isReduceMotionEnabled: async () => reduceMotion, addEventListener: () => ({ remove() {} }) },
    Vibration: { vibrate() {} },
    Platform: { OS: desktopMode ? 'web' : 'android' }
  };
  const sharedMod = {
    useLiveCallback: fn => fn,
    useStickyScroll: () => ({ scroll: { current: null }, toEnd() {}, away: false, props: {} }),
    offline: () => false,
    HUE_OF: () => '#34c9a8',
    IconButton: ({ label, onPress }) => { if (onPress && label) presses[label] = onPress; return React.createElement('button', { 'aria-label': label }); },
    Avatar: props => { rendered.avatars.push(props); return React.createElement('span', { 'data-avatar': props.bot?.name, 'data-animated': String(props.animated) }); },
    Dots: () => null,
    seenText: () => '',
    findModel: () => ({ displayName: 'Test' }),
    EFFORT_NAMES: { low: 'Baixo' },
    Notice: ({ text }) => React.createElement('div', null, text),
    ModelSettings: () => null,
    EarlierButton: ({ onPress }) => { presses['Ver mensagens anteriores'] = onPress; return React.createElement('button', { 'aria-label': 'Ver mensagens anteriores' }, 'Ver mensagens anteriores'); },
    PasswordOfferCard: () => null,
    ApprovalCard: () => null,
    ToEndButton: () => null,
    Composer: props => { rendered.composers.push(props); return React.createElement('textarea', { 'aria-label': props.accessibilityLabel, value: props.value, readOnly: true }); },
    PROVIDER_NAMES: { codex: 'Codex' },
    greeting: () => 'Boa tarde'
  };

  const loadFile = (file, depsMap) => {
    const exports = {};
    runInNewContext(compile(file), { exports, require: name => depsMap[name], setTimeout, clearTimeout, globalThis: {} });
    return exports;
  };

  rn.Animated.FlatList = rn.FlatList;
  const sessionsMod = loadFile('state/sessions.js', {});
  const mascotStateMod = loadFile('mascot-state.js', {});
  const motionMod = loadFile('components/Motion.js', { react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn, '../desktop': desktopMod });
  const chiefHeroMod = loadFile('components/ChiefHero.js', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn,
    './shared': sharedMod, '../desktop': desktopMod, '../state/useStore': { useStore: sel => sel({ data: homeData }) }, '../theme': themeMod, '../mascot-state': mascotStateMod, '../state/ideas': loadFile('state/ideas.js', {})
  });
  const chatMod = loadFile('screens/Chat.js', {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn,
    '../components/ChiefTeam': { ChiefStatus: () => null, DelegationCards: () => null, DirectDelegationCards: () => null, DirectDelegationCard: ({ group }) => React.createElement('p', null, group.summary) },
    '../state/chief-home': { finishedTeam, withTeam },
    '../components/ChiefHero': chiefHeroMod,
    '../state/sessions': sessionsMod,
    '../mascot-state': mascotStateMod,
    '../state/conversation-memory': loadFile('state/conversation-memory.js', { react: React }),
    '../keyboard': { KeyboardArea: ({ children }) => children },
    '../state/useStore': { useStore: sel => sel({ data: homeData }) },
    '../state/store': { selectConversation: () => s => s },
    '../components/shared': sharedMod,
    '../native': { nativeAvailable: !desktopMode, pickFile: async () => null },
    '../components/Report': { reportOpen: () => false },
    '../desktop': desktopMod,
    '../styles': { BOTTOM: 0, styles: new Proxy({}, { get: () => ({}) }) },
    '../theme': themeMod,
    '../components/PhoneBrowserLive': { __esModule: true, default: () => null },
    '../BotBrowserPanel': { __esModule: true, default: () => null, BrowserHelpCard: () => null, BrowserTimeline: () => null, PhoneLiveCard: () => null, ReturnCard: () => null },
    '../components/Message': { LiveMessage: ({ message }) => React.createElement('article', { 'data-msg-id': message.id }, message.text) },
    '../RichMessage': { FileChip: () => null },
    '../components/QueuePanel': { QueuePanel: () => null },
    '../components/PhoneTop': { TOP_SPACE: 160, usePhoneScroll: () => ({}), PhoneTop: props => {
      rendered.chatTops.push(props);
      return React.createElement('header', null, sharedMod.Avatar({ bot: props.bot, animated: true }));
    } },
    '../components/Conversation': { WorkCard: () => null, ApprovalPrompt: () => null, AttachSheet: () => null, LimitCard: () => null, useStepTrail: () => [], limitReset: () => null, otherModel: () => null },
    '../components/MessageActions': { Actionable: ({ children }) => children, MessageActionSheet: () => null, quoteOf: () => '' },
    '../components/Motion': motionMod
  });

  const render = (Comp, props) => renderToStaticMarkup(React.createElement(Comp, props));
  return { chatMod, chiefHeroMod, motionMod, presses, rendered, render };
}

test('contrato sem mapa de bolinhas nem nova sessão por visita', () => {
  const heroSrc = readFileSync(new URL('../mobile/components/ChiefHero.js', import.meta.url), 'utf8');
  const chatSrc = readFileSync(new URL('../mobile/screens/Chat.js', import.meta.url), 'utf8');
  const appSrc = readFileSync(new URL('../mobile/App.js', import.meta.url), 'utf8');

  assert.ok(!heroSrc.includes('GraphCanvas') && !heroSrc.includes('MemoryGraph'), 'ChiefHero não importa o mapa');
  assert.ok(!heroSrc.includes('notes.graph'), 'ChiefHero não lê notes.graph na abertura');
  assert.ok(!heroSrc.includes('Continuar:') && !heroSrc.includes('Ver sessões'), 'ChiefHero não mostra Continuar nem Ver sessões');
  assert.ok(!chatSrc.includes('SessionList') && !chatSrc.includes('sessionsOf'), 'Chat não usa lista de sessões na abertura');
  assert.ok(!appSrc.includes('opened: true') && !appSrc.includes('visitStarted'), 'App não cria sessão nova a cada visita');
  assert.match(appSrc, /bot\.newSession/, '/clear continua chamando bot.newSession');
});

test('conversa contínua do Chefe: abre na última mensagem com dias separados e carrega mais ao rolar para cima', () => {
  const { chatMod, rendered, render } = loadChatHarness();
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86400000);
  const bot = {
    id: 'chief-1',
    name: 'Chefe',
    isChief: true,
    messageCount: 5,
    messages: [
      { id: 's1', role: 'system', text: 'Nova sessão iniciada ao abrir o app. A conversa continua.', session: 'a', createdAt: yesterday.toISOString() },
      { id: 'm1', role: 'user', text: 'Mensagem de ontem', session: 'a', createdAt: yesterday.toISOString() },
      { id: 's2', role: 'system', text: 'Sessão retomada. A conversa continua de onde parou.', session: 'b', createdAt: today.toISOString() },
      { id: 'm2', role: 'user', text: 'Oi de hoje', session: 'b', createdAt: today.toISOString() },
      { id: 'm3', role: 'assistant', text: 'Última resposta', session: 'b', createdAt: today.toISOString() }
    ]
  };
  const html = render(chatMod.ChatView, {
    bot,
    data: { bots: [bot], models: [], connections: {}, presence: {}, active: [], approvals: [], tasks: [], activity: [], browser: {} },
    draft: '',
    setDraft() {},
    sending: false,
    saving: false,
    mode: 'phone',
    more: true,
    onEarlier: async () => {},
    onSend: async () => true
  });

  const list = rendered.flatLists[0];
  assert.equal(list.inverted, true, 'FlatList invertida abre na última mensagem');
  assert.equal(list.data[0].id, 'm3', 'a última mensagem fica no índice 0 (fundo da tela)');
  assert.ok(list.data.every(item => item.id !== 's1' && item.id !== 's2'), 'marcadores de visita ficam ocultos');
  assert.ok(list.data.some(item => item.role === 'day' && item.text === 'Hoje'), 'separador Hoje presente');
  assert.ok(list.data.some(item => item.role === 'day' && item.text === 'Ontem'), 'separador Ontem presente');
  assert.equal(typeof list.onEndReached, 'function', 'rolar para cima carrega mais no Chefe');
  assert.ok(html.includes('Ver mensagens anteriores'), 'botão de carregar anteriores aparece quando more=true');
  assert.ok(html.includes('Última resposta') && html.includes('Mensagem de ontem'), 'histórico contínuo aparece inteiro');
  assert.ok(!html.includes('Sugestão:'), 'ChiefHero não aparece quando há mensagens');
  assert.equal(rendered.chatTops[0].bot.name, bot.name);
  assert.equal(list.contentContainerStyle.at(-1).paddingBottom, 160, 'a lista invertida reserva espaço para o topo');
});

test('começo leve do Chefe: só quando não há mensagens, com o bichinho vivo e sugestões que escrevem na caixa', () => {
  const { chatMod, presses, rendered, render } = loadChatHarness();
  const drafts = [], sent = [];
  const bot = { id: 'chief-1', name: 'Pipo', isChief: true, messageCount: 0, messages: [] };
  const baseProps = {
    bot,
    data: { bots: [bot], models: [], connections: {}, presence: {}, active: [], approvals: [], tasks: [], activity: [], browser: {} },
    draft: '',
    setDraft: v => drafts.push(v),
    sending: false,
    saving: false,
    mode: 'phone',
    more: false,
    onSend: async t => { sent.push(t); return true; }
  };

  const emptyHtml = render(chatMod.ChatView, baseProps);
  assert.equal(rendered.chatTops[0].bot.name, 'Pipo');
  assert.equal(rendered.avatars.filter(avatar => avatar.bot?.id === 'chief-1').length, 1, 'a abertura vazia mostra o mascote uma vez');
  assert.match(emptyHtml, /Boa tarde, Augusto\./);
  assert.match(emptyHtml, /Diga o que precisa: Pipo cuida ou chama quem sabe\./);
  assert.equal(rendered.avatars.some(a => a.bot?.id === 'chief-1' && a.animated !== false), true, 'bichinho vivo no começo');
  assert.match(emptyHtml, /O que temos para hoje.*Criar uma rotina.*Montar um bot/s);

  // Tapping a suggestion writes its prompt to the composer without sending.
  presses['Sugestão: O que temos para hoje?']();
  assert.deepEqual(drafts, ['Veja o que está pendente e me diga por onde vale começar hoje.']);
  assert.deepEqual(sent, [], 'tocar na sugestão escreve na caixa sem enviar');

  // If messageCount > 0 while messages have not loaded yet, do not flash the empty hero.
  rendered.chatTops.length = 0;
  const loadingHtml = render(chatMod.ChatView, { ...baseProps, bot: { ...bot, messageCount: 12, messages: [] } });
  assert.ok(!loadingHtml.includes('Sugestão:'), 'não mostra começo leve enquanto as mensagens ainda carregam');

  // If DB only had legacy session-open markers and more=false, treat as empty and show lightweight start.
  const onlyMarkersHtml = render(chatMod.ChatView, {
    ...baseProps,
    bot: { ...bot, messageCount: 1, messages: [{ id: 's1', role: 'system', text: 'Nova sessão iniciada ao abrir o app.', createdAt: new Date().toISOString() }] }
  });
  assert.ok(onlyMarkersHtml.includes('Sugestão:'), 'mostra começo leve quando só existem marcadores ocultos');
});

test('PC: conversa contínua e início leve funcionam sem mapa também no desktop', () => {
  const { chatMod, presses, rendered, render } = loadChatHarness({ desktopMode: true });
  const drafts = [];
  const bot = { id: 'chief-1', name: 'Pipo', isChief: true, messageCount: 0, messages: [] };
  const html = render(chatMod.ChatView, {
    bot,
    data: { bots: [bot], models: [], connections: {}, presence: {}, active: [], approvals: [], tasks: [], activity: [], browser: {} },
    draft: '',
    setDraft: v => drafts.push(v),
    sending: false,
    saving: false,
    mode: 'phone',
    more: false,
    onSend: async () => true
  });
  assert.match(html, /Boa tarde, Augusto\./);
  assert.equal(rendered.avatars.some(a => a.bot?.id === 'chief-1' && a.animated === false), true);
  presses['Sugestão: Criar uma rotina']();
  assert.deepEqual(drafts, ['Quero criar uma rotina. Ajude-me a definir a tarefa e o horário.']);
});

test('reduzir movimento: animações da conversa respeitam AccessibilityInfo', () => {
  const { motionMod, render } = loadChatHarness({ reduceMotion: true });
  const html = render(motionMod.Appear, { inverted: true, children: React.createElement('p', null, 'nova') });
  assert.ok(html.includes('nova'));
  const fade = render(motionMod.FadePresence, { show: false, children: React.createElement('p', null, 'oculto') });
  assert.equal(fade, '');
});

test('pedir as mensagens anteriores durante uma atualização da conversa espera e carrega as antigas', async () => {
  const source = readFileSync(new URL('../mobile/App.js', import.meta.url), 'utf8');
  const start = source.indexOf('const loadChat = useCallback('), end = source.indexOf('}, []);', start) + 7;
  const calls = [], answers = [], pages = [];
  const chats = { bot: { messages: [], before: 30, more: true } };
  const loadChat = new Function('useCallback', 'loadingPages', 'chatsRef', 'appStore', 'supervisor', 'chatVersions', `${source.slice(start, end)} return loadChat;`)(
    fn => fn, { current: new Map() }, { current: chats },
    { getSnapshot: () => ({ chats, data: {} }), page: (key, page, older) => pages.push([page.name, older]) },
    { current: { call: (method, params) => { calls.push(params); return new Promise(resolve => answers.push(resolve)); } } }, { current: new Map() });
  const latest = loadChat({ botId: 'bot' }), older = loadChat({ botId: 'bot' }, true), again = loadChat({ botId: 'bot' });
  assert.equal(calls.length, 1, 'uma página por vez');
  answers[0]({ name: 'últimas' }); await latest; await again;
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls[1], { botId: 'bot', before: 30 });
  answers[1]({ name: 'antigas' }); await older;
  assert.deepEqual(pages, [['últimas', false], ['antigas', true]]);
});

test('um estado que chegou atrasado em relação a um evento é lido de novo', async () => {
  const source = readFileSync(new URL('../mobile/App.js', import.meta.url), 'utf8');
  const start = source.indexOf('const loadSupervisorState = useCallback('), end = source.indexOf('}, []);', start) + 7;
  const { createStore } = await import('../mobile/state/store.js');
  const store = createStore(); store.snapshot({ seq: 1, bots: [], rooms: [], approvals: [] });
  let calls = 0; const ref = current => ({ current });
  const load = new Function('useCallback', 'stateRequest', 'supervisor', 'stateDetails', 'phoneMode', 'appStore', 'setLoadError', 'eventRefresh', `${source.slice(start, end)} return loadSupervisorState;`)(
    fn => fn, ref(0), ref({ call: async () => {
      calls++;
      if (calls === 1) { store.event('task.progress', { seq: 2, botId: 'b', step: 'lendo' }); return { seq: 1, bots: [], rooms: [], approvals: [] }; }
      return { seq: 2, bots: [], rooms: [], approvals: [{ id: 'a1' }] };
    } }), ref(false), ref('phone'), store, () => {}, ref(null));
  await load();
  await new Promise(resolve => setTimeout(resolve, 600));
  assert.equal(calls, 2);
  assert.deepEqual(store.getSnapshot().data.approvals, [{ id: 'a1' }]);
});

test('abrir o app depois de um reset antigo mostra a conversa guardada e não a apaga quando o estado chega', async () => {
  const { createStore, selectConversation } = await import('../mobile/state/store.js');
  const { cachedState } = await import('../mobile/local.js');
  const messages = [{ id: '1', role: 'user', text: 'Oi' }, { id: '2', role: 'assistant', text: 'Bom dia!' }];
  const open = saved => {
    const store = createStore(); const opened = cachedState(saved, store.getSnapshot());
    store.setData(opened.data); store.setChats(opened.chats); return store;
  };
  const shown = store => selectConversation('c')(store.getSnapshot()).bot.messages.length;
  for (const reset of ['', '000000000001:a']) {
    const store = open({ reset, bots: [{ id: 'c', isChief: true, messageCount: 2, messages }] });
    assert.equal(shown(store), 2, 'a conversa aparece antes de conectar');
    store.snapshot({ seq: 5, reset, supervisorConnected: true, bots: [{ id: 'c', isChief: true, messageCount: 2 }], rooms: [] });
    assert.equal(shown(store), 2, 'e continua depois de conectar');
  }
  // A reset really made on the other device still clears this one.
  const old = open({ reset: '000000000001:a', bots: [{ id: 'c', isChief: true, messages }] });
  old.snapshot({ seq: 5, reset: '000000000002:b', supervisorConnected: true, bots: [{ id: 'c', isChief: true, messageCount: 0 }], rooms: [] });
  assert.equal(shown(old), 0);
  // A reconnection never brings back a copy from before the reset.
  assert.equal(cachedState({ reset: '000000000001:a', bots: [{ id: 'c', messages }] }, old.getSnapshot()), null);
});

test('uma página lida enquanto o estado trocava é pedida de novo, e a conversa não fica vazia', async () => {
  const source = readFileSync(new URL('../mobile/App.js', import.meta.url), 'utf8');
  const start = source.indexOf('const loadChat = useCallback('), end = source.indexOf('}, []);', start) + 7;
  let reset; const answers = [], pages = [];
  const loadChat = new Function('useCallback', 'loadingPages', 'chatsRef', 'appStore', 'supervisor', 'chatVersions', `${source.slice(start, end)} return loadChat;`)(
    fn => fn, { current: new Map() }, { current: {} },
    { getSnapshot: () => ({ chats: {}, data: { reset } }), page: (key, page) => pages.push(page.name) },
    { current: { call: () => new Promise(resolve => answers.push(resolve)) } }, { current: new Map() });
  const first = loadChat({ botId: 'c' }), joined = loadChat({ botId: 'c' });
  reset = '000000000001:a'; answers[0]({ name: 'antes' });
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(answers.length, 2); answers[1]({ name: 'conversa' });
  await Promise.all([first, joined]);
  assert.deepEqual(pages, ['conversa']);
});

test('mensagens que chegaram depois pela sincronização entram no horário em que foram escritas', async () => {
  const { inTime } = await import('../mobile/state/sessions.js');
  const rows = [['a', '2026-12-11T11:00:08Z'], ['b', '2026-12-11T18:09:59Z'], ['c', '2026-12-11T11:00:19Z'], ['d'], ['e', '2026-12-12T08:00:00Z']].map(([id, createdAt]) => ({ id, createdAt }));
  assert.equal(inTime(rows).map(row => row.id).join(''), 'acdbe');
});

test('conversa contínua no navegador real: abre na última mensagem, carrega anteriores e não chama notes.graph', { skip: !hasChrome, timeout: 600000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-continua-'));
  const ui = join(directory, 'ui');
  await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], { cwd: new URL('../mobile', import.meta.url).pathname, timeout: 400000, maxBuffer: 1 << 26 });

  const selection = { model: 'test', reasoningEffort: 'low' };
  const codex = {
    status: async () => ({ available: true, loggedIn: true }),
    models: async () => [{ ...selection, displayName: 'Test', isDefault: true, efforts: ['low'], defaultEffort: 'low' }],
    limits: async () => ({ plan: 'plus', windows: [] })
  };
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' };

  const runBrowser = async ({ withHistory }) => {
    const supDir = join(directory, withHistory ? 'sup-hist' : 'sup-empty');
    const app = await createSupervisor({ directory: supDir, port: 0, codex, execute: async () => ({ text: 'Resposta contínua.', ...selection }) });
    const chief = await app.rpc('bot.create', { name: 'Pipo', isChief: true, ...selection });
    await app.rpc('person.update', { name: 'Augusto' });
    for (let i = 0; i < 30; i++) {
      await app.rpc('notes.write', { path: `chefe/nota-${i}.md`, text: `# Nota ${i}\n\n[[nota-${Math.max(0, i - 1)}]]`, create: true });
    }
    if (withHistory) {
      const now = Date.now();
      for (let i = 0; i < 60; i++) {
        if (i === 0 || i === 30) app.db.startSession(chief.id, 'Nova sessão iniciada ao abrir o app. A conversa continua.');
        const createdAt = i < 56
          ? new Date(now - 2 * 86400000 + i * 60000).toISOString()
          : i < 58
            ? new Date(now - 86400000 + (i - 56) * 60000).toISOString()
            : new Date(now - (60 - i) * 60000).toISOString();
        app.db.appendMessage(chief.id, {
          id: crypto.randomUUID(),
          role: i % 2 === 0 ? 'user' : 'assistant',
          text: `Mensagem ${i} da conversa`,
          status: 'complete',
          createdAt
        });
      }
      // Already read, or the opening would load back to the first unread message.
      app.db.run('INSERT INTO metadata VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'read.' + chief.id, app.db.messages(chief.id).at(-1).id);
    }
    const web = createServer(async (request, response) => {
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
    const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.addInitScript(version => { try { localStorage.setItem('mybots.seenVersion', version); } catch {} }, APP_VERSION);
      let graphCalls = 0;
      page.on('websocket', ws => {
        ws.on('framesent', frame => {
          if (String(frame.payload).includes('notes.graph')) graphCalls++;
        });
      });
      await page.goto(`http://127.0.0.1:${web.address().port}/`);
      if (withHistory) {
        await page.getByText('Mensagem 59 da conversa', { exact: true }).first().waitFor({ timeout: 40000 });
        assert.equal(await page.getByText(/Continuar:/).count(), 0);
        assert.equal(await page.getByText('Ver sessões').count(), 0);
        assert.equal(graphCalls, 0, 'nenhuma leitura de notes.graph na abertura');
        await page.getByText('Hoje', { exact: true }).first().waitFor();
        await page.getByText('Ontem', { exact: true }).first().waitFor();
        const earlierBtn = page.getByRole('button', { name: 'Ver mensagens anteriores' }).first();
        await earlierBtn.waitFor();
        // The list is still laying itself out: on a busy computer the button can move between the press and the release.
        for (let tap = 0; tap < 5; tap++) {
          await earlierBtn.click({ timeout: 10000 }).catch(() => {});
          if (await earlierBtn.waitFor({ state: 'hidden', timeout: 4000 }).then(() => true, () => false)) break;
        }
        await earlierBtn.waitFor({ state: 'hidden', timeout: 5000 });
        const scrollToEdge = async toEnd => {
          await page.evaluate(end => {
            const msg = [...document.querySelectorAll('[data-desktop-message]')].find(Boolean);
            let el = msg?.parentElement;
            while (el && !['auto', 'scroll'].includes(getComputedStyle(el).overflowY)) el = el.parentElement;
            if (el) el.scrollTop = end ? 0 : el.scrollHeight;
          }, toEnd);
        };
        for (let step = 0; step < 5; step++) {
          await scrollToEdge(false);
          if (await page.getByText('Mensagem 0 da conversa', { exact: true }).count()) break;
          await page.waitForTimeout(250);
        }
        await page.getByText('Mensagem 0 da conversa', { exact: true }).first().waitFor({ timeout: 15000 });
        await scrollToEdge(true);
        assert.equal(await page.locator('[data-desktop-message]').filter({ hasText: 'Nova sessão iniciada ao abrir o app' }).count(), 0);
        const resetsBefore = app.db.all("SELECT id FROM activity WHERE kind='session_reset'").length;
        await page.getByLabel('Sua mensagem').first().fill('Nova pergunta contínua');
        await page.getByLabel('Enviar mensagem').first().click();
        await page.getByText('Resposta contínua.', { exact: true }).first().waitFor({ timeout: 15000 });
        assert.equal(app.db.all("SELECT id FROM activity WHERE kind='session_reset'").length, resetsBefore, 'não cria nova sessão na visita');
      } else {
        await page.getByText(/^(Bom dia|Boa tarde|Boa noite), Augusto\.$/).first().waitFor({ timeout: 40000 });
        assert.equal(graphCalls, 0, 'nenhuma leitura de notes.graph no início vazio');
        const sug = page.getByLabel('Sugestão: Criar uma rotina').first();
        await sug.waitFor();
        await sug.click();
        const value = await page.getByLabel('Sua mensagem').first().inputValue();
        assert.match(value, /criar uma rotina/i, 'tocar na sugestão preenche a caixa sem enviar');
      }
    } finally {
      await browser.close();
      web.close();
      await app.close();
    }
  };

  t.after(async () => { await rm(directory, { recursive: true, force: true }); });
  await runBrowser({ withHistory: true });
  await runBrowser({ withHistory: false });
});

test('um erro de conexão só diz que a mensagem não foi enviada quando há uma mensagem parada', () => {
  const { chatMod, render } = loadChatHarness({ desktopMode: true });
  const bot = { id: 'chief-1', name: 'Pipo', isChief: true, messageCount: 0, messages: [] };
  const show = draft => render(chatMod.ChatView, { bot, draft, error: 'Sem conexão.', setDraft() {}, sending: false, saving: false, mode: 'phone', more: false, onSend: async () => true,
    data: { bots: [bot], models: [], connections: {}, presence: {}, active: [], approvals: [], tasks: [], activity: [], browser: {} } });
  assert.match(show(''), /Sem conexão\./);
  assert.doesNotMatch(show(''), /não foi enviada/);
  assert.match(show('Oi'), /não foi enviada/);
});

test('o aviso de bot que terminou fica na hora em que terminou e sobe com a conversa', () => {
  const at = minute => `2026-12-24T12:${String(minute).padStart(2, '0')}:00.000Z`;
  const bots = [{ id: 'chief-1', name: 'Pipo', isChief: true }, { id: 'l', name: 'Luna' }, { id: 'c', name: 'Caio' }];
  const delegations = [{ id: 't3', turnId: 'r3', botId: 'c', state: 'running', at: at(6) }, { id: 't2', turnId: 'r2', botId: 'l', state: 'done', at: at(2), endedAt: at(4) }, { id: 't1', turnId: 'r1', botId: 'c', state: 'done', at: at(-0), endedAt: '2026-12-24T11:00:00.000Z' }];
  const homeData = { bots, delegations, pendingItems: [], chiefReady: true, supervisorConnected: true, active: [], approvals: [], person: {} };
  const { chatMod, rendered, render } = loadChatHarness({ homeData });
  const say = (id, role, minute) => ({ id, role, text: id, status: 'complete', createdAt: at(minute) });
  const bot = { ...bots[0], messageCount: 3, messages: [say('pedido', 'user', 1), say('passei', 'assistant', 3), say('resumo', 'assistant', 5)] };
  render(chatMod.ChatView, { bot, draft: '', setDraft() {}, sending: false, saving: false, mode: 'phone', more: true, onSend: async () => true, onTeamBot() {},
    data: { bots, models: [], connections: {}, presence: {}, active: [], approvals: [], tasks: [], activity: [], browser: {} } });
  assert.deepEqual([...rendered.flatLists.at(-1).data].filter(row => row.role !== 'day').map(row => row.id), ['resumo', 'team:r2', 'passei', 'pedido']);
  const again = finishedTeam({ data: { ...homeData, delegations: [{ ...delegations[0], step: 'Lendo' }, ...delegations.slice(1)] } });
  assert.equal(again, finishedTeam({ data: homeData }), 'um passo de quem trabalha não redesenha a conversa');
});
