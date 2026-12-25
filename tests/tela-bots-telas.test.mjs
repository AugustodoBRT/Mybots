import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import { selectConversation } from '../mobile/state/store.js';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const { transformSync } = require('@babel/core');
const plugins = ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'].map(name => require.resolve(name));

function component(name, globals = {}, modules = {}) {
  const source = readFileSync(new URL(`../mobile/components/${name}.js`, import.meta.url), 'utf8');
  const { code } = transformSync(source, { babelrc: false, configFile: false, plugins });
  const exports = {};
  vm.runInNewContext(code, { exports, require: path => modules[path] || (path === '../theme' ? { themed: () => ({}) } : {}), ...globals });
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

test('o visor continua pedindo imagens quando a janela dele tira o foco do app no Android', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const listeners = {}, effects = [], states = []; let asked = 0;
  const AppState = { currentState: 'active', addEventListener: (type, run) => { (listeners[type] ||= []).push(run); return { remove() {} }; } };
  const React = { createElement: () => null };
  const { default: PhoneLive } = component('PhoneLive', { setTimeout, clearTimeout, Date, React }, {
    react: { useState: value => [value, next => states.push(next)], useRef: value => ({ current: value }), useEffect: run => effects.push(run) },
    'react-native': { AppState, Platform: { OS: 'android' } }, '../theme': { C: {}, F: {}, themed: () => ({}) }
  });
  PhoneLive({ bot: { id: 'bot', name: 'Pipo' }, visible: true, phone: { own: true, controller: { botId: 'bot' }, control: 'bot' }, onClose() {}, call: async () => { asked++; return { own: true, image: 'aaaa' }; } });
  effects.forEach(run => run());
  const later = async () => { t.mock.timers.tick(400); await new Promise(resolve => setImmediate(resolve)); };
  // Opening a sheet on Android: the app's own window loses the focus, but the app is still on the screen.
  for (const run of listeners.blur || []) run();
  await later(); await later();
  assert.equal(asked, 2); assert.ok(states.some(value => value?.image === 'aaaa'));
  // Leaving the app does stop it.
  for (const run of listeners.change) run('background');
  await later(); assert.equal(asked, 2);
});
