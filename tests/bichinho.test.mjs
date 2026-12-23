import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import crypto from 'node:crypto';
import { botStateInfo, formatQuietHour, poseOf, quietHoursState } from '../mobile/mascot-state.js';
import { createSupervisor } from '../supervisor/index.mjs';
import { APP_VERSION } from '../mobile/changelog.js';
import { PHONE_PALETTES } from '../mobile/palettes.js';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const React = require('react');
const babel = require('@babel/core');
const { renderToStaticMarkup } = require('react-dom/server');
const run = promisify(execFile);
const hasChrome = existsSync('/usr/bin/google-chrome-stable');

function compile(file) {
  const code = readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8');
  return babel.transformSync(code, {
    babelrc: false,
    configFile: false,
    plugins: [
      [require('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      require('@babel/plugin-transform-modules-commonjs')
    ]
  }).code;
}

function createMascotHarness({ reduceMotion = false, appState = 'active', visibilityState = 'visible', liveMood = null } = {}) {
  const animLog = { loops: [], timings: [], sequences: [], stopped: [] };
  const appListeners = new Set();
  const reduceListeners = new Set();
  const docListeners = new Set();
  let currentReduce = reduceMotion;
  let currentAppState = appState;
  let currentVisibility = visibilityState;

  const host = tag => ({ children, accessibilityRole, accessibilityLabel, accessibilityState, dataSet, style, ...rest }) => {
    const attrs = { role: accessibilityRole, 'aria-label': accessibilityLabel };
    if (dataSet) for (const [k, v] of Object.entries(dataSet)) attrs['data-' + k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())] = String(v);
    if (rest.source) attrs['data-source'] = String(rest.source);
    return React.createElement(tag, attrs, children);
  };

  class FakeValue {
    constructor(v) { this.v = v; }
    setValue(v) { this.v = v; }
    interpolate() { return 0; }
  }
  const makeControl = kind => ({
    start(cb) { animLog[kind].push('start'); cb?.({ finished: true }); },
    stop() { animLog.stopped.push(kind); }
  });

  const rn = {
    View: host('div'),
    Text: host('span'),
    Image: host('img'),
    Pressable: host('button'),
    ScrollView: host('main'),
    Platform: { OS: 'android' },
    AppState: {
      get currentState() { return currentAppState; },
      addEventListener: (_ev, fn) => { appListeners.add(fn); return { remove: () => appListeners.delete(fn) }; }
    },
    AccessibilityInfo: {
      isReduceMotionEnabled: async () => currentReduce,
      addEventListener: (_ev, fn) => { reduceListeners.add(fn); return { remove: () => reduceListeners.delete(fn) }; }
    },
    Animated: {
      View: host('div'),
      Value: FakeValue,
      timing: (_val, cfg) => {
        animLog.timings.push(cfg);
        return makeControl('timings');
      },
      sequence: items => {
        animLog.sequences.push(items.length);
        return makeControl('sequences');
      },
      loop: inner => ({
        start() { animLog.loops.push(inner); },
        stop() { animLog.stopped.push('loops'); }
      })
    },
    Easing: { out: x => x, in: x => x, inOut: x => x, cubic: x => x, sin: x => x, linear: x => x }
  };

  const mascotAssets = new Proxy({}, {
    get: (_t, key) => key === '__esModule' ? true : new Proxy({}, { get: (_p, pose) => `${String(key)}-${String(pose)}.webp` })
  });
  const HEAD = {
    parado: [0.5, 0.365, 0.299], trabalhando: [0.474, 0.374, 0.308], pensando: [0.499, 0.354, 0.288],
    dormindo: [0.499, 0.376, 0.31], acenando: [0.485, 0.364, 0.298], comemorando: [0.502, 0.363, 0.297]
  };
  const stateMod = (() => {
    const exp = {};
    runInNewContext(compile('mascot-state.js'), { exports: exp, require: () => ({}) });
    return exp;
  })();

  const C = { ...PHONE_PALETTES.dark };
  const themeMod = { C, F: { r: 'r', m: 'm', s: 's', b: 'b', x: 'x' }, HUES: { green: '#34C9A8' }, themed: f => new Proxy({}, { get: (_, k) => f()[k] }), Icon: () => null, hueOf: () => '#34c9a8' };
  const deps = {
    react: React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': rn,
    '../lib/mimo.mjs': { botColor: bot => bot?.face?.color || '#34c9a8', moodFor: s => ({ idle: 'normal', working: 'trabalhando', thinking: 'pensando', waiting: 'esperando', sleeping: 'dormindo', sleep: 'dormindo', error: 'erro', done: 'concluido' }[s] || 'normal'), FACE_COLORS: [['#34c9a8', 'Água']] },
    './mood-director': { useBotMood: () => liveMood },
    './assets/mascot': { MASCOT: mascotAssets, HEAD },
    './mascot-state': stateMod,
    './assets/mascot/rig': loadRigAssets(),
    'react-native-svg': { __esModule: true, default: host('svg'), Circle: host('circle'), Defs: host('defs'),
      Path: host('path'), RadialGradient: host('radialGradient'), Stop: host('stop') },
    './theme': themeMod
  };

  function loadRigAssets() {
    const exports = {};
    runInNewContext(compile('assets/mascot/rig/index.js'), { exports, require: name => name });
    return exports;
  }

  const load = file => {
    const exp = {};
    runInNewContext(compile(file), {
      exports: exp,
      require: name => {
        if (name in deps) return deps[name];
        throw new Error(`Unmocked import ${name} in ${file}`);
      },
      setTimeout,
      clearTimeout,
      globalThis: {
        document: {
          get visibilityState() { return currentVisibility; },
          addEventListener: (_ev, fn) => docListeners.add(fn)
        },
        matchMedia: () => ({ matches: currentReduce, addEventListener: () => {} })
      }
    });
    return exp;
  };

  deps['./MascotRig'] = load('MascotRig.js');
  const MascotMod = load('Mascot.js');
  deps['./Mascot'] = MascotMod;
  const BotAvatarMod = load('BotAvatar.js');
  return {
    Mascot: MascotMod.default,
    BotAvatar: BotAvatarMod.default,
    animLog,
    setReduce(next) { currentReduce = next; for (const fn of reduceListeners) fn(next); },
    setAppState(next) { currentAppState = next; for (const fn of appListeners) fn(next); },
    setVisibility(next) { currentVisibility = next; for (const fn of docListeners) fn(); },
    render: (Comp, props) => renderToStaticMarkup(React.createElement(Comp, props))
  };
}

test('arquivos do bichinho não têm referências soltas nem dependências pesadas', () => {
  const parser = require('@babel/parser');
  const traverse = require('@babel/traverse').default;
  const globals = new Set(['undefined', 'require', 'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'globalThis', 'Intl', 'Set', 'Map', 'Promise', 'Date', 'Math', 'Number', 'Boolean', 'String', 'Array', 'Object', 'IntersectionObserver']);
  const files = ['mascot-state.js', 'Mascot.js', 'BotAvatar.js', 'mood-director.js', 'components/ChiefHero.js', 'components/PhoneTop.js', 'components/DesktopBotPanel.js', 'components/DesktopShell.js', 'screens/Chat.js', 'screens/MyBot.js'];
  for (const file of files) {
    const ast = parser.parse(readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
    const missing = new Set();
    traverse(ast, {
      ReferencedIdentifier(path) {
        if (!path.scope.hasBinding(path.node.name) && !globals.has(path.node.name)) missing.add(path.node.name);
      }
    });
    assert.deepEqual([...missing], [], file);
  }
  const mascotSrc = readFileSync(new URL('../mobile/Mascot.js', import.meta.url), 'utf8');
  assert.doesNotMatch(mascotSrc, /lottie|expo-av|Video|reanimated/i);
  assert.doesNotMatch(mascotSrc, /useNativeDriver:\s*false/);
  assert.match(mascotSrc, /AppState/);
  assert.match(mascotSrc, /visibilitychange/);
});

test('estado → pose e estado escrito (Trabalhando em…, Esperando você, Dormindo até 7h)', () => {
  assert.equal(poseOf('idle'), 'parado');
  assert.equal(poseOf('working'), 'trabalhando');
  assert.equal(poseOf('thinking'), 'pensando');
  assert.equal(poseOf('waiting'), 'acenando');
  assert.equal(poseOf('done'), 'comemorando');
  assert.equal(poseOf('sleeping'), 'dormindo');
  assert.equal(poseOf('error'), 'pensando');
  assert.equal(formatQuietHour('07:00'), '7h');
  assert.equal(formatQuietHour('07:30'), '7h30');

  const bot = { id: 'c1', name: 'Pipo', isChief: true };
  const night = Date.UTC(2026, 11, 10, 23, 30);
  const day = Date.UTC(2026, 11, 10, 14, 0);
  const initiative = { quietOn: true, quiet: ['22:00', '07:00'] };

  assert.equal(quietHoursState(initiative, 'UTC', night).active, true);
  assert.equal(quietHoursState(initiative, 'UTC', day).active, false);

  const idleDay = botStateInfo(bot, { initiative, timeZone: 'UTC' }, { now: day });
  assert.deepEqual([idleDay.state, idleDay.pose, idleDay.headline], ['idle', 'parado', 'Conectado']);

  const sleepingQuiet = botStateInfo(bot, { initiative, timeZone: 'UTC' }, { now: night });
  assert.deepEqual([sleepingQuiet.state, sleepingQuiet.pose, sleepingQuiet.headline, sleepingQuiet.label], ['sleeping', 'dormindo', 'Dormindo até 7h', 'dormindo até 7h']);

  const workingNoStep = botStateInfo(bot, { active: ['c1'], tasks: [{ id: 't1', bot_id: 'c1', state: 'running' }], initiative, timeZone: 'UTC' }, { now: night });
  assert.deepEqual([workingNoStep.state, workingNoStep.pose, workingNoStep.headline], ['working', 'trabalhando', 'Trabalhando em…']);

  const workingStep = botStateInfo(bot, { active: ['c1'], tasks: [{ id: 't1', bot_id: 'c1', state: 'running', step: 'Lendo seus e-mails' }] }, { now: day });
  assert.deepEqual([workingStep.state, workingStep.pose, workingStep.headline], ['working', 'trabalhando', 'Trabalhando em Lendo seus e-mails']);

  const waitingApproval = botStateInfo(bot, { active: ['c1'], approvals: [{ id: 'a1', botId: 'c1' }], initiative, timeZone: 'UTC' }, { now: night });
  assert.deepEqual([waitingApproval.state, waitingApproval.pose, waitingApproval.headline], ['waiting', 'acenando', 'Esperando você']);

  const waitingDecision = botStateInfo(bot, { decisions: [{ id: 'd1', botId: 'c1', question: 'Qual?' }] }, { now: day });
  assert.deepEqual([waitingDecision.state, waitingDecision.pose, waitingDecision.headline], ['waiting', 'acenando', 'Esperando você']);

  const offlineBot = botStateInfo(bot, { presence: { c1: { online: false } } }, { now: day });
  assert.deepEqual([offlineBot.state, offlineBot.pose, offlineBot.headline], ['sleeping', 'dormindo', 'Dormindo']);

  const h = createMascotHarness();
  for (const [state, expectedPose] of [['idle', 'parado'], ['working', 'trabalhando'], ['thinking', 'pensando'], ['waiting', 'acenando'], ['done', 'comemorando'], ['sleeping', 'dormindo']]) {
    const html = h.render(h.BotAvatar, { bot, size: 120, state });
    assert.match(html, new RegExp(`data-mascot-pose="${expectedPose}"`));
  }
});

test('pequeno nas listas não anima; reduzir movimento desliga animação e troca sem corte', () => {
  const h = createMascotHarness();
  const bot = { id: 'b1', name: 'Pipo' };
  for (const small of [28, 36, 40, 46, 52, 58]) {
    const html = h.render(h.BotAvatar, { bot, size: small, state: 'working' });
    assert.match(html, /data-mascot-animated="false"/, `tamanho ${small} não anima`);
    assert.match(html, /data-mascot-animating="false"/, `tamanho ${small} parado`);
  }
  const forcedSmall = h.render(h.Mascot, { bot, size: 46, state: 'working', animated: true });
  assert.match(forcedSmall, /data-mascot-animated="false"/, 'Mascot pequeno ignora animated');

  const bigNormal = h.render(h.BotAvatar, { bot, size: 70, state: 'working' });
  assert.match(bigNormal, /data-mascot-animated="true"/, 'bichinho grande (70px no topo do chat) anima');

  const reduced = createMascotHarness({ reduceMotion: true });
  const bigReduced = reduced.render(reduced.BotAvatar, { bot, size: 150, state: 'working', animated: true });
  assert.match(bigReduced, /data-mascot-animated="false"/, 'reduzir movimento desliga animação');
  assert.equal(reduced.animLog.timings.length, 0);
  assert.equal(reduced.animLog.loops.length, 0);

  const background = createMascotHarness({ appState: 'background' });
  const bgBig = background.render(background.BotAvatar, { bot, size: 150, state: 'working', animated: true });
  assert.match(bgBig, /data-mascot-animated="false"/, 'segundo plano desliga animação');

  // List screens keep animated={false}
  const homeSrc = readFileSync(new URL('../mobile/screens/Home.js', import.meta.url), 'utf8');
  assert.match(homeSrc, /<Avatar bot=\{bot\} size=\{52\} state=\{state\} animated=\{false\}/);
  const drawerSrc = readFileSync(new URL('../mobile/components/Drawer.js', import.meta.url), 'utf8');
  assert.match(drawerSrc, /<Avatar bot=\{item\.bot\} size=\{38\} animated=\{false\}/);
  const shellSrc = readFileSync(new URL('../mobile/components/DesktopShell.js', import.meta.url), 'utf8');
  assert.match(shellSrc, /face=\{<Avatar bot=\{item\} size=\{32\} state=\{line\.state\} animated=\{false\}/);
});

test('estado escrito aparece junto do bichinho grande (ChiefHero, PhoneTop, DesktopBotPanel, MyBot)', () => {
  const mascotSrc = readFileSync(new URL('../mobile/Mascot.js', import.meta.url), 'utf8');
  // Crossfade implementation present when pose changes without reduceMotion
  assert.match(mascotSrc, /CROSSFADE_MS = 220/);
  assert.match(mascotSrc, /prevPose \? fade : 1/);

  const chiefHeroSrc = readFileSync(new URL('../mobile/components/ChiefHero.js', import.meta.url), 'utf8');
  assert.match(chiefHeroSrc, /botStateInfo\(bot, home\)/);
  assert.match(chiefHeroSrc, /animated=\{active\}/);
  assert.match(chiefHeroSrc, /status\.headline/);

  const chatTopSrc = readFileSync(new URL('../mobile/components/PhoneTop.js', import.meta.url), 'utf8');
  assert.match(chatTopSrc, /size=\{88\} state=\{state\} animated/);

  const panelSrc = readFileSync(new URL('../mobile/components/DesktopBotPanel.js', import.meta.url), 'utf8');
  assert.match(panelSrc, /botStateInfo\(bot, data\)/);
  assert.match(panelSrc, /<Avatar bot=\{bot\} size=\{100\} state=\{status\.state\} animated/);

  const myBotSrc = readFileSync(new URL('../mobile/screens/MyBot.js', import.meta.url), 'utf8');
  assert.match(myBotSrc, /botStateInfo\(chief, data\)/);
  assert.match(myBotSrc, /status\.label/);

  // Render PhoneTop directly with Mascot to confirm the mascot at the top animates when visible and displays written status
  const h = createMascotHarness();
  const C = { ...PHONE_PALETTES.dark };
  const themeMod = { C, F: { r: 'r', m: 'm', s: 's', b: 'b', x: 'x' }, themed: f => new Proxy({}, { get: (_, k) => f()[k] }), Icon: () => null };
  const host = tag => ({ children, accessibilityLabel, ...rest }) => React.createElement(tag, { 'aria-label': accessibilityLabel }, children);
  const rn = { View: host('div'), Text: host('span'), ScrollView: host('div'), Pressable: host('button'), StyleSheet: { absoluteFillObject: {} }, Animated: { View: host('div'), Value: class { setValue() {} interpolate() { return 0; } }, timing: () => ({ start() {}, stop() {} }), createAnimatedComponent: c => c }, Easing: { bezier: () => x => x, out: x => x, cubic: x => x }, AccessibilityInfo: {} };
  const chatTopExp = {};
  runInNewContext(compile('components/PhoneTop.js'), {
    exports: chatTopExp,
    require: name => ({
      react: React,
      'react/jsx-runtime': require('react/jsx-runtime'),
      'react-native': rn,
      './shared': { Avatar: h.BotAvatar, IconButton: ({ label }) => React.createElement('button', { 'aria-label': label }) },
      './Drawer': { Drawer: () => null },
      './Motion': { PressScale: rn.Pressable },
      './BottomSheet': { BottomSheet: () => null },
      'react-native-svg': { __esModule: true, default: host('svg'), Defs: host('defs'), LinearGradient: host('linearGradient'), Rect: host('rect'), Stop: host('stop') },
      '../state/useStore': { useStore: sel => sel({ data: { bots: [], approvals: [], decisions: [] } }) },
      '../theme': themeMod,
      '../styles': { TOP: 0 }
    }[name]),
    setTimeout,
    clearTimeout,
    globalThis: {}
  });
  const topHtml = h.render(chatTopExp.PhoneTop, { bot: { id: 'c1', name: 'Pipo', isChief: true }, state: 'working', status: 'trabalhando em…' });
  assert.match(topHtml, /data-mascot-pose="trabalhando"/);
  assert.match(topHtml, /data-mascot-animated="true"/);
  assert.match(topHtml, /trabalhando em…/);
});

test('Chromium: bichinho grande anima, cruza pose sem corte, aceno roda e para, listas ficam paradas e reduzir movimento desliga', { skip: !hasChrome, timeout: 600000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-mascot-web-'));
  const ui = join(directory, 'ui');
  await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], { cwd: new URL('../mobile', import.meta.url).pathname, timeout: 400000, maxBuffer: 1 << 26 });

  const selection = { model: 'test', reasoningEffort: 'low' };
  const codex = {
    status: async () => ({ available: true, loggedIn: true }),
    models: async () => [{ ...selection, displayName: 'Test', isDefault: true, efforts: ['low'], defaultEffort: 'low' }],
    limits: async () => ({ plan: 'plus', windows: [] })
  };
  let releaseReply = null;
  const app = await createSupervisor({
    directory: join(directory, 'sup'),
    port: 0,
    codex,
    execute: async () => {
      await new Promise(resolve => { releaseReply = resolve; });
      return { text: 'Pronto!', ...selection };
    }
  });
  const chief = await app.rpc('bot.create', { name: 'Pipo', isChief: true, ...selection });
  const helper = await app.rpc('bot.create', { name: 'Clara', ...selection });
  await app.rpc('person.update', { name: 'Augusto' });
  await app.rpc('device.timezone', { timeZone: 'UTC' });
  await app.rpc('initiative.set', { quietOn: false });

  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' };
  const web = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    let file = normalize(join(ui, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ui) || !existsSync(file) || !statSync(file).isFile()) file = join(ui, 'index.html');
    let body = await readFile(file);
    if (file.endsWith('index.html')) {
      body = Buffer.from(body.toString('utf8').replace('<head>', `<head><script>window.MYBOTS_DESKTOP=${JSON.stringify({ port: app.port, token: app.token })}</script>`));
    }
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }).end(body);
  }).listen(0, '127.0.0.1');
  await new Promise(resolve => web.on('listening', resolve));

  const { chromium } = createRequire(new URL('../pc/package.json', import.meta.url))('playwright-core');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox'] });
  t.after(async () => {
    await browser.close();
    web.close();
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(version => { try { localStorage.setItem('mybots.seenVersion', version); } catch {} }, APP_VERSION);
  await page.goto(`http://127.0.0.1:${web.address().port}/`);

  // 1. Big mascot in ChiefHero starts idle ('parado') and animates, while small list mascots stay still.
  await page.getByText('Conectado', { exact: true }).first().waitFor({ timeout: 40000 });
  const heroMascot = page.locator('[data-mascot-pose="parado"][data-mascot-animated="true"]').first();
  await heroMascot.waitFor();
  assert.equal(await page.locator('[data-mascot-animated="false"]').count() >= 1, true, 'bichinhos pequenos na barra ficam parados');

  const sampleTransforms = async locator => page.evaluate(async el => {
    const target = el.firstElementChild || el;
    const vals = [];
    for (let i = 0; i < 6; i++) {
      vals.push(getComputedStyle(target).transform);
      await new Promise(r => setTimeout(r, 80));
    }
    return vals;
  }, await heroMascot.elementHandle());

  const idleSamples = await sampleTransforms(heroMascot);
  assert.ok(new Set(idleSamples).size > 1, `animação parado deve mover transform (amostras: ${idleSamples.join(', ')})`);

  // 2. Trigger waiting approval -> smooth crossfade from parado -> acenando, written "Esperando você", animation runs and stops!
  await page.evaluate(() => {
    window.__crossfadeSeen = false;
    window.__crossfadeObs = [];
    for (const el of document.querySelectorAll('[data-mascot-pose="parado"][data-mascot-animated="true"]')) {
      const obs = new MutationObserver(() => {
        if (el.querySelectorAll('img').length >= 2) window.__crossfadeSeen = true;
      });
      obs.observe(el, { childList: true, subtree: true });
      window.__crossfadeObs.push(obs);
    }
  });

  // The task is another bot's: a message in the Chief's conversation would take the big mascot of the empty screen away.
  const task = app.db.enqueue(helper.id, crypto.randomUUID(), 'Enviar', selection);
  const approvalId = crypto.randomUUID();
  app.db.run("INSERT INTO approvals VALUES(?,?,?,'pending',?)", approvalId, task.id, 'h1', JSON.stringify({ botId: chief.id, title: 'Enviar e-mail', summary: 'Confirmar envio', expiresAt: new Date(Date.now() + 300000).toISOString() }));
  // Written straight to the database: this makes the window read the state again, with the approval in it.
  await app.rpc('initiative.set', { quietOn: false });

  await page.getByText('Esperando você', { exact: true }).first().waitFor({ timeout: 45000 });
  const wavingMascot = page.locator('[data-mascot-pose="acenando"][data-mascot-animated="true"]').first();
  await wavingMascot.waitFor();
  assert.equal(await page.evaluate(() => { for (const o of window.__crossfadeObs || []) o.disconnect(); return window.__crossfadeSeen; }), true, 'troca de pose cruza as imagens sem corte');

  // Immediately after entering waiting, animation is running and transform changes
  const waveHandle = await wavingMascot.elementHandle();
  const waveRunningSamples = await page.evaluate(async el => {
    const target = el.firstElementChild || el;
    const vals = [];
    for (let i = 0; i < 6; i++) {
      vals.push(getComputedStyle(target).transform);
      await new Promise(r => setTimeout(r, 75));
    }
    return vals;
  }, waveHandle);
  assert.ok(new Set(waveRunningSamples).size > 1, `aceno deve rodar (amostras: ${waveRunningSamples.join(', ')})`);

  // Wait for finite wave cycles (~2s) to finish -> animating becomes false and transform stops changing
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-mascot-pose="acenando"]');
    return el && el.getAttribute('data-mascot-animating') === 'false';
  }, { timeout: 6000 });
  const waveStoppedSamples = await page.evaluate(async el => {
    const target = el.firstElementChild || el;
    const vals = [];
    for (let i = 0; i < 5; i++) {
      vals.push(getComputedStyle(target).transform);
      await new Promise(r => setTimeout(r, 80));
    }
    return vals;
  }, await page.locator('[data-mascot-pose="acenando"]').first().elementHandle());
  assert.equal(new Set(waveStoppedSamples).size, 1, `aceno deve parar depois dos ciclos (amostras: ${waveStoppedSamples.join(', ')})`);

  // 3. Resolve approval -> quiet hours sleeping ('dormindo até ...' + 'z') -> visibility hidden stops -> reduced motion stops
  app.db.run("UPDATE approvals SET state='approved' WHERE id=?", approvalId);
  app.db.run("UPDATE tasks SET state='done' WHERE id=?", task.id);
  await page.clock.setFixedTime(new Date('2026-12-12T03:00:00Z'));
  await app.rpc('initiative.set', { quietOn: true, quiet: ['22:00', '07:00'] });
  await page.getByText('dormindo até 7h', { exact: true }).first().waitFor({ timeout: 15000 });
  const sleepMascot = page.locator('[data-mascot-pose="dormindo"][data-mascot-animated="true"]').first();
  await sleepMascot.waitFor();
  assert.ok((await sleepMascot.innerText()).includes('z'), 'bichinho dormindo mostra z discreto');

  // Turn off quiet hours -> back to parado
  await app.rpc('initiative.set', { quietOn: false });
  await page.locator('[data-mascot-pose="parado"][data-mascot-animated="true"]').first().waitFor({ timeout: 15000 });

  // Simulate background/hidden tab -> animation loops stop
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-mascot-pose="parado"]');
    return el && el.getAttribute('data-mascot-animating') === 'false';
  }, { timeout: 5000 });
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.locator('[data-mascot-pose="parado"][data-mascot-animating="true"]').first().waitFor({ timeout: 5000 });

  // Reduce motion stops animation
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-mascot-pose="parado"]');
    return el && el.getAttribute('data-mascot-animating') === 'false';
  }, { timeout: 5000 });
  const reducedSamples = await page.evaluate(async el => {
    const target = el.firstElementChild || el;
    const vals = [];
    for (let i = 0; i < 4; i++) {
      vals.push(getComputedStyle(target).transform);
      await new Promise(r => setTimeout(r, 80));
    }
    return vals;
  }, await page.locator('[data-mascot-pose="parado"]').first().elementHandle());
  assert.equal(new Set(reducedSamples).size, 1, 'reduzir movimento congela a animação');
});

test('as animações do bichinho não seguram a fila de interações (listas e telas que esperam o fim das interações)', () => {
  const src = readFileSync(new URL('../mobile/Mascot.js', import.meta.url), 'utf8');
  const timings = src.match(/Animated\.timing\([^)]*\)/g) || [];
  assert.ok(timings.length > 0);
  for (const call of timings) assert.match(call, /isInteraction: false/, call);
});
