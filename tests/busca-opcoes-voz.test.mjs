import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { createSupervisor } from '../supervisor/index.mjs';
import { APP_VERSION } from '../mobile/changelog.js';

const run = promisify(execFile);
const hasChrome = existsSync('/usr/bin/google-chrome-stable');
const selection = { model: 'test', reasoningEffort: 'low' };
const codex = {
  status: async () => ({ available: true, loggedIn: true }),
  models: async () => [{ ...selection, displayName: 'Test', isDefault: true, efforts: ['low'], defaultEffort: 'low' }],
  limits: async () => ({ plan: 'plus', windows: [] })
};
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.webp': 'image/webp' };

test('search.all busca em conversas, Biblioteca, rotinas, metas e memória, e respeita escopo e fixadas', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mybots-searchall-'));
  const app = await createSupervisor({ directory: dir, port: null, codex, execute: async () => ({ text: 'Ok.', ...selection }) });
  t.after(async () => { await app.close(); await rm(dir, { recursive: true, force: true }); });

  const chief = await app.rpc('bot.create', { name: 'Chefe', isChief: true, instructions: 'Coordena.', ...selection });
  const ana = await app.rpc('bot.create', { name: 'Ana', instructions: 'Estudos.', ...selection });
  const room = await app.rpc('room.create', { name: 'Grupo Alfa', botIds: [chief.id, ana.id] });

  const m1 = app.db.appendMessage(ana.id, { id: crypto.randomUUID(), role: 'user', text: 'Enviei o Relatório Alfa ontem.', createdAt: '2026-12-09T10:00:00Z', status: 'complete' });
  const m2 = app.db.appendMessage(ana.id, { id: crypto.randomUUID(), role: 'assistant', text: 'Guardei o aviso fixado.', createdAt: '2026-12-09T10:01:00Z', status: 'complete' });
  app.db.appendRoomMessage(room.id, { id: crypto.randomUUID(), role: 'assistant', botId: ana.id, text: 'Nota alfa na sala.', createdAt: '2026-12-09T10:02:00Z', status: 'complete' });
  await app.rpc('message.pin', { messageId: m2.id, pinned: true });

  await app.rpc('notes.write', { path: 'chefe/alfa-nota.md', text: '# Plano Alfa\n\nDetalhes do projeto alfa.', create: true });
  app.tools.attachments.store(ana.id, { name: 'Relatorio-Alfa.pdf', mime: 'application/pdf', bytes: Buffer.from('%PDF') });
  app.tools.routines.create(ana.id, { title: 'Conferir Alfa', instructions: 'Checar entregas alfa.', trigger: { type: 'daily', time: '09:00', days: [1, 2, 3, 4, 5] } });
  await app.rpc('goal.create', { area: 'carreira', title: 'Fechar projeto Alfa', progress: 'Em andamento', nextStep: 'Revisar entrega', nextDate: '2026-12-20' });
  await app.rpc('memory.save', { topic: 'projects', text: 'Trabalhando no relatório alfa semanal' });

  const all = await app.rpc('search.all', { query: 'relatorio alfa' });
  assert.equal(all.chats.length, 1);
  assert.equal(all.chats[0].message.id, m1.id);
  assert.ok(all.library.some(item => item.type === 'file' && item.name === 'Relatorio-Alfa.pdf'));

  const alfa = await app.rpc('search.all', { query: 'alfa' });
  assert.equal(alfa.chats.length, 2, 'acha chat privado e sala');
  assert.ok(alfa.library.some(item => item.type === 'note' && item.path === 'chefe/alfa-nota.md'));
  assert.ok(alfa.library.some(item => item.type === 'file' && item.name === 'Relatorio-Alfa.pdf'));
  assert.equal(alfa.routines.length, 1);
  assert.equal(alfa.goals.length, 1);
  assert.equal(alfa.memory.length, 1);

  const memOnly = await app.rpc('search.all', { query: 'alfa', scope: 'memory' });
  assert.equal(memOnly.chats.length, 0);
  assert.equal(memOnly.library.length, 0);
  assert.equal(memOnly.memory.length, 1);

  const pinned = await app.rpc('search.all', { query: '', pinned: true });
  assert.equal(pinned.chats.length, 1);
  assert.equal(pinned.chats[0].message.id, m2.id);
});

test('message.react e message.delete funcionam em chats e salas, sem apagar a memória', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mybots-msgopts-'));
  const app = await createSupervisor({ directory: dir, port: null, codex, execute: async () => ({ text: 'Ok.', ...selection }) });
  t.after(async () => { await app.close(); await rm(dir, { recursive: true, force: true }); });

  const botA = await app.rpc('bot.create', { name: 'BotA', instructions: 'Teste.', ...selection });
  const botB = await app.rpc('bot.create', { name: 'BotB', instructions: 'Teste.', ...selection });
  const room = await app.rpc('room.create', { name: 'Sala', botIds: [botA.id, botB.id] });

  const msg = app.db.appendMessage(botA.id, { id: crypto.randomUUID(), role: 'assistant', text: 'Resposta importante para lembrar.', createdAt: '2026-12-09T11:00:00Z', status: 'complete' });
  const roomMsg = app.db.appendRoomMessage(room.id, { id: crypto.randomUUID(), role: 'user', text: 'Oi sala!', createdAt: '2026-12-09T11:01:00Z', status: 'complete' });
  await app.rpc('memory.save', { topic: 'about', text: 'Fato aprendido antes de apagar a mensagem' });

  const events = [];
  const prevListener = app.db.listener;
  app.db.listen((event, data) => { events.push({ event, ...data }); prevListener?.(event, data); });

  const reacted = await app.rpc('message.react', { messageId: msg.id, emoji: '❤️' });
  assert.equal(reacted.reaction, '❤️');
  assert.equal(app.db.page({ botId: botA.id }).messages[0].reaction, '❤️');

  const cleared = await app.rpc('message.react', { messageId: msg.id, emoji: null });
  assert.equal(cleared.reaction, null);
  assert.equal(app.db.page({ botId: botA.id }).messages[0].reaction, undefined);

  const roomReacted = await app.rpc('message.react', { messageId: roomMsg.id, emoji: '👍' });
  assert.equal(roomReacted.reaction, '👍');

  await app.rpc('message.delete', { messageId: msg.id });
  assert.equal(app.db.page({ botId: botA.id }).messages.length, 0);
  assert.equal((await app.rpc('chat.search', { query: 'importante' })).results.length, 0, 'FTS5 atualizado após apagar');
  assert.ok(events.some(e => e.event === 'message.deleted' && e.messageId === msg.id));

  // Deleting a message in the app never erases learned memory.
  const mem = await app.rpc('memory.get', {});
  assert.ok(mem.topics.some(topic => topic.lines.some(line => line.text.includes('Fato aprendido'))));

  await app.rpc('message.delete', { messageId: roomMsg.id });
  assert.equal(app.db.page({ roomId: room.id }).messages.length, 0);
  await assert.rejects(app.rpc('message.delete', { messageId: crypto.randomUUID() }), /Mensagem não encontrada/);
});

test('VoiceSheet e Composer: bichinho ouvindo, onda, texto aparecendo, enviar e cancelar', async () => {
  const mobilePkg = createRequire(new URL('../mobile/package.json', import.meta.url));
  const React = mobilePkg('react');
  const { renderToStaticMarkup } = mobilePkg('react-dom/server');
  const babel = mobilePkg('@babel/core');

  const compile = file => babel.transformSync(readFileSync(new URL('../mobile/' + file, import.meta.url), 'utf8'), {
    babelrc: false, configFile: false,
    plugins: [[mobilePkg('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], mobilePkg('@babel/plugin-transform-modules-commonjs')]
  }).code;

  const host = tag => ({ children, accessibilityLabel, accessibilityRole, ...rest }) =>
    React.createElement(tag, { ...(accessibilityLabel ? { 'aria-label': accessibilityLabel } : {}), ...(accessibilityRole ? { role: accessibilityRole } : {}), ...(rest.style ? { 'data-style': JSON.stringify(rest.style) } : {}) }, children);
  const rn = {
    View: host('div'), Text: host('span'), Pressable: host('button'), Modal: ({ visible, children }) => visible ? React.createElement('dialog', null, children) : null,
    Animated: { View: host('div'), Value: class { constructor(v) { this.v = v; } setValue() {} interpolate() { return 0; } }, timing: () => ({ start() {}, stop() {} }), loop: () => ({ start() {}, stop() {} }), sequence: () => ({}) },
    Easing: { inOut: f => f, sin: x => x },
    AccessibilityInfo: { isReduceMotionEnabled: async () => false, addEventListener: () => ({ remove() {} }) }
  };

  const theme = { C: { bg: '#0C0D0E', surface: '#18191B', surface2: '#232527', text: '#F4F4F3', text2: '#D0D1D4', muted: '#9A9CA1', accent: '#7EE2B8', accentInk: '#06231A' }, F: { b: 'Bold', m: 'Med' }, Icon: ({ name }) => React.createElement('i', { 'data-icon': name }), themed: factory => factory() };
  const deps = {
    react: React, 'react/jsx-runtime': mobilePkg('react/jsx-runtime'), 'react-native': rn,
    '../theme': theme, '../styles': { TOP: 0 }, '../desktop': { column: {}, desktop: null },
    './BottomSheet': { BottomSheet: ({ visible, children }) => visible ? React.createElement('dialog', null, children) : null },
    './kit': { RoundButton: ({ label, icon }) => React.createElement('button', { 'aria-label': label, 'data-icon': icon }) },
    '../BotAvatar': { __esModule: true, default: ({ bot, size }) => React.createElement('figure', { 'data-bot': bot.name, 'data-size': size }) }
  };
  const exports = {};
  runInNewContext(compile('components/VoiceSheet.js'), { exports, require: name => deps[name], setInterval, clearInterval, globalThis: {} });

  const html = renderToStaticMarkup(React.createElement(exports.VoiceSheet, {
    voice: { text: 'Que horas é a minha aula amanhã?', level: 0.7 },
    bot: { id: 'b1', name: 'Pipo', color: 'green' },
    label: 'Ouvindo…',
    onEdit() {}, onSend() {}, onCancel() {}
  }));

  assert.match(html, /data-bot="Pipo"/, 'mostra o bichinho do bot');
  assert.match(html, /Estou ouvindo…/);
  assert.match(html, /aria-label="Onda de áudio"/);
  assert.match(html, /Que horas é a minha aula amanhã\?/);
  assert.match(html, /aria-label="Enviar mensagem por voz"/);
  assert.match(html, /aria-label="Cancelar ditado"/);
  assert.match(html, /aria-label="Colocar texto na caixa"/);
});

test('Chromium: busca em tudo (Ctrl+Shift+F + barra), rolar até mensagem antiga e opções da mensagem', { skip: !hasChrome, timeout: 600000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-bov-'));
  const ui = join(directory, 'ui');
  await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], { cwd: new URL('../mobile', import.meta.url).pathname, timeout: 400000, maxBuffer: 1 << 26 });

  const app = await createSupervisor({ directory: join(directory, 'sup'), port: 0, codex, execute: async () => ({ text: 'Resposta simulada.', ...selection }) });
  const chief = await app.rpc('bot.create', { name: 'Chefe', isChief: true, instructions: 'Coordena.', ...selection });
  const ana = await app.rpc('bot.create', { name: 'Ana', instructions: 'Estudos.', ...selection });

  // Add an old message (> 45 messages back) so jumping to it tests loading earlier pages and scrolling.
  const baseTime = Date.now() - 60 * 60000;
  app.db.appendMessage(ana.id, { id: crypto.randomUUID(), role: 'assistant', text: 'O documento Alfa antigo já foi arquivado aqui.', createdAt: new Date(baseTime).toISOString(), status: 'complete' });
  for (let i = 1; i <= 46; i++) {
    app.db.appendMessage(ana.id, { id: crypto.randomUUID(), role: i % 2 ? 'user' : 'assistant', text: `Conversa de rotina número ${i}.`, createdAt: new Date(baseTime + i * 60000).toISOString(), status: 'complete' });
  }
  await app.rpc('notes.write', { path: 'chefe/nota-alfa.md', text: '# Notas Alfa\n\nResumo do projeto alfa.', create: true });
  await app.rpc('goal.create', { area: 'carreira', title: 'Entregar relatório alfa', progress: 'Falta revisão', nextStep: 'Mandar PDF', nextDate: '2026-12-22' });
  await app.rpc('memory.save', { topic: 'preferences', text: 'Prefere relatórios alfa em PDF' });
  await app.rpc('person.update', { name: 'Augusto' });

  const web = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    let file = normalize(join(ui, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ui) || !existsSync(file) || !statSync(file).isFile()) file = join(ui, 'index.html');
    let body = await readFile(file);
    if (file.endsWith('index.html')) body = Buffer.from(body.toString('utf8').replace('<head>', `<head><script>window.MYBOTS_DESKTOP=${JSON.stringify({ port: app.port, token: app.token })}</script>`));
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }).end(body);
  }).listen(0, '127.0.0.1');
  await new Promise(resolve => web.on('listening', resolve));

  const { chromium } = createRequire(new URL('../pc/package.json', import.meta.url))('playwright-core');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true, args: ['--no-sandbox'] });
  t.after(async () => { await browser.close(); web.close(); await app.close(); await rm(directory, { recursive: true, force: true }); });

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(version => { try { localStorage.setItem('mybots.seenVersion', version); } catch {} }, APP_VERSION);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });

  await page.goto(`http://127.0.0.1:${web.address().port}/`);
  await page.getByLabel('Buscar bot ou sala (Ctrl+K)').first().waitFor({ timeout: 40000 });

  // Ctrl+K remains the quick bot switcher; Ctrl+Shift+F opens full search.
  await page.keyboard.press('Control+k');
  await page.getByLabel('Buscar e trocar de bot').waitFor();
  await page.keyboard.press('Escape');

  await page.keyboard.press('Control+Shift+f');
  const searchInput = page.getByLabel('Buscar em tudo');
  await searchInput.waitFor();
  await page.getByText('Sugestões', { exact: true }).waitFor();
  await page.getByLabel('Sugestão: Entregar relatório alfa', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Ver mensagens fixadas', { exact: true }).count(), 0);

  await searchInput.fill('alfa');
  for (const group of ['Conversas', 'Arquivos', 'Metas', 'Memória']) {
    await page.getByText(group, { exact: true }).first().waitFor({ timeout: 10000 });
  }
  await page.getByText('nota-alfa', { exact: true }).first().waitFor();
  await page.getByText('Entregar relatório alfa', { exact: true }).first().waitFor();
  await page.getByText('Prefere relatórios alfa em PDF', { exact: true }).first().waitFor();

  // Tapping the old conversation result opens Ana, loads earlier pages and scrolls to the exact message.
  await page.getByLabel(/Abrir mensagem de Ana:.*Alfa antigo/i).first().click();
  await page.getByRole('tab', { name: /Ana/ }).waitFor();
  await page.getByText('O documento Alfa antigo já foi arquivado aqui.', { exact: true }).first().waitFor({ timeout: 15000 });

  // Reopening search with Ctrl+Shift+F shows "alfa" in Recents.
  await page.keyboard.press('Control+Shift+f');
  await page.getByText('Recentes', { exact: true }).waitFor();
  await page.getByLabel('Buscar alfa', { exact: true }).waitFor();
  await page.getByLabel('Fechar busca').click();

  // Message options: hover shows "…", opens react, reply, pin, copy and delete (with confirmation & memory notice).
  const targetBubble = page.locator('[data-desktop-message="assistant"]').filter({ hasText: 'Conversa de rotina número 46.' }).first();
  await targetBubble.hover();
  await targetBubble.getByLabel('Opções da mensagem').click();

  // React with 👍
  await page.getByLabel('Reagir com 👍').click();
  await page.getByLabel('Reação: 👍').first().waitFor();

  // Right-click opens options too -> Pin
  await targetBubble.click({ button: 'right' });
  await page.getByRole('button', { name: 'Fixar', exact: true }).click();
  await page.getByText('Fixada', { exact: true }).first().waitFor();

  // Hover -> "…" -> Responder quotes message in composer
  await targetBubble.hover();
  await targetBubble.getByLabel('Opções da mensagem').click();
  await page.getByRole('button', { name: 'Responder', exact: true }).click();
  const composerValue = await page.getByLabel('Sua mensagem').inputValue();
  assert.match(composerValue, /^> Conversa de rotina número 46\./);

  // Hover -> "…" -> Apagar -> shows app-only confirmation and deletes without erasing memory
  await targetBubble.hover();
  await targetBubble.getByLabel('Opções da mensagem').click();
  await page.getByRole('button', { name: 'Apagar', exact: true }).click();
  await page.getByText('Apagar esta mensagem?', { exact: true }).waitFor();
  await page.getByText(/sai só desta conversa no app.*memória continua salvo/i).waitFor();
  await page.getByLabel('Confirmar apagar mensagem').click();
  await page.waitForFunction(() => !document.body.innerText.includes('Conversa de rotina número 46.'));

  const memAfter = await app.rpc('memory.get', {});
  assert.ok(memAfter.topics.some(topic => topic.lines.some(line => line.text.includes('Prefere relatórios alfa em PDF'))), 'memória continua salva');

  assert.deepEqual(errors.filter(error => !/favicon|Failed to load resource/.test(error)), []);
});
