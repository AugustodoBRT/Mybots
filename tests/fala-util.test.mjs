import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSupervisor } from '../supervisor/index.mjs';
import { Tour } from '../supervisor/tour.mjs';
import { canOfferWeekly, chiefSuggestions, ideaCatalog, offersFor } from '../mobile/state/ideas.js';

const selection = { model: 'test', reasoningEffort: 'low' };
const codex = {
  status: async () => ({ available: true, loggedIn: true }),
  models: async () => [{ ...selection, displayName: 'Teste', isDefault: true, efforts: ['low'], defaultEffort: 'low' }]
};

async function setup(t, execute = async () => ({ ...selection, text: '[NADA]' })) {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-fala-util-'));
  const notices = [];
  let time = Date.parse('2026-12-07T07:30:00-03:00');
  const app = await createSupervisor({ directory, port: null, codex, execute, clock: () => time, routineTickMs: 3600000,
    notify: async (notice, options) => { notices.push({ ...notice, ...options }); return { notified: true }; } });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  await app.rpc('state.get');
  app.routines.setTimeZone('America/Sao_Paulo');
  const chief = app.db.create({ name: 'Lua', isChief: true, autonomy: 'local' }, selection);
  const tick = async clock => {
    time = Date.parse(clock + '-03:00');
    app.initiative.tick();
    await new Promise(resolve => setImmediate(resolve));
    await Promise.all([...app.queue.running.values()].map(run => run.done));
  };
  const mail = subject => app.db.run('INSERT INTO events(id,kind,body,created_at) VALUES(?,?,?,?)',
    randomUUID(), 'email.new', JSON.stringify({ from: 'Marina <marina@example.com>', subject }), new Date(time).toISOString());
  return { app, chief, notices, tick, mail };
}

const valid = { question: 'Qual proposta devo preparar primeiro? A entrega está parada nessa escolha.', options: ['Plano de 6 meses', 'Plano de 12 meses'] };

test('cartões só aceitam opções concretas e diferentes e evitam repetir pergunta aberta', async t => {
  const { app, chief } = await setup(t);
  const decisions = app.decisions();
  for (const invalid of [
    { ...valid, options: ['Plano de 6 meses'] },
    { ...valid, options: ['Revisão hoje', '  REVISAO   HOJE!'] },
    { ...valid, options: ['Sim', 'Não'] },
    { ...valid, options: ['Plano de 6 meses', 'Não me avise mais disso'] },
    { ...valid, question: 'Quer que eu continue?' },
    { ...valid, question: 'Posso te ajudar com mais alguma coisa?' }
  ]) assert.throws(() => decisions.ask(chief.id, invalid), /opções|parado/);
  assert.deepEqual(decisions.open(chief.id), []);
  const { id } = decisions.ask(chief.id, valid);
  assert.throws(() => decisions.ask(chief.id, { ...valid, question: valid.question.toUpperCase(), new_topic: true }), /já está aberta/);
  assert.deepEqual(app.db.message(decisions.get(id).messageId).decision.options, valid.options);

  const task = app.db.start(app.db.enqueue(chief.id, randomUUID(), 'Oi, bom dia!', selection).id);
  const cap = app.tools.open(task), bridgeId = randomUUID();
  t.after(cap.close);
  app.tools.context(cap.token, bridgeId, true);
  const call = (tool, args) => app.tools.call(cap.token, { bridgeId, callId: randomUUID(), tool, args });
  await assert.rejects(call('user.decide', { ...valid, new_topic: true }), /cumprimento/);
  await assert.rejects(call('message.next_steps', { actions: [{ kind: 'save' }] }), /cumprimentos/i);
});

test('resumo, ronda e aviso compartilham o limite do cartão com as perguntas nativas do Claude', async t => {
  const { app, chief } = await setup(t);
  const task = app.db.start(app.db.enqueue(chief.id, randomUUID(), '[Ronda]', selection, { origin: 'routine', initiative: 'round' }).id);
  const cap = app.tools.open(task), bridgeId = randomUUID();
  t.after(cap.close);
  const run = app.tools.context(cap.token, bridgeId, true);
  const call = (tool, args) => app.tools.call(cap.token, { bridgeId, callId: randomUUID(), tool, args });
  const native = questions => app.tools.connectorPermission(run, { tool_name: 'AskUserQuestion', input: { questions } });
  const question = { header: 'Uma escolha', ...valid };
  const generic = await native([{ ...question, question: 'Quer que eu continue?' }]);
  assert.match(generic.message, /trabalho parado/);
  await assert.rejects(call('message.next_steps', { actions: [{ kind: 'save' }] }), /sem sugestões/);
  await assert.rejects(call('routine.create', { title: 'Organizar as entregas', instructions: 'Revisar as entregas.', trigger: { type: 'daily', time: '09:00' } }), /espere um pedido/i);
  await assert.rejects(call('notify.user', { title: 'Ronda', body: 'Aviso repetido.' }), /resposta final/);
  const sent = await native([question, { ...question, question: 'Qual horário devo reservar?', options: ['9h', '11h'] }]);
  assert.match(sent.message, /cartão já apareceu/);
  cap.close();
  const retry = app.tools.open(task), retryBridge = randomUUID();
  t.after(retry.close);
  app.tools.context(retry.token, retryBridge, true);
  await assert.rejects(app.tools.call(retry.token, { bridgeId: retryBridge, callId: randomUUID(), tool: 'user.decide',
    args: { question: 'Qual vaga priorizar?', options: ['Acme', 'Beta'], new_topic: true } }), /já foi enviado/i);
  assert.equal(app.decisions().open(chief.id).length, 1);
  assert.throws(() => app.decisions().ask(chief.id, { ...valid, question: 'Qual vaga priorizar?', new_topic: true }, { initiative: 'diary' }), /diário é silencioso/);
});

test('manhã vazia fica em silêncio e rondas entregam só o texto útil, uma vez', async t => {
  const prompts = [];
  const f = await setup(t, async (_bot, prompt, { onDelta, onProgress }) => {
    prompts.push(prompt);
    onDelta('Rascunho do Chefe');
    onProgress({ say: 'Estou conferindo.' });
    const text = prompts.length === 1 ? 'Bom dia! Sem novidades hoje.' : 'A matrícula fecha sexta. Posso te ajudar com mais alguma coisa?';
    return { ...selection, text };
  });
  await f.tick('2026-12-07T07:31:00');
  await f.tick('2026-12-07T08:01:00');
  assert.match(prompts[0], /até 3 itens.*cumprimento isolado/);
  assert.deepEqual(f.app.db.messages(f.chief.id), []);
  assert.deepEqual(f.notices, []);

  f.mail('Matrícula fecha sexta');
  await f.tick('2026-12-07T11:01:00');
  const conversation = f.app.db.messages(f.chief.id);
  assert.equal(conversation.filter(message => message.role === 'assistant').length, 1);
  assert.equal(conversation.at(-1).text, 'A matrícula fecha sexta.');
  assert.equal(f.notices.length, 1);

  f.mail('Novo e-mail sobre matrícula');
  await f.tick('2026-12-07T15:01:00');
  assert.match(prompts[2], /Avisos recentes.*matrícula fecha sexta/s);
  assert.deepEqual(f.app.db.messages(f.chief.id), conversation);
  assert.equal(f.notices.length, 1);
});

test('busca vazia sugere títulos reais e só indica fixadas de conversas ativas', async t => {
  const { app, chief } = await setup(t);
  const empty = () => app.rpc('search.all', { suggestions: true });
  assert.deepEqual((await empty()).suggestions, []);
  assert.equal((await empty()).hasPinned, false);
  await app.rpc('goal.create', { title: 'Trilha na Serra', area: 'saude' });
  await app.rpc('notes.write', { path: 'chefe/livros.md', text: '# Livros de botânica\n\nUma lista.', create: true });
  app.routines.create(chief.id, { title: 'Regar as orquídeas', instructions: 'Me lembre das orquídeas.', trigger: { type: 'daily', time: '09:00' } });
  const other = app.db.create({ name: 'Bia' }, selection);
  app.tools.attachments.store(other.id, { name: 'Lista de mudas.txt', mime: 'text/plain', bytes: Buffer.from('Mudas de primavera') });
  const message = app.db.appendMessage(other.id, { id: randomUUID(), role: 'assistant', text: 'Uma estufa vai ajudar.', status: 'complete', createdAt: new Date().toISOString() });
  await app.rpc('message.pin', { messageId: message.id, pinned: true });
  assert.equal((await app.rpc('search.all', { query: 'Lista de mudas.txt' })).library.length, 1);
  assert.deepEqual((await empty()).suggestions, ['Trilha na Serra', 'Regar as orquídeas', 'livros', 'Lista de mudas.txt']);
  assert.equal((await empty()).hasPinned, true);
  assert.deepEqual((await app.rpc('search.all', { scope: 'library', suggestions: true })).suggestions, ['livros', 'Lista de mudas.txt']);
  assert.equal((await app.rpc('search.all', { query: 'livros' })).library.length, 1);
  await app.rpc('bot.delete', { botId: other.id });
  assert.equal((await empty()).hasPinned, false);
  assert.ok(!(await empty()).suggestions.includes('Lista de mudas.txt'));
});

test('início, Equipe e Ideias oferecem só ações com dados e condições de uso', () => {
  const chief = { isChief: true, id: 'chief' };
  const ready = { chiefReady: true, supervisorConnected: true, bots: [chief] };
  assert.deepEqual(chiefSuggestions({ ...ready, chiefReady: false }), []);
  assert.deepEqual(chiefSuggestions(ready).map(item => item.key), ['routine', 'bot']);
  assert.deepEqual(ideaCatalog(ready), []);
  assert.equal(canOfferWeekly(ready), false);
  const twoBots = { ...ready, bots: [chief, { id: 'bia', googleAccount: 'em-uso@example.com' }],
    pendingItems: [{ state: 'open', title: 'Matrícula', due: '2026-12-12' }, { state: 'open', title: 'Prova', due: '2026-12-13' }],
    googleAccounts: ['em-uso@example.com', 'livre@example.com'], chiefCanBrowse: true };
  const time = Date.parse('2026-12-12T15:00Z');
  assert.equal(canOfferWeekly(twoBots), true);
  assert.deepEqual(offersFor(twoBots, time).map(item => item.title),
    ['Preparar o próximo prazo', 'Revisar prazos todo dia', 'Aproveitar uma conta Google']);
  const configured = { ...twoBots, chiefCanBrowse: false, routines: [{ enabled: true, trigger: { type: 'daily' }, origin: 'weekly' }] };
  assert.equal(canOfferWeekly(configured), false);
  assert.deepEqual(chiefSuggestions(configured).map(item => item.key), ['today']);
  assert.deepEqual(offersFor(configured, time).map(item => item.title), ['Preparar o próximo prazo']);
  assert.ok(!ideaCatalog(configured)[0].ideas.some(item => /rotina/.test(item.title)));
  assert.ok(!ideaCatalog({ ...configured, email: { status: 'connected' } }).some(group => group.title === 'E-mail'));
  assert.ok(ideaCatalog({ ...configured, chiefCanReadEmail: true, email: { status: 'connected' } }).some(group => group.title === 'E-mail'));
});

test('tour verifica a IA, a equipe e o pareamento antes de exibir a dica', async t => {
  const { app, chief } = await setup(t);
  const turn = app.db.enqueue(chief.id, randomUUID(), 'Obrigado pela pesquisa.', selection);
  app.db.start(turn.id);
  app.db.finish(turn.id, 'done', { ...selection, text: 'Certo.' });
  let ai = false, paired = true;
  const tour = new Tour(app.db, app.initiative, { chiefReady: () => ai, paired: () => paired });
  assert.equal(tour.view().tip, null);
  assert.equal(tour.view().features.find(item => item.id === 'rooms').available, false);
  assert.equal(tour.view().features.find(item => item.id === 'pc').used, true);
  assert.equal(tour.show('routines'), null);
  ai = true;
  assert.equal(tour.view().tip.id, 'routines');
  ai = false;
  assert.equal(tour.show('routines'), null, 'o estado é revisto antes de consumir a dica');
  paired = false;
  assert.equal(tour.view().tip.id, 'pc');
});

test('uma escolha que trava a ronda aparece uma vez e sozinha na conversa', async t => {
  const f = await setup(t, async (_bot, _prompt, { tools: { token } }) => {
    const bridgeId = randomUUID();
    f.app.tools.context(token, bridgeId, true);
    await f.app.tools.callMcp(token, { bridgeId, callId: randomUUID(), name: 'user_decide', args: valid });
    return { ...selection, text: '[NADA]' };
  });
  f.app.initiative.set({ morningOn: false });
  await f.tick('2026-12-07T10:00:00');
  f.mail('O cliente pediu que a gente priorize uma proposta');
  await f.tick('2026-12-07T11:01:00');
  const messages = f.app.db.messages(f.chief.id);
  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0].decision.options, valid.options);
  assert.equal(f.notices.length, 1);
  assert.equal(f.app.state().initiative.spokenToday, 1);
});

test('a busca mostra recentes do aparelho, limpa o histórico e dispensa sugestões numa conta vazia', async () => {
  const require = createRequire(new URL('../mobile/package.json', import.meta.url));
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { code } = require('@babel/core').transformSync(await readFile(new URL('../mobile/components/Search.js', import.meta.url), 'utf8'), {
    babelrc: false, configFile: false, plugins: [
      [require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], require('@babel/plugin-transform-modules-commonjs')
    ]
  });
  const prefs = new Map([['mybots.recentSearches', '["Minha pesquisa antiga"]']]);
  const state = [], effects = [], actions = new Map();
  let slot, effectSlot, pending;
  const hooks = { ...React,
    useMemo: fn => fn(), useRef: value => ({ current: value }),
    useState(initial) {
      const index = slot++;
      if (!(index in state)) state[index] = initial;
      return [state[index], next => { state[index] = typeof next === 'function' ? next(state[index]) : next; }];
    },
    useEffect(fn, dependencies) {
      const index = effectSlot++, previous = effects[index];
      if (dependencies.some((value, at) => !Object.is(value, previous?.dependencies[at]))) pending.push(() => {
        previous?.cleanup?.();
        effects[index] = { dependencies, cleanup: fn() };
      });
    }
  };
  const host = ({ accessibilityLabel, children, onPress, onSubmitEditing, onChangeText }) => {
    if (onPress) actions.set(accessibilityLabel || children, onPress);
    if (onSubmitEditing) actions.set('Buscar', onSubmitEditing);
    if (onChangeText) actions.set('Digitar', onChangeText);
    return React.createElement('div', { 'aria-label': accessibilityLabel }, children);
  };
  const modules = {
    react: hooks, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { Modal: host, Pressable: host, ScrollView: host, Text: host, TextInput: host, View: host, Platform: { OS: 'android' } },
    '../theme': { C: {}, F: {}, Icon: () => null, themed: fn => fn() }, '../styles': { TOP: 0 }, '../desktop': {},
    '../native': { prefGet: key => prefs.get(key), prefSet: (key, value) => prefs.set(key, value) },
    './BottomSheet': { BottomSheet: ({ visible, children }) => visible ? children : null },
    './kit': { Card: host, Heading: host, Note: host, RoundButton: () => null }
  };
  const exports = {};
  runInNewContext(code, { exports, require: key => modules[key], setTimeout: () => 0, clearTimeout() {} });
  let suggestions = [];
  const props = { visible: true, historyScope: 'conta-atual', migrateHistory: true,
    call: async () => ({ suggestions, hasPinned: false }) };
  const render = async () => {
    slot = 0; effectSlot = 0; pending = []; actions.clear();
    const html = renderToStaticMarkup(React.createElement(exports.SearchSheet, props));
    pending.forEach(effect => effect());
    await Promise.resolve();
    return html;
  };
  await render();
  assert.match(await render(), /Recentes.*Minha pesquisa antiga/s);
  assert.equal(prefs.get('mybots.recentSearches'), '');
  const clear = [...actions].find(([key]) => key?.props?.children === 'Limpar')?.[1];
  assert.equal(typeof clear, 'function');
  clear();
  assert.doesNotMatch(await render(), /Recentes|Sugestões|Fixadas/);

  actions.get('Digitar')('Minha pesquisa nova');
  await render();
  actions.get('Buscar')();
  actions.get('Digitar')('');
  assert.match(await render(), /Recentes.*Minha pesquisa nova/s);
  suggestions = ['Plano de trilha'];
  props.visible = false;
  await render();
  props.visible = true;
  await render();
  assert.match(await render(), /Recentes.*Minha pesquisa nova.*Sugestão: Plano de trilha/s);
});
