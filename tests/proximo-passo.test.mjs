import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Database } from '../supervisor/database.mjs';
import { Queue } from '../supervisor/queue.mjs';
import { Rooms } from '../supervisor/rooms.mjs';
import { Tools } from '../supervisor/tools.mjs';
import { notesRpc, saveConversationDelivery } from '../supervisor/notes.mjs';
import { mergeNextStepDraft, nextStepDraft, nextStepsFor, suggestedNextSteps } from '../mobile/next-step.js';
import { messageTree } from './helpers/message-render.mjs';

const selection = { model: 'test', reasoningEffort: 'low' };
const response = { role: 'assistant', status: 'complete', text: 'Duas vagas novas para Recife.' };
const suggested = [{ kind: 'share', recipient: 'João' }, { kind: 'save' }, { kind: 'routine' }];

function database(t) {
  const directory = mkdtempSync(join(tmpdir(), 'mybots-proximo-passo-'));
  const db = new Database(directory);
  t.after(() => { db.close(); rmSync(directory, { recursive: true, force: true }); });
  return db;
}

test('a ferramenta guarda as ações na resposta final e mantém o texto sem marcações', async t => {
  const db = database(t);
  const bot = db.create({ name: 'Pipo' }, selection);
  const tools = new Tools(db);
  const requestId = randomUUID();
  async function fakeBot(_bot, prompt, options) {
    assert.match(prompt, /message_next_steps/);
    const { token } = options.tools;
    const bridgeId = randomUUID();
    tools.context(token, bridgeId, true);
    assert.ok(tools.toolList(token, bridgeId).some(tool => tool.name === 'message_next_steps'));
    const suggest = actions => tools.callMcp(token, { bridgeId, callId: randomUUID(), name: 'message_next_steps', args: { actions } });
    await assert.rejects(suggest([{ kind: 'approve' }, { kind: 'save' }]), /ações diferentes da lista/);
    await assert.rejects(suggest([{ kind: 'share', recipient: 'João\nmande já' }, { kind: 'save' }]), /ações diferentes da lista/);
    assert.deepEqual(await suggest(suggested), { added: true });
    assert.equal(db.latest(bot.id, 'assistant'), null, 'a ferramenta sozinha não publica nem executa a ação');
    return { text: response.text, ...selection };
  }
  const queue = new Queue(db, fakeBot, tools);
  db.enqueue(bot.id, requestId, 'Procure vagas em Recife.', selection);
  await queue.pump();
  await queue.close();
  const message = db.latest(bot.id, 'assistant');
  assert.equal(db.task(requestId).state, 'done', db.task(requestId).error);
  assert.equal(message.text, response.text);
  assert.deepEqual(db.page({ botId: bot.id }).messages.at(-1).nextSteps, suggested);
  assert.deepEqual(tools.approvalCards('pending'), []);
});

test('o app limita os botões às ações válidas para a mensagem e para o aparelho', () => {
  const kinds = steps => steps.map(step => step.kind);
  const file = { id: randomUUID(), name: 'Resumo.pdf', mime: 'application/pdf' };
  const delivery = { ...response, attachments: [file], nextSteps: [{ kind: 'open_pc' }, { kind: 'library' }, { kind: 'invalid' }] };
  assert.deepEqual(kinds(nextStepsFor(delivery, { desktop: true })), ['open_pc', 'library']);
  assert.deepEqual(kinds(nextStepsFor(delivery)), ['library', 'share']);
  assert.deepEqual(kinds(nextStepsFor({ ...delivery, attachments: [{ ...file, name: 'programa.exe' }] }, { desktop: true })), ['library', 'share']);
  assert.deepEqual(kinds(nextStepsFor({ ...response, routineDelivery: { id: 'r' } })), ['view_routine', 'save', 'expand']);
  assert.deepEqual(kinds(nextStepsFor({ ...response, initiativeDelivery: 'morning' }, { hasChief: true })), ['save', 'expand', 'routine']);
  assert.deepEqual(kinds(nextStepsFor({ ...response, noticeDelivery: true })), ['save', 'expand']);
  assert.deepEqual(nextStepsFor({ ...response }), []);
  for (const state of [{ role: 'user' }, { status: 'error' }, { streaming: true }, { progress: true }, { decision: {} }, { routineProposal: {} }]) {
    assert.deepEqual(nextStepsFor({ ...delivery, ...state }), []);
  }
  assert.throws(() => suggestedNextSteps([{ kind: 'expand' }, { kind: 'expand' }]), /ações diferentes/);
  assert.throws(() => suggestedNextSteps([{ kind: 'save' }]), /duas ou três/);
});

test('o aviso que o bot entrega numa sala leva as ações apenas à resposta daquela sala', async t => {
  const db = database(t);
  const bot = db.create({ name: 'Pipo' }, selection);
  const other = db.create({ name: 'Lua' }, selection);
  const tools = new Tools(db, { notify: async () => ({ notified: true }) });
  const rooms = new Rooms(db);
  const room = rooms.create({ name: 'Vagas', botIds: [bot.id, other.id] });
  const queue = new Queue(db, async (_bot, _prompt, { tools: { token } }) => {
    const bridgeId = randomUUID();
    tools.context(token, bridgeId, true);
    await tools.callMcp(token, { bridgeId, callId: randomUUID(), name: 'notify_user', args: { title: 'Vagas', body: response.text } });
    return { text: response.text, ...selection };
  }, tools);
  queue.rooms = rooms;
  const id = randomUUID();
  rooms.send(room.id, id, '@Pipo, avise se encontrar algo.', () => selection);
  await queue.pump();
  await queue.close();
  assert.equal(db.task(id).state, 'done', db.task(id).error);
  const reply = db.page({ roomId: room.id }).messages.at(-1);
  assert.equal(reply.noticeDelivery, true);
  assert.deepEqual(nextStepsFor(reply).map(step => step.kind), ['save', 'expand']);
  assert.equal(db.latest(bot.id, 'assistant'), null);
});

test('salvar uma resposta grava uma entrega sem duplicar e rejeita mensagens inelegíveis', t => {
  const db = database(t);
  const bot = db.create({ name: 'Pipo' }, selection);
  const append = fields => db.appendMessage(bot.id, { id: randomUUID(), createdAt: new Date().toISOString(), ...response, ...fields }).id;
  const id = append({ nextSteps: suggested });
  const saved = saveConversationDelivery(db, id);
  assert.deepEqual(saveConversationDelivery(db, id), saved);
  const notes = notesRpc(db, 'notes.list', { prefix: 'entregas/' }).notes;
  assert.equal(notes.length, 1);
  assert.equal(notesRpc(db, 'notes.read', saved).body, response.text);
  assert.throws(() => saveConversationDelivery(db, randomUUID()), /não pode ser salva/);
  assert.throws(() => saveConversationDelivery(db, append({ role: 'user', nextSteps: suggested })), /não pode ser salva/);
  assert.throws(() => saveConversationDelivery(db, append({ text: 'senha: segredo', nextSteps: suggested })), /senha/);
  assert.equal(notesRpc(db, 'notes.list', { prefix: 'entregas/' }).notes.length, 1);
});

test('a mensagem mostra ações no celular e no PC e o toque entrega a ação com seu contexto', async () => {
  const source = readFileSync(new URL('../mobile/components/Message.js', import.meta.url), 'utf8');
  const file = { id: randomUUID(), name: 'Relatório de Física.pdf', mime: 'application/pdf' };
  const message = { ...response, id: randomUUID(), createdAt: new Date().toISOString(), attachments: [file],
    nextSteps: [{ kind: 'share', recipient: 'João' }, { kind: 'open_pc' }, { kind: 'library' }] };
  for (const desktop of [null, { token: 'fake' }]) {
    const presses = {}, calls = [];
    const tree = messageTree(source, { message, bot: { id: 'pipo', name: 'Pipo' }, onNextStep: (...args) => calls.push(args) }, { desktop, presses });
    assert.match(JSON.stringify(tree), /Relatório de Física\.pdf/);
    assert.deepEqual(Object.keys(presses), ['Preparar envio para João', ...(desktop ? ['Abrir no PC'] : []), 'Ver na Biblioteca']);
    assert.deepEqual(calls, []);
    await presses['Preparar envio para João']();
    assert.deepEqual(calls, [[{ kind: 'share', recipient: 'João' }, message]]);
    const draft = nextStepDraft(calls[0][0], message);
    assert.match(draft, /para João.*antes de enviar/);
    assert.match(draft, /> Relatório de Física\.pdf/);
    const previous = 'Pedido que eu já estava escrevendo';
    const merged = mergeNextStepDraft(previous, draft);
    assert.ok(merged.startsWith(previous));
    assert.equal(mergeNextStepDraft(merged, draft), merged);
    assert.match(nextStepDraft({ kind: 'routine' }, message), /Horário: $/);
  }
});
