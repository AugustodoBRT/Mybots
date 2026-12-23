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
import { PHONE_PALETTES } from '../mobile/palettes.js';
import { createSupervisor } from '../supervisor/index.mjs';
import { APP_VERSION } from '../mobile/changelog.js';
import { FACE_COLORS } from '../lib/mimo.mjs';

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

test('Onboarding segue as regras de interface em português e sem referências soltas', () => {
  const parser = require('@babel/parser'), traverse = require('@babel/traverse').default;
  const globals = new Set(['undefined','require','console','setTimeout','clearTimeout','setInterval','clearInterval','fetch','AbortController','globalThis','process','window','navigator','URL','WebSocket','FileReader','requestAnimationFrame','cancelAnimationFrame','__DEV__']);
  const code = readFileSync(new URL('../mobile/components/Onboarding.js', import.meta.url), 'utf8');
  const ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
  const missing = new Set();
  traverse(ast, { ReferencedIdentifier(path) { if (!path.scope.hasBinding(path.node.name) && !globals.has(path.node.name)) missing.add(path.node.name); } });
  assert.deepEqual([...missing], [], 'Onboarding.js sem identificadores soltos');

  const ENGLISH = /\b(Loading|Cancel|Save|Settings|Search|Delete|Close|Back|Next|Send|Edit|Profile|Wallet|Activity|Message|Actions|Overlay|Approval|Transaction|Command Bar|Online|Offline|Submit|Remove|Add|Skip|Welcome|Finish)\b/;
  const shown = [...code.matchAll(/>([^<>{}=]*[A-Za-zÀ-ú][^<>{}=]*)</g)].map(match => match[1].trim()).filter(Boolean)
    .concat([...code.matchAll(/(?:label|title|placeholder|accessibilityLabel|subtitle)="([^"]+)"/g)].map(match => match[1]));
  for (const text of shown) assert.ok(!ENGLISH.test(text), `Texto em inglês: "${text}"`);
  assert.ok(!/textTransform:\s*'uppercase'/.test(code));
  assert.ok(!/[{,]\s*letterSpacing:\s*0\.[5-9]/.test(code));
  assert.ok(!/LinearGradient|RadialGradient/.test(code));
});

function loadOnboardingHarness({ desktopMode = false, remote = false, reduceMotion = false, nativePermMocks = {} } = {}) {
  const presses = {}, inputs = {}, switches = {}, calls = [], seenSaved = [];
  const stateValues = []; let cursor = 0;
  let root = null;
  const host = tag => ({ children, accessibilityRole, accessibilityLabel, accessibilityState, style, contentContainerStyle, onPress, onChangeText, onValueChange, value, keyboardShouldPersistTaps, showsVerticalScrollIndicator, numberOfLines, disabled, ...rest }) => {
    if (onPress && accessibilityLabel && !disabled) presses[accessibilityLabel] = onPress;
    if (onChangeText && accessibilityLabel) inputs[accessibilityLabel] = onChangeText;
    if (onValueChange && accessibilityLabel) switches[accessibilityLabel] = onValueChange;
    return React.createElement(tag, { role: accessibilityRole, 'aria-label': accessibilityLabel, 'aria-selected': accessibilityState?.selected, value, disabled, ...rest }, children);
  };
  const C = { ...PHONE_PALETTES.dark, chrome: '#08090A' };
  const themeMod = {
    C,
    F: { r: 'r', m: 'm', s: 's', b: 'b', x: 'x' },
    HUES: { green: '#34C9A8' },
    themed: factory => new Proxy({}, { get: (_, key) => factory()[key] }),
    Icon: ({ name }) => React.createElement('i', { 'data-icon': name }),
    hueOf: () => '#34c9a8'
  };
  const desktopMod = { desktop: desktopMode ? { port: 1, token: 't' } : null, native: null, pwa: false };
  const rn = {
    View: host('div'),
    Text: host('span'),
    Pressable: host('button'),
    ScrollView: host('main'),
    TextInput: host('input'),
    Switch: ({ accessibilityLabel, value, onValueChange }) => {
      if (onValueChange && accessibilityLabel) switches[accessibilityLabel] = onValueChange;
      return React.createElement('input', { type: 'checkbox', 'aria-label': accessibilityLabel, checked: Boolean(value), readOnly: true });
    },
    Modal: ({ visible, children }) => visible ? React.createElement('dialog', null, children) : null,
    Animated: {
      View: host('div'),
      Value: class { constructor(v) { this.v = v; } setValue(v) { this.v = v; } interpolate() { return 0; } },
      timing: () => ({ start: cb => cb?.({ finished: true }), stop() {} }),
      spring: () => ({ start() {}, stop() {} }),
      createAnimatedComponent: comp => comp
    },
    Easing: { bezier: () => x => x },
    AccessibilityInfo: { isReduceMotionEnabled: async () => reduceMotion, addEventListener: () => ({ remove() {} }) },
    Vibration: { vibrate() {} },
    AppState: { addEventListener: () => ({ remove() {} }) },
    Platform: { OS: desktopMode ? 'web' : 'android' }
  };
  const nativeMod = {
    nativeAvailable: !desktopMode,
    embeddedEnabled: () => !desktopMode && !remote,
    botNotificationStatus: async () => nativePermMocks.notices || { enabled: false, channelBlocked: false },
    notificationPermission: async () => nativePermMocks.askNotice || { status: 'granted' },
    openNotificationSettings: async () => {},
    notificationAccess: async () => Boolean(nativePermMocks.listener),
    openNotificationAccess: async () => {},
    keepAliveStatus: async () => nativePermMocks.alive || { enabled: false, batteryUnrestricted: false, exactAlarms: false, backgroundRestricted: false },
    setKeepAlive: async () => {},
    openPowerSettings: async () => {},
    phoneAccess: async () => nativePermMocks.phoneCtrl || { enabled: false, connected: false }
  };
  // Controlled React hook harness for multi-step stateful testing without DOM mounting.
  const hookReact = {
    ...React,
    useState(init) {
      const idx = cursor++;
      if (!(idx in stateValues)) stateValues[idx] = typeof init === 'function' ? init() : init;
      return [stateValues[idx], v => { stateValues[idx] = typeof v === 'function' ? v(stateValues[idx]) : v; }];
    },
    useRef(init) {
      const idx = cursor++;
      if (!(idx in stateValues)) stateValues[idx] = { current: init };
      return stateValues[idx];
    },
    useEffect() {},
    useCallback(fn) { return fn; }
  };
  const load = (file, deps) => {
    const exports = {};
    runInNewContext(compile(file), { exports, require: name => deps[name], setTimeout, clearTimeout, globalThis: {} });
    return exports;
  };
  const motionMod = load('components/Motion.js', { react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn, '../desktop': desktopMod });
  const kitMod = load('components/kit.js', { react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn, '../theme': themeMod, '../styles': { TOP: 0 }, '../desktop': desktopMod,
    './PhoneTop': { PhoneTab: React.createContext(null), PageTitle: ({ children }) => React.createElement('h1', null, children) },
    './Motion': { PressScale: rn.Pressable },
    './ScreenFade': { useEdgeBack() {} },
    './MotionRows': { MotionRows: ({ rows, render }) => rows.map(render) },
  });
  const characterMod = load('components/Character.js', { react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': rn, '../theme': themeMod, '../characters': { useDrawing: () => null }, './Motion': motionMod, './kit': kitMod });
  const onboardingMod = load('components/Onboarding.js', {
    react: hookReact,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': rn,
    '../theme': themeMod,
    '../styles': { BOTTOM: 0, TOP: 0, styles: new Proxy({}, { get: () => ({}) }) },
    '../desktop': desktopMod,
    '../native': nativeMod,
    '../local': { validateBackup: x => x },
    '../../lib/mimo.mjs': { FACE_COLORS },
    '../changelog': { CHANGELOG: [{ version: APP_VERSION }] },
    './shared': { Avatar: ({ bot, mood, size }) => React.createElement('span', { 'data-avatar': bot?.name, 'data-color': bot?.face?.color, 'data-mood': mood, 'data-size': size }), DesktopPair: () => React.createElement('div', null, 'QR'), PROVIDER_NAMES: { codex: 'ChatGPT', claude: 'Claude', agy: 'Gemini', opencode: 'opencode' } },
    './kit': kitMod,
    './Motion': motionMod,
    './Character': characterMod,
    './EmbeddedConnect': { EmbeddedConnect: () => React.createElement('div', null, 'EmbeddedConnect') },
    './Guide': { ComputerAis: () => React.createElement('div', null, 'ComputerAis') },
    './WhatsNew': { saveSeen: v => seenSaved.push(v) }
  });
  const render = props => {
    cursor = 0;
    for (const k of Object.keys(presses)) delete presses[k];
    for (const k of Object.keys(inputs)) delete inputs[k];
    for (const k of Object.keys(switches)) delete switches[k];
    root = renderToStaticMarkup(React.createElement(onboardingMod.Onboarding, props));
    return root;
  };
  return { onboardingMod, render, presses, inputs, switches, calls, seenSaved };
}

test('fluxo completo de primeiro acesso: avança, volta, Pular e cria o Chefe com nome e bichinho escolhidos', async () => {
  const { render, presses, inputs, switches, calls, seenSaved } = loadOnboardingHarness({ desktopMode: false, reduceMotion: true });
  let finishedChief = null, reloaded = 0;
  const props = {
    data: { supervisorConnected: true, bots: [], connections: {}, models: [], initiative: { morningOn: true, morning: '08:00', roundsOn: true, rounds: ['11:00', '15:00', '19:00'], diaryOn: true, diary: '21:30', quietOn: true, quiet: ['22:00', '07:00'] } },
    remote: false,
    call: async (method, params) => { calls.push([method, params]); if (method === 'bot.create') return { id: 'chief-new', ...params }; return {}; },
    reload: async () => { reloaded++; },
    onFinished: chief => { finishedChief = chief; }
  };

  // Step 1: Boas-vindas
  let html = render(props);
  assert.match(html, /Passo 1 de 5/);
  assert.match(html, /Oi! Eu sou o seu bot\./);
  assert.match(html, /data-mood="acenando"/);
  presses['Começar']();

  // Step 2: Seu bichinho
  html = render(props);
  assert.match(html, /Passo 2 de 5/);
  assert.match(html, /Seu bichinho/);
  inputs['Seu nome']('Maria');
  inputs['Nome do seu Chefe']('Bento');
  presses['Cor Violeta']();
  inputs['Como é o seu personagem']('de gorro cinza');
  html = render(props);
  assert.match(html, /Eu me arrumo assim que a gente terminar/, 'ele responde ao que a pessoa descreveu');
  assert.doesNotMatch(html, /Pose Trabalhando/);
  assert.match(html, /data-avatar="Bento"/);
  assert.match(html, /data-color="#B58CFF"/);

  // Back to Step 1 and forward again preserves choices
  presses['Voltar']();
  html = render(props);
  assert.match(html, /Passo 1 de 5/);
  presses['Começar']();
  html = render(props);
  assert.match(html, /Passo 2 de 5/);
  assert.match(html, /data-avatar="Bento"/);
  presses['Continuar']();

  // Step 3: Conectar IA (not connected yet -> Pular works)
  html = render(props);
  assert.match(html, /Passo 3 de 5/);
  assert.match(html, /Cérebro do Bento/);
  assert.ok(presses['Pular'], 'Pular disponível quando não há IA conectada');
  presses['Pular']();

  // Step 4: Quando ele fala
  html = render(props);
  assert.match(html, /Passo 4 de 5/);
  assert.match(html, /Deixar ele te chamar\?/);
  switches['Resumo da noite'](false);
  presses['Silêncio. Das 22:00 às 07:00']();
  render(props);
  inputs['Início do silêncio']('23:00');
  inputs['Fim do silêncio']('08:00');
  presses['Ligar']();

  // Step 5: Permissões (mobile shows all 4 explanations)
  html = render(props);
  assert.match(html, /Passo 5 de 5/);
  assert.match(html, /Só o necessário/);
  assert.match(html, /Notificações/);
  assert.match(html, /Ler notificações/);
  assert.match(html, /Rodar em segundo plano/);
  assert.match(html, /Controlar o celular/);
  await presses['Pronto']();

  const plain = value => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(calls[0]), ['person.update', { name: 'Maria' }]);
  assert.deepEqual(plain(calls[1]), ['initiative.set', { morningOn: true, roundsOn: true, diaryOn: false, quietOn: true, quiet: ['23:00', '08:00'] }]);
  assert.equal(calls[2][0], 'bot.create');
  assert.equal(calls[2][1].name, 'Bento');
  assert.equal(calls[2][1].isChief, true);
  assert.deepEqual(plain(calls[2][1].face), { seed: 'Bento', color: '#B58CFF' });
  assert.deepEqual(plain(calls[3]), ['character.draw', { botId: 'chief-new', text: 'de gorro cinza' }]);
  assert.equal(reloaded, 1);
  assert.equal(finishedChief.id, 'chief-new');
  assert.deepEqual(seenSaved, [APP_VERSION]);
});

test('passo 3 diz que está pronto quando já há uma IA conectada e permite voltar/pular', async () => {
  const { render, presses, calls } = loadOnboardingHarness({ desktopMode: true });
  const props = {
    data: {
      supervisorConnected: true,
      bots: [],
      connections: { claude: { available: true, loggedIn: true } },
      models: [{ provider: 'claude', model: 'sonnet', displayName: 'Claude Sonnet' }]
    },
    call: async (method, params) => { calls.push([method, params]); return { id: 'c1', ...params }; },
    reload: async () => {},
    onFinished: () => {}
  };
  render(props);
  presses['Começar']();
  render(props);
  presses['Pular'](); // skips step 2 with default Pipo
  let html = render(props);
  assert.match(html, /Passo 3 de 5/);
  assert.match(html, /Pronto: Claude conectado\./);
  assert.ok(presses['Continuar'], 'Continuar disponível quando já há IA conectada');
  presses['Continuar']();

  html = render(props);
  assert.match(html, /Passo 4 de 5/);
  presses['Agora não']();

  html = render(props);
  assert.match(html, /Passo 5 de 5/);
  await presses['Pular']();

  assert.deepEqual(JSON.parse(JSON.stringify(calls.find(([m]) => m === 'initiative.set'))), ['initiative.set', { morningOn: false, roundsOn: false, diaryOn: false, quietOn: false }]);
  const created = calls.find(([m]) => m === 'bot.create')[1];
  assert.equal(created.name, 'Pipo');
  assert.equal(created.isChief, true);
  assert.ok(!calls.some(([m]) => m === 'character.draw'), 'sem descrição, fica o bichinho padrão');
});

test('supervisor permite criar o Chefe mesmo antes de conectar uma IA', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mybots-first-sup-'));
  const app = await createSupervisor({
    directory: dir,
    port: 0,
    codex: { status: async () => ({ available: false, loggedIn: false }), models: async () => [] }
  });
  t.after(async () => { await app.close(); await rm(dir, { recursive: true, force: true }); });

  await assert.rejects(app.rpc('bot.create', { name: 'Ajudante' }), /Nenhuma IA conectada/);
  const chief = await app.rpc('bot.create', { name: 'Pipo', isChief: true, face: { seed: 'Pipo', color: '#34C9A8' } });
  assert.equal(chief.isChief, true);
  assert.equal(chief.name, 'Pipo');
  assert.equal(app.state().bots.length, 1);

  await app.rpc('app.reset', { confirmation: 'RESETAR' });
  assert.equal(app.state().bots.length, 0);
});

test('primeiro acesso no Chromium: PC centralizado, cria Chefe, cai na conversa, não repete e volta após reset', { skip: !hasChrome, timeout: 600000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-first-web-'));
  const ui = join(directory, 'ui');
  await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], { cwd: new URL('../mobile', import.meta.url).pathname, timeout: 400000, maxBuffer: 1 << 26 });

  const selection = { model: 'test', reasoningEffort: 'low' };
  const codex = {
    status: async () => ({ available: true, loggedIn: true }),
    models: async () => [{ ...selection, displayName: 'Test', isDefault: true, efforts: ['low'], defaultEffort: 'low' }],
    limits: async () => ({ plan: 'plus', windows: [] })
  };
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.webp': 'image/webp' };

  const startWeb = async (sup) => {
    const web = createServer(async (request, response) => {
      const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
      let file = normalize(join(ui, path === '/' ? 'index.html' : path));
      if (!file.startsWith(ui) || !existsSync(file) || !statSync(file).isFile()) file = join(ui, 'index.html');
      let body = await readFile(file);
      if (file.endsWith('index.html')) {
        body = Buffer.from(body.toString('utf8').replace('<head>', `<head><script>window.MYBOTS_DESKTOP=${JSON.stringify({ port: sup.port, token: sup.token })}</script>`));
      }
      response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }).end(body);
    }).listen(0, '127.0.0.1');
    await new Promise(resolve => web.on('listening', resolve));
    return web;
  };

  const { chromium } = createRequire(new URL('../pc/package.json', import.meta.url))('playwright-core');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox'] });
  const supEmpty = await createSupervisor({ directory: join(directory, 'sup-empty'), port: 0, codex, execute: async () => ({ text: 'Oi!', ...selection }) });
  const supNoAi = await createSupervisor({
    directory: join(directory, 'sup-noai'),
    port: 0,
    codex: { status: async () => ({ available: false, loggedIn: false }), models: async () => [] }
  });
  const supPaired = await createSupervisor({ directory: join(directory, 'sup-paired'), port: 0, codex, execute: async () => ({ text: 'Oi!', ...selection }) });
  await supPaired.rpc('bot.create', { name: 'ChefeJáPronto', isChief: true, ...selection });
  await supPaired.rpc('person.update', { name: 'Augusto' });

  const webEmpty = await startWeb(supEmpty);
  const webNoAi = await startWeb(supNoAi);
  const webPaired = await startWeb(supPaired);
  t.after(async () => {
    await browser.close();
    webEmpty.close();
    webNoAi.close();
    webPaired.close();
    await supEmpty.close();
    await supNoAi.close();
    await supPaired.close();
    await rm(directory, { recursive: true, force: true });
  });

  // 1. Fresh PC without bots shows the 5-step onboarding centered in one column
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(`http://127.0.0.1:${webEmpty.address().port}/`);
  await page.getByText('Oi! Eu sou o seu bot.', { exact: true }).first().waitFor({ timeout: 40000 });
  const box = await page.getByText('Oi! Eu sou o seu bot.', { exact: true }).first().boundingBox();
  assert.ok(box && box.x > 400 && box.x + box.width < 1040, 'fluxo centralizado em uma coluna no PC');

  // Step 1 -> Step 2 -> Back -> Step 2
  await page.getByRole('button', { name: 'Começar' }).click();
  await page.getByLabel('Seu nome').waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Voltar' }).click();
  await page.getByText('Oi! Eu sou o seu bot.', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Começar' }).click();

  // Customize person name, mascot color and Chief name
  await page.getByLabel('Seu nome').fill('Augusto');
  await page.getByLabel('Nome do seu Chefe').fill('Zeca');
  await page.getByRole('radio', { name: 'Cor Violeta' }).click();
  assert.equal(await page.getByRole('button', { name: 'Pose Comemorando' }).count(), 0);
  await page.getByRole('button', { name: 'Continuar' }).click();

  // Step 3: already connected via test Codex
  await page.getByText('Cérebro do Zeca', { exact: true }).first().waitFor();
  await page.getByText(/Pronto: .* conectado\./).first().waitFor();
  await page.getByRole('button', { name: 'Continuar' }).click();

  // Step 4: initiative
  await page.getByText('Deixar ele te chamar?', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Ligar' }).click();

  // Step 5: permissions -> Pronto
  await page.getByText('Só o necessário', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Pronto' }).click();

  // Lands directly in Chief's conversation (ChiefHero)
  await page.getByText(/^(Bom dia|Boa tarde|Boa noite), Augusto\.$/).first().waitFor({ timeout: 20000 });
  await page.getByText('Diga o que precisa: Zeca cuida ou chama quem sabe.', { exact: true }).first().waitFor();
  const createdChief = supEmpty.state().bots.find(b => b.isChief);
  assert.equal(createdChief?.name, 'Zeca');
  assert.equal(createdChief?.face?.color, '#B58CFF');

  // Reloading does NOT show onboarding again
  await page.reload();
  await page.getByText('Diga o que precisa: Zeca cuida ou chama quem sabe.', { exact: true }).first().waitFor({ timeout: 20000 });
  assert.equal(await page.getByText('Oi! Eu sou o seu bot.').count(), 0, 'fluxo não aparece de novo depois de concluir');

  // After app.reset, onboarding returns at step 1
  await supEmpty.rpc('app.reset', { confirmation: 'RESETAR' });
  await page.reload();
  await page.getByText('Oi! Eu sou o seu bot.', { exact: true }).first().waitFor({ timeout: 20000 });

  // 2. PC without connected AI: Pular skips AI/initiative/permissions and still creates the Chefe
  const noAiPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  noAiPage.on('pageerror', e => errors.push(e.message));
  await noAiPage.goto(`http://127.0.0.1:${webNoAi.address().port}/`);
  await noAiPage.getByText('Oi! Eu sou o seu bot.', { exact: true }).first().waitFor({ timeout: 40000 });
  await noAiPage.getByRole('button', { name: 'Começar' }).click();
  await noAiPage.getByRole('button', { name: 'Continuar' }).click();
  await noAiPage.getByText('Cérebro do Pipo', { exact: true }).first().waitFor();
  await noAiPage.getByRole('button', { name: 'Pular' }).click();
  await noAiPage.getByText('Deixar ele te chamar?', { exact: true }).first().waitFor();
  await noAiPage.getByRole('button', { name: 'Pular' }).click();
  await noAiPage.getByText('Só o necessário', { exact: true }).first().waitFor();
  await noAiPage.getByRole('button', { name: 'Pular' }).click();
  await noAiPage.getByText(/^(Bom dia|Boa tarde|Boa noite)/).first().waitFor({ timeout: 20000 });
  assert.equal(supNoAi.state().bots.find(b => b.isChief)?.name, 'Pipo');

  // 3. PC paired with a device that already completed first access does NOT show onboarding
  const pairedPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await pairedPage.addInitScript(version => { try { localStorage.setItem('mybots.seenVersion', version); } catch {} }, APP_VERSION);
  await pairedPage.goto(`http://127.0.0.1:${webPaired.address().port}/`);
  await pairedPage.getByText('Diga o que precisa: ChefeJáPronto cuida ou chama quem sabe.', { exact: true }).first().waitFor({ timeout: 40000 });
  assert.equal(await pairedPage.getByText('Oi! Eu sou o seu bot.').count(), 0, 'PC pareado com celular que já fez primeiro acesso não repete o fluxo');
  assert.deepEqual(errors, [], 'nenhum erro de console ou página');
});
