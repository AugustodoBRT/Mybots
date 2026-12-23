import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { PHONE_PALETTES } from '../mobile/palettes.js';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformSync } = require('@babel/core');
const read = file => readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8');
const compile = file => transformSync(read(file), {
  babelrc: false, configFile: false, plugins: [
    [require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], require('@babel/plugin-transform-modules-commonjs')
  ]
}).code;

function harness({ theme = 'dark', reduced = false } = {}) {
  const state = [], layouts = [], effects = [], work = [], controls = new Map(), pans = [], durations = [];
  let next, layoutIndex, effectIndex;
  const hooks = { ...React,
    useState(initial) {
      const slot = next++;
      if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial;
      return [state[slot], update => { state[slot] = typeof update === 'function' ? update(state[slot]) : update; }];
    },
    useRef(initial) { const slot = next++; return state[slot] ||= { current: initial }; },
    useLayoutEffect: (fn, deps) => register(layouts, layoutIndex++, fn, deps),
    useEffect: (fn, deps) => register(effects, effectIndex++, fn, deps)
  };
  function register(slots, slot, fn, deps) {
    if (slots[slot]?.deps && deps?.every((value, index) => value === slots[slot].deps[index])) return;
    work.push(() => {
      slots[slot]?.cleanup?.();
      slots[slot] = { deps, cleanup: fn() };
    });
  }
  const host = tag => props => {
    const { accessibilityRole, accessibilityLabel, accessibilityState, children, onPress, onRequestClose, style, visible } = props;
    if (tag === 'dialog' && !visible) return null;
    if (accessibilityLabel && onPress) controls.set(accessibilityLabel, onPress);
    if (tag === 'dialog' && onRequestClose) controls.set('Voltar do sistema', onRequestClose);
    const flat = Object.assign({}, ...[].concat(style || []).flat().filter(Boolean));
    return React.createElement(tag, { role: accessibilityRole, 'aria-label': accessibilityLabel, 'aria-checked': accessibilityState?.checked,
      'data-width': flat.width, 'data-background': flat.backgroundColor }, children);
  };
  const View = host('div'), Text = host('span'), Pressable = host('button');
  class Value {
    constructor(initial) { this.value = initial; }
    setValue(value) { this.value = value; }
    stopAnimation() {}
    interpolate({ inputRange, outputRange }) { return this.value <= inputRange[0] ? outputRange[0] : outputRange.at(-1); }
  }
  const start = (value, config) => {
    durations.push(config);
    return { start: done => { value.setValue(config.toValue); done?.({ finished: true }); }, stop() {} };
  };
  const rn = { View, Text, Pressable, ScrollView: View, Modal: host('dialog'), StyleSheet: { absoluteFillObject: {} }, Platform: { OS: 'android' },
    Animated: { View, Value, timing: start, spring: start, event: (_, options) => options.listener },
    PanResponder: { create: handlers => { pans.push(handlers); return { panHandlers: {} }; } },
    useWindowDimensions: () => ({ width: 360, height: 720, fontScale: 1.6 }) };
  const deps = { react: hooks, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn,
    'react-native-svg': { __esModule: true, default: host('svg'), Defs: host('defs'), LinearGradient: host('linearGradient'), Rect: host('rect'), Stop: host('stop') },
    '../theme': { C: PHONE_PALETTES[theme], F: {}, Icon: () => null }, '../styles': { TOP: 24, styles: { sheet: {} } },
    './Motion': { PressScale: Pressable, haptic() {}, useReducedMotion: () => reduced, DURATION: { quick: 140, base: 220, slow: 320 } },
    './shared': { Avatar: ({ bot, state, size }) => React.createElement('figure', { 'data-state': state, 'data-size': size }, bot.name) } };
  const load = file => {
    const exports = {};
    runInNewContext(compile(file), { exports, require: name => deps[name], setTimeout: () => 1, clearTimeout() {}, requestAnimationFrame: fn => fn() });
    return exports;
  };
  const element = React.createElement;
  const render = (component, props) => {
    next = 0; layoutIndex = 0; effectIndex = 0;
    work.length = 0;
    controls.clear();
    const markup = renderToStaticMarkup(element(component, props));
    work.splice(0).forEach(fn => fn());
    return markup;
  };
  return { load, render, controls, pans, durations, deps };
}

test('topo usa dois alvos de 56 a 360 de largura e abre todas as ações pelo menu Mais', () => {
  for (const theme of ['light', 'dark']) {
    const h = harness({ theme });
    let dismissed;
    h.deps['./BottomSheet'] = { BottomSheet: ({ visible, children, onDismiss }) => {
      dismissed = onDismiss;
      return visible ? children : null;
    } };
    const { PhoneTop } = h.load('components/PhoneTop.js');
    const clicks = [];
    const props = { bot: { name: 'Bot principal' }, state: 'working',
      left: { icon: 'menu', label: 'Abrir o menu', onPress: () => clicks.push('menu') },
      actions: [
        { icon: 'bell', label: 'Notificações', count: 3, onPress: () => clicks.push('avisos') },
        { icon: 'spark', label: 'Alterar modelo e raciocínio', onPress: () => clicks.push('modelo') },
        { icon: 'globe', label: 'Ver navegador do bot', onPress: () => clicks.push('navegador') }
      ] };
    const idle = h.render(PhoneTop, props);
    assert.match(idle, /data-size="88"/);
    assert.match(idle, new RegExp(PHONE_PALETTES[theme].surface2));
    assert.equal((idle.match(/<button[^>]+data-width="56"/g) || []).length, 2);
    assert.doesNotMatch(idle, /Alterar modelo e raciocínio|Trabalhando/);
    h.controls.get('Abrir o menu')();
    h.controls.get('Mais opções, 3 pendências ou avisos')();
    assert.match(h.render(PhoneTop, { ...props, status: 'Trabalhando em uma entrega' }), /Trabalhando em uma entrega/);
    for (const label of ['Notificações', 'Alterar modelo e raciocínio', 'Ver navegador do bot']) assert.ok(h.controls.has(label));
    h.controls.get('Alterar modelo e raciocínio')();
    assert.deepEqual(clicks, ['menu']);
    assert.doesNotMatch(h.render(PhoneTop, props), /Alterar modelo e raciocínio/);
    dismissed();
    assert.deepEqual(clicks, ['menu', 'modelo']);
  }
});

test('folha arrasta pelo puxador, cancela toque curto e mantém a saída animada', () => {
  const h = harness();
  const { BottomSheet, sheetShouldClose } = h.load('components/BottomSheet.js');
  const calls = [];
  const props = { visible: true, onClose: () => calls.push('fechou'), children: 'Escolha um arquivo' };
  assert.match(h.render(BottomSheet, props), /Escolha um arquivo/);
  const drag = h.pans[0];
  assert.ok(drag.onMoveShouldSetPanResponder(null, { dx: 2, dy: 28, numberActiveTouches: 1 }));
  assert.ok(!drag.onMoveShouldSetPanResponder(null, { dx: 28, dy: 2, numberActiveTouches: 1 }));
  drag.onPanResponderRelease(null, { dy: 10, vy: 0.8 });
  assert.deepEqual(calls, []);
  drag.onPanResponderMove(null, { dy: 94 });
  drag.onPanResponderRelease(null, { dy: 94, vy: 0.8 });
  assert.deepEqual(calls, ['fechou']);
  assert.ok(sheetShouldClose(132, 0.2));
  assert.match(h.render(BottomSheet, { ...props, visible: false, children: null }), /Escolha um arquivo/);
  assert.doesNotMatch(h.render(BottomSheet, { ...props, visible: false, children: null }), /Escolha um arquivo/);
  assert.ok(h.durations.every(config => config.useNativeDriver && (!config.duration || config.duration <= 350)));
});

test('reduzir movimento desativa o arrasto animado e mantém Voltar disponível', () => {
  const h = harness({ reduced: true });
  const { BottomSheet } = h.load('components/BottomSheet.js');
  let closed = 0;
  h.render(BottomSheet, { visible: true, onClose: () => { closed++; }, children: 'Ações' });
  assert.equal(h.pans[0].onMoveShouldSetPanResponder(null, { dx: 2, dy: 28, numberActiveTouches: 1 }), false);
  h.controls.get('Voltar do sistema')();
  assert.equal(closed, 1);
  assert.deepEqual(h.durations, []);
});

test('voltar pela borda é reservado para uma tela sobreposta e descarta gesto diagonal ou curto', () => {
  const h = harness();
  const { ScreenFade, startsEdgeBack } = h.load('components/ScreenFade.js');
  const pan = { x0: 14, dx: 32, dy: 4, numberActiveTouches: 1 };
  assert.ok(startsEdgeBack(pan));
  for (const change of [{ x0: 56 }, { dx: -32 }, { dy: 21 }, { numberActiveTouches: 2 }, { dx: 8 }]) {
    assert.ok(!startsEdgeBack({ ...pan, ...change }));
  }
  let back = 0;
  h.render(ScreenFade, { screen: 'hoje', order: 1, children: 'Hoje' });
  assert.equal(h.pans[0].onMoveShouldSetPanResponderCapture(null, pan), false);
  const props = { screen: 'rotinas', order: 9, onBack: () => { back++; }, children: 'Rotinas' };
  h.render(ScreenFade, props);
  h.render(ScreenFade, props);
  assert.ok(h.pans[0].onMoveShouldSetPanResponderCapture(null, pan));
  h.pans[0].onPanResponderGrant();
  assert.match(h.render(ScreenFade, props), /Hoje.*Rotinas/);
  h.pans[0].onPanResponderRelease(null, { dx: 20, vx: 0.15 });
  assert.equal(back, 0);
  assert.doesNotMatch(h.render(ScreenFade, props), /Hoje/);
  h.pans[0].onPanResponderGrant();
  h.pans[0].onPanResponderRelease(null, { dx: 150, vx: 0.15 });
  assert.equal(back, 1);
});

test('uso prefere a janela semanal lida e nunca inventa plano nem data', () => {
  const h = harness();
  const { settingsUsage, UsageMeter } = h.load('components/UsageMeter.js');
  const reading = { key: 'week', used: 42, resetsAt: '2026-12-28T13:00:00Z' };
  const data = { connections: { codex: { loggedIn: true }, agy: { loggedIn: false } },
    usage: { limits: { claude: { plan: 'plus', windows: [{ key: 'five_hour', used: 20 }, reading] } } } };
  const plans = settingsUsage(data);
  assert.equal(plans.length, 2);
  assert.equal(plans[0].limit, reading);
  assert.equal(plans[0].plan, 'Plus');
  assert.equal(plans[1].plan, undefined);
  assert.equal(plans[1].limit, undefined);
  assert.deepEqual(Array.from(settingsUsage({})), []);
  assert.match(h.render(UsageMeter, { used: 42 }), /role="progressbar"/);
  assert.equal(h.durations.length, 3, 'valor e dois dígitos animam');
  assert.ok(h.durations.every(config => config.useNativeDriver && config.duration === 320));
});
