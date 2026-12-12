import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createSupervisor } from '../supervisor/index.mjs';
import { DESKTOP_METHODS } from '../supervisor/link.mjs';
import { createSync } from '../pc/sync.mjs';
import { createStore } from '../mobile/state/store.js';

const selection = { model: 'teste', reasoningEffort: 'low' };
const codex = { status: async () => ({ available: true, loggedIn: true }), models: async () => [
  { ...selection, displayName: 'Modelo de teste', isDefault: true, efforts: ['low'], defaultEffort: 'low' },
] };
const repository = fileURLToPath(new URL('../', import.meta.url));
const run = promisify(execFile);
const release09450 = '1c6182720b2362be047b52a89c6d6b61f9de36dc';
const payload = text => ({ requestId: randomUUID(), text });
const sideSend = (app, roomId, text, attachments) => app.rpc('room.send', { roomId, ...payload(text), attachments });
const page = async (app, roomId) => (await app.rpc('chat.page', { roomId })).messages;
const config = { morningOn: false, roundsOn: false, diaryOn: false, quietOn: false };

async function until(read) {
  for (let i = 0; i < 250; i++) { const value = await read(); if (value) return value; await delay(10); }
  assert.fail('O estado esperado não chegou.');
}

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-laterais-'));
  const close = [];
  t.after(async () => {
    for (const stop of close.reverse()) await stop();
    await rm(directory, { recursive: true, force: true });
  });
  const start = async (name, options = {}, supervisor = createSupervisor) => {
    const app = await supervisor({ directory: join(directory, name), port: null, codex, aiUpdateMs: 0,
      claude: null, agy: null, opencode: null, notify: async () => ({ notified: true }),
      execute: async bot => ({ ...selection, text: 'Resposta simulada.', codexSessionId: bot.codexSessionId || randomUUID() }),
      ...options });
    close.push(() => app.close());
    await app.rpc('initiative.set', config);
    return app;
  };
  return { directory, close, start };
}

const idle = app => until(() => !app.db.activeTasks().length && !app.queue.running.size);
async function createChief(app) {
  const bot = await app.rpc('bot.create', { ...selection, name: 'Lua', isChief: true, instructions: 'Escreva com calma.' });
  return app.rpc('bot.update', { botId: bot.id, soul: 'Use frases curtas.' });
}

test('a lateral usa a personalidade e a memória da pessoa, com histórico e sessão próprios', async t => {
  const f = await fixture(t);
  const calls = [];
  const app = await f.start('celular', { execute: async (bot, prompt) => {
    const id = bot.codexSessionId || randomUUID();
    calls.push({ prompt, previous: bot.codexSessionId, id });
    return { ...selection, text: 'Resposta simulada @Lua.', codexSessionId: id };
  } });
  const chief = await createChief(app);
  await app.rpc('memory.save', { topic: 'preferences', text: 'Prefiro horários por escrito.' });
  await app.rpc('chat.send', { botId: chief.id, ...payload('MarcadorPrincipal') });
  await idle(app);
  const mainSession = app.db.bot(chief.id).codexSessionId;

  assert.ok(['side.create', 'side.rename', 'side.delete'].every(method => DESKTOP_METHODS.includes(method)));
  await assert.rejects(app.rpc('side.create', { botId: randomUUID() }), /Bot não encontrado/);
  await assert.rejects(app.rpc('side.create', { botId: chief.id, title: ' ' }), /até 40/);
  await assert.rejects(app.rpc('side.create', { botId: chief.id, text: 1 }), /8.000/);
  assert.deepEqual((await app.rpc('state.get')).rooms, []);

  const study = await app.rpc('side.create', { botId: chief.id, text: 'Planejar o    estudo de física na semana de provas' });
  assert.deepEqual(study.botIds, [chief.id]);
  assert.equal(study.name, 'Planejar o estudo de física na');
  assert.equal(study.side, true);
  await idle(app);
  const first = calls.at(-1);
  assert.match(first.prompt, /Escreva com calma/);
  assert.match(first.prompt, /Use frases curtas/);
  assert.match(first.prompt, /Prefiro horários por escrito/);
  assert.doesNotMatch(first.prompt, /MarcadorPrincipal|@Nome|Agora é a sua vez/);
  assert.equal(first.previous, undefined);
  assert.equal(app.db.roomSession(study.id, chief.id), first.id);
  assert.notEqual(first.id, mainSession);

  const other = await app.rpc('side.create', { botId: chief.id, title: 'Viagem', text: 'MarcadorViagem' });
  await idle(app);
  assert.doesNotMatch(calls.at(-1).prompt, /estudo de física|MarcadorPrincipal/);
  assert.notEqual(app.db.roomSession(other.id, chief.id), first.id);
  assert.equal((await sideSend(app, study.id, '@Viagem, continuar física')).targets[0], chief.id);
  await idle(app);
  assert.equal(calls.at(-1).previous, first.id);
  assert.doesNotMatch(calls.at(-1).prompt, /MarcadorViagem|MarcadorPrincipal/);

  await app.rpc('room.newSession', { roomId: study.id });
  await sideSend(app, study.id, 'Revisar o plano');
  await idle(app);
  assert.equal(calls.at(-1).previous, undefined);
  assert.match(calls.at(-1).prompt, /estudo de física/);
  assert.doesNotMatch(calls.at(-1).prompt, /MarcadorViagem|MarcadorPrincipal/);
  assert.equal(app.db.bot(chief.id).codexSessionId, mainSession);
  assert.equal((await page(app, study.id)).filter(message => message.role === 'assistant').length, 3);

  const empty = await app.rpc('side.create', { botId: chief.id });
  assert.equal(empty.name, 'Nova conversa');
  await app.rpc('side.rename', { id: empty.id, title: 'Pesquisa de campo' });
  const state = await app.rpc('state.get', { view: 'startup' });
  assert.equal(state.rooms.find(room => room.id === empty.id).name, 'Pesquisa de campo');
  assert.ok(state.rooms.every(room => room.side && !room.messages));
  await app.rpc('bot.newSession', { botId: chief.id, reason: 'manual' });
  const before = (await app.rpc('state.get')).rooms.map(room => room.id).sort();
  await app.rpc('chat.send', { botId: chief.id, ...payload('/') });
  await idle(app);
  assert.deepEqual((await app.rpc('state.get')).rooms.map(room => room.id).sort(), before);
});

test('anexos, aprovação, fixação, reação e próximos passos ficam na lateral', async t => {
  const f = await fixture(t);
  const sent = [];
  let app;
  app = await f.start('celular', { device: { smsSend: async args => { sent.push(args); return { sent: true }; } },
    execute: async (_bot, prompt, { tools: { token } }) => {
      const bridgeId = randomUUID();
      app.tools.context(token, bridgeId, true);
      const call = (name, args) => app.tools.callMcp(token, { bridgeId, callId: randomUUID(), name, args });
      const fileId = /dossiê\.txt \([^)]*?id ([0-9a-f-]+)\)/.exec(prompt)?.[1];
      assert.ok(fileId, prompt);
      assert.match(JSON.stringify(await call('attachment_read', { id: fileId })), /Pauta da reunião/);
      await assert.rejects(call('notify_user', { title: 'Reunião', body: 'Pauta revisada' }), /conversa principal/);
      await call('sms_send', { number: '+5531999990000', text: 'A reunião será às 14h.' });
      await call('file_create', { name: 'Resumo.txt', content: 'Horário confirmado.', format: 'txt' });
      await call('message_next_steps', { actions: [{ kind: 'share', recipient: 'João' }] });
      return { ...selection, text: 'A reunião foi confirmada para as 14h. '.repeat(7) };
    },
  });
  const chief = await createChief(app);
  const room = await app.rpc('side.create', { botId: chief.id, title: 'Reunião' });
  await sideSend(app, room.id, 'Confirme o horário da reunião', [
    { name: 'dossiê.txt', mime: 'text/plain', data: Buffer.from('Pauta da reunião').toString('base64') },
  ]);
  const card = await until(async () => {
    const task = app.db.tasks()[0];
    assert.notEqual(task?.state, 'failed', task?.error);
    return (await app.rpc('state.get')).approvals[0];
  });
  assert.equal(card.roomId, room.id);
  assert.deepEqual(sent, []);
  await app.rpc('approval.respond', { approvalId: card.id, actionHash: card.actionHash, approved: true });
  await idle(app);
  const messages = await page(app, room.id);
  const answer = messages.at(-1);
  assert.equal(sent.length, 1);
  assert.equal(answer.status, 'complete', answer.error);
  assert.deepEqual(answer.nextSteps, [{ kind: 'share', recipient: 'João' }]);
  assert.equal(answer.attachments[0].name, 'Resumo.txt');
  await app.rpc('message.pin', { messageId: answer.id });
  await app.rpc('message.react', { messageId: answer.id, emoji: '👍' });
  const pinned = await app.rpc('chat.search', { roomId: room.id, pinned: true });
  assert.equal(pinned.results[0].message.id, answer.id);
  assert.equal((await page(app, room.id)).at(-1).reaction, '👍');
  assert.deepEqual(app.db.messages(chief.id), []);
});

test('a confirmação informa o que será apagado e a exclusão espera parar o turno e a fila', async t => {
  const f = await fixture(t);
  let started = false;
  let stopping = false;
  let release;
  const unwind = new Promise(resolve => { release = resolve; });
  const app = await f.start('celular', { execute: async (_bot, _prompt, { signal }) => {
    started = true;
    return new Promise(resolve => signal.addEventListener('abort', async () => {
      stopping = true;
      await unwind;
      resolve({ text: 'Resposta que chegou tarde', codexSessionId: randomUUID() });
    }, { once: true }));
  } });
  t.after(release);
  const chief = await createChief(app);
  const room = await app.rpc('side.create', { botId: chief.id, title: 'Planejamento' });
  await sideSend(app, room.id, 'Trabalho demorado');
  await until(() => started);
  await sideSend(app, room.id, 'Segundo pedido');
  const preview = await app.rpc('side.delete', { id: room.id });
  assert.equal(preview.confirmationRequired, true);
  assert.equal(preview.title, room.name);
  assert.equal(preview.messageCount, 2);
  assert.equal(preview.activeTasks, 2);
  assert.match(preview.summary, /sessão da IA.*tarefas.*paradas/);
  assert.equal(stopping, false);
  await assert.rejects(app.rpc('room.delete', { roomId: room.id }), /Confirme/);
  const deleting = app.rpc('side.delete', { id: room.id, confirmation: true });
  try {
    await until(() => stopping);
    assert.equal(app.db.room(room.id).deletedAt, undefined);
    await assert.rejects(sideSend(app, room.id, 'Enquanto apaga'), /sendo apagada/);
  } finally { release(); }
  assert.deepEqual(await deleting, { deleted: true });
  assert.ok(app.db.room(room.id).deletedAt);
  assert.equal(app.db.roomSession(room.id, chief.id), undefined);
  assert.deepEqual(app.db.roomMessages(room.id), []);
  assert.deepEqual(app.db.tasks().map(task => task.state), ['cancelled', 'cancelled']);
  assert.deepEqual(await app.rpc('side.delete', { id: room.id, confirmation: true }), { deleted: true });
});

test('busca, exportação, backup e reset incluem conversas laterais', async t => {
  const f = await fixture(t);
  const app = await f.start('celular');
  const chief = await createChief(app);
  const room = await app.rpc('side.create', { botId: chief.id });
  await sideSend(app, room.id, 'Calibração do microscópio');
  await idle(app);
  const state = await app.rpc('state.get');
  assert.equal(state.rooms[0].name, 'Calibração do microscópio');
  const matches = (await app.rpc('search.all', { query: 'microscopio' })).chats;
  assert.equal(matches[0].ownerId, room.id);
  assert.equal(matches[0].ownerName, 'Calibração do microscópio');

  const exported = await app.rpc('backup.export');
  const saved = await app.rpc('backup.create');
  const fromDisk = await app.rpc('backup.read', { name: saved.name || saved.path.split('/').at(-1) });
  assert.deepEqual(fromDisk.roomsState, exported.roomsState);
  assert.equal(exported.roomsState.rooms[0].side, true);
  assert.deepEqual(exported.roomsState.rooms[0].messages, await page(app, room.id));

  const other = await f.start('restauração');
  await other.rpc('backup.restore', { snapshot: fromDisk });
  assert.equal((await other.rpc('state.get')).rooms[0].side, true);
  assert.deepEqual(await page(other, room.id), await page(app, room.id));
  await other.rpc('app.reset', { confirmation: 'RESETAR' });
  assert.deepEqual((await other.rpc('state.get')).rooms, []);
  assert.equal(other.db.room(room.id), null);
  assert.equal(other.db.roomSession(room.id, chief.id), undefined);
  assert.deepEqual((await other.rpc('search.all', { query: 'microscópio' })).chats, []);
});

test('a iniciativa e a rotina entregam na principal, mesmo que a lateral tenha sido usada por último', async t => {
  const f = await fixture(t);
  let time = Date.parse('2026-12-12T07:59:00Z');
  const app = await f.start('celular', { clock: () => time, execute: async (_bot, prompt) => ({
    ...selection, text: prompt.includes('Resumo da manhã') ? 'O laboratório abre às nove.' : 'O material chegou.',
  }) });
  const chief = await createChief(app);
  await app.rpc('device.timezone', { timeZone: 'UTC' });
  const room = await app.rpc('side.create', { botId: chief.id, text: 'Organize meu caderno.' });
  await idle(app);
  const messages = await page(app, room.id);
  await assert.rejects(async () => app.routines.create(chief.id, {
    title: 'Check-in', instructions: 'Confira o material', trigger: { type: 'daily', time: '09:00' }, room: room.id,
  }), /sala/i);
  const routine = app.routines.create(chief.id, {
    title: 'Check-in', instructions: 'Confira o material', trigger: { type: 'daily', time: '09:00' },
  });
  await app.rpc('routine.run', { id: routine.id });
  await idle(app);
  assert.ok(app.db.messages(chief.id).some(message => message.routineDelivery?.id === routine.id));
  await app.rpc('initiative.set', { morningOn: true, morning: '08:00' });
  await app.rpc('state.get');
  time += 120000;
  app.routines.tick();
  await idle(app);
  assert.ok(app.db.messages(chief.id).some(message => message.initiativeDelivery === 'morning'));
  assert.deepEqual(await page(app, room.id), messages);
});

async function oldSupervisor(directory) {
  const source = join(directory, '0.94.50');
  await mkdir(source);
  const archive = join(directory, '0.94.50.tar');
  await run('git', ['archive', '-o', archive, release09450, 'supervisor', 'mobile', 'lib', 'pc'], { cwd: repository });
  await run('tar', ['-xf', archive, '-C', source]);
  for (const folder of ['supervisor', 'mobile', 'pc']) {
    await symlink(join(repository, folder, 'node_modules'), join(source, folder, 'node_modules'), 'dir');
  }
  return (await import(pathToFileURL(join(source, 'supervisor/index.mjs')))).createSupervisor;
}

test('dois aparelhos com a 0.94.50 recebem e apagam a lateral, mesmo com gravações offline mais novas', async t => {
  const f = await fixture(t);
  const phone = await f.start('celular');
  const pc = await f.start('computador', { kind: 'computer' }, await oldSupervisor(f.directory));
  const chief = await createChief(phone);
  const room = await phone.rpc('side.create', { botId: chief.id, title: 'Projeto temporário', text: 'Revisar o orçamento' });
  await idle(phone);

  let online = true;
  const sync = createSync({ directory: join(f.directory, 'sincronização'), pageSize: 1, intervalMs: 3600000, minGapMs: 0,
    phone: { online: () => online, call: phone.rpc }, local: { online: () => true, call: pc.rpc } });
  f.close.push(() => sync.close());
  assert.equal((await sync.now()).state, 'idle');
  const legacy = (await pc.rpc('state.get')).rooms.find(item => item.id === room.id);
  assert.equal(legacy.name, room.name);
  assert.deepEqual(legacy.botIds, [chief.id]);
  assert.deepEqual(await page(pc, room.id), await page(phone, room.id));
  const first = (await page(pc, room.id))[0];

  online = false;
  assert.equal((await sync.now()).state, 'waiting');
  await phone.rpc('side.delete', { id: room.id, confirmation: true });
  const lateId = randomUUID(), lateAt = '2036-12-12T12:00:00.000Z';
  await pc.rpc('message.pin', { messageId: first.id });
  // The legacy UI can edit existing messages. This also simulates a queued write
  // from that side and a clock ahead of the device that deleted the conversation.
  pc.db.appendRoomMessage(room.id, { id: lateId, role: 'user', text: 'MarcadorOffline', status: 'complete', createdAt: lateAt });
  pc.db.run("UPDATE changes SET at=? WHERE (tbl='rooms' AND key=?) OR (tbl='room_messages' AND key IN (?,?))", lateAt, room.id, first.id, lateId);
  assert.equal((await page(pc, room.id)).at(-1).id, lateId);

  online = true;
  for (let i = 0; i < 3; i++) assert.equal((await sync.now()).state, 'idle');
  for (const app of [phone, pc]) {
    await assert.rejects(page(app, room.id), /Sala não encontrada/);
    assert.ok(app.db.room(room.id).deletedAt);
    assert.deepEqual(app.db.roomMessages(room.id), []);
    assert.equal(app.db.roomSession(room.id, chief.id), undefined);
    assert.deepEqual((await app.rpc('search.all', { query: 'MarcadorOffline' })).chats, []);
  }
  assert.equal((await phone.rpc('backup.export')).roomsState.rooms.length, 0);
});

test('o store remove o histórico e ignora páginas e rascunhos atrasados de uma lateral apagada', () => {
  const store = createStore();
  const room = { id: 'lateral', side: true, botIds: ['lua'] };
  const message = { id: 'm', botId: 'lua', role: 'assistant', status: 'complete', text: 'Texto @Lua' };
  const data = { supervisorConnected: true, rooms: [room], bots: [{ id: 'lua', isChief: true }] };
  store.snapshot({ ...data, seq: 1 });
  store.event('message.added', { seq: 2, roomId: room.id, message }, room.id);
  store.page(room.id, { messages: [message] });
  store.draft({ roomId: room.id, botId: 'lua', text: 'Em andamento' });
  assert.deepEqual(store.getSnapshot().roomEvents, []);
  store.event('room.deleted', { seq: 3, roomId: room.id });
  store.page(room.id, { messages: [message] });
  store.draft({ roomId: room.id, botId: 'lua', text: 'Rascunho atrasado' });
  assert.equal(store.snapshot({ ...data, seq: 2 }), false);
  assert.deepEqual(store.getSnapshot().chats, {});
  assert.deepEqual(store.getSnapshot().drafts, {});
  assert.deepEqual(store.getSnapshot().data.rooms, []);
});

test('o aparelho atualizado também espera parar o turno antes de aplicar a exclusão recebida', async t => {
  const f = await fixture(t);
  const phone = await f.start('celular');
  let started = false, stopping = false;
  let release;
  const unwind = new Promise(resolve => { release = resolve; });
  const pc = await f.start('computador', { kind: 'computer', execute: async (_bot, _prompt, { signal }) => {
    started = true;
    return new Promise(resolve => signal.addEventListener('abort', async () => {
      stopping = true;
      await unwind;
      resolve({ text: 'Resposta após o cancelamento' });
    }, { once: true }));
  } });
  const chief = await createChief(phone);
  const room = await phone.rpc('side.create', { botId: chief.id, title: 'Projeto em curso' });
  const copy = async after => {
    const { changes, next, device } = await phone.rpc('sync.changes', { after });
    await pc.rpc('sync.apply', { changes, from: device });
    return next;
  };
  const cursor = await copy(0);
  const { messageId } = await sideSend(pc, room.id, 'Rodar a preparação');
  await until(() => started);
  pc.db.setRoomSession(room.id, chief.id, randomUUID());
  await phone.rpc('side.delete', { id: room.id, confirmation: true });
  const syncing = copy(cursor);
  try {
    await until(() => stopping);
    assert.equal(pc.db.room(room.id).deletedAt, undefined);
    assert.ok(pc.db.roomSession(room.id, chief.id));
    assert.equal(pc.db.message(messageId)?.text, 'Rodar a preparação');
  } finally { release(); }
  await syncing;
  assert.equal(pc.db.tasks()[0].state, 'cancelled');
  assert.equal(pc.db.roomSession(room.id, chief.id), undefined);
  assert.deepEqual(pc.db.roomMessages(room.id), []);
});
