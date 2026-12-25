import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { createSupervisor } from '../supervisor/index.mjs';
import { APP_VERSION } from '../mobile/changelog.js';

const run = promisify(execFile);
const hasChrome = existsSync('/usr/bin/google-chrome-stable');
const selection = { model: 'test', reasoningEffort: 'low' };
const codex = { status: async () => ({ available: true, loggedIn: true }), models: async () => [{ ...selection, displayName: 'Test', isDefault: true, efforts: ['low'], defaultEffort: 'low' }],
  limits: async () => ({ plan: 'plus', windows: [{ key: 'five_hour', used: 32, resetsAt: Date.now() + 3600000 }] }) };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' };

// The computer's window, for real: the exported web app in Chrome, talking to a real supervisor with fake bots.
test('janela do PC: lista, abas, Ctrl+K, Ctrl+N, Ajustes em duas colunas, Atividade em colunas e janela estreita', { skip: !hasChrome, timeout: 600000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-pcwin-')); const ui = join(directory, 'ui');
  await run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ui], { cwd: new URL('../mobile', import.meta.url).pathname, timeout: 400000, maxBuffer: 1 << 26 });
  const app = await createSupervisor({ directory: join(directory, 'sup'), port: 0, codex, execute: async () => ({ text: 'Pronto.', ...selection }) });
  const bots = []; for (const name of ['Atlas', 'Clara', 'Nico']) bots.push(await app.rpc('bot.create', { name, instructions: `Bot ${name}.`, access: 'ask', face: { seed: name }, ...selection }));
  const previewDoc = app.tools.attachments.store(bots[0].id, { name: 'revisao.md', mime: 'text/markdown', bytes: Buffer.from('# Revisão visual\n\nArquivo dentro do app.') });
  const previewImage = app.tools.attachments.store(bots[0].id, { name: 'amostra.png', mime: 'image/png', bytes: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8ncAAAAASUVORK5CYII=', 'base64') });
  const previewVideo = app.tools.attachments.store(bots[0].id, { name: 'previa.webm', mime: 'video/webm', bytes: await readFile(new URL('./fixtures/preview.webm', import.meta.url)) });
  const previewZip = app.tools.attachments.store(bots[0].id, { name: 'projeto.zip', mime: 'application/zip', bytes: Buffer.from('PK archive') });
  app.db.appendMessage(bots[0].id, { id: crypto.randomUUID(), role: 'assistant', createdAt: new Date().toISOString(), text: '[Auto-revisão](revisao.md), [Vídeo](previa.webm) e [Projeto](projeto.zip)', status: 'complete', attachments: [previewDoc, previewImage, previewZip, previewVideo] });
  await app.rpc('person.update', { name: 'Augusto' });
  await app.rpc('initiative.set', { quietOn: false });
// Spend over the last week: a few replies per day for the first two bots, none for the third.
const addUsage = (app, botId, daysAgo, input, cached, output, model = 'gpt-6.1-sol') => { const at = new Date(Date.now() - daysAgo * 86400000).toISOString(); app.db.run('INSERT INTO usage(id,bot_id,task_id,provider,model,input,cached,output,created_at) VALUES(?,?,?,?,?,?,?,?,?)', crypto.randomUUID(), botId, null, 'codex', model, input, cached, output, at); };
  for (let d = 0; d < 7; d++) { addUsage(app, bots[0].id, d, 1e6 * (d + 1), 8e5 * (d + 1), 1e5 * (d % 3 + 1)); addUsage(app, bots[1].id, d, 4e5, 1e5, 2e4); }
  const web = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname); let file = normalize(join(ui, path === '/' ? 'index.html' : path));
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
  // The news window after an update would cover the screen: here the current version counts as already seen.
  await page.addInitScript(version => { try { localStorage.setItem('mybots.seenVersion', version); } catch {} }, APP_VERSION);
  const errors = []; page.on('pageerror', error => errors.push(error.message)); page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const seen = async (text, options = {}) => page.getByText(text, { exact: true }).first().waitFor({ timeout: 40000, ...options });
  await page.goto(`http://127.0.0.1:${web.address().port}/`);

  // Nothing open: the greeting, the day in a sentence and three quiet actions.
  await page.getByText(/^(Bom dia|Boa tarde|Boa noite), Augusto\.$/).first().waitFor({ timeout: 60000 });
  for (const label of ['Novo bot', 'Nova sala', 'Buscar']) await seen(label);
  await page.getByLabel('Buscar (Ctrl+K)').waitFor();
  for (const name of ['Atlas', 'Clara', 'Nico']) await page.getByLabel(`Conversar com ${name}`).first().waitFor();
  for (const label of ['Conversa', 'Hoje', 'Computador', 'Meu bot', 'Biblioteca', 'Rotinas', 'Notificações', 'Ajustes']) await page.getByLabel(label, { exact: true }).first().waitFor();

  // A conversation opens in a tab, with the bot's panel open beside it (like Muse on the web): its state and three tabs.
  await page.getByLabel('Conversar com Atlas').first().click();
  await page.getByRole('tab', { name: /Atlas/ }).waitFor();
  await page.getByLabel('Painel do bot').first().waitFor();
  await page.getByLabel('Recolher painel do bot').waitFor();
  for (const tab of ['Atividade', 'Aprovações', 'Perfil']) await page.getByRole('tab', { name: tab, exact: true }).waitFor();
  await page.getByText(/^(conectado|trabalhando|esperando você|dormindo|esperando o computador)$/).first().waitFor();
  await page.getByLabel('Recolher painel do bot').click();
  await page.waitForFunction(() => !document.querySelector('[aria-label="Recolher painel do bot"]'));
  assert.equal(await page.getByLabel('Voltar', { exact: true }).count(), 0);
  assert.equal(await page.getByLabel('Avançar', { exact: true }).count(), 0);
  await page.getByLabel('Abrir arquivo revisao.md').click();
  await seen('Revisão visual'); await seen('Arquivo dentro do app.');
  if (process.env.MYBOTS_FILE_SCREENSHOT) { await page.waitForTimeout(300); await page.screenshot({ path: process.env.MYBOTS_FILE_SCREENSHOT }); }
  await page.getByLabel('Mostrar código-fonte').click(); await page.getByText('# Revisão visual', { exact: false }).waitFor();
  await page.getByLabel('Fechar prévia').click();
  await page.getByLabel('Imagem amostra.png: abrir, compartilhar ou salvar').click();
  await page.getByRole('img', { name: 'amostra.png', exact: true }).waitFor();
  await page.getByLabel('Ampliar imagem', { exact: true }).click(); await seen('125%');
  await page.keyboard.press('Escape');
  await page.getByLabel('Abrir arquivo previa.webm').click();
  await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2);
  await page.locator('video').evaluate(video => video.play());
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0);
  await page.keyboard.press('Escape');
  await page.getByLabel('Abrir arquivo projeto.zip').click();
  await seen('Arquivo compactado. Baixe para extrair o conteúdo.');
  assert.equal(await page.getByLabel('Abrir no programa padrão').count(), 0);
  await page.keyboard.press('Escape');

  // One button reopens the bot's panel; its tabs show what he did, what waits for the person and who he is; Esc closes it.
  const openPanel = async () => { if (!await page.getByLabel('Recolher painel do bot').count()) await page.getByLabel('Painel do bot').first().click(); await page.getByLabel('Recolher painel do bot').waitFor(); };
  await openPanel();
  await page.getByRole('tab', { name: 'Perfil', exact: true }).click(); await seen('Nome e função'); await seen('Jeito de ser');
  await page.getByRole('tab', { name: 'Aprovações', exact: true }).click();
  await page.getByRole('tab', { name: 'Atividade', exact: true }).click();
  await page.getByLabel('Abrir navegador do bot').click(); await seen(/Abrindo o navegador|computador está desconectado/);
  await page.keyboard.press('Escape');
  await openPanel(); await page.getByRole('tab', { name: 'Perfil', exact: true }).click(); await page.getByRole('button', { name: /^Nome e função/ }).click(); await page.getByLabel('Nome do bot').waitFor();
  await page.getByLabel('O que ele faz').fill('Organiza os estudos.'); await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await page.getByRole('button', { name: 'Nome e função. Organiza os estudos.' }).click(); await page.getByLabel('Nome do bot').waitFor();
  // Esc closes one layer at a time: the open page, then the profile, then the panel.
  await page.keyboard.press('Escape'); await seen('Jeito de ser');
  await page.keyboard.press('Escape'); await page.getByLabel('Recolher painel do bot').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[aria-label="Recolher painel do bot"]'));

  // A file is attached from the window (button) and shown in the tray; a file bigger than 10 MB attaches too (it goes in parts).
  // Before the first message the + opens the menu (it holds "Conversa sem memória"); then Arquivo picks the file.
  const attach = async () => { await page.getByLabel('Anexar arquivo ou foto').click(); const file = page.getByText('Arquivo', { exact: true }); if (await file.first().isVisible().catch(() => false)) await file.first().click(); };
  const chooser = page.waitForEvent('filechooser'); await attach();
  await (await chooser).setFiles({ name: 'prova.txt', mimeType: 'text/plain', buffer: Buffer.from('oi, bot') }); await seen('prova.txt');
  const big = page.waitForEvent('filechooser'); await attach();
  await (await big).setFiles({ name: 'grande.dat', mimeType: 'application/octet-stream', buffer: Buffer.alloc(11 * 1024 * 1024) });
  await seen('grande.dat');

  // Pasting a picture (Ctrl+V) and dragging a file onto the window attach them too; pasted text stays text.
  await page.evaluate(() => { const data = new DataTransfer(); data.items.add(new File(['x'], 'colada.png', { type: 'image/png' })); window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); });
  await seen('colada.png');
  await page.evaluate(() => { const data = new DataTransfer(); data.items.add(new File(['y'], 'arrastada.txt', { type: 'text/plain' })); window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: data, bubbles: true, cancelable: true })); });
  await seen('Solte para anexar à mensagem');
  await page.evaluate(() => { const data = new DataTransfer(); data.items.add(new File(['y'], 'arrastada.txt', { type: 'text/plain' })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true })); });
  await seen('arrastada.txt');
  assert.equal(await page.getByText('Solte para anexar à mensagem').count(), 0, 'a faixa some ao soltar');
  // The attached files go with the message to the bot: the message shows them.
  await page.getByLabel('Sua mensagem').fill('Veja os anexos'); await page.getByLabel('Enviar mensagem').click();
  await seen('Veja os anexos'); await page.getByLabel(/Imagem colada\.png/).first().waitFor(); await seen('arrastada.txt');

  // Reportar (via Ctrl+K): the window takes a message and a dropped picture (made smaller), sends both to the reports server, and the
  // dropped picture does not land in the open conversation.
  const reports = [];
  await page.route('https://mybots-rele.duckdns.org/relatos/enviar', route => { reports.push(JSON.parse(route.request().postData())); route.fulfill({ status: 201, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"ok":true,"id":"1"}' }); });
  await page.keyboard.press('Control+k');
  await page.getByLabel('Buscar e trocar de bot').fill('reportar');
  await page.getByRole('button', { name: 'Reportar um problema', exact: true }).click();
  await page.getByLabel('Mensagem do relato').fill('A janela travou ao arrastar');
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas'); canvas.width = 3200; canvas.height = 1000; canvas.getContext('2d').fillRect(0, 0, 50, 50);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    const data = new DataTransfer(); data.items.add(new File([blob], 'relato.png', { type: 'image/png' }));
    window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: data, bubbles: true, cancelable: true }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
  });
  await page.getByLabel('Foto anexada').waitFor();
  assert.equal(await page.getByText('Solte para anexar à mensagem').count(), 0, 'a conversa não recebe a imagem do relato');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click(); await seen('Recebido, obrigado!');
  assert.equal(reports.length, 1); assert.equal(reports[0].text, 'A janela travou ao arrastar'); assert.equal(reports[0].platform, 'pc');
  assert.equal(reports[0].image.mime, 'image/jpeg');
  const sent = Buffer.from(reports[0].image.data, 'base64'); assert.equal(sent[0], 0xff, 'a foto vai como JPEG');
  assert.equal(sent.readUInt16BE(sent.indexOf(Buffer.from([0xff, 0xc0])) + 7), 1600, 'a foto vai com no máximo 1600 px de largura');
  await page.getByLabel('Fechar', { exact: true }).last().click();
  await page.waitForFunction(() => !document.body.innerText.includes('Recebido, obrigado!'));
  assert.equal(await page.getByText('relato.png').count(), 0);

  // Desktop reading column, distinct bubbles and a collapsible conversation list.
  const userBubble = page.locator('[data-desktop-message="user"]').last().locator(':scope > div').first();
  const bubbleBox = await userBubble.boundingBox();
  assert.ok(bubbleBox.width < 780, 'a mensagem não ocupa a conversa inteira');
  await page.getByLabel('Recolher conversas').click();
  await page.waitForFunction(() => !document.body.innerText.includes('Buscar bot ou sala'));
  await page.getByLabel('Expandir conversas').click(); await seen('Buscar bot ou sala');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPanel(); await page.getByRole('tab', { name: 'Atividade', exact: true }).waitFor();
  if (process.env.MYBOTS_SIDE_SCREENSHOT) { await page.waitForTimeout(300); await page.screenshot({ path: process.env.MYBOTS_SIDE_SCREENSHOT }); }
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  if (process.env.MYBOTS_UI_SCREENSHOT) {
    await page.waitForTimeout(350);
    await page.screenshot({ path: process.env.MYBOTS_UI_SCREENSHOT });
  }

  // Ctrl+K searches and Enter opens the first match.
  await page.keyboard.press('Control+k'); await page.getByLabel('Buscar e trocar de bot').fill('nic'); for (const hint of ['escolher', 'abrir', 'fechar', 'novo bot']) await seen(hint);
  await page.keyboard.press('Enter'); await page.getByRole('tab', { name: /Nico/ }).waitFor();
  assert.equal(await page.getByRole('tab').count(), 2, 'uma aba por conversa aberta');

  // Ctrl+N starts the new bot; Esc/close leaves.
  await page.keyboard.press('Control+n'); await seen('Passo 1 de 3 · Rosto'); await page.getByLabel('Cancelar').first().click();

  // Ajustes, Notificações, Rotinas, Biblioteca and Meu bot are whole pages beside the icon bar (not dialogs): the bar stays, the list goes.
  const railStays = async () => { for (const label of ['Conversa', 'Hoje', 'Computador', 'Meu bot', 'Biblioteca', 'Rotinas', 'Notificações', 'Ajustes']) await page.getByLabel(label, { exact: true }).first().waitFor({ state: 'visible' }); };
  await page.getByLabel('Ajustes', { exact: true }).first().click(); await seen('Geral', { state: 'visible' }); await railStays();
  assert.equal(await page.getByLabel('Conversar com Atlas').count(), 0, 'a lista de conversas sai da frente');
  assert.equal(await page.getByLabel('Fechar os ajustes').count(), 0, 'não é um diálogo com botão de fechar');
  assert.equal(await page.getByText('Novidades', { exact: true }).count(), 0, 'Novidades e Ajuda ficaram em uma categoria só');
  for (const label of ['Geral', 'Aparência', 'Iniciativa e avisos', 'Permissões', 'Carteira e senhas', 'Dispositivos', 'Dados e backup', 'Ajuda']) await page.getByLabel(new RegExp(`^${label}\\.`)).first().waitFor();
  await page.getByLabel(/^Carteira e senhas\./).first().click(); await seen('Senhas guardadas'); await seen('Carteira no celular'); await page.getByText(/^Nenhuma negociação aberta\./).first().waitFor();
  await page.getByLabel(/^Ajuda\./).first().click(); await seen('Como usar o MyBots'); await seen('Atalhos do teclado'); await seen('Privacidade');
  await page.getByLabel(/^Aparência\./).first().click();
  await seen('Conversa');
  const settingsBox = await page.getByText('Conversa', { exact: true }).last().boundingBox(); assert.ok(settingsBox.x > 300, 'o conteúdo ocupa o espaço ao lado das categorias');

  await page.getByLabel('Notificações', { exact: true }).first().click(); await railStays();
  await seen('Tudo em dia por aqui');
  await app.rpc('bot.create', { name: 'Chefe', isChief: true, ...selection });
  await page.getByLabel('Meu bot', { exact: true }).first().click(); await railStays();
  await page.getByRole('button', { name: /^Uso e limites\./ }).click();
  for (const heading of ['Últimos 7 dias', 'Gasto nos últimos 7 dias', 'Gasto de cada bot']) await seen(heading);
  // The week is a line (not columns) with dollars; every bot is listed with its own spend, also the one that spent nothing.
  const chart = page.getByLabel(/^Gasto estimado por dia: /); await chart.waitFor(); await chart.locator('path').first().waitFor({ state: 'attached' });
  assert.ok((await chart.locator('path').count()) >= 1, 'o gráfico é uma linha');
  assert.match(await chart.getAttribute('aria-label'), /US\$ \d/);
  await seen('Nenhuma resposta nesta semana');
  for (const name of ['Atlas', 'Clara', 'Nico']) assert.ok(await page.getByText(name, { exact: true }).count() >= 1, `${name} aparece no gasto`);
  const spend = await page.getByText(/^US\$ \d/).allInnerTexts(); assert.ok(spend.length >= 3, 'valores em dólar na página');
  const box = await page.getByText('Gasto nos últimos 7 dias', { exact: true }).first().boundingBox();
  assert.ok(box && box.x > 60, 'o gasto fica na página, ao lado da barra de ícones');
  await page.getByLabel('Rotinas', { exact: true }).first().click(); await seen('Nenhuma rotina ainda'); await railStays();
  await page.getByLabel('Nova rotina', { exact: true }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('textarea')].some(input =>
    input.getBoundingClientRect().width > 0 && input.value === 'Crie uma rotina: '));
  await page.getByLabel('Biblioteca', { exact: true }).first().click(); await seen('Biblioteca'); await railStays();
  for (const [query, label] of [['Ideias', 'Ideias'], ['Metas', 'Metas']]) {
    await page.keyboard.press('Control+k');
    await page.getByLabel('Buscar e trocar de bot').fill(query);
    await page.keyboard.press('Enter');
    await seen(label);
    await railStays();
  }
  // Outside conversations, the usage of each IA stays at the top: a ring around its mark, the details on hover.
  await page.getByLabel(/^Codex: \d+% livre nas 5 horas$/).first().waitFor();
  assert.equal(await page.getByText('Codex', { exact: true }).count(), 0, 'sem o nome escrito');
  await page.getByLabel('Conversa', { exact: true }).first().click(); await page.getByLabel('Conversar com Atlas').first().waitFor();

  // Narrow window: the list no longer jumps away by itself (it only folds when the person asks) and still opens conversations.
  await page.setViewportSize({ width: 860, height: 800 });
  await page.waitForTimeout(250); await page.getByLabel('Buscar bot ou sala (Ctrl+K)').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nada vaza para o lado');
  await page.getByLabel('Conversar com Atlas').first().click();
  await page.getByLabel('Abrir arquivo revisao.md').click(); await seen('Revisão visual');
  await page.setViewportSize({ width: 600, height: 800 });
  await page.waitForTimeout(300);
  assert.ok((await page.getByLabel('Fechar prévia').boundingBox()).x < 600);
  await page.getByLabel('Fechar prévia').click();
  await page.setViewportSize({ width: 860, height: 800 });
  await page.getByLabel('Conversar com Clara').first().click(); await page.getByRole('tab', { name: /Clara/ }).waitFor();

  // A phone still running the previous supervisor sends no dollars: the page must not show a misleading zero.
  const original = app.db.usage.bind(app.db);
  app.db.usage = (...args) => { const usage = original(...args); for (const entry of Object.values(usage.bots)) delete entry.cost; usage.days = usage.days.map(({ cost, ...rest }) => rest); return usage; };
  await page.setViewportSize({ width: 1440, height: 900 }); await page.reload();
  await page.getByLabel('Meu bot', { exact: true }).first().click(); await page.getByRole('button', { name: /^Uso e limites\./ }).click(); await seen('Uso nos últimos 7 dias');
  await page.getByText('O supervisor do celular ainda é de uma versão anterior', { exact: false }).first().waitFor();
  assert.ok(await page.getByText(/^≈ US\$ \d/).count() >= 1, 'o valor de cada bot vira estimativa local');
  assert.equal(await page.getByText('US$ 0,00', { exact: true }).count() < 4, true);
  assert.match(await page.getByLabel(/^Uso em tokens por dia/).getAttribute('aria-label'), /mi/);
  assert.deepEqual(errors.filter(error => !/favicon|Failed to load resource/.test(error)), []);
});
