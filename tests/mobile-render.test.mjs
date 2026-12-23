import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { messageTree, cases } from './helpers/message-render.mjs';
import { createdByLine } from "../mobile/state/chief-home.js";
const require = createRequire(new URL('../mobile/package.json', import.meta.url));

test('Message keeps the native rendering snapshot from before memoization', () => {
  const source = readFileSync(new URL('../mobile/components/Message.js', import.meta.url), 'utf8');
  const expected = JSON.parse(readFileSync(new URL('./fixtures/message-tree.json', import.meta.url), 'utf8'));
  assert.deepEqual(cases.map(props => messageTree(source, props)), expected);
});

test('extracted screens and app have no loose references', () => {
  const parser = require('@babel/parser'), traverse = require('@babel/traverse').default;
  const globals = new Set(['undefined','require','console','setTimeout','clearTimeout','setInterval','clearInterval','fetch','AbortController','globalThis','process','window','navigator','URL','WebSocket','FileReader','requestAnimationFrame','cancelAnimationFrame','__DEV__']);
  for (const file of ['App.js','components/PhoneTabs.js','components/ChiefHero.js','screens/Home.js','BotProfile.js','components/NewBot.js','components/ChiefTeam.js','components/Settings.js','components/GoogleAccounts.js','styles.js','components/shared.js','components/Message.js','components/MessageActions.js','components/QueuePanel.js','components/Conversation.js','components/Drawer.js','components/AiRuntimes.js','components/Search.js','screens/Chat.js','screens/Room.js','screens/Home.js','screens/Memory.js','screens/MemoryGraph.js','screens/NoteReader.js','screens/memory-look.js','RichMessage.js']) {
    const ast = parser.parse(readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8'), { sourceType: 'module', plugins: ['jsx'] }); const missing = new Set();
    traverse(ast, { ReferencedIdentifier(path) { if (!path.scope.hasBinding(path.node.name) && !globals.has(path.node.name)) missing.add(path.node.name); } });
    assert.deepEqual([...missing], [], file);
  }
});

// Loads a mobile module in a sandbox with mocked native pieces. Pressables register their onPress by accessible name.
async function loadMobile(file, extra = {}) {
  const { runInNewContext } = await import('node:vm');
  const React = require('react'), babel = require('@babel/core');
  const { code } = babel.transformSync(readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8'), { babelrc: false, configFile: false, plugins: [
    [require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], require('@babel/plugin-transform-modules-commonjs')] });
  const presses = {}, gestures = {};
  const host = tag => ({ children, accessibilityRole, accessibilityLabel, accessibilityState, style, onPress, panHandlers, ...rest }) => {
    if (onPress && accessibilityLabel) presses[accessibilityLabel] = onPress;
    const flat = [].concat(style || []).filter(Boolean).reduce((all, one) => ({ ...all, ...one }), {});
    const attrs = { role: accessibilityRole, 'aria-label': accessibilityLabel, 'data-display': flat.display,
      'aria-selected': accessibilityState?.selected, 'aria-checked': accessibilityState?.checked };
    for (const [key, value] of Object.entries(rest)) if (['cx', 'cy', 'r', 'opacity', 'strokeDasharray', 'stroke', 'fill', 'd', 'transform', 'x', 'y', 'accessibilityHint', 'viewBox'].includes(key)) attrs[key] = value;
    if (flat.color) attrs['data-color'] = flat.color;
    if (flat.textDecorationLine) attrs['data-decoration'] = flat.textDecorationLine;
    return React.createElement(tag, attrs, children);
  };
  const Pressable = props => host('button')({ ...props, children: props.children });
  const budget = await import('../mobile/state/svg-budget.js');
  const layout = await import('../mobile/state/graph-layout.js'), view = await import('../mobile/state/note-view.js'), markdown = await import('../mobile/markdown.js');
  const LOOK = new Proxy({}, { get: (_, key) => '#' + String(key) });
  const deps = { react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { View: host('div'), Text: host('span'), Pressable, ScrollView: host('main'), TextInput: host('input'), Modal: host('dialog'), ActivityIndicator: host('progress'),
      BackHandler: { addEventListener: () => ({ remove() {} }) }, Linking: { openURL() {} }, Platform: { OS: 'android' }, useWindowDimensions: () => ({ width: 400, height: 800 }),
      PanResponder: { create: config => { Object.assign(gestures, config); return { panHandlers: {} }; } },
      // Motion (redesign, stage 5): values that never move, enough to draw the first frame.
      Animated: { View: host('div'), Value: class { setValue() {} interpolate() { return 0; } }, timing: () => ({ start() {}, stop() {} }), spring: () => ({ start() {}, stop() {} }), createAnimatedComponent: component => component },
      Easing: { bezier: () => x => x }, AccessibilityInfo: {}, Vibration: { vibrate() {} }, Keyboard: { addListener: () => ({ remove() {} }) } },
    'react-native-svg': { __esModule: true, default: host('svg'), G: host('g'), Circle: host('circle'), Path: host('path'), Text: host('text') },
    '../state/graph-layout': layout, '../state/svg-budget': budget, '../markdown': markdown, '../RichMessage': { Chart: () => null },
    './BottomSheet': { BottomSheet: ({ visible, children }) => visible ? children : null },
    './memory-look': { look: () => LOOK, botHues: bots => new Map(bots.map((bot, i) => [bot.id, '#hue' + i])), kindHues: () => ({ chefe: '#chefe', entrega: '#entrega', arquivo: '#arquivo' }), KIND_NAMES: { chefe: 'Chefe', entrega: 'Entregas', arquivo: 'Arquivo' } },
    '../components/shared': { Avatar: () => null, IconButton: ({ label }) => React.createElement('button', { 'aria-label': label }) },
    '../state/note-view': view, '../styles': { TOP: 0 }, '../components/HistoryImport': { HistoryImport: () => null },
    '../theme': { themed: () => new Proxy({}, { get: () => ({}) }), F: {}, Icon: () => null, currentTheme: () => 'dark' },
    ...extra };
  const exports = {};
  runInNewContext(code, { exports, require: name => deps[name], setTimeout, clearTimeout, globalThis: {} });
  return { exports, presses, gestures, render: (component, props) => require('react-dom/server').renderToStaticMarkup(React.createElement(component, props)) };
}


test('memory list rows: bot colour, highlights, orphan badge; references keep missing notes inert', async () => {
  const { exports, render } = await loadMobile('screens/Memory.js', { './MemoryGraph': {}, './NoteReader': {}});
  const row = render(exports.NoteRow, { note: { title: 'Revisão', path: 'entregas/revisao.md', botId: 'sol', botName: 'Sol',
    snippet: 'Uma decisão', snippetMatch: [4, 11], updatedAt: new Date().toISOString(), incomingCount: 0, outgoingCount: 0 }, hue: '#hue0', onOpen() {} });
  assert.match(row, /aria-label="Ler Revisão"/);
  assert.match(row, /Sol · agora/);
  assert.match(row, /<span data-color="#accent">decisão<\/span>/);
  assert.match(row, /Órfã/);
  const section = render(exports.References, { label: 'Quem aponta para esta', items: [
    { path: 'chefe/projeto.md', title: 'Projeto' }, { path: 'chefe/falta.md', title: 'Falta', exists: false }], onOpen() {} });
  assert.equal(section.match(/role="link"/g)?.length, 1);
  assert.match(section, /Nota ainda não criada/);
});

test('memory map: quiet orphan ring, unresolved notes in grey, neighbours lit and a tap opens the note', async () => {
  const { exports, gestures, render } = await loadMobile('screens/MemoryGraph.js');
  const { graphModel } = await import('../mobile/state/graph-layout.js');
  const model = graphModel({ nodes: [
    { path: 'chefe/a.md', title: 'Projeto', kind: 'chefe', outgoingCount: 2, incomingCount: 0 },
    { path: 'chefe/b.md', title: 'Cliente', kind: 'chefe', outgoingCount: 0, incomingCount: 1 },
    { path: 'entregas/c.md', title: 'Entrega', kind: 'entrega', outgoingCount: 0, incomingCount: 0 },
    { path: 'chefe/d.md', title: 'Longe', kind: 'chefe', outgoingCount: 1, incomingCount: 0 }],
  edges: [{ from: 'chefe/a.md', to: 'chefe/b.md', exists: true }, { from: 'chefe/a.md', to: 'chefe/central-de-vagas.md', exists: false, title: 'Central de Vagas' }] });
  const positions = [{ id: 'chefe/a.md', x: 100, y: 100 }, { id: 'chefe/b.md', x: 160, y: 100 }, { id: 'entregas/c.md', x: 300, y: 300 },
    { id: 'chefe/d.md', x: 20, y: 300 }, { id: 'chefe/central-de-vagas.md', x: 100, y: 180 }];
  const opened = [];
  const props = { model, positions, matches: null, colorOf: node => node.kind === 'chefe' ? '#c1' : '#c2', onOpen: p => opened.push(p), initialView: { k: 1, x: 0, y: 0 }, store: { positions: {}, view: null } };
  const html = render(exports.GraphCanvas, props);
  assert.match(html, /<svg viewBox="[-\d.]+ [-\d.]+ [\d.]+ [\d.]+">/, 'drawn once into a layer that pan and zoom only move');
  assert.equal(html.match(/<circle[^>]*fill="none" stroke="#faint"/g)?.length, 1, 'only the orphan gets a ring');
  assert.match(html, /<circle cx="100" cy="180" r="[\d.]+" fill="#unresolved"/, 'unresolved note in grey');
  assert.match(html, />Central de Vagas</, 'unresolved note named as written');
  assert.match(html, /Grafo da memória com 5 notas e 2 ligações/);
  assert.ok(!/opacity="0.14"/.test(html), 'nothing dimmed without a highlight');
  // Highlight (hover on the computer, hold on the phone): the note and its neighbours stay, the rest fades.
  const lit = render(exports.GraphCanvas, { ...props, initialFocus: 'chefe/a.md' });
  const opacity = (x, y) => lit.match(new RegExp(`<circle cx="${x}" cy="${y}" r="[\\d.]+" fill="#[^"]+" opacity="([\\d.]+)"`))?.[1];
  assert.equal(opacity(100, 100), '1'); assert.equal(opacity(160, 100), '1'); assert.equal(opacity(100, 180), '1');
  assert.equal(opacity(20, 300), '0.14');
  assert.match(lit, /<path d="M100.0 100.0L160.0 100.0M100.0 100.0L100.0 180.0" stroke="#accent"/);
  assert.match(lit, /stroke="#accent"[^>]*><\/circle>/, 'the highlighted note gets an accent ring');
  assert.match(lit, /aria-label="Abrir Projeto"/);
  const found = render(exports.GraphCanvas, { ...props, matches: new Set(['entregas/c.md']) });
  assert.ok(/opacity="0.14"/.test(found));
  const touch = (x, y) => ({ nativeEvent: { pageX: x + 40, pageY: y + 70, locationX: x, locationY: y } });
  gestures.onPanResponderGrant(touch(102, 98)); gestures.onPanResponderRelease(touch(102, 98));
  assert.deepEqual(opened, ['chefe/a.md']);
  gestures.onPanResponderGrant(touch(100, 180)); gestures.onPanResponderRelease(touch(100, 180));
  gestures.onPanResponderGrant(touch(220, 30)); gestures.onPanResponderRelease(touch(220, 30));
  gestures.onPanResponderGrant(touch(160, 100)); gestures.onPanResponderMove(touch(200, 140)); gestures.onPanResponderRelease(touch(200, 140));
  assert.deepEqual(opened, ['chefe/a.md'], 'ghosts, background and drags do not open anything');
});

test('memory screen: list is the default, the graph view has unique accessible names and is remembered', async () => {
  const React = require('react');
  const { exports, presses, render } = await loadMobile('screens/Memory.js', { './MemoryGraph': { MemoryGraph: () => React.createElement('figure', null, 'mapa') }, './NoteReader': {} });
  const props = { bots: [], call: async () => ({ notes: [] }), version: 0, onClose() {} };
  const first = render(exports.MemoryScreen, props);
  assert.match(first, /aria-label="Ver como lista"[^>]*aria-selected="true"/);
  assert.match(first, /aria-label="Ver como grafo"[^>]*aria-selected="false"/);
  assert.ok(!first.includes('<figure>'), 'the map is not built until chosen');
  for (const name of ['Equipe', 'Memória']) assert.ok(!new RegExp(`aria-label="${name}"`).test(first));
  presses['Ver como grafo']();
  const again = render(exports.MemoryScreen, props);
  assert.match(again, /aria-label="Ver como grafo"[^>]*aria-selected="true"/);
  assert.match(again, /<div data-display="flex"><figure>mapa<\/figure>/);
  assert.match(again, /<div data-display="none"><main>/, 'the list stays mounted, hidden');
  presses['Ver como lista']();
  assert.match(render(exports.MemoryScreen, props), /aria-label="Ver como lista"[^>]*aria-selected="true"/);
});

test('note reader: properties, typeset Markdown, aliases and missing links like Obsidian', async () => {
  const React = require('react');
  const { exports, render } = await loadMobile('screens/NoteReader.js', { './MemoryGraph': { GraphCanvas: () => React.createElement('figure', null, 'local'), useLayout: () => ({ positions: [], fitKey: 0 }) } });
  const note = { path: 'entregas/r.md', title: 'Rastreamento de candidaturas', kind: 'entrega', botId: 'b1', botName: 'RastreadorRH', updatedAt: '2026-11-07T15:53:01.180Z',
    body: 'Bot: RastreadorRH\nData: 2026-11-07T15:53:01.180Z\nAssunto: Candidaturas\n\n## Resumo\n\nPublicado em [[Central de Vagas|o painel]] e [[Candidaturas Augusto]].\n\n- [x] Gupy\n- [ ] LinkedIn\n\n> [!warning] Cuidado\n> Falta acesso.',
    links: [{ path: 'chefe/central-de-vagas.md', title: 'central-de-vagas', exists: true, kind: 'chefe', names: ['Central de Vagas'] },
      { path: 'chefe/candidaturas-augusto.md', title: 'Candidaturas Augusto', exists: false, kind: null, names: ['Candidaturas Augusto'] }],
    backlinks: [{ path: 'chefe/index.md', title: 'Índice', kind: 'chefe', snippet: 'Ver [[Rastreamento|o rastreamento]] **hoje**' }] };
  const opened = [];
  const html = render(exports.NoteReader, { note, bots: [{ id: 'b1', name: 'RastreadorRH' }], hues: new Map([['b1', '#hue0']]), onOpen: p => opened.push(p), width: 1400 });
  assert.match(html, /Propriedades/);
  assert.match(html, />Data<\/span>.*07\/11\/2026 às/s);
  assert.ok(!html.includes('Bot: RastreadorRH'), 'the header lines became properties, not text');
  assert.match(html, /Resumo/);
  assert.match(html, /<span role="link" data-color="#link">o painel<\/span>/, 'alias shown, link clickable');
  assert.match(html, /<span accessibilityHint="Nota ainda não criada" data-color="#link">Candidaturas Augusto<\/span>/);
  assert.ok(!html.includes('[['), 'no raw brackets in the reading view');
  assert.match(html, /data-decoration="line-through"><span>Gupy/, 'done task struck through');
  assert.match(html, /Cuidado/);
  assert.match(html, /<figure>local<\/figure>/);
  assert.match(html, /Links de entrada/);
  assert.match(html, /Índice/);
  assert.match(html, />Ver o rastreamento hoje</, 'snippets read as text');
});

// The colours and the style sheet the screens read, as plain names.
const THEMED = { '../theme': { themed: () => new Proxy({}, { get: () => ({}) }), F: {}, Icon: () => null, currentTheme: () => 'dark',
  C: new Proxy({}, { get: (_, key) => '#' + String(key) }), hueOf: () => '#hue' }, '../styles': { TOP: 0, styles: new Proxy({}, { get: () => ({}) }) } };

// 05/12/2026 (redesign, stage 1): four places at the bottom: the Chefe's conversation, the day, the computer and the bot.
test('phone tabs: Conversa, Hoje, Computador and Meu bot at the bottom, the current one selected', async () => {
  const React = require('react'); const presses = {};
  const PressScale = ({ accessibilityLabel, accessibilityRole, accessibilityState, onPress, children }) => { presses[accessibilityLabel] = onPress;
    return React.createElement('button', { role: accessibilityRole, 'aria-label': accessibilityLabel, 'aria-selected': accessibilityState?.selected }, children); };
  const { exports, render } = await loadMobile('components/PhoneTabs.js', { ...THEMED, './Motion': { PressScale, haptic() {}, useReducedMotion: () => true } });
  const picked = [];
  const html = render(exports.PhoneTabs, { current: 'today', onPick: key => picked.push(key), dots: { today: true } });
  assert.deepEqual([...html.matchAll(/role="tab" aria-label="([^"]+)"/g)].map(match => match[1]), ['Conversa', 'Hoje', 'Computador', 'Meu bot']);
  assert.match(html, /aria-label="Hoje" aria-selected="true"/);
  assert.match(html, /aria-label="Conversa" aria-selected="false"/);
  for (const name of ['Conversa', 'Hoje', 'Computador', 'Meu bot']) presses[name]();
  assert.deepEqual(picked, ['chat', 'today', 'pc', 'me']);
});

test('phone Home: the Chefe pinned at the top of the list, no Equipe title, no Memória button in the header', async () => {
  const React = require('react');
  const stub = name => () => React.createElement('i', null, name);
  const now = new Date().toISOString();
  const data = { bots: [{ id: 'c', name: 'chefin', isChief: true, updatedAt: now }, { id: 'm', name: 'Maniaco', updatedAt: now }], rooms: [], connection: { loggedIn: true } };
  const shared = new Proxy({}, { get: (_, key) => key === 'IconButton' ? ({ label }) => React.createElement('button', { 'aria-label': label }) : key === 'greeting' ? () => 'Boa noite' : key === 'offline' ? () => false
    : ['plain', 'seenText', 'shortTime'].includes(key) ? text => text || '' : ['latestOf', 'latestInRoom'].includes(key) ? () => null : stub(String(key)) });
  const { exports, presses, render } = await loadMobile('screens/Home.js', { ...THEMED,
    '../state/useStore': { useStore: () => data }, '../state/store': { selectHome: x => x }, '../state/chief-home': { createdByLine }, '../components/shared': shared,
    '../components/Message': { DecisionCard: stub('decision') }, '../components/Drawer': { Drawer: stub('drawer') }, '../components/CommandBar': { CommandBar: stub('command') },
    '../components/Lists': { RoutinesSheet: stub('r'), NegotiationsSheet: stub('n') }, '../desktop': { desktop: null },
    '../state/dismissals': { WEEK_MS: 604800000, endOfLocalDay: () => Date.now() + 86400000, isDismissed: (m, k) => Boolean(m?.[k]), readDismissals: () => ({}), saveDismissal: () => ({}) }
  });
  const opened = [];
  const props = { team: true, mode: 'phone', onOpen: id => opened.push(id), onProfile() {}, onMemory() {}, onHome() {}, onSearch() {} };
  const html = render(exports.HomeScreen, { ...props, tabs: true });
  const chief = html.indexOf('aria-label="Conversar com chefin"'), other = html.indexOf('aria-label="Conversar com Maniaco"');
  assert.ok(chief >= 0 && other > chief, 'the Chefe comes first, above the other bots');
  presses['Conversar com chefin'](); assert.deepEqual(opened, ['c']);
  assert.ok(!/aria-label="Memória"/.test(html), 'Memória stays out of the header when tabs are present');
  assert.ok(!/>Equipe</.test(html) && !/aria-label="Voltar ao início"/.test(html));
  // Without the tabs (the computer's window) the list keeps its old header and leaves the Chefe to the sidebar.
  const old = render(exports.HomeScreen, props);
  assert.ok(!old.includes('aria-label="Conversar com chefin"') && /aria-label="Memória"/.test(old));
});

// 05/12/2026 (redesign, stage 4): the conversation while the bot works, asks, and when its IA's limit runs out.
test('phone conversation: the work card checks the steps done, spins on the current one, and offers details and stop', async () => {
  const { exports, presses, render } = await loadMobile('components/Conversation.js', THEMED);
  const pressed = [];
  const html = render(exports.WorkCard, { steps: ['Li seus e-mails', 'Escrevendo a introdução'], onDetails: () => pressed.push('details'), onStop: () => pressed.push('stop') });
  assert.match(html, /Li seus e-mails/); assert.match(html, /Escrevendo a introdução…/);
  assert.equal((html.match(/<progress/g) || []).length, 1, 'only the current step spins');
  presses['Ver detalhes'](); presses['Parar'](); assert.deepEqual(pressed, ['details', 'stop']);
  assert.match(render(exports.WorkCard, { steps: [], queued: true }), /Na fila/);
  assert.match(render(exports.WorkCard, { steps: [] }), /Pensando…/);
});

test('phone conversation: an approval offers one-time and recipient-scoped approval', async () => {
  const React = require('react');
  const { exports, presses, render } = await loadMobile('components/Conversation.js', { ...THEMED, './shared': {
    ApprovalDetails: ({ approval }) => React.createElement('div', null, approval.summary, approval.reason),
    ApprovalRefusal: () => null
  } });
  const answers = [];
  const approval = { id: 'a', title: 'Enviar um e-mail', summary: 'Para: marina@exemplo.com\nOi, Marina', reason: 'Confirmar a reunião.', recipient: 'marina@exemplo.com', canAlways: true, expiresAt: new Date(Date.now() + 60000).toISOString() };
  const html = render(exports.ApprovalPrompt, { approval, onRespond: (item, approved, always) => answers.push([item.id, approved, Boolean(always)]), onEdit() {} });
  assert.match(html, /Posso enviar um e-mail\?/); assert.match(html, /Oi, Marina/);
  assert.match(html, /Confirmar a reunião/);
  const always = 'Sempre permitir para marina@exemplo.com';
  for (const name of ['Enviar uma vez', 'Editar', 'Não enviar', always]) assert.ok(presses[name], name);
  presses['Enviar uma vez'](); presses[always]();
  assert.deepEqual(answers, [['a', true, false], ['a', true, true]]);
  const other = render(exports.ApprovalPrompt, { approval: { id: 'b', tool: 'memory.write', args: { text: 'x' } }, onRespond() {} });
  assert.match(other, /Posso guardar uma lembrança\?/); assert.match(other, /aria-label="Aprovar uma vez"/); assert.match(other, /aria-label="Recusar"/);
  assert.ok(!/aria-label="Editar"/.test(other), 'without onEdit there is no Editar');
  assert.equal(exports.sends('Responder à Ana'), true); assert.equal(exports.sends('Apagar um arquivo'), false);
});

test('phone conversation: the limit card says when the IA comes back and carries on with another one or waits', async () => {
  const { exports, presses, render } = await loadMobile('components/Conversation.js', THEMED);
  const now = Date.parse('2026-12-05T12:00:00Z');
  const limits = { claude: { windows: [{ key: 'five_hour', used: 100, resetsAt: '2026-12-05T18:00:00Z' }, { key: 'week', used: 40, resetsAt: '2026-12-09T00:00:00Z' }] } };
  assert.equal(exports.limitReset(limits, 'claude', now), '2026-12-05T18:00:00.000Z', 'the window that ran out decides');
  assert.equal(exports.limitReset({ claude: { windows: [{ key: 'week', used: 50, resetsAt: '2026-12-01T00:00:00Z' }] } }, 'claude', now), null, 'a past reset says nothing');
  assert.equal(exports.limitReset({}, 'codex', now), null);
  const models = [{ provider: 'claude', model: 'opus' }, { provider: 'codex', model: 'mini', defaultEffort: 'low' }, { provider: 'codex', model: 'big', isDefault: true, defaultEffort: 'high' }];
  assert.deepEqual({ ...exports.otherModel(models, {}, 'claude') }, { provider: 'codex', model: 'big', reasoningEffort: 'high' });
  assert.equal(exports.otherModel(models, { codex: { loggedIn: false } }, 'claude'), null, 'an IA that is not connected is not offered');
  const used = []; let waited = 0;
  const html = render(exports.LimitCard, { provider: 'claude', resetsAt: null, other: { provider: 'codex', model: 'big' }, onUse: other => used.push(other.model), onWait: () => waited++ });
  assert.match(html, /O limite do Claude acabou/); assert.match(html, /Posso continuar de onde parei com outra IA/);
  presses['Usar Codex'](); presses['Esperar'](); assert.deepEqual(used, ['big']); assert.equal(waited, 1);
  const alone = render(exports.LimitCard, { provider: 'codex', other: null, onUse() {}, onWait() {} });
  assert.ok(!/Usar /.test(alone)); assert.match(alone, /Conecte outra IA/);
});

test('phone conversation: Adicionar lists where a file comes from and the shortcuts, and a pick closes the sheet', async () => {
  const { exports, presses, render } = await loadMobile('components/Conversation.js', THEMED);
  const done = [];
  const html = render(exports.AttachSheet, { visible: true, onClose: () => done.push('close'), grid: [{ key: 'file', label: 'Arquivo', icon: 'file', onPress: () => done.push('file') }],
    list: [{ key: 'routine', label: 'Criar rotina', sub: 'Repetir um pedido', icon: 'bolt', onPress: () => done.push('routine') }] });
  assert.match(html, />Adicionar</); assert.match(html, /Repetir um pedido/);
  presses['Arquivo'](); presses['Criar rotina'](); assert.deepEqual(done, ['close', 'file', 'close', 'routine']);
});

test('menu: each bot says if it waits for the person, works, stopped or finished something', async () => {
  const React = require('react');
  const { exports } = await loadMobile('components/Drawer.js', { ...THEMED, './shared': { Avatar: () => React.createElement('i') }, '../desktop': { desktop: null }, '../styles': { TOP: 0 } });
  const data = { approvals: [{ botId: 'w' }], active: ['t'] };
  assert.equal(exports.botStatus({ id: 'w' }, data).sub, 'esperando você');
  assert.equal(exports.botStatus({ id: 't' }, data).sub, 'trabalhando');
  assert.equal(exports.botStatus({ id: 'e', lastMessage: { role: 'user', status: 'error' } }, data).sub, 'parado');
  assert.equal(exports.botStatus({ id: 'l', lastMessage: { role: 'user', status: 'error', limit: 'claude' } }, data).sub, 'pausado, o limite acabou');
  assert.equal(exports.botStatus({ id: 'd', unread: 2, lastMessage: { role: 'assistant', status: 'complete' } }, data).sub, 'terminou');
  assert.deepEqual(Object.keys(exports.botStatus({ id: 'q', lastMessage: null }, data)), []);
});

// 10/12/2026 (redesign, stage 5): the conversation reads as one long chat split by day, and what arrives slides in.
test('conversation days: one line per day above its messages, none for a chat of only today', async () => {
  const { exports } = await loadMobile('components/Motion.js', { '../desktop': { desktop: null } });
  const now = new Date(2026, 11, 10, 15, 0).getTime();
  const at = (day, hour) => new Date(2026, 11, day, hour, 0).toISOString();
  assert.equal(exports.dayLabel(at(10, 9), now), 'Hoje');
  assert.equal(exports.dayLabel(at(9, 23), now), 'Ontem');
  assert.match(exports.dayLabel(at(7, 9), now), /^Segunda/);
  assert.match(exports.dayLabel(at(1, 9), now), /^1 de dezembro/);
  assert.match(exports.dayLabel(new Date(2025, 5, 3).toISOString(), now), /2025/);
  // Newest first, as the inverted list draws them: the day line follows the oldest message of each day.
  const rows = [{ id: 'c', createdAt: at(10, 14) }, { id: 'b', createdAt: at(10, 9) }, { id: 'a', createdAt: at(9, 20) }];
  assert.deepEqual(Array.from(exports.withDays(rows, now), row => row.role === 'day' ? row.text : row.id), ['c', 'b', 'Hoje', 'a', 'Ontem']);
  assert.deepEqual(Array.from(exports.withDays(rows.slice(0, 2), now), row => row.id), ['c', 'b'], 'only today: no line');
  assert.equal(exports.withDays([], now).length, 0);
  const keys = exports.withDays(rows, now).map(row => row.id); assert.equal(new Set(keys).size, keys.length, 'keys stay unique');
});

test('motion: a piece that was already there is drawn as is, and the haptic tap is quiet off Android', async () => {
  const React = require('react');
  const { exports, render } = await loadMobile('components/Motion.js', { '../desktop': { desktop: null } });
  assert.equal(render(exports.Appear, { skip: true, children: React.createElement('p', null, 'oi') }), '<p>oi</p>');
  assert.match(render(exports.Appear, { children: React.createElement('p', null, 'nova') }), /<div><p>nova<\/p><\/div>/);
  assert.equal(render(exports.FadePresence, { show: false, children: 'x' }), '');
  assert.doesNotThrow(() => exports.haptic());
});
