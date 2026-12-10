// node scripts/medir-desempenho.mjs [--ui /caminho/export-web] [--segundos 3600] [--sem-web]
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { CHANGELOG } from '../mobile/changelog.js';
import { createSupervisor } from '../supervisor/index.mjs';

const selection = { model: 'test', reasoningEffort: 'low' };
const codex = { status: async () => ({ available: true, loggedIn: true }), models: async () => [
  { ...selection, displayName: 'Modelo de teste', isDefault: true, efforts: ['low'], defaultEffort: 'low' },
] };
const message = index => ({
  id: randomUUID(), role: index % 2 ? 'assistant' : 'user', status: 'complete',
  createdAt: new Date(Date.UTC(2026, 9, 1, 0, index)).toISOString(),
  text: `**Mensagem de teste ${index}**\n\nTexto para o histórico da conversa.\n\n| Item | Valor |\n|---|---|\n| Exemplo | ${index} |`,
});
const quantile = (samples, q) => +[...samples].sort((a, b) => a - b)[Math.floor((samples.length - 1) * q)].toFixed(2);

export async function fixture(directory, { port = null, full = false } = {}) {
  const app = await createSupervisor({ directory, port, aiUpdateMs: 0, codex, claude: null, agy: null, opencode: null, execute: async () => ({ ...selection, text: 'Pronto.' }) });
  try {
    const bots = [];
    for (const name of ['Chefe', 'Clara', 'Nico', 'Dora', 'Rui']) bots.push(await app.rpc('bot.create', { name, isChief: name === 'Chefe', ...selection }));
    const rooms = [];
    for (const name of ['Trabalho', 'Estudo', 'Casa']) rooms.push(await app.rpc('room.create', { name, botIds: bots.slice(0, 3).map(bot => bot.id) }));
    app.db.transaction(() => {
      for (const bot of bots) for (let i = 0; i < (!full && bot === bots[1] ? 2000 : 5000); i++) app.db.appendMessage(bot.id, message(i));
      for (const room of rooms) for (let i = 0; i < 3000; i++) app.db.appendRoomMessage(room.id, { ...message(i), botId: bots[0].id });
      for (let i = 0; i < 400; i++) app.db.record('tool_browser', `Consultou a página de exemplo ${i}.`, bots[i % bots.length].id);
    });
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}

export async function measureState(app, params = {}) {
  const start = performance.now();
  let state = await app.rpc('state.get', params);
  const firstMs = +(performance.now() - start).toFixed(2);
  const samples = [];
  for (let i = 0; i < 25; i++) {
    const before = performance.now();
    state = await app.rpc('state.get', params);
    samples.push(performance.now() - before);
  }
  return { state, bytes: Buffer.byteLength(JSON.stringify(state)), firstMs, p50ms: quantile(samples, 0.5), p95ms: quantile(samples, 0.95) };
}

async function measureWeb(app, ui) {
  const { chromium } = createRequire(new URL('../pc/package.json', import.meta.url))('playwright-core');
  const browserPath = process.env.MYBOTS_TEST_BROWSER || '/usr/bin/google-chrome-stable';
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json' };
  const server = createServer(async (request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const file = resolve(ui, '.' + (path === '/' ? '/index.html' : path));
      if (!file.startsWith(ui + '/')) { response.writeHead(404).end(); return; }
      let body = await readFile(file);
      if (path === '/') body = body.toString().replace('<head>', `<head><script>window.MYBOTS_DESKTOP=${JSON.stringify({ port: app.port, token: app.token })}</script>`);
      response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': path === '/' ? 'no-cache' : 'max-age=3600' }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  let browser;
  try {
    await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
    browser = await chromium.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const url = `http://127.0.0.1:${server.address().port}/`;
    const cold = [], warm = [], tabs = [], errors = [];
    let scroll;
    for (let i = 0; i < 5; i++) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.addInitScript(version => localStorage.setItem('mybots.seenVersion', version), CHANGELOG[0].version);
      page.on('pageerror', error => errors.push(error.message));
      const latest = page.getByText('Mensagem de teste 4999', { exact: true });
      let start = performance.now();
      await page.goto(url, { waitUntil: 'commit' });
      await latest.waitFor({ timeout: 15000 });
      cold.push(performance.now() - start);
      start = performance.now();
      await page.reload({ waitUntil: 'commit' });
      await latest.waitFor({ timeout: 15000 });
      warm.push(performance.now() - start);
      for (let j = 0; j < 3; j++) {
        await page.getByRole('button', { name: 'Hoje', exact: true }).click();
        await latest.waitFor({ state: 'hidden' });
        start = performance.now();
        await page.getByRole('button', { name: 'Conversa', exact: true }).click();
        await latest.waitFor();
        tabs.push(performance.now() - start);
      }
      if (i === 0) {
        await page.getByRole('button', { name: 'Conversar com Clara', exact: true }).click();
        const recent = page.getByText('Mensagem de teste 1999', { exact: true });
        await recent.waitFor();
        scroll = await recent.evaluate(async element => {
          let viewport = element.parentElement;
          while (viewport && !['scroll', 'auto'].includes(getComputedStyle(viewport).overflowY)) viewport = viewport.parentElement;
          if (!viewport) throw new Error('A lista de mensagens não rolou.');
          const samples = [];
          let last = performance.now();
          for (let frame = 0; frame < 180; frame++) {
            viewport.scrollTop += 80;
            await new Promise(requestAnimationFrame);
            const now = performance.now();
            samples.push(now - last);
            last = now;
          }
          samples.sort((a, b) => a - b);
          return { quadros: samples.length, p95ms: +samples[170].toFixed(2), quadrosAcimaDe32ms: samples.filter(ms => ms > 32).length,
            deslocamentoPx: viewport.scrollTop, elementos: viewport.querySelectorAll('*').length };
        });
      }
      if (scroll && !scroll.deslocamentoPx) throw new Error('A lista ficou parada durante a medição.');
      await page.close();
    }
    return { frioP50ms: quantile(cold, 0.5), quenteP50ms: quantile(warm, 0.5), voltaDaAbaP50ms: quantile(tabs, 0.5), frio: cold, quente: warm, abas: tabs, rolagem: scroll, erros: [...new Set(errors)] };
  } finally {
    await browser?.close();
    if (server.listening) await new Promise(done => server.close(done));
  }
}

const arg = name => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined;
async function main() {
  const seconds = Number(arg('--segundos') ?? 0);
  if (!Number.isSafeInteger(seconds) || seconds < 0) throw new Error('Informe uma duração inteira em segundos.');
  const directory = await mkdtemp(join(tmpdir(), 'mybots-desempenho-'));
  let app;
  process.env.MYBOTS_ACCOUNTS = join(directory, 'contas');
  try {
    app = await fixture(join(directory, 'supervisor'), { port: process.argv.includes('--sem-web') ? null : 0 });
    const started = performance.now();
    const memory = () => {
      global.gc?.();
      const { rss, heapUsed, external } = process.memoryUsage();
      return { segundos: +((performance.now() - started) / 1000).toFixed(1), rss, heapUsed, external };
    };
    console.log(JSON.stringify({ memoriaInicial: memory(), coletaForcada: Boolean(global.gc) }));
    const lifetime = (async () => {
      while (performance.now() - started < seconds * 1000) {
        await wait(Math.min(60000, Math.max(0, seconds * 1000 - (performance.now() - started))));
        await app.rpc('state.get', { view: 'startup' });
      }
      if (seconds) console.log(JSON.stringify({ memoriaFinal: memory() }));
    })();
    const ui = (async () => {
      if (process.argv.includes('--sem-web')) return;
      const output = resolve(arg('--ui') || join(directory, 'web'));
      if (!existsSync(join(output, 'index.html'))) await promisify(execFile)(process.execPath, ['node_modules/expo/bin/cli', 'export', '--platform', 'web', '--output-dir', output], {
        cwd: fileURLToPath(new URL('../mobile', import.meta.url)), env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' }, maxBuffer: 1 << 24,
      });
      console.log(JSON.stringify({ web: await measureWeb(app, output) }));
    })().catch(error => { console.error(error); process.exitCode = 1; });
    for (const params of [{}, { view: 'startup' }]) {
      const { state: _state, ...result } = await measureState(app, params);
      console.log(JSON.stringify({ stateGet: params.view || 'completo', ...result }));
    }
    const results = await Promise.allSettled([ui, lifetime]);
    for (const result of results) if (result.status === 'rejected') { console.error(result.reason); process.exitCode = 1; }
  } finally {
    await app?.close();
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
