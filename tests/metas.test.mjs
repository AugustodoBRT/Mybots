import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Database } from '../supervisor/database.mjs';
import { goalsRpc } from '../supervisor/goals.mjs';
import { Tools } from '../supervisor/tools.mjs';
import { Initiative } from '../supervisor/initiative.mjs';
import { DESKTOP_METHODS } from '../supervisor/link.mjs';

const selection = { model: 'test', reasoningEffort: 'low' };
function database(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mybots-metas-'));
  const db = new Database(dir);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  return db;
}

test('o Chefe consulta, cria, atualiza e conclui metas pelo MCP; os demais bots não podem', async t => {
  const db = database(t), tools = new Tools(db);
  const chief = db.create({ name: 'Lua', isChief: true, autonomy: 'local' }, selection);
  const other = db.create({ name: 'Sol', autonomy: 'local' }, selection);
  const runAs = bot => {
    const task = db.start(db.enqueue(bot.id, randomUUID(), 'Acompanhe uma meta', selection).id);
    const cap = tools.open(task), bridgeId = randomUUID();
    tools.context(cap.token, bridgeId, true); t.after(cap.close);
    return { names: tools.toolList(cap.token, bridgeId).map(tool => tool.name),
      call: (name, args = {}) => tools.callMcp(cap.token, { bridgeId, callId: randomUUID(), name, args }) };
  };
  const lua = runAs(chief), sol = runAs(other);
  assert.equal(lua.names.filter(name => name.startsWith('goal_')).length, 4);
  assert.equal(sol.names.filter(name => name.startsWith('goal_')).length, 0);
  await assert.rejects(sol.call('goal_create', { area: 'saude', title: 'Caminhar' }), /permissão/);

  const goal = await lua.call('goal_create', { area: 'saude', title: 'Caminhar' });
  await assert.rejects(sol.call('goal_list'), /permissão/);
  await assert.rejects(sol.call('goal_update', { id: goal.id, nextStep: 'Outra coisa' }), /permissão/);
  await assert.rejects(sol.call('goal_complete', { id: goal.id }), /permissão/);
  assert.deepEqual((await lua.call('goal_list')).goals, [goal]);
  await assert.rejects(lua.call('goal_update', { id: goal.id, nextDate: '2026-02-30' }), /data válida/);
  await lua.call('goal_update', { id: goal.id, progress: 'Caminhou hoje', nextStep: 'Voltar ao parque', nextDate: '2026-12-12' });
  const completed = await lua.call('goal_complete', { id: goal.id });
  assert.equal(completed.progress, 'Caminhou hoje');
  assert.equal(completed.nextStep, 'Voltar ao parque');
  assert.equal(completed.nextDate, '2026-12-12');
  assert.ok(completed.completedAt);
  assert.deepEqual(await lua.call('goal_complete', { id: goal.id }), completed);
});

test('criação, edição, conclusão e exclusão sincronizam nos dois sentidos e preservam o backup', t => {
  const phone = database(t), pc = database(t);
  const list = db => goalsRpc(db, 'goal.list').goals;
  const sync = (source, target) => target.applyChanges(source.changesSince().changes);
  const a = goalsRpc(phone, 'goal.create', { title: 'Estudar', area: 'interesses' });
  const b = goalsRpc(pc, 'goal.create', { title: 'Poupar', area: 'financas' });
  sync(phone, pc); sync(pc, phone);
  assert.deepEqual(list(phone), list(pc));
  goalsRpc(pc, 'goal.edit', { id: a.id, title: 'Estudar música', progress: 'Escolhi o curso' });
  goalsRpc(pc, 'goal.complete', { id: b.id });
  sync(pc, phone);
  assert.deepEqual(list(phone), list(pc));
  assert.equal(list(phone).find(goal => goal.id === a.id).title, 'Estudar música');
  assert.ok(list(phone).find(goal => goal.id === b.id).completedAt);
  const backup = pc.snapshot();
  goalsRpc(phone, 'goal.delete', { id: a.id });
  sync(phone, pc);
  assert.deepEqual(list(pc).map(goal => goal.id), [b.id]);
  pc.restore(backup);
  assert.deepEqual(list(pc), backup.toolsState.goals);
  for (const method of ['goal.list', 'goal.create', 'goal.edit', 'goal.complete', 'goal.delete']) assert.ok(DESKTOP_METHODS.includes(method));
});

test('ronda e diário orientam como atualizar metas sem inventar prazos', t => {
  const db = database(t);
  const initiative = new Initiative(db, { routines: { timeZone: () => 'UTC' }, clock: () => Date.parse('2026-12-10T21:00:00Z') });
  for (const kind of ['round', 'diary']) assert.match(initiative.prompt(kind, [], [], {}), /goal_list.*goal_update.*não invente/);
});

test('um banco que já usava o esquema 25 passa a registrar metas sem alterar a versão', t => {
  const previous = database(t);
  const filter = "key IN ('person.name','person.theme')";
  previous.transaction(() => previous.installSyncLog('metadata', { key: 'key', where: filter }));
  previous.setPerson({ name: 'Joana' });
  const before = previous.get('PRAGMA user_version').user_version;
  const current = new Database(previous.directory);
  t.after(() => current.close());
  const goal = goalsRpc(current, 'goal.create', { title: 'Ler', area: 'interesses' });
  assert.equal(current.get('PRAGMA user_version').user_version, before);
  assert.equal(current.person().name, 'Joana');
  assert.ok(current.changesSince().changes.some(change => change.key === 'goal.' + goal.id));
});
