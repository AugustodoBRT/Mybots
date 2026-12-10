import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { Database } from '../supervisor/database.mjs';
import { Feed } from '../supervisor/feed.mjs';
import { Tour } from '../supervisor/tour.mjs';
import { Initiative } from '../supervisor/initiative.mjs';
import { Queue } from '../supervisor/queue.mjs';
import { Routines } from '../supervisor/routines.mjs';
import { Tools } from '../supervisor/tools.mjs';
import { goalsRpc } from '../supervisor/goals.mjs';
import { memoryRpc } from '../supervisor/person-memory.mjs';

const selection = { model: 'teste', reasoningEffort: 'low' };
const time = (hour, day = '07') => Date.parse(`2026-12-${day}T${hour}:00-03:00`);
function setup(t, execute, { owns } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'mybots-feed-tour-'));
  const db = new Database(dir);
  const chief = db.create({ name: 'Pipo', isChief: true, autonomy: 'local' }, selection);
  const tools = new Tools(db);
  const events = [], notices = [];
  const changed = event => events.push(event);
  const feed = new Feed(db, { changed });
  const queue = new Queue(db, execute, tools);
  let now = time('10:00');
  const clock = () => now;
  const routines = new Routines(db, { queue, clock, owns, ready: () => ({ selection }) });
  routines.setTimeZone('America/Sao_Paulo');
  const initiative = new Initiative(db, { routines, queue, feed, clock, changed, notify: async notice => notices.push(notice) });
  tools.initiative = initiative; tools.feed = feed;
  initiative.set({ morningOn: false, diaryOn: false });
  const tour = new Tour(db, initiative);
  const tick = async (hour, day) => {
    if (hour) now = time(hour, day);
    initiative.tick();
    await new Promise(resolve => setImmediate(resolve));
    await Promise.all([...queue.running.values()].map(run => run.done));
  };
  t.after(async () => { await queue.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });
  return { db, chief, tools, events, notices, routines, queue, feed, initiative, tour, tick, set: (hour, day) => { now = time(hour, day); } };
}

test('a ronda usa uma única tentativa diária, valida a fonte e publica sem aviso nem mensagem na conversa', async t => {
  const prompts = [];
  let f, goal;
  f = setup(t, async (bot, prompt, { tools: { token, taskId }, onDelta }) => {
    prompts.push(prompt);
    const bridgeId = randomUUID();
    f.tools.context(token, bridgeId, true);
    const call = (name, args) => f.tools.callMcp(token, { bridgeId, callId: randomUUID(), name, args });
    assert.ok(f.tools.toolList(token, bridgeId).some(tool => tool.name === 'feed_publish'));
    assert.ok(!f.tools.toolList(token, bridgeId).some(tool => tool.name === 'notify_user'));
    await assert.rejects(call('notify_user', { title: 'Aviso', body: 'Uma publicação' }), /só para ler fontes/);
    assert.equal(bot.codexSessionId, undefined);
    assert.doesNotMatch(f.db.message(f.db.task(taskId).message_id).text, /portfólio|investimentos/);
    const post = { topic: 'Carreira', title: 'Uma ideia para o portfólio', text: 'Escolha um projeto e escreva o que você aprendeu.', source: goal.id };
    await assert.rejects(call('feed_publish', { posts: [{ ...post, source: 'https://exemplo.com/inventada' }] }), /fonte/);
    assert.deepEqual(await call('feed_publish', { posts: [post, post] }), { published: 1 });
    await assert.rejects(call('feed_publish', { posts: [post] }), /ronda reservada/);
    onDelta('Rascunho que não deve aparecer');
    return { ...selection, usage: { input: 50, output: 20 }, text: 'Texto que também não deve aparecer.' };
  });

  await f.tick();
  const draft = f.db.enqueue(f.chief.id, randomUUID(), 'Meu histórico particular', selection);
  f.db.start(draft.id);
  f.db.finish(draft.id, 'done', { ...selection, text: 'Certo.', codexSessionId: randomUUID() });
  const session = f.db.bot(f.chief.id).codexSessionId;
  await f.tick('11:01');
  assert.equal(prompts.length, 0);
  goal = goalsRpc(f.db, 'goal.create', { title: 'Preparar meu portfólio', area: 'carreira' });
  f.feed.instructions('Mais sobre investimentos, nada de futebol.');
  const chat = f.db.messages(f.chief.id);
  await f.tick('15:01');
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /portfólio/);
  assert.match(prompts[0], /Mais sobre investimentos, nada de futebol/);
  assert.doesNotMatch(prompts[0], /histórico particular/);
  assert.equal(f.db.bot(f.chief.id).codexSessionId, session);
  assert.deepEqual(f.db.messages(f.chief.id), chat);
  assert.deepEqual(f.notices, []);
  assert.equal(f.db.get('SELECT sum(input) AS input FROM usage').input, 50);
  assert.ok(f.events.includes('feed.changed'));
  const [post] = f.feed.view().posts;
  assert.equal(post.source.label, 'Metas');
  assert.equal(post.author, 'Pipo');

  assert.deepEqual(f.feed.less(post.id).posts, []);
  assert.equal(f.feed.view().instructions, 'Mais sobre investimentos, nada de futebol.');
  await f.tick('19:01');
  assert.equal(prompts.length, 1);
});

test('a ronda respeita o silêncio, a pausa da memória, as fontes lidas e Menos disso', async t => {
  let calls = 0;
  const f = setup(t, async () => { calls++; throw new Error('Não era hora de chamar a IA.'); });
  f.initiative.set({ rounds: ['11:00'], quiet: ['10:00', '12:00'] });
  await f.tick('09:00');
  f.feed.instructions('Mais sobre jardinagem');
  await f.tick('11:01');
  assert.equal(calls, 0);
  assert.equal(f.db.get("SELECT value FROM metadata WHERE key='feed.attempt'"), undefined);
  f.initiative.set({ roundsOn: false });
  await f.tick('11:01', '08');
  assert.equal(calls, 0);
  memoryRpc(f.db, 'memory.save', { topic: 'preferences', text: 'Gosto de cultivar plantas' });
  assert.ok(f.feed.sources().some(source => source.text.includes('cultivar plantas')));
  memoryRpc(f.db, 'memory.settings', { paused: true });
  assert.ok(!f.feed.sources().some(source => source.text.includes('cultivar plantas')));

  const post = { topic: 'Jardinagem', title: 'Cultivo em vasos', text: 'Comece com um vaso com furos de drenagem.', source: 'https://exemplo.com/vasos?utm=foo' };
  const bot = f.db.requireBot(f.chief.id), day = '2026-12-08', taskId = randomUUID();
  const plan = f.feed.plan(day);
  f.feed.reserve(day, taskId, plan);
  const run = { bot, day, taskId, quiet: false, webSources: new Set(['https://exemplo.com/vasos']) };
  assert.throws(() => f.feed.publish({ ...run, quiet: true }, { posts: [post] }), /ronda reservada/);
  assert.deepEqual(f.feed.publish(run, { posts: [post] }), { published: 1 });
  assert.equal(f.feed.view().posts[0].source.url, 'https://exemplo.com/vasos');
  f.feed.less(f.feed.view().posts[0].id);
  const nextDay = '2026-12-09', nextId = randomUUID();
  f.feed.reserve(nextDay, nextId, f.feed.plan(nextDay));
  assert.match(f.feed.promptForTask(nextId, nextDay), /"less":\["Jardinagem"\]/);
  assert.deepEqual(f.feed.publish({ ...run, day: nextDay, taskId: nextId }, { posts: [{ ...post, title: 'Vasos na varanda', topic: 'Jardinágem' }] }), { published: 0 });
  assert.equal(f.feed.view().posts.length, 0);
});

test('o tour começa após uma conversa, marca a dica vista e pula recursos usados', async t => {
  const f = setup(t, async () => { throw new Error('O tour não usa IA.'); });
  assert.equal(f.tour.view().tip, null);
  const task = f.db.enqueue(f.chief.id, randomUUID(), 'Olá', selection);
  assert.equal(f.tour.view().tip, null);
  f.db.start(task.id);
  f.db.finish(task.id, 'done', { ...selection, text: 'Oi!' });
  assert.equal(f.tour.view().tip.id, 'routines');
  assert.equal(f.tour.show('goals'), null);
  assert.equal(f.tour.show('routines').id, 'routines');
  assert.equal(f.tour.show('routines'), null);
  assert.equal(f.tour.view().features[0].seen, true);
  assert.equal(f.tour.view().tip, null);
  goalsRpc(f.db, 'goal.create', { title: 'Ler mais', area: 'interesses' });
  f.set('05:00', '08');
  assert.equal(f.tour.view().tip, null);
  f.set('09:00', '08');
  assert.equal(f.tour.view().tip.id, 'memory');
  assert.equal(f.tour.view().features.find(item => item.id === 'goals').used, true);
  memoryRpc(f.db, 'memory.save', { topic: 'preferences', text: 'Prefiro textos breves' });
  assert.equal(f.tour.view().tip.id, 'pc');
  f.db.create({ name: 'Sol' }, selection);
  assert.equal(f.tour.view().tip.id, 'rooms');
  assert.equal(new Tour(f.db, f.initiative, { computer: true }).view().features.find(item => item.id === 'pc').used, true);
});

test('Feed e dicas vistas sincronizam pelas chaves de metadados e somem no reset', async t => {
  const f = setup(t, async () => { throw new Error('Sem IA neste teste.'); });
  const other = setup(t, async () => { throw new Error('Sem IA neste teste.'); }, { owns: () => false });
  const first = f.db.enqueue(f.chief.id, randomUUID(), 'Olá', selection);
  f.db.start(first.id);
  f.db.finish(first.id, 'done', { ...selection, text: 'Oi!' });
  f.tour.show('routines');
  f.feed.instructions('Mais sobre jardinagem');
  const day = '2026-12-07', taskId = randomUUID();
  f.feed.reserve(day, taskId, f.feed.plan(day));
  f.feed.publish({ bot: f.chief, taskId, day, quiet: false }, { posts: [{
    topic: 'Jardinagem', title: 'Plantas na varanda', text: 'Repare quantas horas de sol batem na varanda.', source: 'instructions'
  }] });
  other.db.applyChanges(f.db.changesSince().changes);
  assert.deepEqual(other.feed.view(), f.feed.view());
  assert.equal(other.tour.view().features[0].seen, true);
  assert.equal(other.feed.plan(day), null);
  await other.tick('11:01');
  other.db.resetApp(other.db.nextReset(), {});
  assert.deepEqual(other.feed.view(), { instructions: '', posts: [] });
  assert.ok(other.tour.view().features.every(item => !item.seen));
});

test('um e-mail vigiado avisa na hora e o Feed aproveita a mesma chamada de uma ronda com novidades', async t => {
  let f;
  const prompts = [];
  f = setup(t, async (_bot, prompt, { tools: { token } }) => {
    prompts.push(prompt);
    if (prompt.lastIndexOf('[Aviso ·') > prompt.lastIndexOf('[Ronda ·')) return { ...selection, text: 'A Marina confirmou a reunião.' };
    const bridgeId = randomUUID();
    f.tools.context(token, bridgeId, true);
    const { published } = await f.tools.callMcp(token, { bridgeId, callId: randomUUID(), name: 'feed_publish', args: { posts: [{
      topic: 'Estudos', title: 'Pratique em pequenos blocos', text: 'Separe dez minutos para revisar as anotações.', source: 'instructions'
    }] } });
    assert.equal(published, 1);
    return { ...selection, text: '[NADA]' };
  });
  const email = (from, subject, at) => f.db.run("INSERT INTO events(id,kind,body,created_at) VALUES(?,'email.new',?,?)",
    randomUUID(), JSON.stringify({ from, subject }), new Date(at).toISOString());
  await f.tick();
  f.initiative.watch({ what: 'E-mails da Marina', from: 'marina' });
  email('marina@exemplo.com', 'Confirmação da reunião', time('10:01'));
  await f.tick('10:01');
  assert.equal(f.notices.length, 1);
  assert.match(f.notices[0].body, /Marina/);
  assert.doesNotMatch(prompts[0], /feed_publish/);
  await f.tick('11:01');
  assert.equal(prompts.length, 1);

  const before = f.db.messages(f.chief.id);
  f.feed.instructions('Mais sobre estudos');
  email('secretaria@exemplo.com', 'Calendário do semestre', time('14:00'));
  await f.tick('15:01');
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /feed_publish/);
  assert.match(prompts[1], /Calendário do semestre/);
  assert.equal(f.feed.view().posts.length, 1);
  assert.equal(f.notices.length, 1);
  assert.deepEqual(f.db.messages(f.chief.id), before);
  assert.ok(f.db.get("SELECT 1 FROM activity WHERE kind='initiative_round' AND detail LIKE '%nada que valesse um aviso%'"));
});

test('a tela do Feed mostra a fonte e oferece Conversar, Menos disso e instruções', async () => {
  const require = createRequire(new URL('../mobile/package.json', import.meta.url));
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { code } = require('@babel/core').transformSync(readFileSync(new URL('../mobile/screens/Feed.js', import.meta.url), 'utf8'), {
    configFile: false, babelrc: false, plugins: [
      [require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], require('@babel/plugin-transform-modules-commonjs')
    ]
  });
  const post = { id: randomUUID(), title: 'Pratique em blocos', text: 'Separe dez minutos para revisão.', topic: 'Estudos',
    source: { label: 'Metas' }, author: 'Pipo', at: '2026-12-07T13:00:00Z' };
  const data = { posts: [post], instructions: 'Mais sobre estudos' };
  let first = true;
  const presses = new Map();
  const block = ({ children }) => React.createElement('div', null, children);
  const button = ({ title, label, onPress }) => {
    const name = title || label;
    presses.set(name, onPress);
    return React.createElement('button', { 'aria-label': name }, name);
  };
  const deps = {
    react: { ...React, useState: value => {
      const initial = first ? data : value;
      first = false;
      return [initial, () => {}];
    } },
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { Text: block, View: block },
    '../desktop': { desktop: false },
    '../theme': { C: {}, F: {}, Icon: () => null, themed: () => ({}) },
    '../components/kit': { Card: block, Note: block, Page: block, Pill: button, RoundButton: button,
      TopBar: ({ title, left, right }) => React.createElement('header', null, left, title, right) }
  };
  const exports = {};
  runInNewContext(code, { require: name => deps[name], exports });
  const calls = [], selected = [];
  const markup = renderToStaticMarkup(React.createElement(exports.FeedScreen, {
    call: async (method, args) => { calls.push([method, args.id]); return data; },
    nextRound: '2026-12-07T18:00:00Z', onDiscuss: item => selected.push(item)
  }));
  assert.match(markup, /Pratique em blocos/);
  assert.match(markup, /Fonte · Metas/);
  assert.match(markup, /aria-label="Instruções do Feed"/);
  presses.get('Conversar')();
  await presses.get('Menos disso')();
  assert.deepEqual(selected, [post]);
  assert.deepEqual(calls, [['feed.less', post.id]]);
});

test('uma ronda do Feed que ficou na fila não gasta IA depois que começa o silêncio', async t => {
  let calls = 0;
  const f = setup(t, async () => { calls++; return { ...selection, text: '[NADA]' }; });
  f.initiative.set({ rounds: ['11:00'], quiet: ['12:00', '13:00'] });
  f.feed.instructions('Mais sobre estudos');
  await f.tick();
  f.queue.pause(f.chief.id, true);
  await f.tick('11:01');
  assert.equal(f.db.activeTasks(f.chief.id).length, 1);
  f.set('12:01');
  f.queue.pause(f.chief.id, false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 0);
  assert.equal(f.db.activeTasks(f.chief.id).length, 0);
  assert.deepEqual(f.db.messages(f.chief.id), []);
});
