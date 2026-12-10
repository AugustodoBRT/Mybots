import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { Database, SCHEMA } from '../supervisor/database.mjs';
import { Attachments } from '../supervisor/attachments.mjs';
import { Tools } from '../supervisor/tools.mjs';
import { Queue } from '../supervisor/queue.mjs';
import { DESKTOP_METHODS } from '../supervisor/link.mjs';
import { Initiative } from '../supervisor/initiative.mjs';
import { notesRpc } from '../supervisor/notes.mjs';
import { finishMemoryReview, memoryReview, memoryRpc, migrateMemory, saveMemory } from '../supervisor/person-memory.mjs';

const selection = { model: 'teste', reasoningEffort: 'low' };
const day = 86400000;
const stamp = '2026-12-10T14:00:00.000Z';
const now = Date.parse(stamp);
const rows = db => memoryRpc(db, 'memory.get', {}, now).topics.flatMap(topic => topic.lines);
const document = (db, path, text) => notesRpc(db, 'notes.write', { path, text, create: true });

async function database(t, prefix = 'mybots-memoria-') {
  const directory = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

function open(t, directory) {
  const db = new Database(directory);
  t.after(() => db.close());
  return db;
}

function setup(t, db, execute) {
  const attachments = new Attachments(db);
  const tools = new Tools(db);
  tools.attachments = attachments;
  const bot = db.create({ name: 'Lua', isChief: true, access: 'basic' }, selection);
  const queue = new Queue(db, execute, tools);
  const invoke = async (taskId, name, args) => {
    const [token, capability] = [...tools.runs].find(([, run]) => run.taskId === taskId);
    const bridgeId = capability.bridgeId || randomUUID();
    if (!capability.bridgeId) tools.context(token, bridgeId, true);
    return tools.callMcp(token, { bridgeId, callId: randomUUID(), name, args });
  };
  const send = async (text, origin) => {
    const task = db.enqueue(bot.id, randomUUID(), text, selection, origin);
    await queue.pump();
    await queue.running.get(task.id)?.done;
    assert.equal(db.task(task.id).state, 'done');
    return task;
  };
  return { bot, queue, tools, attachments, invoke, send };
}

test('a ferramenta guarda e corrige durante a conversa e o próximo turno recebe os tópicos', async t => {
  const db = open(t, await database(t));
  assert.ok(DESKTOP_METHODS.includes('chat.memory'));
  assert.ok(DESKTOP_METHODS.includes('memory.get'));
  const prompts = [];
  let id;
  const f = setup(t, db, async (bot, prompt, { tools }) => {
    prompts.push(prompt);
    if (/Guarde que|Corrija para/.test(db.message(db.task(tools.taskId).message_id).text)) {
      const result = await f.invoke(tools.taskId, 'person_memory_save', { topic: 'preferences', text: id ? 'Prefiro respostas em tópicos.' : 'Prefiro respostas curtas.', ...(id ? { id } : {}) });
      id = result.id;
      assert.equal(rows(db)[0].id, id, 'visível antes de o bot terminar de responder');
    } else assert.equal((await f.invoke(tools.taskId, 'person_memory_read', {})).topics.length, 6);
    return { text: 'Certo.', ...selection };
  });
  const first = await f.send('Guarde que prefiro respostas curtas.');
  assert.equal(rows(db)[0].source.messageId, first.message_id);
  assert.equal(rows(db)[0].source.botId, f.bot.id);
  await f.send('Corrija para respostas em tópicos.');
  assert.equal(rows(db).length, 1);
  await f.send('O que você sabe de mim?');
  assert.match(prompts.at(-1), /Memória da pessoa[\s\S]+Prefiro respostas em tópicos/);
});

test('esquecer exige pedido da pessoa e procura nos tópicos, documentos e lembranças privadas', async t => {
  const db = open(t, await database(t));
  let result;
  const f = setup(t, db, async (bot, prompt, { tools }) => {
    const call = () => f.invoke(tools.taskId, 'person_memory_forget', { subject: 'Jardim Tropical' });
    if (db.message(db.task(tools.taskId).message_id).text.startsWith('Esqueça')) result = await call();
    else await assert.rejects(call(), /precisa pedir/);
    return { text: 'Certo.', ...selection };
  });
  saveMemory(db, { topic: 'projects', text: 'Cultivo o Jardim Tropical.' });
  saveMemory(db, { topic: 'projects', text: 'Cultivo um pomar.' });
  document(db, 'chefe/projeto.md', 'Projeto Jardim Tropical.');
  document(db, 'chefe/outro.md', 'Projeto pomar.');
  db.run('INSERT INTO memory VALUES(?,?,?,?)', f.bot.id + ':jardim', f.bot.id, '{"key":"Jardim Tropical","text":"Detalhes"}', stamp);
  const file = f.attachments.store(f.bot.id, { name: 'registro.txt', mime: 'text/plain', bytes: Buffer.from('Jardim Tropical') });
  await f.send('Não esqueça Jardim Tropical.');
  assert.equal(rows(db).length, 2);
  await f.send('Esqueça o Jardim Tropical.');
  assert.deepEqual(result, { memories: 1, documents: ['projeto'], botMemories: 1, botProfiles: [], files: ['registro.txt'] });
  assert.deepEqual(rows(db).map(row => row.text), ['Cultivo um pomar.']);
  assert.equal(f.attachments.has(file.id), false);
  assert.equal(notesRpc(db, 'notes.read', { path: 'chefe/outro.md' }).body, 'Projeto pomar.');
  assert.equal(db.messages(f.bot.id).filter(row => row.role === 'user').length, 2);
});

test('o supervisor recusa sensíveis por padrão, avisa se autorizado e recusa identificadores mesmo com opção ligada', async t => {
  const db = open(t, await database(t));
  const f = setup(t, db, async (bot, prompt, { tools }) => {
    const text = db.message(db.task(tools.taskId).message_id).text;
    const call = (value = text) => f.invoke(tools.taskId, 'person_memory_save', { topic: 'about', text: value, sensitive: false });
    if (/CPF|cartão|conta|\d/.test(text)) await assert.rejects(call('Prefiro horários cedo.'), /cofre ou na Carteira/);
    else if (text.includes('antecedentes')) await assert.rejects(call(), /Histórico criminal/);
    else if (memoryRpc(db, 'memory.get').sensitive) assert.match((await call()).warning, /sensível/);
    else await assert.rejects(call('Prefiro horários cedo.'), /sensíveis estão desligados/);
    return { text: 'Certo.', ...selection };
  });
  await f.send('Tenho diabetes.');
  assert.equal(rows(db).length, 0);
  memoryRpc(db, 'memory.settings', { sensitive: true });
  await f.send('Tenho diabetes.');
  for (const value of ['Meu CPF é 111.222.333-44.', 'Meu cartão é 4111 1111 1111 1111.', 'Conta 01234-5.', '111\u200b22233344', 'Tenho antecedentes criminais.']) await f.send(value);
  assert.equal(rows(db).length, 1);
  assert.equal(rows(db)[0].sensitive, true);
  assert.equal(db.messages(f.bot.id).filter(row => row.progress && row.text.includes('informação sensível')).length, 1);
  memoryRpc(db, 'memory.settings', { sensitive: false });
  assert.equal(rows(db).length, 1, 'a escolha só afeta novas gravações');
});

test('pausa e conversa privada fecham leitura e escrita e reabrem a sessão da IA sem injetar a memória', async t => {
  const db = open(t, await database(t));
  const prompts = [];
  const f = setup(t, db, async (bot, prompt, { tools }) => {
    prompts.push({ prompt, session: bot.codexSessionId });
    if (prompts.length > 1) {
      await assert.rejects(f.invoke(tools.taskId, 'person_memory_read', {}), /desligada/);
      await assert.rejects(f.invoke(tools.taskId, 'person_memory_save', { topic: 'about', text: 'Outro fato' }), /desligada/);
    }
    return { text: 'Certo.', codexSessionId: randomUUID(), ...selection };
  });
  saveMemory(db, { topic: 'projects', text: 'Projeto Nebulosa.' });
  await f.send('Oi');
  assert.match(prompts.at(-1).prompt, /Projeto Nebulosa/);
  assert.throws(() => memoryRpc(db, 'chat.memory', { botId: f.bot.id, memoryless: true }), /primeira mensagem/);
  memoryRpc(db, 'memory.settings', { paused: true });
  await f.send('E agora?');
  assert.equal(prompts.at(-1).session, undefined);
  assert.doesNotMatch(prompts.at(-1).prompt, /Projeto Nebulosa/);
  assert.equal(rows(db).length, 1);
  assert.throws(() => memoryRpc(db, 'memory.save', { topic: 'about', text: 'Novo' }), /desligada/);
  memoryRpc(db, 'memory.settings', { paused: false });
  db.startSession(f.bot.id, 'Nova conversa.');
  assert.equal(memoryRpc(db, 'chat.memory', { botId: f.bot.id, memoryless: true }).memoryless, true);
  await f.send('Conte uma coisa', { memoryless: true });
  assert.equal(prompts.at(-1).session, undefined);
  assert.doesNotMatch(prompts.at(-1).prompt, /Projeto Nebulosa/);
});

test('a ronda só revisa após mudanças, liga fatos existentes e deixa desfazer por 30 dias', async t => {
  const db = open(t, await database(t));
  const bot = db.create({ name: 'Lua', isChief: true }, selection);
  const first = saveMemory(db, { topic: 'projects', text: 'Projeto Céu ficou descontinuado.' }, { now: now - 100 * day }).id;
  const a = saveMemory(db, { topic: 'projects', text: 'Faço o Projeto Lua.' }, { now }).id;
  const b = saveMemory(db, { topic: 'preferences', text: 'Prefiro reuniões de Projeto Lua à tarde.' }, { now }).id;
  let clock = Date.parse('2026-12-10T10:00:00-03:00');
  let calls = 0;
  const initiative = new Initiative(db, { clock: () => clock, routines: { owns: () => true, busy: () => false, timeZone: () => 'America/Sao_Paulo' },
    reviewMemory(chief) {
      assert.equal(chief.id, bot.id);
      const review = memoryReview(db, now);
      if (!review) return;
      calls++;
      assert.ok(finishMemoryReview(db, review, { archive: [first, a, randomUUID()], related: [[a, b]], facts: ['Inventado'] }, now));
    }
  });
  initiative.set({ morningOn: false, diaryOn: false, rounds: ['11:00', '15:00'] });
  initiative.tick(); clock = Date.parse('2026-12-10T11:01:00-03:00'); initiative.tick();
  clock = Date.parse('2026-12-10T15:01:00-03:00'); initiative.tick();
  assert.equal(calls, 1);
  assert.equal(rows(db).length, 2);
  assert.deepEqual(rows(db).find(row => row.id === a).related, [b]);
  assert.equal(memoryRpc(db, 'memory.get', {}, now).history[0].id, first);
  assert.equal(memoryRpc(db, 'memory.get', {}, now + 30 * day).history.length, 0);
  assert.throws(() => memoryRpc(db, 'memory.undo', { id: first }, now + 30 * day), /Histórico/);
  memoryRpc(db, 'memory.undo', { id: first }, now + 29 * day);
  assert.equal(rows(db).length, 3);
  const review = memoryReview(db, now);
  saveMemory(db, { topic: 'routine', text: 'Abro o estúdio cedo.' });
  assert.equal(finishMemoryReview(db, review, { archive: [first] }, now), false);
});

test('sincronização e backup incluem as linhas, configurações e conversas sem memória; zerar difere do reset', async t => {
  const phone = open(t, await database(t));
  const pc = open(t, await database(t));
  const restore = open(t, await database(t));
  const bot = phone.create({ name: 'Lua' }, selection);
  phone.configure(bot.id, selection, { soul: 'Fale com calma.' });
  phone.setPerson({ name: 'Ana' });
  memoryRpc(phone, 'chat.memory', { botId: bot.id, memoryless: true });
  const id = saveMemory(phone, { topic: 'about', text: 'Faço cerâmica.' }).id;
  document(phone, 'chefe/manual.md', 'Manual.');
  phone.appendMessage(bot.id, { id: randomUUID(), role: 'user', text: 'Oi', status: 'complete', createdAt: stamp, memoryless: true });
  memoryRpc(phone, 'memory.settings', { paused: true });
  pc.applyChanges(phone.changesSince().changes);
  assert.equal(rows(pc)[0].id, id);
  assert.equal(pc.bot(bot.id).soul, 'Fale com calma.');
  assert.equal(memoryRpc(pc, 'chat.memory', { botId: bot.id }).memoryless, true);
  assert.equal(memoryRpc(pc, 'memory.get').paused, true);
  restore.restore(pc.snapshot());
  assert.equal(rows(restore)[0].id, id);
  assert.equal(memoryRpc(restore, 'chat.memory', { botId: bot.id }).memoryless, true);
  assert.match(memoryRpc(restore, 'memory.export').markdown, /## Sobre você[\s\S]+Faço cerâmica/);
  assert.throws(() => memoryRpc(phone, 'memory.clear', { confirm: true }), /ZERAR/);
  memoryRpc(pc, 'memory.settings', { paused: false });
  const base = pc.syncState().counter;
  saveMemory(pc, { topic: 'projects', text: 'Projeto anotado no PC sem conexão.' });
  const offline = pc.changesSince(base).changes;
  memoryRpc(phone, 'memory.clear', { confirm: 'ZERAR' });
  pc.applyChanges(phone.changesSince().changes);
  assert.deepEqual(rows(pc), []);
  phone.applyChanges(offline);
  assert.deepEqual(rows(phone), []);
  assert.doesNotMatch(JSON.stringify(phone.snapshot().toolsState.personMemory), /sem conexão/);
  assert.equal(pc.messages(bot.id).length, 1);
  assert.equal(notesRpc(pc, 'notes.read', { path: 'chefe/manual.md' }).body, 'Manual.');
  assert.equal(phone.person().name, 'Ana');
  phone.resetApp(phone.nextReset(), []);
  assert.deepEqual(memoryRpc(phone, 'memory.get').paused, false);
  assert.equal(phone.snapshot().toolsState.personMemory.length, 0);
});

test('upgrade de um SQLite versão 25 separa fatos e documentos e preserva a origem', async t => {
  const legacyDirectory = await database(t);
  const fixture = await readFile(new URL('./fixtures/memoria-v25.db.gz', import.meta.url));
  await writeFile(join(legacyDirectory, 'mybots.db'), gunzipSync(fixture), { mode: 0o600 });
  const db = open(t, legacyDirectory);
  assert.equal(db.get('PRAGMA user_version').user_version, SCHEMA);
  migrateMemory(db);
  assert.equal(db.all('SELECT * FROM memory').length, 0);
  assert.deepEqual(rows(db).map(row => row.text).sort(), ['A pessoa estuda Geografia.', 'Moro em Recife.', 'Prefiro respostas curtas.'].sort());
  assert.equal(rows(db).find(row => row.text.endsWith('Recife.')).source.label, 'Lua');
  const archived = notesRpc(db, 'notes.list', { prefix: 'arquivo/' }).notes;
  assert.equal(archived.length, 2);
  assert.ok(archived.some(note => note.title === 'Ata'));
  assert.ok(archived.some(note => note.path.startsWith('arquivo/importado-privado/') && note.title === 'Saúde'));
  assert.equal(notesRpc(db, 'notes.read', { path: 'chefe/diario/2026-12-10.md' }).body, 'Prefiro a entrega de amanhã.');
  migrateMemory(db);
  assert.equal(rows(db).length, 3);
});
