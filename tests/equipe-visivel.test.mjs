import './isolate-accounts.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createdByLine, directDelegations, finishedTeam } from '../mobile/state/chief-home.js';
import { createStore, selectConversation } from '../mobile/state/store.js';
import { createSupervisor } from '../supervisor/index.mjs';

test('um turno reúne os auxiliares em um cartão e mostra só o estado do auxiliar', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-equipe-'));
  const selection = { model: 'teste', reasoningEffort: 'low' };
  const codex = { status: async () => ({ available: true, loggedIn: true }),
    models: async () => [{ ...selection, isDefault: true, defaultEffort: 'low', efforts: ['low'] }] };
  const app = await createSupervisor({ directory, port: null, codex, claude: null, agy: null, opencode: null });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  const chief = await app.rpc('bot.create', { name: 'Lia', isChief: true, ...selection });
  const clara = await app.rpc('bot.create', { name: 'Clara', ...selection });
  const beto = await app.rpc('bot.create', { name: 'Beto', ...selection });
  app.queue.stopped = true;
  const send = async text => app.rpc('chat.send', { botId: chief.id, requestId: randomUUID(), text });
  const origin = await send('Confira o material.');
  const { taskId: a } = app.tools.team.ask({ taskId: origin.taskId }, { bot: clara.id, text: 'Confira o PDF.' }, chief);
  const { taskId: b } = app.tools.team.ask({ taskId: origin.taskId }, { bot: beto.id, text: 'Confira a planilha.' }, chief);
  const store = createStore();
  const snapshot = () => store.snapshot(app.state(true));
  const cards = () => directDelegations(store.getSnapshot());
  snapshot();
  assert.equal(cards().length, 1);
  assert.deepEqual(cards()[0].tasks.map(item => item.status), ['Na fila', 'Na fila']);
  app.db.start(a);
  app.queue.steps.set(a, 'Conferindo o PDF');
  app.db.finish(origin.taskId, 'done', { ...selection, text: 'Pedi ajuda à equipe.' });
  snapshot();
  assert.equal(cards()[0].tasks.find(item => item.id === a).status, 'Conferindo o PDF');
  assert.deepEqual(selectConversation(chief.id)(store.getSnapshot()).data.active, []);
  assert.ok((await send('Enquanto isso, outra pergunta.')).messageId);
  app.db.finish(a, 'done', { ...selection, text: 'PDF conferido.' });
  app.db.finish(b, 'failed', null, 'Arquivo ausente.');
  snapshot();
  assert.equal(cards()[0].finished, true);
  assert.equal(finishedTeam(store.getSnapshot())[0].createdAt, app.db.task(b).updated_at, 'a linha fica na hora em que o último terminou');
  assert.equal(cards()[0].tasks.find(item => item.id === b).status, 'Não conseguiu');
  assert.match(cards()[0].summary, /terminaram com pendências/);
  assert.equal(createdByLine({ createdBy: chief.id }, [chief]), 'criado por Lia');
});

test('o disparo interno fica no contexto da IA e a resposta aparece normalmente na conversa', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-retorno-'));
  const app = await createSupervisor({ directory, port: null, codex: { status: async () => ({ available: false, loggedIn: false }) }, claude: null, agy: null, opencode: null });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  const chief = await app.rpc('bot.create', { isChief: true, name: 'Lia' });
  app.queue.stopped = true;
  const hidden = app.db.enqueue(chief.id, randomUUID(), '[Retorno automático da equipe] Instrução privada para Lia.', {}, { origin: 'team' });
  assert.match(app.db.message(hidden.message_id).text, /Instrução privada/);
  assert.equal(app.state(true).bots[0].lastMessage, null);
  assert.equal((await app.rpc('chat.search', { query: 'instrução privada' })).results.length, 0);
  app.db.finish(hidden.id, 'done', { text: 'Clara conferiu o PDF.' });
  assert.deepEqual((await app.rpc('chat.page', { botId: chief.id })).messages.map(item => item.text), ['Clara conferiu o PDF.']);
});

test('a mensagem enviada aparece antes da confirmação e mantém uma linha só quando a confirmação chega', () => {
  const store = createStore();
  store.snapshot({ seq: 1, bots: [{ id: 'chefe' }], rooms: [], tasks: [] });
  const conversation = selectConversation('chefe');
  store.showOutgoing('chefe', 'envio', 'Olá');
  assert.equal(conversation(store.getSnapshot()).bot.messages[0].text, 'Olá');
  assert.deepEqual(store.getSnapshot().chats, {}, 'o balão ainda não deve ser salvo no cache');
  store.event('message.added', { seq: 2, botId: 'chefe',
    message: { id: 'mensagem', requestId: 'envio', role: 'user', text: 'Olá' } });
  const { bot: { messages } } = conversation(store.getSnapshot());
  assert.deepEqual(messages.map(message => [message.id, message.renderKey]), [['mensagem', 'envio']]);
  assert.equal(store.awaiting('chefe', 'envio'), undefined);
  store.showOutgoing('chefe', 'recusado', 'Outro pedido');
  store.clearOutgoing('chefe', 'recusado');
  assert.equal(conversation(store.getSnapshot()).bot.messages.length, 1);

  for (const [seq, state] of [[3, 'queued'], [4, 'running']]) {
    store.event('task.progress', { seq, task: { id: 'envio', bot_id: 'chefe', state } });
    assert.equal(conversation(store.getSnapshot()).data.tasks[0].state, state);
    assert.deepEqual(conversation(store.getSnapshot()).data.active, ['chefe']);
  }
  store.event('task.settled', { seq: 5, taskId: 'envio', botId: 'chefe', state: 'failed' });
  assert.deepEqual(conversation(store.getSnapshot()).data.active, []);
});

test('novos trechos da resposta preservam a seleção da lista com 300 mensagens', async () => {
  const { share } = await import('../mobile/state/store.js');
  for (const [key, room] of [['chefe', false], ['lateral', true]]) {
    const store = createStore();
    const messages = Array.from({ length: 300 }, (_, i) => ({ id: String(i), text: 'Mensagem ' + i }));
    store.snapshot({ bots: [{ id: 'chefe' }], rooms: [{ id: 'lateral', botIds: ['chefe'] }] });
    store.page(key, { messages });
    const selector = selectConversation(key, room);
    const target = { botId: 'chefe', ...(room ? { roomId: key } : {}) };
    store.draft({ ...target, text: 'Primeiro' });
    const started = selector(store.getSnapshot());
    store.draft({ ...target, text: 'Primeiro trecho, agora maior' });
    const next = share(started, selector(store.getSnapshot()));
    assert.equal(next, started);
    assert.equal(next[room ? 'room' : 'bot'].messages.length, 300);
    assert.equal(store.getSnapshot().drafts[room ? key + ':chefe' : key], 'Primeiro trecho, agora maior');
  }
});
