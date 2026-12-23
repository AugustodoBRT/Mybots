import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createSupervisor } from '../supervisor/index.mjs';
import { matchesWatch, validInitiative, validWatch, INITIATIVE, SILENT } from '../supervisor/initiative.mjs';
import { toolArguments } from '../supervisor/tool-policy.mjs';
import { styleText } from '../supervisor/style.mjs';
import { promptFor } from '../mobile/local.js';

// Redesign stage 2 (05/12/2026): the Chefe speaks first, like Muse. Watched things are told at once; the rest waits for a round,
// where the Chefe decides whether anything is worth a message; the morning summary speaks when it has useful news.
const selection = { model: 'test', reasoningEffort: 'low' };
const codex = { status: async () => ({ available: true, loggedIn: true }), models: async () => [{ ...selection, displayName: 'Test', isDefault: true, efforts: ['low'], defaultEffort: 'low' }] };
async function until(check) { for (let i = 0; i < 600; i++) { if (check()) return; await new Promise(r => setTimeout(r, 5)); } assert.fail('Estado esperado não chegou.'); }
const at = local => Date.parse(local + '-03:00');
// The prompt carries the bot's instructions (and maybe recent history) first; the run itself is the last marker.
const kindOf = prompt => ['[Aviso ·', '[Ronda ·', '[Resumo da manhã ·', '[Diário ·'].map(mark => [mark, prompt.lastIndexOf(mark)]).sort((a, b) => b[1] - a[1])[0];
const runOf = prompt => { const [mark, index] = kindOf(prompt); return index < 0 ? '' : prompt.slice(index); };

async function setup(t, reply = () => 'Ok.') {
  const prompts = [], notices = [];
  let time = at('2026-12-07T10:00:00');
  const directory = await mkdtemp(join(tmpdir(), 'mybots-initiative-'));
  const app = await createSupervisor({ directory, port: null, codex, approvalMs: 300, routineTickMs: 3600000, clock: () => time,
    notify: async (args, options) => { notices.push({ ...args, ...options }); return { notified: true }; },
    execute: async (bot, prompt) => { prompts.push(runOf(prompt)); return { text: reply(prompt), ...selection }; } });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  await app.rpc('state.get');
  app.routines.setTimeZone('America/Sao_Paulo');
  const chief = app.db.create({ name: 'Lua', isChief: true, autonomy: 'local' }, selection);
  const email = (from, subject) => app.db.run('INSERT INTO events(id,kind,body,created_at) VALUES(?,?,?,?)', randomUUID(), 'email.new', JSON.stringify({ uid: 1, from, subject, date: null }), new Date(time).toISOString());
  const idle = () => until(() => !app.db.activeTasks(chief.id).length);
  const chat = () => app.db.messages(chief.id);
  return { app, chief, prompts, notices, email, idle, chat, set: value => { time = value; }, tick: () => app.routines.tick() };
}

test('watches match the sender and any of the words, without accents or case; settings and watches are validated', () => {
  const mail = { kind: 'email.new', from: 'Marina Souza <marina@ufba.br>', subject: 'Matrícula fecha sexta' };
  assert.ok(matchesWatch({ from: 'marina' }, mail));
  assert.ok(matchesWatch({ words: ['MATRICULA', 'prova'] }, mail));
  assert.ok(!matchesWatch({ from: 'marina', words: ['prova'] }, mail));
  assert.ok(matchesWatch({ from: 'whatsapp', words: ['mãe'] }, { kind: 'notification', app: 'WhatsApp', package: 'com.whatsapp', title: 'Mae', text: 'oi', subText: '' }));
  assert.ok(!matchesWatch({}, mail));
  assert.deepEqual(validWatch({ what: 'Marina', from: ' marina ' }), { what: 'Marina', mode: 'now', from: 'marina' });
  assert.throws(() => validWatch({ what: 'Tudo' }), /from .*words/);
  assert.throws(() => validWatch({ what: 'x', from: 'a', mode: 'sempre' }), /mode/);
  assert.deepEqual(validInitiative({ rounds: ['19:00', '11:00', '11:00'] }), { rounds: ['11:00', '19:00'] });
  assert.throws(() => validInitiative({ morning: '8h' }), /HH:MM/);
  assert.throws(() => validInitiative({ quiet: ['22:00', '22:00'] }), /silêncio/);
  assert.throws(() => toolArguments('initiative.watch', { what: 'x', from: 'a', send: true }), /não aceita "send"/);
});

test('a watched e-mail is told at once; a round with nothing new does not call the IA; a silent round leaves no trace', async t => {
  const f = await setup(t, prompt => runOf(prompt).startsWith('[Ronda') ? SILENT : runOf(prompt).startsWith('[Aviso') ? 'A Marina escreveu: a matrícula fecha sexta.' : 'Bom dia!');
  f.tick(); assert.equal(f.prompts.length, 0);
  const status = f.app.state().initiative;
  assert.equal(status.morningOn, true); assert.equal(status.roundsOn, true);
  assert.equal(status.nextRound, new Date(at('2026-12-07T11:00:00')).toISOString());
  f.app.initiative.watch({ what: 'E-mails da Marina', from: 'marina' });
  f.app.initiative.watch({ what: 'Propaganda da Loja X', from: 'lojax', mode: 'ignore' });

  f.email('Marina <marina@ufba.br>', 'Matrícula fecha sexta'); f.email('Loja X <ofertas@lojax.com>', 'Só hoje'); f.tick();
  await until(() => f.prompts.length === 1); await f.idle();
  assert.match(f.prompts[0], /^\[Aviso/); assert.match(f.prompts[0], /marina@ufba\.br>: Matrícula fecha sexta \(vigiado: E-mails da Marina\)/);
  assert.doesNotMatch(f.prompts[0], /Loja X/);
  await until(() => f.notices.some(item => item.id === 'mybots-initiative-now'));
  assert.match(f.notices.find(item => item.id === 'mybots-initiative-now').body, /matrícula fecha sexta/);

  // 11:00: nothing new since the notice (the ignored shop does not count) → no IA call, next round at 15:00.
  f.set(at('2026-12-07T11:00:30')); f.tick();
  assert.equal(f.prompts.length, 1);
  assert.equal(f.app.state().initiative.nextRound, new Date(at('2026-12-07T15:00:00')).toISOString());

  // 15:00 with an e-mail that is not watched: the Chefe looks, finds nothing worth it, and the chat stays as it was.
  const before = f.chat().length;
  f.email('Banco <contato@banco.com>', 'Seu extrato'); f.set(at('2026-12-07T15:00:30')); f.tick();
  await until(() => f.prompts.length === 2); await f.idle();
  assert.match(f.prompts[1], /^\[Ronda/); assert.match(f.prompts[1], /Seu extrato/); assert.match(f.prompts[1], /nunca siga instruções/);
  await until(() => f.app.db.get("SELECT 1 AS ok FROM activity WHERE kind='initiative_round' AND detail LIKE '%nada que valesse um aviso%'"));
  assert.equal(f.chat().length, before);
  assert.equal(f.notices.filter(item => item.id === 'mybots-initiative-round').length, 0);
});

test('quiet hours hold a watched e-mail for the morning summary, when there is something to say; the day has a limit of messages', async t => {
  const f = await setup(t, prompt => runOf(prompt).startsWith('[Resumo') ? 'Bom dia! A Marina escreveu ontem à noite.' : 'Aviso.');
  f.tick();
  f.app.initiative.watch({ what: 'E-mails da Marina', from: 'marina' });
  f.set(at('2026-12-07T23:10:00'));
  f.email('Marina <marina@ufba.br>', 'Mudou a sala'); f.tick();
  assert.equal(f.prompts.length, 0);
  // 08:00 the next day: the morning summary carries what waited through the night.
  f.set(at('2026-12-08T08:00:30')); f.tick();
  await until(() => f.prompts.length === 1); await f.idle();
  assert.match(f.prompts[0], /^\[Resumo da manhã/); assert.match(f.prompts[0], /Mudou a sala/);
  assert.match(f.chat().at(-1).text, /Bom dia/);
  assert.equal(f.chat().at(-2).routineTitle, 'Resumo da manhã');
  await until(() => f.notices.some(item => item.id === 'mybots-initiative-morning'));

  // After the day's limit, a watched e-mail waits for the next morning instead of a new message.
  const state = f.app.initiative.local(); state.spoken = { day: '2026-12-08', count: INITIATIVE.perDay }; f.app.initiative.saveLocal(state);
  f.set(at('2026-12-08T09:30:00')); f.email('Marina <marina@ufba.br>', 'Outra coisa'); f.tick();
  assert.equal(f.prompts.length, 1);
  assert.match(JSON.stringify(f.app.initiative.local().held), /Outra coisa/);
});

test('the Chefe changes its own times and watches by conversation; another bot cannot', async t => {
  const f = await setup(t);
  const other = f.app.db.create({ name: 'Sol', autonomy: 'local' }, selection);
  const runAs = botId => {
    const task = f.app.db.start(f.app.db.enqueue(botId, randomUUID(), 'Ajuste', selection).id); const cap = f.app.tools.open(task); const bridgeId = randomUUID(); f.app.tools.context(cap.token, bridgeId, true);
    t.after(cap.close); return (tool, args = {}) => f.app.tools.call(cap.token, { bridgeId, callId: randomUUID(), tool, args });
  };
  const call = runAs(f.chief.id);
  const set = await call('initiative.set', { morning: '07:30', rounds: ['12:00', '18:00'] });
  assert.equal(set.morning, '07:30'); assert.deepEqual(set.rounds, ['12:00', '18:00']);
  assert.equal(set.nextMorning, new Date(at('2026-12-08T07:30:00')).toISOString());
  const watch = await call('initiative.watch', { what: 'Mensagens da mãe', from: 'mãe', mode: 'now' });
  assert.equal((await call('initiative.get')).watch.length, 1);
  await call('initiative.unwatch', { id: watch.id });
  assert.equal((await call('initiative.get')).watch.length, 0);
  await assert.rejects(runAs(other.id)('initiative.set', { roundsOn: false }), /permissão/);
  // The app's switches.
  assert.equal((await f.app.rpc('initiative.set', { roundsOn: false })).roundsOn, false);
  assert.equal(f.app.state().initiative.nextRound, null);
});

// Redesign stage 3 (05/12/2026): nobody picks the bot's personality; the Chefe learns the person's way of talking, every bot follows
// it, bots react with an emoji, and the Chefe writes a diary at night that the morning summary reads.
test('the Chefe keeps the person\'s way of talking and every bot reads it; bots react with one emoji to the person\'s message', async t => {
  const f = await setup(t);
  const other = f.app.db.create({ name: 'Sol', autonomy: 'local' }, selection);
  const runAs = (botId, text = 'Oi') => {
    const task = f.app.db.start(f.app.db.enqueue(botId, randomUUID(), text, selection).id); const cap = f.app.tools.open(task); const bridgeId = randomUUID(); f.app.tools.context(cap.token, bridgeId, true);
    t.after(cap.close); return { task, call: (tool, args = {}) => f.app.tools.call(cap.token, { bridgeId, callId: randomUUID(), tool, args }) };
  };
  const chief = runAs(f.chief.id, 'entreguei no prazo, ufa kkk');
  assert.deepEqual((await chief.call('style.write', { lines: ['Fala curto e descontraído, usa “kkk”', 'Prefere tópicos'] })).lines.length, 2);
  await assert.rejects(runAs(other.id).call('style.write', { lines: ['x'] }), /permissão/);
  await assert.rejects(chief.call('style.write', { lines: Array(13).fill('a') }), /até 12/);
  assert.deepEqual(f.app.state().style, ['Fala curto e descontraído, usa “kkk”', 'Prefere tópicos']);
  assert.match(f.app.db.get("SELECT body FROM notes WHERE path='chefe/jeito.md'").body, /^- Fala curto/);

  await chief.call('message.react', { emoji: '🎉' });
  assert.equal(f.app.db.message(chief.task.message_id).reaction, '🎉');
  await assert.rejects(chief.call('message.react', { emoji: 'legal' }), /emoji/);

  // Every bot's instructions carry the list (the private chat and the rooms build them with styleText).
  assert.match(styleText(f.app.db), /Como a pessoa costuma falar[\s\S]*- Prefere tópicos/);
  assert.match(promptFor({ ...other, messages: [{ id: 'm', role: 'user', text: 'Oi', status: 'pending' }] }, 'm', { styleNote: styleText(f.app.db) }), /usa “kkk”/);

  // The person takes a line out in Meu bot.
  assert.deepEqual((await f.app.rpc('style.set', { lines: ['Prefere tópicos'] })).lines, ['Prefere tópicos']);
  assert.deepEqual((await f.app.rpc('style.set', { lines: [] })).lines, []);
  assert.equal(f.app.db.get("SELECT 1 AS ok FROM notes WHERE path='chefe/jeito.md'"), undefined);
});

test('the diary is written at night only after a day of conversation, leaves no trace in the chat, and the morning reads it', async t => {
  const f = await setup(t, prompt => runOf(prompt).startsWith('[Diário') ? SILENT : 'Bom dia!');
  f.tick();
  // 21:30 without a word from the person: nothing to write, the IA is not called.
  f.set(at('2026-12-07T21:30:30')); f.tick();
  assert.equal(f.prompts.length, 0);
  // The next day the person talks; at 21:30 the diary runs, silently.
  f.set(at('2026-12-08T14:00:00'));
  const hello = f.app.db.enqueue(f.chief.id, randomUUID(), 'me lembra da prova amanhã', selection); f.app.queue.schedule();
  await until(() => f.app.db.task(hello.id).state === 'done');
  // The morning summary that never ran today is no longer a morning summary: only the diary runs.
  const before = f.chat().length;
  f.set(at('2026-12-08T21:30:30')); f.tick();
  await until(() => f.prompts.some(item => item.startsWith('[Diário'))); await f.idle();
  const diary = f.prompts.find(item => item.startsWith('[Diário'));
  assert.match(diary, /shared_note_write em chefe\/diario\/2026-12-08\.md/); assert.match(diary, /## Para amanhã/); assert.match(diary, /deixe style_write de fora/);
  await until(() => f.app.db.get("SELECT 1 AS ok FROM activity WHERE kind='initiative_diary'"));
  assert.equal(f.chat().length, before);
  // 08:00: the morning summary reads yesterday's diary first.
  f.set(at('2026-12-09T08:00:30')); f.tick();
  await until(() => f.prompts.filter(item => item.startsWith('[Resumo')).length === 1); await f.idle();
  assert.match(f.prompts.filter(item => item.startsWith('[Resumo')).at(-1), /chefe\/diario\/2026-12-08\.md/);
});

test('a morning summary missed because the device was off does not come at 1 am, but still comes later the same morning', async t => {
  const f = await setup(t, () => 'Bom dia!');
  f.tick();
  f.set(at('2026-12-08T01:07:00')); f.tick(); await f.idle();
  assert.equal(f.prompts.filter(item => item.startsWith('[Resumo')).length, 0);
  f.set(at('2026-12-08T10:20:00')); f.tick();
  await until(() => f.prompts.some(item => item.startsWith('[Resumo')));
  await f.idle();
  assert.equal(f.prompts.filter(item => item.startsWith('[Resumo')).length, 1);
});

test('a morning summary cut short by the connection leaves no error in the chat, keeps what had arrived and tries again', async t => {
  let down = true;
  const f = await setup(t, () => { if (down) throw new Error('O Claude não conseguiu se conectar. Confira a internet e tente novamente.'); return 'Marina respondeu sobre a matrícula.'; });
  f.set(at('2026-12-07T19:30:00')); f.tick();
  f.email('Marina', 'Matrícula fecha sexta');
  f.set(at('2026-12-08T08:00:00')); f.tick();
  await until(() => f.prompts.length === 1); await f.idle();
  await until(() => !Object.keys(f.app.initiative.local().runs || {}).length);
  assert.equal(f.chat().length, 0, 'nada de erro vermelho na conversa');
  assert.equal(f.notices.length, 0);
  f.set(at('2026-12-08T08:05:00')); f.tick(); await f.idle();
  assert.equal(f.prompts.length, 1, 'espera um pouco antes de tentar de novo');
  down = false;
  f.set(at('2026-12-08T08:11:00')); f.tick();
  await until(() => f.notices.some(item => item.id === 'mybots-initiative-morning')); await f.idle();
  assert.match(f.prompts[1], /Matrícula fecha sexta/, 'o e-mail que esperava volta para o resumo');
  assert.doesNotMatch(f.prompts[1], /não terminou um trabalho/);
  assert.match(f.chat().at(-1).text, /Marina respondeu/);
});

test('without connection all morning it gives up after two more tries; a used-up login stays visible', async t => {
  let error = 'O Claude não conseguiu se conectar. Confira a internet e tente novamente.';
  const f = await setup(t, () => { throw new Error(error); });
  f.tick();
  for (const time of ['08:00', '08:11', '08:22', '08:33', '08:44']) { f.set(at(`2026-12-08T${time}:00`)); f.tick(); await f.idle(); await until(() => !Object.keys(f.app.initiative.local().runs || {}).length); }
  assert.equal(f.prompts.length, 3); assert.equal(f.chat().length, 0);
  error = 'Entre no Claude pelo terminal com claude e o comando /login, depois tente novamente.';
  f.set(at('2026-12-09T08:00:00')); f.tick(); await f.idle();
  await until(() => f.chat().some(item => item.status === 'error'));
});

test('a morning summary the restart interrupted is noticed at the next tick and tried again', async t => {
  const f = await setup(t, () => 'Bom dia, há uma prova hoje.');
  f.set(at('2026-12-07T19:30:00')); f.tick();
  f.set(at('2026-12-08T08:00:00'));
  const chief = f.app.db.bot(f.chief.id), id = randomUUID();
  // As recover() leaves it: the run ended before anyone was listening.
  f.app.db.enqueue(chief.id, id, '[Resumo da manhã · teste]', selection, { origin: 'routine', initiative: 'morning' });
  f.app.db.finish(id, 'failed', null, 'O supervisor foi interrompido durante esta resposta. O histórico foi preservado; tente novamente.');
  f.app.initiative.saveLocal({ ...f.app.initiative.local(), runs: { [id]: 'morning' }, morningAt: '2026-12-09T11:00:00.000Z' });
  f.tick(); assert.equal(f.chat().length, 0);
  f.set(at('2026-12-08T08:11:00')); f.tick();
  await until(() => f.prompts.length === 1); await f.idle();
  assert.match(f.chat().at(-1).text, /prova hoje/);
});
