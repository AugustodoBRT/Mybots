import './isolate-accounts.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { cachedState, conversationCache } from '../mobile/local.js';
import { createStore, selectConversation } from '../mobile/state/store.js';
import { createSupervisor } from '../supervisor/index.mjs';

const selection = { model: 'teste', reasoningEffort: 'low' };
const codex = {
  status: async () => ({ available: true, loggedIn: true }),
  models: async () => [{ ...selection, isDefault: true, defaultEffort: 'low', efforts: ['low'] }],
};
const message = (text, role = 'assistant') => ({ id: randomUUID(), role, status: 'complete', text, createdAt: new Date().toISOString() });
async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-abertura-'));
  const app = await createSupervisor({ directory, port: null, codex, claude: null, agy: null, opencode: null,
    execute: async () => ({ ...selection, text: 'Certo.' }), notify: async () => ({ notified: true }) });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  return app;
}

test('a lateral e sua última mensagem ficam disponíveis durante a conexão e após um reset anterior', () => {
  const bots = [{ id: 'chefe', isChief: true }], room = { id: 'lateral', side: true, botIds: ['chefe'] };
  const data = { reset: '000000000001:a', bots, rooms: [room] };
  const last = message('Última mensagem');
  for (const backend of ['embedded', 'pc', undefined]) {
    const cache = conversationCache({ backend, reset: data.reset }, data, { lateral: { messages: [last] } }, { kind: 'room', id: room.id });
    const store = createStore();
    const opened = cachedState(cache, store.getSnapshot());
    assert.deepEqual(opened.route, { kind: 'room', id: room.id });
    store.hydrate(opened);
    const current = selectConversation(room.id, true);
    assert.deepEqual(current(store.getSnapshot()).room.messages, [last]);
    store.snapshot({ ...data, supervisorConnected: true });
    assert.deepEqual(current(store.getSnapshot()).room.messages, [last]);
    store.event('chat.reset', { roomId: room.id });
    assert.deepEqual(current(store.getSnapshot()).room.messages, []);
    store.page(room.id, { messages: [message('Mensagem restaurada')] });
    assert.equal(current(store.getSnapshot()).room.messages[0].text, 'Mensagem restaurada');
  }
});

test('paginar ou ver só a última resposta não apaga a marca da conversa', async t => {
  const app = await fixture(t);
  const bot = await app.rpc('bot.create', { name: 'Chefe', isChief: true, ...selection });
  const room = await app.rpc('side.create', { botId: bot.id, name: 'Estudo' });
  for (const target of [{ botId: bot.id }, { roomId: room.id }]) {
    const a = message('Primeira'), b = message('Última');
    for (const item of [a, message('Pergunta', 'user'), b]) {
      if (target.roomId) app.db.appendRoomMessage(room.id, { ...item, botId: bot.id });
      else app.db.appendMessage(bot.id, item);
    }
    await app.rpc('chat.page', target);
    const summary = () => target.roomId ? app.state(true).rooms.find(item => item.id === room.id) : app.state(true).bots[0];
    assert.equal(summary().firstUnreadId, a.id);
    assert.equal((await app.rpc('chat.read', { ...target, messageIds: [b.id] })).unread, 2);
    assert.equal((await app.rpc('chat.read', { ...target, messageIds: [a.id] })).firstUnreadId, b.id);
    assert.equal((await app.rpc('chat.read', { ...target, messageIds: [b.id] })).unread, 0);
  }
});

test('responder ao aviso usa a mensagem original da lateral e sincroniza a mesma ordem', async t => {
  const app = await fixture(t);
  const other = await fixture(t);
  const bot = await app.rpc('bot.create', { name: 'Chefe', isChief: true, ...selection });
  const room = await app.rpc('side.create', { botId: bot.id, name: 'Estudo' });
  await app.tools.notify({ title: 'Pergunta', body: 'Qual horário?' }, { botId: bot.id, roomId: room.id, ignoreQuiet: true });
  const { items: [notice] } = await app.rpc('notices.list');
  assert.equal(notice.roomId, room.id);
  assert.ok(notice.messageId);
  const requestId = randomUUID();
  await app.rpc('notices.reply', { id: notice.id, requestId, text: 'Às oito.' });
  await app.rpc('notices.reply', { id: notice.id, requestId, text: 'Às oito.' });
  const changes = app.db.changesSince(0).changes;
  await other.rpc('sync.apply', { changes, from: app.db.syncState().device });
  for (const supervisor of [app, other]) {
    const { messages } = await supervisor.rpc('chat.page', { roomId: room.id });
    assert.equal(messages[0].id, notice.messageId);
    assert.equal(messages[1].replyTo, notice.messageId);
    assert.equal(messages[1].text, 'Às oito.');
    assert.equal(messages.filter(item => item.text === 'Às oito.').length, 1);
  }
});

test('restaurar o backup invalida as páginas abertas no bot e na lateral', async t => {
  const app = await fixture(t);
  const bot = await app.rpc('bot.create', { name: 'Chefe', isChief: true, ...selection });
  const room = await app.rpc('side.create', { botId: bot.id, name: 'Estudo' });
  app.db.appendMessage(bot.id, message('Antes do backup'));
  app.db.appendRoomMessage(room.id, { ...message('Lateral no backup'), botId: bot.id });
  const saved = app.db.snapshot();
  app.db.appendMessage(bot.id, message('Depois do backup'));
  app.db.appendRoomMessage(room.id, { ...message('Lateral depois do backup'), botId: bot.id });
  const store = createStore();
  store.snapshot(app.state(true));
  for (const [id, target] of [[bot.id, { botId: bot.id }], [room.id, { roomId: room.id }]]) {
    store.page(id, await app.rpc('chat.page', target));
  }
  const events = [];
  app.link.event = (name, data) => { events.push(name); if (Number.isInteger(data.seq)) store.event(name, data); };
  await app.rpc('backup.restore', { snapshot: saved });
  assert.equal(events.filter(name => name === 'chat.reset').length, 2);
  assert.deepEqual(store.getSnapshot().chats, {});
  for (const [id, target, text] of [[bot.id, { botId: bot.id }, 'Antes do backup'], [room.id, { roomId: room.id }, 'Lateral no backup']]) {
    store.page(id, await app.rpc('chat.page', target));
    assert.deepEqual(store.getSnapshot().chats[id].messages.map(message => message.text), [text]);
  }
});
