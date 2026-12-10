import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Database } from '../supervisor/database.mjs';
import { Tools } from '../supervisor/tools.mjs';
import { Negotiations } from '../supervisor/negotiation.mjs';
import { activityTimeline, describeAction } from '../supervisor/activity.mjs';
import { submissionFields, isSubmission } from '../supervisor/browser-page.mjs';
import { groupActivity } from '../mobile/activity-text.js';

const selection = { model: 'test', reasoningEffort: 'low' };
const number = '+5531999990000';
const reason = 'Preciso confirmar com João o horário da reunião.';
function setup(t, approvalMs = 3000) {
  const directory = mkdtempSync(join(tmpdir(), 'mybots-aprovacoes-'));
  const db = new Database(directory);
  const sent = [];
  const changes = [];
  const tools = new Tools(db, { approvalMs, changed: event => changes.push(event),
    device: { smsSend: async args => { sent.push(args); return { sent: true }; } } });
  const bot = db.create({ name: 'Clara' }, selection);
  const capabilities = [];
  t.after(() => {
    for (const cap of capabilities) cap.close();
    db.close(); rmSync(directory, { recursive: true, force: true });
  });
  const start = owner => {
    const task = db.start(db.enqueue(owner.id, randomUUID(), 'Confirme a reunião.', selection).id);
    const cap = tools.open(task);
    capabilities.push(cap);
    const bridgeId = randomUUID();
    const run = tools.context(cap.token, bridgeId, true);
    const call = (name, args, callId = randomUUID()) => tools.callMcp(cap.token, { bridgeId, callId, name, args });
    return { call, run, task, cap };
  };
  const sms = (call, overrides = {}, callId) => call('sms_send', { number, text: 'Oi, João!\nA reunião ficou às 14h.', approval_reason: reason, ...overrides }, callId);
  const pending = async () => {
    for (let i = 0; i < 100; i++) {
      const card = tools.approvalCards('pending')[0];
      if (card) return card;
      await new Promise(resolve => setTimeout(resolve, 2));
    }
    assert.fail('O pedido de aprovação não apareceu.');
  };
  const respond = (card, approved, always = false, refusal = '') => tools.respond(card.id, approved, card.actionHash, always, refusal);
  return { db, bot, tools, sent, changes, start, sms, pending, respond };
}

test('o pedido traz o motivo do turno, destinatário, texto exato e prazo; aprovar uma vez executa a chamada uma vez', async t => {
  const f = setup(t);
  const { call, task } = f.start(f.bot);
  const callId = randomUUID();
  const result = f.sms(call, {}, callId);
  const card = await f.pending();
  assert.equal(card.reason, reason);
  assert.equal(card.title, 'Enviar SMS para ' + number);
  assert.equal(card.summary, 'Oi, João!\nA reunião ficou às 14h.');
  assert.equal(card.canAlways, true);
  assert.equal(Date.parse(card.expiresAt) - Date.parse(card.createdAt), 3000);
  assert.equal(f.db.task(task.id).state, 'waiting_approval');
  assert.deepEqual(f.sent, []);
  assert.throws(() => f.tools.respond(card.id, true, 'outro'), /mudou/);
  f.respond(card, true);
  assert.deepEqual(await result, { sent: true });
  assert.deepEqual(await f.sms(call, {}, callId), { sent: true });
  assert.equal(f.sent.length, 1);
  assert.equal(f.db.task(task.id).state, 'running');
  assert.equal(f.tools.approvalCards('history')[0].state, 'consumed');
  assert.equal(f.tools.approvalCards('history')[0].actionHash, undefined);
  assert.equal(activityTimeline(f.db)[0].action, 'enviou um SMS para ' + number);
});

test('o pedido expira mesmo sem consultar a tela, avisa o bot e a conversa e rejeita decisão atrasada', async t => {
  const f = setup(t, 45);
  const { call } = f.start(f.bot);
  const rejected = assert.rejects(f.sms(call), /aprovação expirou/);
  const card = await f.pending();
  await rejected;
  assert.equal(f.tools.approvalCards('pending').length, 0);
  assert.equal(f.tools.approvalCards('history')[0].state, 'expired');
  assert.match(f.db.messages(f.bot.id).at(-1).text, /aprovação expirou/);
  assert.throws(() => f.respond(card, true), /expirou/);
  assert.deepEqual(f.sent, []);
});

test('responder depois do prazo expira o pedido mesmo antes do temporizador', async t => {
  const f = setup(t);
  const { call } = f.start(f.bot);
  const rejected = assert.rejects(f.sms(call), /expirou/);
  const card = await f.pending();
  f.db.run("UPDATE approvals SET body=json_set(body,'$.expiresAt',?) WHERE id=?", '2000-01-01T00:00:00.000Z', card.id);
  assert.throws(() => f.respond(card, true, true), /expirou/);
  await rejected;
  assert.deepEqual(f.tools.approvalPermissions(), []);
});

test('sempre vale para o mesmo bot, tipo e destinatário; revogar faz voltar a perguntar', async t => {
  const f = setup(t);
  const { call, run } = f.start(f.bot);
  const result = f.sms(call);
  f.respond(await f.pending(), true, true);
  await result;
  const [permission] = f.tools.approvalPermissions();
  assert.equal(permission.recipient, number);
  assert.equal(permission.type, 'sms.send');
  assert.equal(permission.botId, f.bot.id);
  await f.sms(call, { text: 'Outro texto, mesmo destinatário' });
  const message = assert.rejects(f.sms(call, { number: '+5531999990011' }), /recusou/);
  f.respond(await f.pending(), false);
  await message;
  const otherTool = f.tools.ask(run, 'notify.user', { number, text: 'Aviso' }, 'aviso', null, true);
  const otherCard = await f.pending();
  assert.equal(otherCard.canAlways, false);
  assert.throws(() => f.respond(otherCard, true, true), /uma vez/);
  f.respond(otherCard, false);
  assert.equal(await otherTool, false);
  const other = f.start(f.db.create({ name: 'Atlas' }, selection));
  const otherBot = assert.rejects(f.sms(other.call), /recusou/);
  f.respond(await f.pending(), false);
  await otherBot;
  f.tools.revokeApprovalPermission(permission.id);
  assert.deepEqual(f.tools.approvalPermissions(), []);
  const after = assert.rejects(f.sms(call), /recusou/);
  f.respond(await f.pending(), false);
  await after;
  assert.equal(f.sent.length, 2);
});

test('o motivo da recusa volta ao bot e fica no histórico da conversa', async t => {
  const f = setup(t);
  const { call } = f.start(f.bot);
  const rejection = assert.rejects(f.sms(call), /Motivo informado: João já confirmou/);
  f.respond(await f.pending(), false, false, 'João já confirmou');
  await rejection;
  assert.equal(f.tools.approvalCards('history')[0].refusalReason, 'João já confirmou');
  assert.match(f.db.messages(f.bot.id).at(-1).text, /Pedido recusado.*João já confirmou/);
  assert.deepEqual(f.sent, []);
});

test('negociação preserva valor, destinatário, motivo, prazo e motivo da recusa', t => {
  const f = setup(t);
  const answers = [];
  const negotiations = new Negotiations(f.db, { answer: (_id, text) => answers.push(text) });
  const deadline = new Date(Date.now() + 60_000).toISOString();
  const mandate = negotiations.save({ botId: f.bot.id, side: 'buy', channels: ['email'], objective: 'comprar um monitor', target: 900, limit: 1000, deadline });
  negotiations.close(f.bot.id, { negotiation: mandate.id, channel: 'email', to: 'Marina', amount: 950, summary: 'Monitor com nota fiscal.' },
    { approvalReason: 'Marina reservou o monitor até amanhã.' });
  const [card] = negotiations.cards();
  assert.equal(card.expiresAt, deadline);
  assert.equal(card.reason, 'Marina reservou o monitor até amanhã.');
  assert.match(card.title, /950,00/);
  assert.match(card.summary, /Marina[\s\S]*Monitor com nota fiscal/);
  negotiations.respond(card.offerId, false, 'Já comprei outro.');
  assert.equal(negotiations.approvalHistory()[0].refusalReason, 'Já comprei outro.');
  assert.match(answers.at(-1), /Já comprei outro/);
});

test('o navegador mostra destinatário e texto e interrompe o envio quando a página muda', async t => {
  const f = setup(t);
  const { call } = f.start(f.bot);
  const fields = [{ label: 'Destinatário', value: 'joao@example.com' }, { label: 'Mensagem', value: 'João, tudo certo para as 14h?' }];
  const original = { kind: 'submit', label: 'Enviar', url: 'https://mail.google.com/mail/u/0', fields };
  let live = original;
  let clicks = 0;
  f.tools.browser = {
    control: new Map(), pages: new Map(), recordStep() {},
    command: async (_id, op, args) => {
      if (op === 'inspect') return live;
      if (op === 'click') { clicks++; assert.deepEqual(args.expectedTarget, live); return { url: live.url }; }
      return {};
    }
  };
  f.tools.browserStep = async () => {};
  const checking = assert.rejects(call('browser_click', { id: 4, approval_reason: reason }), /alvo mudou/);
  const card = await f.pending();
  assert.match(card.summary, /joao@example.com.*\nMensagem: João, tudo certo/);
  assert.equal(card.canAlways, false);
  live = { ...original, fields: [{ label: 'Destinatário', value: 'outra@example.com' }, fields[1]] };
  f.respond(card, true);
  await checking;
  assert.equal(clicks, 0);
  live = original;
  const send = call('browser_click', { id: 4, approval_reason: reason });
  f.respond(await f.pending(), true);
  await send;
  assert.equal(clicks, 1);
  assert.equal(activityTimeline(f.db)[0].action, 'enviou um e-mail para joao@example.com');
});

test('a prévia de formulário lê campos de mensagem, preserva o texto e exclui campos protegidos', () => {
  const field = (name, value, type, tagName = 'INPUT') => ({
    name, value, type, tagName, getAttribute: key => key === 'aria-label' ? name : null, getClientRects: () => [{}]
  });
  const fields = [field('Para', 'joao@example.com', 'email'), field('Assunto', 'Reunião', 'text'),
    field('Mensagem', 'Oi!\nTudo certo?', 'text', 'TEXTAREA'), field('Código', '123456', 'text'), field('Senha', 'segredo', 'password'),
    field('Cartão', '12345678', 'text')];
  const element = { form: { querySelectorAll: () => fields }, matches: () => true };
  assert.equal(isSubmission(element, 'click', 'Enviar'), true);
  assert.equal(isSubmission(element, 'click', 'Editar destinatários'), false);
  assert.deepEqual(submissionFields(element), [
    { label: 'Destinatário', value: 'joao@example.com' }, { label: 'Assunto', value: 'Reunião' }, { label: 'Mensagem', value: 'Oi!\nTudo certo?' }
  ]);
});

test('a carteira pede aprovação com o valor e loja e só prepara o pagamento depois da decisão', async t => {
  const f = setup(t);
  const { call } = f.start(f.bot);
  f.tools.browser = { control: new Map(), pages: new Map([[f.bot.id, { url: 'https://loja.example/pagar' }]]) };
  f.tools.browserStep = async () => {};
  let payments = 0;
  f.tools.pay = async () => { payments++; return { paid: true }; };
  const paying = call('browser_pay', { store: 'loja.example', total: 89.90, items: ['Livro'], category: 'livros', approval_reason: 'A loja tem o livro pedido.' });
  const card = await f.pending();
  assert.match(card.title, /R\$ 89,90/);
  assert.match(card.summary, /loja.example[\s\S]*Livro/);
  assert.equal(card.canAlways, false);
  assert.equal(payments, 0);
  f.respond(card, true);
  await paying;
  assert.equal(payments, 1);
  assert.equal(activityTimeline(f.db)[0].action, 'preparou um pagamento');
});

test('atividade usa verbos e objetos para e-mail, navegador, arquivo, memória e notificação', () => {
  assert.equal(describeAction('email.read', {}, { subject: 'Reunião' }).action, 'leu o e-mail “Reunião”');
  assert.equal(describeAction('browser.read', {}, {}, { title: 'Voos', url: 'https://voos.example/busca?q=1' }).action, 'leu a página “Voos”');
  assert.equal(describeAction('browser.open', { url: 'https://voos.example/' }).action, 'abriu voos.example');
  assert.equal(describeAction('file.create', {}, { name: 'relatório.pdf' }).action, 'criou o arquivo “relatório.pdf”');
  assert.equal(describeAction('file.send', {}, { name: 'relatório.pdf' }).action, 'enviou o arquivo “relatório.pdf”');
  assert.equal(describeAction('person_memory.save', {}, {}).action, 'guardou uma lembrança');
  assert.equal(describeAction('notify.user', { title: 'Reunião amanhã' }).action, 'enviou a notificação “Reunião amanhã”');
});

test('agrupa repetições do mesmo turno, mantém a origem e filtra por bot e tipo', () => {
  const first = { id: 3, botName: 'Clara', botId: 'clara', taskId: 'conversa', roomId: 'sala', at: '2026-12-10T15:00:00Z',
    ...describeAction('email.read', {}, { subject: 'Reunião' }) };
  const second = { ...first, id: 2, at: '2026-12-10T14:59:00Z' };
  const third = { ...first, id: 1, taskId: 'outra', botId: 'atlas', at: '2026-12-09T15:00:00Z' };
  const [today, yesterday] = groupActivity([first, second, third]);
  assert.equal(today.rows[0].title, 'Clara leu 2 e-mails');
  assert.equal(today.rows[0].entries.length, 2);
  assert.equal(today.rows[0].roomId, 'sala');
  assert.equal(yesterday.rows.length, 1);
  assert.equal(groupActivity([first, second, third], 'atlas', 'messages')[0].rows[0].id, 1);
  assert.deepEqual(groupActivity([first], '', 'web'), []);
});
