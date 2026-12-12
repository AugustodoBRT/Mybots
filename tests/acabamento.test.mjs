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
import { randomUUID } from 'node:crypto';
import { WebSocket } from '../supervisor/node_modules/ws/wrapper.mjs';
import { createSupervisor } from '../supervisor/index.mjs';
import { createNode } from '../pc/server.mjs';
import { pairWithComputer, remoteSocketClass } from '../mobile/pc-client.js';
import { SupervisorClient } from '../mobile/supervisor-client.js';
import { APP_VERSION } from '../mobile/changelog.js';

const run = promisify(execFile);
const hasChrome = existsSync('/usr/bin/google-chrome-stable');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

test('movimento reduzido e animações em loop respeitam acessibilidade', () => {
  const mascot = readFileSync(new URL('../mobile/Mascot.js', import.meta.url), 'utf8');
  const voice = readFileSync(new URL('../mobile/components/VoiceSheet.js', import.meta.url), 'utf8');
  const drawer = readFileSync(new URL('../mobile/components/Drawer.js', import.meta.url), 'utf8');
  const motion = readFileSync(new URL('../mobile/components/Motion.js', import.meta.url), 'utf8');
  const desktop = readFileSync(new URL('../mobile/desktop.js', import.meta.url), 'utf8');

  assert.match(mascot, /isInteraction:\s*false/);
  assert.match(voice, /isInteraction:\s*false/);
  assert.match(voice, /useReducedMotion/);
  assert.match(drawer, /prefers-reduced-motion|isReduceMotionEnabled/);
  assert.match(motion, /isReduceMotionEnabled/);
  assert.match(desktop, /prefers-reduced-motion:\s*reduce/);
});

async function seed(rpcFn, db, tools) {
  await rpcFn('person.update', { name: 'Augusto', theme: 'dark' });
  const chief = await rpcFn('bot.create', {
    name: 'Pipo',
    isChief: true,
    instructions: 'Coordena sua rotina e o time de bots.',
    access: 'ask',
    model: 'test',
    reasoningEffort: 'low',
    face: { seed: 'Pipo', color: '#7EE2B8' }
  });
  const clara = await rpcFn('bot.create', {
    name: 'Clara',
    instructions: 'Organiza matérias e prazos.',
    access: 'ask',
    model: 'test',
    reasoningEffort: 'low',
    face: { seed: 'Clara', color: '#8AB6FF' }
  });
  const room = await rpcFn('room.create', { name: 'Faculdade', botIds: [chief.id, clara.id] });
  if (db && tools) {
    const now = new Date().toISOString();
    db.appendMessage(chief.id, { id: randomUUID(), role: 'user', createdAt: now, text: 'Bom dia, Pipo!', status: 'complete' });
    db.appendMessage(chief.id, { id: randomUUID(), role: 'assistant', createdAt: now, text: 'Tudo certo por aqui.', status: 'complete' });
    db.appendMessage(clara.id, { id: randomUUID(), role: 'assistant', createdAt: now, text: 'Oi! Já revisei a lista.', status: 'complete' });
    tools.routines.create(chief.id, { title: 'Resumo da manhã', instructions: 'Ler agenda.', trigger: { type: 'daily', time: '08:00', days: [1, 2, 3, 4, 5] } });
  } else {
    await rpcFn('chat.send', { botId: chief.id, requestId: randomUUID(), text: 'Bom dia, Pipo!' });
    await rpcFn('chat.send', { botId: clara.id, requestId: randomUUID(), text: 'Oi Clara!' });
  }
  await rpcFn('goal.create', { area: 'carreira', title: 'Fechar Cálculo II', progress: 'Em dia', nextStep: 'Revisar', nextDate: '2026-12-18' });
  await rpcFn('memory.save', { topic: 'about', text: 'Prefere resumos diretos.' });
  return { chief, clara, room };
}

async function auditScreen(page, screenName) {
  await page.waitForTimeout(260);
  const report = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const docOverflow = document.documentElement.scrollWidth > vw + 1;
    const unlabeled = [];
    const smallTargets = [];

    const visible = el => {
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
    };

    const selector = '[role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], button, a, input, textarea';
    for (const el of document.querySelectorAll(selector)) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= vw * 0.9 && r.height >= vh * 0.9) continue;
      const aria = (el.getAttribute('aria-label') || '').trim();
      const txt = (el.innerText || el.textContent || '').trim();
      const ph = (el.getAttribute('placeholder') || '').trim();
      if (!aria && !txt && !ph) {
        unlabeled.push({ tag: el.tagName, role: el.getAttribute('role') });
      }
      if (r.width < 43.5 || r.height < 43.5) {
        smallTargets.push({ label: aria || txt || ph || '(sem rótulo)', role: el.getAttribute('role') || el.tagName, w: Math.round(r.width), h: Math.round(r.height) });
      }
    }
    return { docOverflow, scrollWidth: document.documentElement.scrollWidth, clientWidth: vw, unlabeled, smallTargets };
  });

  assert.equal(report.docOverflow, false, `${screenName}: sem rolagem horizontal (${report.scrollWidth} > ${report.clientWidth})`);
  assert.deepEqual(report.unlabeled, [], `${screenName}: botões sem rótulo`);
  assert.deepEqual(report.smallTargets, [], `${screenName}: alvos menores que 44px: ${JSON.stringify(report.smallTargets)}`);
}

test('Chromium: telas no computador e celular sem rolagem horizontal, botões rotulados e alvos >= 44 px nos dois temas', { skip: !hasChrome, timeout: 600000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mybots-acabamento-'));
  const ui = join(dir, 'ui');
  await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], {
    cwd: new URL('../mobile', import.meta.url).pathname,
    timeout: 400000,
    maxBuffer: 1 << 26
  });

  const selection = { model: 'test', reasoningEffort: 'low' };
  const model = { ...selection, provider: 'codex', displayName: 'GPT-5', isDefault: true, efforts: ['low', 'medium'], defaultEffort: 'low' };
  const codex = {
    status: async () => ({ available: true, loggedIn: true }),
    models: async () => [model],
    limits: async () => ({ plan: 'plus', windows: [{ key: 'five_hour', used: 25, resetsAt: Date.now() + 3600000 }] })
  };

  const deskSup = await createSupervisor({ directory: join(dir, 'desk'), port: 0, codex, execute: async () => ({ text: 'Ok!', ...selection }) });
  await seed((m, p) => deskSup.rpc(m, p), deskSup.db, deskSup.tools);

  const phoneNode = await createNode({
    directory: join(dir, 'phone'),
    projects: join(dir, 'projects'),
    port: 0,
    uiPort: 0,
    host: '127.0.0.1',
    advertise: () => ['127.0.0.1'],
    discoveryPort: 0,
    relay: null,
    sync: false,
    execute: async () => ({ text: 'Ok!', ...selection }),
    status: async () => ({ connections: { codex: { available: true, loggedIn: true, message: '' } }, models: [model], limits: { plan: 'plus', windows: [] } }),
    desktop: { indicate: async () => async () => {}, command: async () => ({}) },
    browser: { command: async () => ({}), configure() {}, close: async () => {} },
    local: { port: 0, env: { PATH: '/nonexistent' } },
    log: () => {}
  });
  await phoneNode.local().ready();
  const seedPhone = { id: 'seed-1', name: 'Seed' };
  const { target: seedTarget } = await pairWithComputer(WebSocket, phoneNode.pairing().link, seedPhone);
  const seedClient = new SupervisorClient({ WebSocketClass: remoteSocketClass(WebSocket, () => ({ target: seedTarget, phone: seedPhone })) });
  await seedClient.connect({ port: 0, token: 'canal' });
  await seed((m, p) => seedClient.call(m, p), null, null);
  await new Promise(r => setTimeout(r, 400));
  seedClient.close();

  const serve = inject => createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = normalize(join(ui, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ui) || !existsSync(file) || !statSync(file).isFile()) file = join(ui, 'index.html');
    let body = await readFile(file);
    if (inject && file.endsWith('index.html')) {
      body = Buffer.from(body.toString('utf8').replace('<head>', `<head><script>${inject}</script>`));
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' }).end(body);
  }).listen(0, '127.0.0.1');

  const deskWeb = serve(`window.MYBOTS_DESKTOP=${JSON.stringify({ port: deskSup.port, token: deskSup.token })}`);
  const phoneWeb = serve(null);
  await Promise.all([
    new Promise(r => deskWeb.on('listening', r)),
    new Promise(r => phoneWeb.on('listening', r))
  ]);

  const { chromium } = createRequire(new URL('../pc/package.json', import.meta.url))('playwright-core');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox'] });

  t.after(async () => {
    await browser.close();
    deskWeb.close();
    phoneWeb.close();
    await deskSup.close();
    await phoneNode.close();
    await rm(dir, { recursive: true, force: true });
  });

  // Desktop: 1440x900 and 1024x768 in dark and light themes
  for (const [vpName, vp] of [['1440', { width: 1440, height: 900 }], ['1024', { width: 1024, height: 768 }]]) {
    for (const theme of ['dark', 'light']) {
      await deskSup.rpc('person.update', { theme });
      const page = await browser.newPage({ viewport: vp });
      await page.emulateMedia({ reducedMotion: theme === 'light' ? 'reduce' : 'no-preference' });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
      await page.goto(`http://127.0.0.1:${deskWeb.address().port}/`);
      await page.getByLabel('Conversar com Pipo, o Chefe').first().waitFor({ timeout: 40000 });
      await auditScreen(page, `pc-${vpName}-${theme}-inicio`);

      await page.getByLabel('Conversar com Pipo, o Chefe').first().click();
      await page.getByLabel('Sua mensagem').waitFor();
      await auditScreen(page, `pc-${vpName}-${theme}-conversa-chefe`);

      await page.getByLabel('Conversar com Clara').first().click();
      await page.getByRole('tab', { name: /Clara/ }).waitFor();
      await auditScreen(page, `pc-${vpName}-${theme}-conversa-bot`);

      const areas = vpName === '1440'
        ? ['Hoje', 'Computador', 'Meu bot', 'Bots', 'Salas', 'Memória', 'Rotinas', 'Notificações', 'Atividade', 'Aprovações', 'Feed', 'Ideias', 'Metas', 'Biblioteca', 'Carteira', 'Ajustes']
        : ['Hoje', 'Salas', 'Atividade', 'Ajustes'];
      for (const area of areas) {
        await page.getByLabel(area, { exact: true }).first().click();
        await auditScreen(page, `pc-${vpName}-${theme}-${area}`);
      }

      if (vpName === '1440') {
        await page.getByLabel('Buscar', { exact: true }).first().click();
        await page.getByLabel('Buscar em tudo').waitFor();
        await auditScreen(page, `pc-${vpName}-${theme}-busca`);
        await page.keyboard.press('Escape');
      }
      assert.deepEqual(errors, [], `pc-${vpName}-${theme} sem erros no console`);
      await page.close();
    }
  }

  // Mobile: 390x844 in dark and light themes
  for (const theme of ['dark', 'light']) {
    const client = new SupervisorClient({ WebSocketClass: remoteSocketClass(WebSocket, () => ({ target: seedTarget, phone: seedPhone })) });
    await client.connect({ port: 0, token: 'canal' });
    await client.call('person.update', { theme });
    client.close();

    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.emulateMedia({ reducedMotion: theme === 'light' ? 'reduce' : 'no-preference' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(v => { try { localStorage.setItem('mybots.seenVersion', v); } catch {} }, APP_VERSION);
    const link = phoneNode.pairing().link;
    await page.goto(`http://127.0.0.1:${phoneWeb.address().port}/#p=${encodeURIComponent(link)}`);
    await page.getByLabel('Sua mensagem').waitFor({ timeout: 40000 });
    await page.waitForTimeout(1600);
    await auditScreen(page, `cel-${theme}-conversa`);

    for (const tab of ['Hoje', 'Computador', 'Meu bot']) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      await auditScreen(page, `cel-${theme}-${tab}`);
    }

    await page.getByLabel(/Abrir o menu/).first().click();
    await auditScreen(page, `cel-${theme}-menu`);

    for (const [label, backLabel] of [
      ['Seus bots', 'Voltar'],
      ['Metas', 'Voltar'],
      ['Ideias', 'Voltar'],
      ['Buscar', 'Fechar busca'],
      ['Memória', 'Voltar'],
      ['Biblioteca', 'Voltar'],
      ['Rotinas', 'Voltar'],
      ['Notificações', 'Voltar'],
      ['Atividade', 'Voltar'],
      ['Ajustes', 'Fechar os ajustes']
    ]) {
      await page.getByRole('button', { name: label, exact: true }).last().click();
      await auditScreen(page, `cel-${theme}-${label}`);
      await page.getByLabel(backLabel).last().click();
      await page.getByLabel(/Abrir o menu/).last().click();
    }
    await page.getByLabel('Fechar o menu').last().click();
    assert.deepEqual(errors, [], `cel-${theme} sem erros no console`);
    await page.close();
  }
});
