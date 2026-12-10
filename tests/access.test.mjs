import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createSupervisor } from '../supervisor/index.mjs';
import { Device } from '../supervisor/device.mjs';

const selection = { model: 'test', reasoningEffort: 'low' };
const codex = { status: async () => ({ available: true, loggedIn: true }), models: async () => [{ ...selection, displayName: 'Test', isDefault: true, efforts: ['low'], defaultEffort: 'low' }] };
async function until(check) { for (let i = 0; i < 400; i++) { if (check()) return; await new Promise(r => setTimeout(r, 5)); } assert.fail('Estado esperado não chegou.'); }

async function setup(t, access) {
  const sent = [];
  const directory = await mkdtemp(join(tmpdir(), 'mybots-access-'));
  const app = await createSupervisor({ directory, port: 0, codex, approvalMs: 2000, notify: async args => { sent.push(args); return { notified: true }; } });
  app.tools.device = new Device(app.db, { run: async (command, args, options) => { sent.push({ command, input: options?.input }); return command === 'sms-list' ? '[]' : ''; } });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  const bot = await app.rpc('bot.create', { name: 'Lua', access, ...selection });
  const open = () => {
    const task = app.db.start(app.db.enqueue(bot.id, randomUUID(), 'Oi', selection).id); const cap = app.tools.open(task); const bridgeId = randomUUID(); app.tools.context(cap.token, bridgeId, true);
    t.after(cap.close);
    return { names: () => app.tools.toolList(cap.token, bridgeId).map(tool => tool.name), call: (name, args = {}) => app.tools.callMcp(cap.token, { bridgeId, callId: randomUUID(), name, args }) };
  };
  return { app, bot, open, sent, approvals: () => app.state().approvals };
}

test('retired access levels now all allow browser and device tools, while keeping private memory', async t => {
  const f = await setup(t, 'basic'); const run = f.open();
  assert.ok(run.names().includes('browser_open')); assert.ok(run.names().includes('sms_search'));
  assert.ok(!run.names().includes('email_search')); assert.ok(!run.names().includes('phone_screen'));
  await run.call('memory_write', { key: 'nome', text: 'Ana' });
  assert.equal((await run.call('memory_read', {})).memories[0].text, 'Ana');
  assert.equal(f.approvals().length, 0);
});

test('retired Médio still asks to send SMS and reads notifications freely', async t => {
  const f = await setup(t, 'ask'); const run = f.open();
  f.app.tools.grant(f.bot.id, 'sms.send', false);
  await run.call('notifications_recent', {});
  const sending = run.call('sms_send', { number: '+5531999990000', text: 'Oi' });
  await until(() => f.approvals().length === 1);
  const [card] = f.approvals();
  f.app.tools.respond(card.id, true, card.actionHash);
  await sending;
  assert.equal(f.approvals().length, 0);
  assert.ok(f.sent.some(item => item.command === 'sms-send'));
});

test('"Acesso total" reads and notifies directly, and asks before sending SMS', async t => {
  const f = await setup(t, 'full'); const run = f.open();
  assert.deepEqual(await run.call('notify_user', { title: 'Oi', body: 'Teste' }), { notified: true });
  const sending = run.call('sms_send', { number: '+5531999990000', text: 'Oi' });
  await until(() => f.approvals().length === 1);
  const [card] = f.approvals();
  f.app.tools.respond(card.id, true, card.actionHash);
  await sending;
  await run.call('notifications_recent', {});
  assert.equal(f.approvals().length, 0);
  assert.ok(f.sent.some(item => item.title === 'Oi') && f.sent.some(item => item.command === 'sms-send'));
});

test('account connector requests direct every bot to its browser', async t => {
  for (const access of ['basic', 'ask', 'full']) {
    const f = await setup(t, access); const run = f.open();
    const answer = await run.call('permission', { tool_name: 'mcp__claude_ai_Gmail__send_email', input: { to: 'a@b.c' } });
    assert.equal(answer.behavior, 'deny'); assert.match(answer.message, /navegador/);
    assert.equal(f.approvals().length, 0);
  }
});

test('bot notifications go to the MyBots app when it is polling, and are shown directly otherwise', async t => {
  const f = await setup(t, 'full'); const run = f.open();
  const get = path => fetch(`http://127.0.0.1:${f.app.port}${path}`, { headers: { Authorization: 'Bearer ' + f.app.token } });
  // Nobody polled: straight to the fallback.
  assert.deepEqual(await run.call('notify_user', { title: 'Lembrete', body: 'Beber água' }), { notified: true });
  assert.equal((await fetch(`http://127.0.0.1:${f.app.port}/device/outbox`)).status, 401);
  // The app polls; the notice arrives as the bot, and an ack confirms delivery.
  const poll = get('/device/outbox').then(response => response.json());
  await new Promise(r => setTimeout(r, 50));
  const sent = run.call('notify_user', { title: 'Prova', body: 'Cálculo sexta' });
  const { items } = await poll;
  assert.equal(items.length, 1); assert.equal(items[0].title, 'Lua'); assert.equal(items[0].text, 'Prova: Cálculo sexta'); assert.equal(items[0].botId, f.bot.id);
  await fetch(`http://127.0.0.1:${f.app.port}/device/outbox/ack`, { method: 'POST', headers: { Authorization: 'Bearer ' + f.app.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [items[0].id] }) });
  assert.deepEqual(await sent, { notified: true, via: 'MyBots' });
  assert.equal(f.sent.filter(item => item.title === 'Prova').length, 0, 'não duplicou');
});

test('an approval reaches the notification with Aprovar/Recusar, once and only for what is safe to decide there', async t => {
  const f = await setup(t, 'ask'); const run = f.open();
  const url = path => `http://127.0.0.1:${f.app.port}${path}`; const auth = { Authorization: 'Bearer ' + f.app.token, 'Content-Type': 'application/json' };
  const act = body => fetch(url('/device/notification-action'), { method: 'POST', headers: auth, body: JSON.stringify(body) });
  const poll = () => fetch(url('/device/outbox'), { headers: auth }).then(response => response.json());
  const take = async () => { const { items } = await poll(); for (const item of items) await fetch(url('/device/outbox/ack'), { method: 'POST', headers: auth, body: JSON.stringify({ ids: [item.id] }) }); return items; };
  // The app is polling; a pending SMS approval comes with its hash and an approve works exactly once.
  const waiting = poll(); await new Promise(r => setTimeout(r, 50));
  const context = [...f.app.tools.runs.values()].at(-1);
  const sms = run.call('sms_send', { number: '+5531999990000', text: 'Oi' });
  const [item] = (await waiting).items;
  assert.ok(item.approvalId && item.actionHash && item.text.includes('Oi')); assert.equal(item.canReply, undefined);
  await fetch(url('/device/outbox/ack'), { method: 'POST', headers: auth, body: JSON.stringify({ ids: [item.id] }) });
  assert.equal((await act({ type: 'approve', approvalId: item.approvalId, actionHash: 'errado' })).status, 400, 'hash diferente: nada executa');
  assert.equal(f.sent.filter(entry => entry.command === 'sms-send').length, 0);
  assert.equal((await act({ type: 'approve', approvalId: item.approvalId, actionHash: item.actionHash })).status, 200);
  await sms; assert.equal(f.sent.filter(entry => entry.command === 'sms-send').length, 1);
  assert.equal((await act({ type: 'approve', approvalId: item.approvalId, actionHash: item.actionHash })).status, 400, 'não vale duas vezes');
  // Recusar leaves the action undone, and the card is dismissed on the phone.
  const second = f.app.tools.ask(context, 'sms.send', { number: '+5531999990000', text: 'Outro' }, 'second-action', null, null);
  let next, dismissed = [];
  for (let i = 0; i < 6 && !next; i++) { for (const entry of await take()) { if (entry.approvalId) next = entry; if (entry.dismiss) dismissed.push(entry); } }
  assert.ok(next, 'o segundo cartão chegou');
  assert.equal((await act({ type: 'reject', approvalId: next.approvalId, actionHash: next.actionHash })).status, 200);
  assert.equal(await second, false); assert.equal(f.sent.filter(entry => entry.command === 'sms-send').length, 1);
  for (let i = 0; i < 6 && !dismissed.some(entry => entry.tag === 'mybots-approval-' + next.approvalId); i++) dismissed.push(...(await take()).filter(entry => entry.dismiss));
  assert.ok(dismissed.some(entry => entry.tag === 'mybots-approval-' + next.approvalId), 'o aviso sai da tela');
});

test('payment, password and code approvals never take a button on the notification', async t => {
  const f = await setup(t, 'ask');
  const { noticeable } = await import('../supervisor/tools.mjs');
  for (const tool of ['wallet/pay', 'browser/login', 'phone.fill_code', 'phone/act', 'shell', 'skill.propose', 'browser/upload', 'desktop/type', 'negotiation_close']) assert.equal(noticeable(tool, 'x'), false, tool);
  assert.equal(noticeable('sms.send', 'x'), true); assert.equal(noticeable('x.y', '', { a: 1 }), false, 'argumentos que o aviso não mostra abrem o app'); assert.equal(noticeable('notifications.recent', '', {}), true); assert.equal(noticeable('sms.send', 'x'.repeat(601)), false, 'texto longo abre o app');
  // Even with a valid hash, the endpoint refuses what only the app may decide.
  const id = randomUUID();
  const task = f.app.db.start(f.app.db.enqueue(f.bot.id, randomUUID(), 'Oi', selection).id);
  f.app.db.run("INSERT INTO approvals VALUES(?,?,?,'pending',?)", id, task.id, 'h', JSON.stringify({ botId: f.bot.id, tool: 'wallet/pay', summary: 'Pagar R$ 10' }));
  assert.throws(() => f.app.tools.noticeDecision(id, 'h', true), /Abra o MyBots/);
});

test('a bot notice can be answered from the notification and the answer reaches that bot as a message', async t => {
  const f = await setup(t, 'full'); const run = f.open();
  const url = path => `http://127.0.0.1:${f.app.port}${path}`; const auth = { Authorization: 'Bearer ' + f.app.token, 'Content-Type': 'application/json' };
  const waiting = fetch(url('/device/outbox'), { headers: auth }).then(response => response.json()); await new Promise(r => setTimeout(r, 50));
  const sent = run.call('notify_user', { title: 'Prova', body: 'Cálculo sexta' });
  const [item] = (await waiting).items; assert.equal(item.canReply, true); assert.equal(item.approvalId, undefined);
  await fetch(url('/device/outbox/ack'), { method: 'POST', headers: auth, body: JSON.stringify({ ids: [item.id] }) }); await sent;
  const reply = await fetch(url('/device/notification-action'), { method: 'POST', headers: auth, body: JSON.stringify({ type: 'reply', botId: item.botId, text: 'Pode marcar para as 14h' }) });
  assert.equal(reply.status, 200);
  assert.ok(f.app.db.messages(f.bot.id).some(message => message.role === 'user' && message.text === 'Pode marcar para as 14h'));
  assert.equal((await fetch(url('/device/notification-action'), { method: 'POST', body: '{}' })).status, 401, 'sem o token do pareamento');
  assert.equal((await fetch(url('/device/notification-action'), { method: 'POST', headers: auth, body: JSON.stringify({ type: 'reply', botId: item.botId, text: '  ' }) })).status, 400);
});
