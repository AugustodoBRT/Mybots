import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSupervisor } from '../supervisor/index.mjs';
import { createSync, worthSyncing } from '../pc/sync.mjs';

const selection = { model: 'teste', reasoningEffort: 'low' };
const codex = { status: async () => ({ available: true, loggedIn: true }), models: async () => [
  { ...selection, displayName: 'Modelo de teste', isDefault: true, efforts: ['low'], defaultEffort: 'low' },
] };
const confirmation = { confirmation: 'RESETAR' };
const day = 86_400_000;
const conflictLog = app => app.db.all("SELECT detail FROM activity WHERE kind='sync_conflict' ORDER BY id").map(row => row.detail);
const readMemory = async (app, id) => (await app.rpc('memory.get')).topics.flatMap(topic => topic.lines).find(line => line.id === id)?.text;
const setVersionTime = (app, table, key, at) => app.db.run('UPDATE changes SET at=? WHERE tbl=? AND key=?', new Date(at).toISOString(), table, key);

async function pair(t, pageSize = 2) {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-sync-bordas-'));
  const setup = (name, kind) => createSupervisor({ directory: join(directory, name), kind, port: null, codex, aiUpdateMs: 0 });
  const phone = await setup('celular', 'phone'), pc = await setup('pc', 'computer');
  let connected = true;
  const sides = {
    phone: { online: () => connected, call: (method, params) => phone.rpc(method, params) },
    local: { online: () => true, call: (method, params) => pc.rpc(method, params) },
  };
  const node = join(directory, 'no');
  const connect = () => createSync({ directory: node, ...sides, pageSize, minGapMs: 0, intervalMs: 3_600_000 });
  let sync = connect();
  t.after(async () => { sync.close(); await Promise.all([phone.close(), pc.close()]); await rm(directory, { recursive: true, force: true }); });
  return { phone, pc, sides, node, online(value) { connected = value; }, sync: () => sync.now(), restart() { sync.close(); sync = connect(); } };
}

async function seed(app) {
  const bot = await app.rpc('bot.create', { name: 'Lua', isChief: true, ...selection });
  const routine = app.routines.create(bot.id, { title: 'Estudo', instructions: 'Revisar aula', trigger: { type: 'daily', time: '08:00', days: [1] } });
  const goal = await app.rpc('goal.create', { title: 'Curso', area: 'carreira' });
  const memory = await app.rpc('memory.save', { topic: 'preferences', text: 'Prefiro respostas curtas.' });
  return { bot, routine, goal, memory };
}

test('rotina, meta e memória concorrentes convergem depois de dias sem conexão', async t => {
  const f = await pair(t);
  const { routine, goal, memory } = await seed(f.phone);
  assert.equal((await f.sync()).state, 'idle');
  f.online(false);
  assert.equal((await f.sync()).state, 'waiting');
  const past = Date.now() - 4 * day;
  f.phone.routines.update(routine.id, { enabled: false });
  setVersionTime(f.phone, 'routines', routine.id, past);
  f.pc.routines.reschedule(routine.id, { type: 'daily', time: '09:30', days: [1] });
  await f.pc.rpc('goal.edit', { id: goal.id, progress: 'Parei na primeira parte.' });
  setVersionTime(f.pc, 'metadata', 'goal.' + goal.id, past);
  await f.phone.rpc('goal.edit', { id: goal.id, progress: 'Terminei a primeira parte.' });
  await f.phone.rpc('memory.save', { id: memory.id, topic: 'preferences', text: 'Prefiro frases curtas.' });
  setVersionTime(f.phone, 'metadata', 'person.memory.line.' + memory.id, past);
  await f.pc.rpc('memory.save', { id: memory.id, topic: 'preferences', text: 'Prefiro respostas em tópicos.' });
  f.online(true);
  f.restart();
  assert.equal((await f.sync()).state, 'idle');
  for (const app of [f.phone, f.pc]) {
    const value = app.routines.get(routine.id);
    assert.equal(value.enabled, true);
    assert.equal(value.trigger.time, '09:30');
    assert.equal((await app.rpc('goal.list')).goals[0].progress, 'Terminei a primeira parte.');
    assert.equal(await readMemory(app, memory.id), 'Prefiro respostas em tópicos.');
  }
  assert.match(conflictLog(f.phone).join('\n'), /Conflito em rotina.*a do outro aparelho/);
  assert.match(conflictLog(f.pc).join('\n'), /Conflito em meta.*a do outro aparelho/);
  assert.match(conflictLog(f.phone).join('\n'), /Conflito em memória.*a do outro aparelho/);
  assert.doesNotMatch(conflictLog(f.phone).join('\n'), /Prefiro/);
  const counts = [f.phone, f.pc].map(app => conflictLog(app).length);
  assert.equal((await f.sync()).state, 'idle');
  assert.deepEqual([f.phone, f.pc].map(app => conflictLog(app).length), counts);
  assert.ok(worthSyncing('routine.changed') && worthSyncing('goal.changed'));
});

test('remoção recente da meta prevalece sobre edição antiga, mesmo reaplicada', async t => {
  const f = await pair(t);
  const { goal } = await seed(f.phone);
  await f.sync();
  await f.phone.rpc('goal.edit', { id: goal.id, title: 'Edição antiga' });
  setVersionTime(f.phone, 'metadata', 'goal.' + goal.id, Date.now() - 3 * day);
  const old = f.phone.db.changesSince().changes.find(change => change.key === 'goal.' + goal.id);
  await f.pc.rpc('goal.delete', { id: goal.id });
  assert.equal((await f.sync()).state, 'idle');
  for (const app of [f.phone, f.pc]) assert.deepEqual((await app.rpc('goal.list')).goals, []);
  assert.equal((await f.pc.rpc('sync.apply', { changes: [old] })).applied, 0);
  assert.match(conflictLog(f.pc).join('\n'), /Conflito em meta.*a deste aparelho/);
});

test('reset entre páginas força uma rodada nova e descarta rotina, meta e memória antigas', async t => {
  const f = await pair(t, 1);
  await seed(f.phone);
  const apply = f.sides.local.call;
  let reset, interrupted = false;
  f.sides.local.call = async (method, params) => {
    const result = await apply(method, params);
    if (method === 'sync.apply' && params.changes.length && !interrupted) {
      interrupted = true;
      reset = (await f.pc.rpc('app.reset', confirmation)).reset;
      await f.pc.rpc('goal.create', { title: 'Meta nova', area: 'carreira' });
    }
    return result;
  };
  assert.equal((await f.sync()).state, 'idle');
  assert.ok(interrupted && reset);
  for (const app of [f.phone, f.pc]) {
    assert.equal(app.db.resetGeneration(), reset);
    assert.deepEqual(app.routines.all(), []);
    assert.ok((await app.rpc('memory.get')).topics.every(topic => !topic.lines.length));
    assert.deepEqual((await app.rpc('goal.list')).goals.map(goal => goal.title), ['Meta nova']);
  }
});

test('arquivo descoberto antes de queda permanece pendente mesmo após reiniciar o nó', async t => {
  const f = await pair(t, 1);
  const { bot } = await seed(f.phone);
  await f.sync();
  const file = f.phone.tools.attachments.store(bot.id, { name: 'registro.txt', mime: 'text/plain', bytes: Buffer.from('anexo íntegro') });
  await f.phone.rpc('goal.create', { title: 'Outra página', area: 'carreira' });
  const apply = f.sides.local.call;
  f.sides.local.call = async (method, params) => {
    if (method === 'sync.apply' && params.changes.some(change => change.key !== file.id)) throw new Error('Conexão caiu.');
    return apply(method, params);
  };
  assert.equal((await f.sync()).state, 'error');
  assert.equal(f.pc.tools.attachments.has(file.id), false);
  assert.ok(JSON.parse(await readFile(join(f.node, 'sync-state.json'), 'utf8')).peers[f.phone.db.syncState().device + '|' + f.pc.db.syncState().device].files.length);
  f.sides.local.call = apply;
  f.restart();
  assert.equal((await f.sync()).state, 'idle');
  assert.equal(await readFile(f.pc.tools.attachments.path(file.id), 'utf8'), 'anexo íntegro');
});

test('anexo é oferecido outra vez se a confirmação da página se perder', async t => {
  const f = await pair(t);
  const { bot } = await seed(f.phone);
  await f.sync();
  const file = f.phone.tools.attachments.store(bot.id, { name: 'registro.txt', mime: 'text/plain', bytes: Buffer.from('sem duplicar') });
  const apply = f.sides.local.call;
  f.sides.local.call = async (method, params) => {
    const result = await apply(method, params);
    if (method === 'sync.apply' && params.changes.some(change => change.key === file.id)) throw new Error('A confirmação caiu.');
    return result;
  };
  assert.equal((await f.sync()).state, 'error');
  assert.ok(f.pc.db.get('SELECT id FROM attachments WHERE id=?', file.id));
  assert.equal(f.pc.tools.attachments.has(file.id), false);
  f.sides.local.call = apply;
  assert.equal((await f.sync()).state, 'idle');
  assert.equal(await readFile(f.pc.tools.attachments.path(file.id), 'utf8'), 'sem duplicar');
});

test('reset entre partes impede escrita atrasada e os dois lados entram na mesma geração', async t => {
  const f = await pair(t);
  const { bot } = await seed(f.phone);
  await f.sync();
  const file = f.phone.tools.attachments.store(bot.id, { name: 'partes.txt', mime: 'text/plain', bytes: Buffer.alloc(3 * 1024 * 1024 + 1, 65) });
  const apply = f.sides.local.call;
  let reset;
  f.sides.local.call = async (method, params) => {
    if (method === 'sync.fileWrite' && params.offset > 0 && !reset) reset = (await f.pc.rpc('app.reset', confirmation)).reset;
    return apply(method, params);
  };
  assert.equal((await f.sync()).state, 'idle');
  assert.ok(reset);
  for (const app of [f.phone, f.pc]) {
    assert.equal(app.db.resetGeneration(), reset);
    assert.equal(app.tools.attachments.has(file.id), false);
  }
});

test('dois resets offline escolhem a mesma geração e só reaproveitam dados dela', async t => {
  const f = await pair(t);
  await seed(f.phone);
  await f.sync();
  f.online(false);
  const phoneReset = (await f.phone.rpc('app.reset', confirmation)).reset;
  const pcReset = (await f.pc.rpc('app.reset', confirmation)).reset;
  await f.phone.rpc('goal.create', { title: 'Meta nova do celular', area: 'carreira' });
  await f.pc.rpc('goal.create', { title: 'Meta nova do PC', area: 'carreira' });
  f.online(true);
  assert.equal((await f.sync()).state, 'idle');
  const winningReset = phoneReset > pcReset ? phoneReset : pcReset;
  const title = winningReset === phoneReset ? 'Meta nova do celular' : 'Meta nova do PC';
  for (const app of [f.phone, f.pc]) {
    assert.equal(app.db.resetGeneration(), winningReset);
    assert.deepEqual((await app.rpc('goal.list')).goals.map(goal => goal.title), [title]);
  }
});
