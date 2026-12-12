import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Database } from '../supervisor/database.mjs';
import { Routines } from '../supervisor/routines.mjs';
import { RoutineConversation, parseRoutineSchedule } from '../supervisor/routine-conversation.mjs';
import { Initiative } from '../supervisor/initiative.mjs';
import { describeTrigger, nextRun } from '../mobile/routine-text.js';

const ZONE = 'America/Sao_Paulo';
const START = '2026-12-10T15:00:00.000Z';
const selection = { provider: 'codex', model: 'teste', reasoningEffort: 'low' };

function fixture(t, { kind = 'phone', at = START, chief = true } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'mybots-rotinas-conversa-'));
  let db = new Database(directory);
  let time = Date.parse(at);
  const clock = () => time;
  const notices = [];
  let routines, conversation, queue, initiative;
  function start() {
    queue = new EventEmitter();
    queue.schedule = () => {};
    routines = new Routines(db, {
      queue, clock, ready: () => ({ selection }), owns: (_botId, _trigger, executor) => !executor || executor === kind,
      notify: (message, options) => notices.push({ ...message, ...options })
    });
    routines.setTimeZone(ZONE);
    initiative = new Initiative(db, { routines, queue, clock });
    routines.quietUntil = () => initiative.quiet() ? new Date(initiative.next([initiative.config().quiet[1]])).toISOString() : null;
    conversation = new RoutineConversation(db, routines, kind);
  }
  start();
  if (chief) db.create({ name: 'Chefe', isChief: true }, selection);
  const bot = () => db.bots().find(item => item.isChief);
  const proposals = () => db.messages(bot().id).map(message => message.routineProposal).filter(Boolean);
  const deliveries = () => db.messages(bot().id).filter(message => message.routineDelivery);
  t.after(() => { db.close(); rmSync(directory, { recursive: true, force: true }); });
  return {
    bot, notices, proposals, deliveries,
    get db() { return db; }, get routines() { return routines; }, get conversation() { return conversation; }, get initiative() { return initiative; },
    tick(at) { if (at) time = Date.parse(at); routines.tick(); },
    restart(at) { db.close(); db = new Database(directory); time = Date.parse(at); start(); routines.reconcile(); },
    send(text, { id = randomUUID(), edit } = {}) {
      const result = conversation.receive(bot(), id, text, edit);
      assert.equal(result?.state, 'done', text);
      return proposals().at(-1);
    },
    finish(id, text, error) {
      db.start(id);
      db.finish(id, error ? 'failed' : 'done', error ? null : { text, ...selection }, error);
      queue.emit('changed', { event: 'task.done', taskId: id });
    }
  };
}

function sync(from, to) {
  const page = from.db.changesSince(0, 1000, to.db.syncState().device);
  to.db.applyChanges(page.changes, { from: page.device, delivered: to.db.syncState().counter });
  to.routines.reconcile();
}

test('interpreta os seis horários pedidos no fuso da pessoa', () => {
  const options = { at: Date.parse(START), timeZone: ZONE };
  const cases = [
    ['todo dia às 8', '2026-12-11T11:00:00.000Z', 'Todo dia às 08:00'],
    ['nos dias úteis às 8h', '2026-12-11T11:00:00.000Z', 'Dias úteis às 08:00'],
    ['toda sexta às 9h', '2026-12-11T12:00:00.000Z', 'Toda sexta às 09:00'],
    ['dia 5 de cada mês às 8', '2027-01-05T11:00:00.000Z', 'Dia 5 de cada mês às 08:00'],
    ['daqui a 2 horas', '2026-12-10T17:00:00.000Z', /10 de dezembro de 2026.*14:00/],
    ['amanhã às 9', '2026-12-11T12:00:00.000Z', /11 de dezembro de 2026.*09:00/]
  ];
  for (const [phrase, next, label] of cases) {
    const { trigger } = parseRoutineSchedule(phrase, options);
    assert.equal(new Date(nextRun(trigger, options.at, ZONE)).toISOString(), next, phrase);
    if (typeof label === 'string') assert.equal(describeTrigger(trigger, ZONE, true), label);
    else assert.match(describeTrigger(trigger, ZONE, true), label);
  }
  const monthEnd = parseRoutineSchedule('dia 31 de cada mês às 7', options).trigger;
  assert.equal(new Date(nextRun(monthEnd, Date.parse('2027-04-01T00:00:00Z'), ZONE)).toISOString(), '2027-05-31T10:00:00.000Z');
  assert.throws(() => parseRoutineSchedule('amanhã às 27', options), /horário válido/);
});

test('a proposta fica na conversa, pode ser ajustada e só cria depois do toque', t => {
  const f = fixture(t);
  const id = randomUUID();
  const first = f.send('me lembra de pagar o aluguel toda sexta às 9h', { id });
  assert.equal(first.kind, 'reminder');
  assert.equal(first.instructions, 'pagar o aluguel');
  assert.equal(first.botName, 'Chefe');
  assert.equal(first.when, 'Toda sexta às 09:00');
  assert.deepEqual(f.send('me lembra de pagar o aluguel toda sexta às 9h', { id }), first);
  assert.equal(f.proposals().length, 1);
  assert.equal(f.routines.all().length, 0);
  const edited = f.send('Muda a rotina “Pagar o aluguel” para às 7', { edit: first.id });
  assert.equal(edited.when, 'Toda sexta às 07:00');
  assert.equal(f.proposals()[0].state, 'replaced');
  assert.throws(() => f.conversation.confirm(first.id), /substituída/);
  assert.deepEqual(f.conversation.confirm(edited.id), { accepted: true });
  assert.deepEqual(f.conversation.confirm(edited.id), { accepted: true });
  assert.equal(f.routines.all().length, 1);
  assert.equal(f.proposals().at(-1).state, 'accepted');
});

test('o Chefe usa a mesma proposta quando a IA interpreta a rotina', t => {
  const f = fixture(t);
  const taskId = randomUUID();
  f.db.enqueue(f.bot().id, taskId, 'Toda vez que chegar uma notificação da faculdade, veja se tem prazo.', selection);
  const args = { title: 'Prazos da faculdade', instructions: 'Resuma os prazos novos.', trigger: { type: 'notification', app: 'Gmail', query: 'Faculdade' } };
  const proposed = f.conversation.fromTool(f.bot(), taskId, 'create', f.bot().id, args);
  assert.equal(proposed.proposed, true);
  assert.equal(f.routines.all().length, 0);
  assert.equal(f.conversation.fromTool(f.bot(), taskId, 'create', f.bot().id, args).id, proposed.id);
  f.conversation.confirm(proposed.id);
  assert.equal(f.routines.get(proposed.id).trigger.type, 'notification');
});

test('o lembrete chega na hora como uma entrega, sem fila, e o horário seguinte é guardado', t => {
  const f = fixture(t);
  const proposal = f.send('me lembra de pagar o aluguel toda sexta às 9h');
  f.conversation.confirm(proposal.id);
  f.tick('2026-12-11T11:59:59.000Z');
  assert.equal(f.deliveries().length, 0);
  f.tick('2026-12-11T12:00:00.000Z');
  f.tick();
  assert.equal(f.deliveries().length, 1);
  assert.equal(f.deliveries()[0].routineDelivery.id, proposal.id);
  assert.equal(f.deliveries()[0].routineDelivery.delayed, false);
  assert.equal(f.routines.get(proposal.id).nextRunAt, '2026-12-18T12:00:00.000Z');
  assert.equal(f.notices.length, 1);
  assert.equal(f.db.tasks().length, 0);
  assert.equal(f.routines.runs(proposal.id)[0].summary, 'pagar o aluguel');
});

test('o silêncio adia o lembrete, admite exceção e respeita o aviso desligado', t => {
  const f = fixture(t, { at: '2026-12-11T00:00:00.000Z' });
  const waiting = f.send('me lembra de tomar água amanhã às 2');
  f.conversation.confirm(waiting.id, false);
  const exception = f.send('me lembra de pegar o remédio amanhã às 2');
  f.conversation.confirm(exception.id);
  const noNotice = f.send('me lembra de soltar o cachorro amanhã às 8 sem notificação');
  f.conversation.confirm(noNotice.id);
  f.tick('2026-12-11T05:00:00.000Z');
  assert.deepEqual(f.deliveries().map(item => item.routineDelivery.id), [exception.id]);
  assert.equal(f.routines.nextDue(), '2026-12-11T10:00:00.000Z');
  f.tick('2026-12-11T10:00:00.000Z');
  assert.equal(f.deliveries()[1].routineDelivery.id, waiting.id);
  assert.match(f.deliveries()[1].text, /atrasado/);
  f.tick('2026-12-11T11:00:00.000Z');
  assert.equal(f.deliveries().length, 3);
  assert.equal(f.notices.length, 2);
  assert.equal(f.routines.get(waiting.id).nextRunAt, null);
});

test('ao voltar depois de dias desligado, a tarefa roda uma vez e entrega o resumo com atraso', t => {
  const f = fixture(t);
  const proposal = f.send('todo dia às 8 me manda o resumo do e-mail');
  assert.equal(proposal.kind, 'task');
  f.conversation.confirm(proposal.id);
  f.restart('2026-12-16T13:00:00.000Z');
  f.tick();
  f.tick();
  const [run] = f.db.tasks();
  assert.equal(f.db.tasks().length, 1);
  assert.match(JSON.parse(run.payload).text, /me manda o resumo do e-mail/);
  f.finish(run.id, 'Dois e-mails pedem resposta.');
  f.tick();
  assert.equal(f.db.tasks().length, 1);
  assert.equal(f.routines.get(proposal.id).nextRunAt, '2026-12-17T11:00:00.000Z');
  assert.equal(f.deliveries()[0].routineDelivery.delayed, true);
  assert.equal(f.routines.runs(proposal.id)[0].summary, 'Dois e-mails pedem resposta.');
  assert.equal(f.notices.length, 1);
});

test('executar agora funciona em rotina pausada e mantém o horário futuro de uma rotina ligada', t => {
  const f = fixture(t);
  const proposal = f.send('todo dia às 8 me manda o resumo do e-mail');
  f.conversation.confirm(proposal.id);
  const next = f.routines.get(proposal.id).nextRunAt;
  assert.deepEqual(f.routines.runNow(proposal.id), { started: true });
  const [first] = f.db.tasks();
  f.finish(first.id, 'Tudo em dia.');
  assert.equal(f.routines.get(proposal.id).nextRunAt, next);
  f.routines.update(proposal.id, { enabled: false });
  assert.deepEqual(f.routines.runNow(proposal.id), { started: true });
  assert.equal(f.routines.get(proposal.id).enabled, false);
  assert.equal(f.routines.runs(proposal.id).length, 2);
});

test('muda e apaga conversando, sem confundir confirmação com o pedido', t => {
  const f = fixture(t);
  const summary = f.send('todo dia às 8 me manda o resumo do e-mail');
  f.conversation.confirm(summary.id);
  const reminder = f.send('me lembra de pagar o aluguel toda sexta às 9h');
  f.conversation.confirm(reminder.id);
  const move = f.send('muda o resumo para as 7');
  assert.equal(move.action, 'update');
  assert.equal(f.routines.get(summary.id).trigger.time, '08:00');
  f.conversation.confirm(move.id);
  assert.equal(f.routines.get(summary.id).trigger.time, '07:00');
  const remove = f.send('para de me lembrar do aluguel');
  assert.equal(remove.action, 'delete');
  assert.equal(remove.routineId, reminder.id);
  assert.equal(f.routines.all().length, 2);
  f.conversation.confirm(remove.id);
  assert.deepEqual(f.routines.all().map(item => item.id), [summary.id]);
});

test('dois bancos sincronizam cartões, execução e histórico com um executor mesmo sem contato', t => {
  const phone = fixture(t);
  const pc = fixture(t, { kind: 'computer', chief: false });
  const proposal = phone.send('me lembra de pagar o aluguel toda sexta às 9h');
  sync(phone, pc);
  assert.equal(pc.proposals()[0].id, proposal.id);
  pc.conversation.confirm(proposal.id);
  sync(pc, phone);
  assert.equal(phone.proposals()[0].state, 'accepted');
  assert.equal(pc.routines.get(proposal.id).executor, 'phone');
  const due = '2026-12-11T12:00:00.000Z';
  pc.tick(due);
  phone.tick(due);
  assert.equal(pc.deliveries().length, 0);
  assert.equal(phone.deliveries().length, 1);
  sync(phone, pc);
  assert.equal(pc.deliveries().length, 1);
  assert.equal(pc.routines.runs(proposal.id)[0].summary, 'pagar o aluguel');
  assert.equal(pc.routines.get(proposal.id).nextRunAt, '2026-12-18T12:00:00.000Z');
  assert.deepEqual(pc.routines.runNow(proposal.id), { requested: true });
  sync(pc, phone);
  phone.tick();
  sync(phone, pc);
  sync(pc, phone);
  phone.tick();
  assert.equal(phone.deliveries().length, 2);
  assert.equal(pc.deliveries().length, 2);
  assert.equal(pc.routines.runs(proposal.id).length, 2);
  assert.equal(pc.notices.length, 0);
  assert.equal(phone.notices.length, 2);
});

test('completa o horário na mensagem seguinte e mantém o conteúdo do lembrete', t => {
  const f = fixture(t);
  assert.equal(f.send('Me lembra de retirar a encomenda'), undefined);
  assert.match(f.db.latest(f.bot().id, 'assistant').text, /Quando deve rodar/);
  const card = f.send('Amanhã às 9');
  assert.equal(card.instructions, 'retirar a encomenda');
  assert.equal(card.trigger.at, '2026-12-11T12:00:00.000Z');
});

test('uma tarefa no silêncio entrega na conversa sem notificação do supervisor', t => {
  const f = fixture(t, { at: '2026-12-11T00:00:00.000Z' });
  const card = f.send('Todo dia às 2 me manda o resumo do e-mail, respeite o silêncio');
  f.conversation.confirm(card.id);
  f.tick('2026-12-11T05:00:00.000Z');
  f.finish(f.db.tasks()[0].id, 'Uma mensagem precisa de resposta.');
  assert.equal(f.deliveries().length, 1);
  assert.deepEqual(f.notices, []);
  assert.equal(f.routines.mayNotify(f.routines.get(card.id)), false);
});

test('uma tarefa delegada entrega na conversa do bot e volta para a conversa do Chefe', t => {
  const f = fixture(t);
  const bot = f.db.create({ name: 'Correio' }, selection);
  const taskId = randomUUID();
  f.db.enqueue(f.bot().id, taskId, 'Peça ao Correio meu resumo toda manhã às 8.', selection);
  const { id } = f.conversation.fromTool(f.bot(), taskId, 'create', bot.id, {
    title: 'Correspondência', instructions: 'Veja as mensagens novas.', trigger: { type: 'daily', time: '08:00' }
  });
  f.conversation.confirm(id);
  f.tick('2026-12-11T11:00:00.000Z');
  f.finish(f.db.activeTasks(bot.id)[0].id, 'Você tem uma mensagem nova.');
  assert.equal(f.db.latest(bot.id, 'assistant').routineDelivery.id, id);
  assert.equal(f.deliveries()[0].routineDelivery.botId, bot.id);
  assert.equal(f.deliveries()[0].text, 'Você tem uma mensagem nova.');
});

test('a tela coloca as próximas execuções em ordem e mostra os controles da rotina', async t => {
  const { createRequire } = await import('node:module');
  const { runInNewContext } = await import('node:vm');
  const { readFileSync } = await import('node:fs');
  const require = createRequire(new URL('../mobile/package.json', import.meta.url));
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { code } = require('@babel/core').transformSync(readFileSync(new URL('../mobile/screens/Routines.js', import.meta.url), 'utf8'), {
    babelrc: false, configFile: false, plugins: [[require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], require('@babel/plugin-transform-modules-commonjs')]
  });
  const host = ({ children, accessibilityLabel, accessibilityRole }) => React.createElement('div', { role: accessibilityRole, 'aria-label': accessibilityLabel }, children);
  const row = ({ title, sub, end }, key) => React.createElement('div', { key }, title, sub, end);
  const kit = {
    Card: host, Heading: host, Note: host, Page: host,
    TopBar: ({ title, left, right }) => React.createElement('header', null, left, title, right),
    Row: props => row(props),
    Group: ({ rows }) => React.createElement('div', null, rows.map((item, index) => row(item, item.key || index))),
    Pill: ({ title }) => React.createElement('button', null, title),
    RoundButton: ({ label }) => React.createElement('button', null, label)
  };
  const modules = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { View: host, Text: host, Pressable: host, Modal: host },
    '../components/kit': kit, '../theme': { C: {}, F: {}, Icon: () => null, themed: render => render() }, '../styles': { BOTTOM: 0 }
  };
  const exports = {};
  runInNewContext(code, { exports, require: name => modules[name] });

  const f = fixture(t);
  const late = f.send('Me lembra de levar a chave toda sexta às 17');
  f.conversation.confirm(late.id);
  const early = f.send('Me lembra de pagar o aluguel toda sexta às 9h');
  f.conversation.confirm(early.id);

  const props = { routines: f.routines.all(), bots: [f.bot()], timeZone: ZONE, onSelect() {}, onClose() {}, onDraft() {}, call() {} };
  const list = renderToStaticMarkup(React.createElement(exports.RoutinesScreen, props));
  assert.ok(list.indexOf('Próximas execuções') < list.indexOf('Pagar o aluguel'));
  assert.ok(list.indexOf('Pagar o aluguel') < list.indexOf('Levar a chave'));
  assert.match(list, /role="switch" aria-label="Ativar Pagar o aluguel"/);
  const detail = renderToStaticMarkup(React.createElement(exports.RoutinesScreen, { ...props, selected: early.id }));
  for (const label of ['Toda sexta às 09:00', 'Mesmo no silêncio', 'Últimas execuções', 'Executar agora', 'Editar na conversa', 'Apagar']) assert.ok(detail.includes(label), label);
});

test('uma execução que falha guarda o erro e avança a recorrência', t => {
  const f = fixture(t);
  const card = f.send('Todo dia útil às 8 me manda o resumo do e-mail');
  f.conversation.confirm(card.id);
  f.tick('2026-12-11T11:00:00.000Z');
  const [task] = f.db.activeTasks(f.bot().id);
  f.finish(task.id, '', 'A conta de e-mail pediu login.');
  const [run] = f.routines.runs(card.id);
  assert.equal(run.state, 'error');
  assert.match(run.summary, /A conta de e-mail pediu login/);
  assert.match(f.notices[0].title, /falhou/);
  assert.equal(f.routines.get(card.id).nextRunAt, '2026-12-14T11:00:00.000Z');
});
