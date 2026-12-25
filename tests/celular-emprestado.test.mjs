import test from 'node:test';
import assert from 'node:assert/strict';
import { Phone } from '../supervisor/phone.mjs';

// O lado do celular quando quem pede é um turno do MyBots do PC (Phone.lend).
const bots = { a: { id: 'a', name: 'Ana', phoneControl: true }, b: { id: 'b', name: 'Beto', phoneControl: true } };
function setup() {
  const ops = [], cancelled = [];
  const phone = new Phone({ available: () => true, queue: async ({ op, args }) => { ops.push({ op, ...args }); return { ownScreen: true }; } }, { cancel: async id => { cancelled.push(id); } });
  const tap = (turn, botId) => phone.lend('phoneTap', { taskId: turn, botId, x: 1, y: 1 }, id => bots[id]);
  return { phone, ops, cancelled, tap };
}

test('o fim de um turno do PC que se perdeu não deixa o celular ocupado para o próximo', async () => {
  const { phone, ops, tap } = setup();
  await tap('1', 'a'); await tap('2', 'b');
  assert.equal(phone.status().controller.botId, 'b');
  assert.ok(ops.some(item => item.op === 'phoneEnd' && item.taskId === 'pc:1'), 'a tela do turno anterior é encerrada');
  phone.end('pc:2');
});

test('um turno do PC não tira o celular de um bot do próprio celular', async () => {
  const { phone, tap } = setup();
  await phone.command({ taskId: 'local' }, bots.a, 'phone.tap', {});
  await assert.rejects(tap('1', 'b'), /Ana está usando o celular/); assert.equal(phone.status().controller.botId, 'a');
  phone.end('local');
});

test('comando atrasado depois do Parar, ou do fim do turno, não prende o celular de novo', async () => {
  const { phone, ops, cancelled, tap } = setup();
  await tap('1', 'a'); await phone.stop('overlay'); assert.deepEqual(cancelled, ['pc:1']);
  const before = ops.length; await assert.rejects(tap('1', 'a'), /Parado/);
  assert.equal(phone.status().controller, null); assert.equal(ops.length, before);
  await tap('2', 'a'); await phone.lend('phoneEnd', { taskId: '2' }); await assert.rejects(tap('2', 'a'), /Parado/); assert.equal(phone.status().controller, null);
});

test('sem notícia do PC o celular fica livre em 5 minutos, menos enquanto a pessoa está no controle', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { phone, tap } = setup();
  await tap('1', 'a'); phone.setControl('person', 'native'); t.mock.timers.tick(11 * 60000);
  assert.equal(phone.status().control, 'person'); assert.equal(phone.status().controller?.botId, 'a');
  phone.setControl('bot', 'native'); t.mock.timers.tick(5 * 60000); assert.equal(phone.status().controller, null);
  // O turno do PC só estava pensando: ele pode voltar.
  await tap('1', 'a'); assert.equal(phone.status().controller.botId, 'a'); phone.end('pc:1');
});
