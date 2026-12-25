import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import { selectConversation } from '../mobile/state/store.js';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const { transformSync } = require('@babel/core');
const plugins = ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'].map(name => require.resolve(name));

function component(name, globals = {}) {
  const source = readFileSync(new URL(`../mobile/components/${name}.js`, import.meta.url), 'utf8');
  const { code } = transformSync(source, { babelrc: false, configFile: false, plugins });
  const exports = {};
  vm.runInNewContext(code, { exports, require: path => path === '../theme' ? { themed: () => ({}) } : {}, ...globals });
  return exports;
}

const { botScreenStep } = component('BotScreenSetup');

test('tela separada guia a pessoa pelo próximo passo disponível', () => {
  const base = { supported: true, developer: false, wifi: false, wireless: false, notices: false };
  assert.equal(botScreenStep(base).action, 'about');
  assert.match(botScreenStep(base).text, /sete vezes em “Número da versão”/);
  assert.match(botScreenStep({ ...base, xiaomi: true }).text, /HyperOS.*MIUI/);
  base.developer = true;
  assert.equal(botScreenStep(base).action, 'wifi');
  base.wifi = true;
  assert.equal(botScreenStep(base).action, 'developer');
  assert.match(botScreenStep(base).text, /Sempre permitir nesta rede/);
  base.wireless = true;
  assert.equal(botScreenStep(base).action, 'notices');
  base.notices = true;
  assert.equal(botScreenStep(base).action, 'pair');
  assert.match(botScreenStep(base).text, /seis números no aviso/);
  assert.equal(botScreenStep({ ...base, pairing: true }).action, 'developer');
  assert.equal(botScreenStep({ ...base, paired: true }).action, 'start');
  assert.equal(botScreenStep({ ...base, paired: true }, 'O Android recusou a chave do MyBots. Pareie de novo.').action, 'pair');
  const ready = botScreenStep({ ...base, running: true });
  assert.equal(ready.button, 'Desligar');
  assert.match(ready.text, /tela só deles/);
  assert.match(ready.detail, /reiniciar.*Wi-Fi/);
  assert.equal(botScreenStep(null, 'Falha de conexão').text, 'Falha de conexão');
  assert.equal(botScreenStep({ supported: false }).action, undefined);
});

test('a conversa recebe o estado da tela que veio do supervisor', () => {
  const phone = { own: true, controller: { botId: 'bot' }, control: 'bot', help: {} };
  const state = { data: { bots: [{ id: 'bot' }], phone }, chats: {} };
  assert.equal(selectConversation('bot')(state).data.phone, phone);
});

test('PhoneLive limita o ritmo, espera o pedido pendente e descarta quadros recebidos com a tela escondida', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { phoneFramePoller } = component('PhoneLive', { setTimeout, clearTimeout, Date });
  const requests = [];
  const frames = [];
  const errors = [];
  const visible = phoneFramePoller({
    read: () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
    show: value => frames.push(value),
    fail: error => errors.push(error),
  });
  t.mock.timers.tick(800);
  assert.equal(requests.length, 0);
  visible(true);
  t.mock.timers.tick(1);
  t.mock.timers.tick(4000);
  assert.equal(requests.length, 1);
  visible(false);
  visible(true);
  t.mock.timers.tick(4000);
  assert.equal(requests.length, 1);
  requests[0].resolve({ image: 'antiga', own: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(frames, []);
  t.mock.timers.tick(1);
  assert.equal(requests.length, 2);
  requests[1].resolve({ image: 'física', own: false });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(frames, [null]);
  t.mock.timers.tick(340);
  assert.equal(requests.length, 2);
  t.mock.timers.tick(10);
  assert.equal(requests.length, 3);
  requests[2].reject(new Error('Falha de conexão'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(errors.length, 1);
  visible(false);
  t.mock.timers.tick(4000);
  assert.equal(requests.length, 3);
});
