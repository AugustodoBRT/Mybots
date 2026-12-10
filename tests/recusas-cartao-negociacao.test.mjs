import test from 'node:test';
import assert from 'node:assert/strict';
import { BrowserSession } from '../pc/browser-worker.mjs';
import { Negotiations } from '../supervisor/negotiation.mjs';

test('campos de cartão mascarados como senha recebem a recusa de cartão pelos dois modos de digitação', async () => {
  const session = new BrowserSession('/tmp');
  let card = true;
  session.start = async () => {};
  session.rememberCards = async () => {};
  session.showAction = async () => {};
  session.inspect = async () => ({ kind: 'password' });
  session.target = () => ({ evaluate: async () => card, fill: () => assert.fail('O campo protegido foi preenchido.') });
  session.inspectPosition = async () => ({ kind: 'password' });
  session.page = { mouse: { click: async () => {} }, keyboard: { insertText: () => assert.fail('O campo protegido foi preenchido.') } };
  session.focusedField = async () => ({ card, secret: true });
  for (const input of [
    ['type', { id: 1, text: 'Exemplo' }],
    ['act', { action: 'type', x: 10, y: 10, text: 'Exemplo' }],
  ]) await assert.rejects(session.command(...input), /Campos de cartão/);
  card = false;
  await assert.rejects(session.command('type', { id: 1, text: 'Exemplo' }), /Senhas/);
});

test('cartão preserva o texto da oferta e explica quando o bot não pode fechar sozinho', () => {
  const mandate = { id: 'negociação', side: 'buy', canClose: false, objective: 'Comprar uma mesa' };
  const offer = { id: 'oferta', channel: 'whatsapp', to: 'Vendedor', amount: 88000, text: 'Ele aceita 880 com entrega.', state: 'proposed' };
  const card = Negotiations.prototype.approvalCard(mandate, offer);
  assert.match(card.title, /^Fechar a compra por R\$ 880,00$/);
  assert.match(card.summary, /Ele aceita 880 com entrega\.\nO bot não pode fechar sozinho\./);
  assert.equal(card.canAlways, false);
});
