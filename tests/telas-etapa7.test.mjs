import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PHONE_PALETTES } from '../mobile/palettes.js';
import { canDraftWithChief, canOfferWeekly, ideaCatalog, offersFor } from '../mobile/state/ideas.js';
import { matchCategories } from '../mobile/settings-search.js';
import { Database } from '../supervisor/database.mjs';
import { Attachments } from '../supervisor/attachments.mjs';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const babel = require('@babel/core');
const compiled = new Map();
function compile(file) {
  if (!compiled.has(file)) compiled.set(file, babel.transformSync(readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8'), {
    babelrc: false, configFile: false, plugins: [
      [require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], require('@babel/plugin-transform-modules-commonjs')
    ]
  }).code);
  return compiled.get(file);
}

// Run the JSX with real kit components and native host substitutes. Keep state between
// renders so the test can press a button and check what the screen then shows.
function harness(file, look = 'dark', platform = 'android', exportName) {
  const actions = {}, inputs = {}, state = [], effects = [];
  let slot, effectSlot, queued;
  const hooks = { ...React,
    useState(initial) {
      const index = slot++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], next => { state[index] = typeof next === 'function' ? next(state[index]) : next; }];
    },
    useEffect(fn, dependencies) {
      const index = effectSlot++, prev = effects[index];
      if (!prev || !dependencies || dependencies.some((item, at) => !Object.is(item, prev.dependencies?.[at]))) {
        queued.push(() => { prev?.cleanup?.(); effects[index] = { dependencies, cleanup: fn() }; });
      }
    }
  };
  const flatten = style => [].concat(style || []).filter(part => part && typeof part === 'object').reduce((all, part) => Object.assign(all, part), {});
  const host = tag => ({ accessibilityRole, accessibilityLabel, accessibilityState, onPress, onChangeText, onValueChange, disabled, style, children, visible, placeholder, value }) => {
    if (accessibilityLabel && (onPress || onValueChange) && !disabled) actions[accessibilityLabel] = onPress || onValueChange;
    if (accessibilityLabel && onChangeText) inputs[accessibilityLabel] = onChangeText;
    const { backgroundColor, color } = flatten(style);
    if (tag === 'dialog' && !visible) return null;
    return React.createElement(tag, {
      role: accessibilityRole, 'aria-label': accessibilityLabel, 'aria-selected': accessibilityState?.selected,
      'data-bg': backgroundColor, 'data-color': color, placeholder, value: tag === 'input' ? undefined : value,
      defaultValue: tag === 'input' ? value : undefined, disabled
    }, tag === 'input' ? null : children);
  };
  const native = {
    View: host('div'), Text: host('span'), Pressable: host('button'), ScrollView: host('section'),
    TextInput: host('input'), Modal: host('dialog'), Switch: host('input'), ActivityIndicator: host('span'), Image: host('span'),
    Platform: { OS: platform }, BackHandler: { addEventListener: () => ({ remove() {} }) },
    useWindowDimensions: () => ({ width: 390, height: 844 })
  };
  const theme = { C: PHONE_PALETTES[look], F: {}, themed: fn => fn(), Icon: () => null };
  const marker = label => () => React.createElement('span', null, label);
  const stubbed = {
    './Memory': { MemoryScreen: props => React.createElement('span', null, props.initialPath || props.initialKind || 'Leitor de memória') },
    './shared': {
      IconButton: ({ label, onPress, disabled }) => native.Pressable({ accessibilityLabel: label, onPress, disabled }),
      Avatar: marker(''), PersonName: marker('Editar meu nome'), DesktopPair: marker('Parear celular'), ComputerPanel: marker('Parear computador'),
      ScreenOff: marker('Tela apagada'), WidgetRow: marker('Widget'), PhoneAccess: marker('Acesso a notificações'), UpdateCard: marker('Atualização disponível')
    },
    './PhoneSetup': { PhoneSetup: marker('Passo a passo') }, './GoogleAccounts': { GoogleAccounts: marker('Contas Google no navegador') },
    './AiAccounts': { AiAccounts: marker('Contas de IA') }, './AiRuntimes': { AiRuntimes: marker('Versões das IAs') },
    './Guide': { ComputerAis: marker('Conectar IAs no computador') },
    './EmbeddedConnect': { EmbeddedConnect: marker('IA neste celular') }, './Setup': { RemotePanel: marker('Computador conectado') },
    './DesktopUpdate': { DesktopUpdate: marker('Atualizações no computador') }, './PcUpdate': { PcUpdate: marker('Atualizar o computador') },
    './Report': { ReportForm: marker('Enviar relato') }, './Passwords': { PasswordsScreen: marker('Lista de senhas') },
    './HistoryImport': { HistoryImport: marker('Importar o que as IAs sabem') },
    '../RichMessage': { RichText: marker('Texto'), FileBadge: marker('Arquivo'), formatSize: () => '20 B' },
    '../file-references': { previewKind: file => file.name.endsWith('.pdf') ? 'pdf' : 'other' },
    '../native': { nativeAvailable: platform !== 'web', embeddedEnabled: () => false, embeddedSupported: () => false, passwordsList: async () => [] },
    '../desktop': { desktop: false, native: null, desktopBus: { emit() {} } }, '../settings-search.js': { matchCategories },
    '../state/ideas': { canDraftWithChief, canOfferWeekly, offersFor, ideaCatalog },
    '../diagnostics.js': { showDiagnostics: async () => {} }, '../password-groups.js': { passwordSummary: () => 'Nenhuma senha guardada' }
  };
  const modules = { react: hooks, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': native,
    '../theme': theme, '../styles': { TOP: 0, styles: {} }, ...stubbed,
    './PhoneTop': { PhoneTab: React.createContext(null), PageTitle: ({ children }) => React.createElement('h1', null, children) },
    './ScreenFade': { useEdgeBack() {}, ScreenFade: ({ children }) => children },
    '../components/ScreenFade': { ScreenFade: ({ children }) => children },
    './Motion': { PressScale: native.Pressable },
    '../components/Motion': { haptic() {} },
    './MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) },
    '../components/CompletionButton': { CompletionButton: ({ title, onComplete, disabled }) => native.Pressable({ accessibilityLabel: `Concluir ${title}`, onPress: onComplete, disabled }) },
    './BottomSheet': { BottomSheet: ({ visible, children }) => visible ? children : null },
    './UsageMeter': { UsageMeter: marker('Consumo da assinatura'), settingsUsage: () => [] }
  };
  const load = name => {
    const exports = {};
    runInNewContext(compile(name), {
      exports, require(id) { assert.ok(Object.hasOwn(modules, id), id); return modules[id]; }
    });
    return exports;
  };
  modules['./kit'] = modules['../components/kit'] = load('components/kit.js');
  const screens = load(file);
  const screen = exportName ? screens[exportName] : Object.values(screens)[0];
  return {
    actions, inputs,
    async render(props) {
      for (const key of Object.keys(actions)) delete actions[key];
      for (const key of Object.keys(inputs)) delete inputs[key];
      slot = 0; effectSlot = 0; queued = [];
      const html = renderToStaticMarkup(React.createElement(screen, props));
      for (const effect of queued) effect();
      await Promise.resolve();
      return html;
    }
  };
}

test('Metas nos dois temas, com estado vazio, situação e ações de edição', async () => {
  for (const look of ['light', 'dark']) {
    const ui = harness('screens/Goals.js', look), calls = [];
    const props = { onBack() {}, call: async (...args) => calls.push(args), reload: async () => {} };
    const empty = await ui.render(props);
    assert.ok(empty.includes(PHONE_PALETTES[look].bg));
    assert.match(empty, /Acompanhamento.*Criar uma meta/s);
    ui.actions.Finanças();
    assert.match(await ui.render(props), /Nova meta.*Título da meta/s);
    ui.inputs['Título da meta']('Guardar para a viagem');
    await ui.render(props);
    await ui.actions['Salvar meta']();
    assert.equal(calls[0][0], 'goal.create');
    assert.equal(calls[0][1].area, 'financas');
    assert.equal(calls[0][1].title, 'Guardar para a viagem');

    props.goals = [{ id: 'a', title: 'Caminhar', area: 'saude', progress: 'Fui hoje', nextStep: 'Voltar ao parque', nextDate: '2026-12-15' }];
    const populated = await ui.render(props);
    assert.match(populated, /Saúde · Fui hoje · Próximo passo: Voltar ao parque · Em 15\/12\/2026/);
    ui.actions[Object.keys(ui.actions).find(label => label.startsWith('Caminhar.'))]();
    assert.match(await ui.render(props), /Editar meta.*Concluir meta.*Apagar meta/s);
    ui.actions['Apagar meta']();
    assert.match(await ui.render(props), /Apagar esta meta dos seus aparelhos/);
    await ui.actions['Apagar meta de vez']();
    assert.equal(calls[1][0], 'goal.delete');
  }
});

test('Ideias oferece prazos, rotinas e conta sem bot e repassa somente o texto do rascunho', async () => {
  const now = Date.now(), date = new Date(now + 86_400_000).toISOString().slice(0, 10);
  const ui = harness('screens/Ideas.js');
  const drafts = [];
  const props = { onBack() {}, onDraft: prompt => drafts.push(prompt), data: {} };
  assert.match(await ui.render(props), /Nenhuma ideia para você agora/);
  props.data = { chiefCanBrowse: true, pendingItems: [{ state: 'open', due: date, title: 'Prova' }, { state: 'open', due: date, title: 'Matrícula' }],
    googleAccounts: ['conta@example.com', 'em-uso@example.com'], bots: [{ googleAccount: 'em-uso@example.com' }] };
  const populated = await ui.render(props);
  assert.match(populated, /Preparar o próximo prazo.*Revisar prazos todo dia.*conta@example.com/s);
  assert.doesNotMatch(populated, /em-uso@example.com/);
  ui.actions[Object.keys(ui.actions).find(label => label.startsWith('Preparar o próximo prazo.'))]();
  assert.equal(drafts.length, 1);
  assert.match(drafts[0], /Prova/);
  assert.equal(offersFor({ ...props.data, routines: [{ enabled: true, trigger: { type: 'daily' } }] }, now).length, 2);
});

test('Biblioteca renderiza vazia e com arquivos reais e reaproveita a entrada da memória', async () => {
  const ui = harness('screens/Library.js', 'light'), opened = [];
  const call = async () => ({ files: [], nextCursor: null });
  const props = { data: {}, version: 0, call, onBack() {}, onCreateChief() {}, onFile: item => opened.push(item) };
  await ui.render(props);
  assert.match(await ui.render(props), /Biblioteca.*Notas e arquivo.*O seu jeito.*Diários.*O que ele vigia.*Criar o Chefe/s);
  const item = { id: 'a', name: 'Resumo.pdf', createdAt: '2026-12-10T12:00:00Z', botName: 'Lua', available: true };
  props.call = async () => ({ files: [item], nextCursor: null });
  await ui.render(props);
  assert.match(await ui.render(props), /Resumo.pdf.*Guardado por Lua/s);
  ui.actions[Object.keys(ui.actions).find(label => label.startsWith('Resumo.pdf.'))]();
  assert.deepEqual(opened, [item]);
  ui.actions['Entregas. Resultados anotados pelos bots']();
  assert.match(await ui.render(props), /entrega/);
});

test('Biblioteca pagina e filtra arquivos guardados sem expor caminhos do disco', t => {
  const dir = mkdtempSync(join(tmpdir(), 'mybots-biblioteca-')), db = new Database(dir);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  const bot = db.create({ name: 'Lua' }, { model: 'test', reasoningEffort: 'low' });
  const attachments = new Attachments(db);
  for (const [name, mime] of [['Plano.pdf', 'application/pdf'], ['Foto.png', 'image/png'], ['Notas.txt', 'text/plain']])
    attachments.store(bot.id, { name, mime, bytes: Buffer.from('conteúdo') });
  const first = attachments.library({ limit: 1 });
  const rest = attachments.library({ cursor: first.nextCursor });
  assert.equal(new Set([...first.files, ...rest.files].map(file => file.id)).size, 3);
  assert.equal(attachments.library({ kind: 'images' }).files[0].name, 'Foto.png');
  assert.equal(attachments.library({ kind: 'documents' }).files.length, 2);
  assert.equal(first.files[0].available, true);
  assert.equal(first.files[0].path, undefined);
  assert.throws(() => attachments.library({ cursor: ['invalid', bot.id] }), /Página de arquivos/);
});

test('Ajustes renderiza busca, páginas e dados existentes em tema claro e escuro', async () => {
  for (const look of ['dark', 'light']) {
    const ui = harness('components/Settings.js', look, 'android', 'SettingsSheet'), calls = [];
    const a = { mode: 'phone', backupNames: [], call: async (...args) => calls.push(args), reload: async () => {} };
    const props = { visible: true, onClose() {}, a };
    assert.match(await ui.render(props), /Ajustes.*Buscar um ajuste.*Geral.*Aparência.*Iniciativa e avisos.*Conectores.*Permissões.*Carteira e senhas.*Dispositivos.*Dados e backup.*Ajuda/s);
    ui.inputs['Buscar um ajuste']('rondas');
    let html = await ui.render(props);
    assert.match(html, /Iniciativa e avisos/);
    assert.doesNotMatch(html, /Conectores/);
    ui.actions['Iniciativa e avisos. Resumos, rondas e horário de silêncio']();
    assert.match(await ui.render(props), /Conecte o MyBots/);
    a.data = { initiative: { morning: '08:00', morningOn: true, rounds: ['11:00'], watch: [{ id: '1', what: 'Matrícula', mode: 'round' }] } };
    html = await ui.render(props);
    assert.match(html, /Resumo da manhã.*08:00.*Diário noturno.*Rondas.*Matrícula/s);
    await ui.actions['Resumo da manhã'](false);
    assert.equal(calls[0][0], 'initiative.set');
    assert.equal(calls[0][1].morningOn, false);
    await ui.render(props);
    ui.actions.Voltar();
    await ui.render(props);
    ui.inputs['Buscar um ajuste']('');
    await ui.render(props);
    ui.actions['Aparência']();
    assert.match(await ui.render(props), /Claro.*Escuro.*Do sistema.*Comece pelos desta semana/s);
  }
});

test('Prévia reaproveitada no celular abre um PDF no aplicativo e mantém ações de arquivo', async () => {
  const ui = harness('components/FilePreview.js', 'light'), actions = [];
  const file = { name: 'Plano.pdf', id: 'a' };
  const props = { file, onClose() {}, onAction: (...args) => actions.push(args), allowShare: true };
  await ui.render(props);
  assert.match(await ui.render(props), /Plano.pdf.*Abra o arquivo em um aplicativo do seu aparelho/s);
  ui.actions['Abrir arquivo em outro aplicativo']();
  ui.actions['Compartilhar arquivo']();
  assert.deepEqual(actions, [[file, 'open'], [file, 'share']]);
});
