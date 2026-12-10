import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixture, measureState } from '../scripts/medir-desempenho.mjs';

test('estado inicial abaixo de 50 KB e 50 ms com 5 bots de 5.000 mensagens e 3 salas de 3.000', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-desempenho-teste-'));
  const app = await fixture(directory, { full: true });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  const original = app.db.usage.bind(app.db);
  let usageReads = 0;
  app.db.usage = (...args) => { usageReads++; return original(...args); };
  const { state, bytes, p50ms, p95ms } = await measureState(app, { view: 'startup' });
  assert.ok(bytes < 50_000, `estado inicial com ${bytes} bytes`);
  assert.ok(p50ms < 50, `mediana de ${p50ms} ms`);
  assert.equal(usageReads, 0, 'a conversa só precisa dos limites da assinatura');
  assert.ok(state.bots.length === 5 && state.bots.every(bot => bot.messageCount === 5000 && !bot.messages));
  assert.ok(state.rooms.length === 3 && state.rooms.every(room => room.messageCount === 3000 && !room.messages));
  const page = await app.rpc('chat.page', { botId: state.bots[0].id });
  assert.equal(page.messages.length, 40);
  assert.equal(page.messages.at(-1).text.includes('4999'), true);
  const full = await measureState(app);
  assert.ok(usageReads > 0);
  for (const key of ['goals', 'negotiations', 'approvalPermissions', 'approvalHistory', 'interruptions']) {
    assert.ok(!(key in state) && key in full.state, key);
  }
  assert.deepEqual(await app.rpc('approval.history'), full.state.approvalHistory);
  assert.ok(full.bytes < 50_000 && full.p50ms < 50, `contrato completo: ${full.bytes} bytes, ${full.p50ms} ms`);
  t.diagnostic(`inicial ${bytes} bytes, p50 ${p50ms} ms, p95 ${p95ms} ms; completo ${full.bytes} bytes, p50 ${full.p50ms} ms`);
});

test('estado inicial chega enquanto a IA ainda verifica o login', async t => {
  const { createSupervisor } = await import('../supervisor/index.mjs');
  const directory = await mkdtemp(join(tmpdir(), 'mybots-desempenho-login-'));
  let finish;
  const status = new Promise(resolve => { finish = () => resolve({ available: false, loggedIn: false }); });
  const app = await createSupervisor({ directory, port: null, aiUpdateMs: 0, codex: { status: () => status } });
  t.after(async () => { finish(); await app.close(); await rm(directory, { recursive: true, force: true }); });
  const start = performance.now();
  const state = await app.rpc('state.get', { view: 'startup' });
  assert.ok(state.instanceId);
  assert.ok(performance.now() - start < 250, 'o orçamento anterior para esperar a IA era de 1 segundo');
  finish();
  await app.rpc('state.get');
});
