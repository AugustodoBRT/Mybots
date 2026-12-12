import './isolate-accounts.mjs';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { countBell } from '../mobile/state/bell.js';
import { createSupervisor } from '../supervisor/index.mjs';
import { recordNotice } from '../supervisor/notifications.mjs';

test('o sino combina pendências e avisos sem duplicar o mesmo pedido', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-sino-'));
  const app = await createSupervisor({ directory, port: null });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });

  const events = [];
  app.link.state = 'online';
  app.link.socket = { readyState: 1, send: message => events.push(JSON.parse(message)), terminate() {} };
  const throughPc = async (method, params) => {
    const response = await app.link.desktop({ method, params });
    assert.ok(!response.error, response.error);
    return response.result;
  };
  const approvals = [{ id: 'aprovacao-a' }, { id: 'aprovacao-a' }, { id: 'neg:proposta-a' }];
  const decisions = [{ id: 'decisao-a' }];
  const count = state => countBell({ ...state, approvals, decisions });

  assert.equal(countBell(), 0);
  recordNotice(app.db, { id: 'outro', title: 'Relatório entregue' });
  const state = await throughPc('state.get', { view: 'startup' });
  assert.equal(countBell({ ...state, approvals: [{ id: 'aprovacao-a' }] }), 2);
  assert.equal(count(state), 4);

  recordNotice(app.db, { id: 'pedido', approvalId: 'aprovacao-a' });
  recordNotice(app.db, { id: 'pedido-repetido', approvalId: 'aprovacao-a' });
  recordNotice(app.db, { id: 'proposta', approvalId: 'neg:proposta-a', kind: 'negotiation' });
  recordNotice(app.db, { id: 'escolha', tag: 'mybots-decision-decisao-a', kind: 'decision' });
  recordNotice(app.db, { id: 'pedido-antigo', approvalId: 'encerrada' });
  assert.equal((await throughPc('notices.list', { limit: 1 })).items.length, 1);
  assert.equal(count(app.state()), 5, 'a contagem inclui avisos fora da primeira página');

  await throughPc('notices.read', { id: 'pedido' });
  assert.equal(events.at(-1).event, 'notices.changed');
  assert.equal(count(events.at(-1).data), 5, 'ler um aviso ligado não resolve a pendência');
  await throughPc('notices.read', { id: 'outro' });
  assert.equal(count(events.at(-1).data), 4);
  await throughPc('notices.read', { all: true });
  assert.equal(count(events.at(-1).data), 3);
  assert.equal(count(app.state()), 3);
});
