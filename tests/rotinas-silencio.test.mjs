import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createSupervisor } from '../supervisor/index.mjs';
import { DESKTOP_METHODS } from '../supervisor/link.mjs';

const selection = { provider: 'codex', model: 'teste', reasoningEffort: 'low' };
const codex = { status: async () => ({ available: true, loggedIn: true }), models: async () => [{ ...selection, isDefault: true, efforts: ['low'], defaultEffort: 'low' }] };

async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-rotinas-silencio-'));
  let at = Date.parse('2026-12-10T15:00:00Z');
  const notices = [];
  const app = await createSupervisor({ directory, port: null, codex, clock: () => at, routineTickMs: 60000,
    notify: async (raw, options) => { notices.push({ ...raw, ...options }); return { notified: true }; },
    execute: async () => ({ text: 'Relatório pronto.', ...selection }) });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  await app.rpc('device.timezone', { timeZone: 'America/Sao_Paulo' });
  await app.rpc('initiative.set', { morningOn: false, roundsOn: false, diaryOn: false, quietOn: true, quiet: ['22:00', '07:00'] });
  const chief = await app.rpc('bot.create', { name: 'Chefe', isChief: true, ...selection });
  const propose = async text => {
    await app.rpc('chat.send', { botId: chief.id, requestId: randomUUID(), text });
    return app.db.messages(chief.id).at(-1).routineProposal;
  };
  const tick = date => { at = Date.parse(date); app.routines.tick(); };
  return { app, chief, notices, propose, tick };
}

async function until(check) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail('A notificação esperada não chegou.');
}

test('lembrete e tarefa para 6h30 atravessam o silêncio por padrão', async t => {
  const { app, notices, propose, tick } = await setup(t);
  const reminder = await propose('Me lembra de tomar água todo dia às 6h30');
  const task = await propose('Todo dia às 6h30 me manda o resumo do e-mail');
  for (const proposal of [reminder, task]) {
    assert.equal(proposal.evenQuiet, true);
    await app.rpc('routine.confirm', { id: proposal.id });
    const routine = app.routines.get(proposal.id);
    assert.equal(routine.evenQuiet, true);
    assert.equal(routine.nextRunAt, '2026-12-11T09:30:00.000Z');
  }
  tick('2026-12-11T09:30:00Z');
  await until(() => notices.length === 2);
  assert.ok(notices.every(notice => notice.ignoreQuiet === true));
  assert.ok(notices.some(notice => notice.body === 'Relatório pronto.'));
  assert.ok(notices.some(notice => notice.body === 'tomar água'));
});

test('desligar no cartão adia o lembrete e editar o horário preserva a opção salva', async t => {
  const { app, notices, propose, tick } = await setup(t);
  const proposal = await propose('Me lembra de tomar água todo dia às 6h30');
  await app.rpc('routine.confirm', { id: proposal.id, evenQuiet: false });
  assert.equal(app.db.message(proposal.id).routineProposal.evenQuiet, false);
  const edit = await propose('Muda a rotina “Tomar água” para às 6h45');
  assert.equal(edit.evenQuiet, false);
  await app.rpc('routine.confirm', { id: edit.id });
  await app.rpc('routine.confirm', { id: proposal.id, evenQuiet: true });
  assert.equal(app.routines.get(proposal.id).evenQuiet, false);
  tick('2026-12-11T09:45:00Z');
  assert.deepEqual(notices, []);
  assert.equal(app.routines.nextDue(), '2026-12-11T10:00:00.000Z');
  tick('2026-12-11T10:00:00Z');
  await until(() => notices.length === 1);
  assert.match(notices[0].body, /Lembrete atrasado/);
  assert.equal(notices[0].ignoreQuiet, undefined);
});

test('gatilhos por evento e por intervalo seguem o silêncio, e preferências antigas ficam intactas', async t => {
  const { app, chief, propose, tick } = await setup(t);
  const event = app.routines.create(chief.id, { title: 'Aviso', instructions: 'Veja a notificação.', trigger: { type: 'notification', app: 'Gmail' } });
  const interval = app.routines.create(chief.id, { title: 'Intervalo', instructions: 'Confira o estado.', trigger: { type: 'interval', everyMinutes: 15 } });
  const old = app.routines.create(chief.id, { title: 'Antiga', instructions: 'Veja o e-mail.', trigger: { type: 'daily', time: '06:30' } });
  app.db.run("UPDATE routines SET body=json_remove(body,'$.evenQuiet'),enabled=0 WHERE id=?", old.id);
  tick('2026-12-11T09:30:00Z');
  assert.equal(event.evenQuiet, false);
  assert.equal(interval.evenQuiet, false);
  assert.equal(app.routines.get(old.id).evenQuiet, undefined);
  for (const routine of [event, interval, app.routines.get(old.id)]) assert.equal(app.routines.mayNotify(routine), false);
  const requested = await propose('Todo dia às 6h30 me manda o resultado, respeite o silêncio');
  assert.equal(requested.evenQuiet, false);
  assert.doesNotMatch(requested.instructions, /silêncio/);
  for (const method of ['routine.confirm', 'routine.preferences', 'routine.runs']) assert.ok(DESKTOP_METHODS.includes(method));
});
