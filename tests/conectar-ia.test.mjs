import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runInNewContext } from 'node:vm';
import errors from '../lib/ai-errors.cjs';
import cli from '../lib/cli-bin.cjs';
import { Codex } from '../lib/codex.mjs';
import { Claude } from '../lib/claude.mjs';
import { Agy } from '../lib/agy.mjs';
import { Opencode } from '../lib/opencode.mjs';
import { assistants, connectCommand } from '../pc/doctor.mjs';
import { PASSING_FAILURE } from '../supervisor/database.mjs';

const run = promisify(execFile);
const require = createRequire(import.meta.url);
const { candidates } = require('../desktop/electron/terminal.js');

test('falhas de conexão das quatro IAs mantêm causas e orientações distintas', async () => {
  const examples = [
    ['ChatGPT', 'MCP startup failed: connection refused 127.0.0.1:3232', 'local', /ferramenta local/],
    ['Claude', 'API Error: 503 {"type":"error","error":{"type":"api_error","message":"Service unavailable"}}', 'service', /serviço do Claude/],
    ['Gemini', 'error: request failed: proxy CONNECT aborted (407 Proxy Authentication Required)', 'blocked', /antivírus, VPN/],
    ['opencode', 'Error: self-signed certificate in certificate chain', 'blocked', /antivírus, VPN/],
    ['opencode', 'Error: connection could not be established', 'unknown', /não conseguiu concluir/]
  ];
  for (const [name, output, kind, message] of examples) {
    let checked = false;
    const actual = await errors.classify(output, name, () => { checked = true; return false; });
    assert.equal(actual.kind, kind);
    assert.match(actual.message, message);
    assert.doesNotMatch(actual.message, /internet/);
    assert.equal(checked, false);
    if (['local', 'service'].includes(kind)) assert.match(actual.message, PASSING_FAILURE);
  }
  const dns = 'Error: getaddrinfo ENOTFOUND chatgpt.com';
  assert.match((await errors.classify(dns, 'ChatGPT', async () => false)).message, /sem internet/);
  assert.doesNotMatch((await errors.classify(dns, 'ChatGPT', async () => true)).message, /internet/);
  const sanitized = new Error();
  sanitized.output = `Authorization: Bearer secret-value\nhttps://user:secret-value@example.org/?token=secret-value\n${dns}`;
  await errors.explain(sanitized, 'ChatGPT');
  assert.match(sanitized.diagnostic, /ENOTFOUND/);
  assert.doesNotMatch(sanitized.diagnostic, /secret-value|token=|Bearer/);
  assert.equal(sanitized.output, undefined);
});

test('os dois endereços são consultados em paralelo e uma resposta basta', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    if (url.includes('google')) throw new Error('offline');
    return { status: 403 };
  });
  assert.equal((await errors.classify('EAI_AGAIN', 'Gemini')).kind, 'network');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.signal, calls[1].options.signal);
  assert.equal(calls[1].options.signal.aborted, true);
});

test('estado desconhecido é diferente de falta de programa ou de login', async t => {
  assert.equal((await errors.connectionStatus('Claude', { timedOut: true })).unknown, true);
  assert.equal((await errors.connectionStatus('Claude', { timedOut: true })).available, true);
  for (const code of [127, 'ENOENT']) assert.equal((await errors.connectionStatus('Claude', { code })).available, false);
  const slow = await errors.connectionStatus('Gemini', { timedOut: true }, true);
  assert.equal(slow.loggedIn, true);
  assert.match(slow.message, /demorou/);
  const loggedOut = await errors.connectionStatus('Gemini', { output: 'Please log in first' }, true);
  assert.equal(loggedOut.loggedIn, false);
  assert.equal(loggedOut.unknown, undefined);
  assert.match(loggedOut.message, /Ajustes → IAs e contas/);

  if (process.platform === 'win32') return;
  const dir = await mkdtemp(join(tmpdir(), 'mybots-status-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const binary = join(dir, 'test-ai');
  await writeFile(binary, '#!/bin/sh\nexit 127\n', { mode: 0o700 });
  for (const Client of [Claude, Codex, Agy, Opencode]) assert.equal((await new Client(binary).status()).available, false);
  const agy = new Agy(binary);
  await writeFile(binary, "#!/bin/sh\nprintf 'gemini-test\\tGemini Test\\n'\n");
  assert.equal((await agy.status()).loggedIn, true);
  await writeFile(binary, "#!/bin/sh\necho '503 Service Unavailable' >&2\nexit 1\n");
  const service = await agy.status();
  assert.equal(service.unknown, true);
  assert.equal(service.loggedIn, true);
  assert.match(service.message, /serviço do Gemini/);
  await writeFile(binary, "#!/bin/sh\necho 'Please log in first' >&2\nexit 1\n");
  assert.equal((await agy.status()).loggedIn, false);
});

test('Windows acha o Codex nativo antes do npm e a janela recebe um comando PowerShell completo em UTF-16', () => {
  const env = { LOCALAPPDATA: 'C:\\Users\\Ana Maria\\AppData\\Local', APPDATA: 'C:\\Users\\Ana Maria\\AppData\\Roaming' };
  const native = env.LOCALAPPDATA + '\\Programs\\OpenAI\\Codex\\bin\\codex.exe';
  const npm = env.APPDATA + '\\npm\\codex.cmd';
  assert.equal(cli.locateCommand('codex', { env, registry: () => [], exists: path => [native, npm].includes(path) }), native);
  assert.equal(cli.locateCommand('codex', { env, registry: () => [], exists: path => path === npm }), npm);
  const item = assistants('win32').find(ai => ai.key === 'codex');
  const command = connectCommand(item, { platform: 'win32', folders: cli.knownFolders(env) });
  assert.match(command, /CODEX_NON_INTERACTIVE.*chatgpt\.com\/codex\/install\.ps1/);
  assert.doesNotMatch(command, /npm install/);
  assert.ok(command.indexOf('etapa installing') < command.indexOf('etapa login '));
  assert.match(command, /try \{\s+pastas\s+\$program = Get-Command/, 'numa segunda tentativa ele acha o que já instalou, sem instalar de novo');
  assert.match(command, /& \$program login\s/);
  assert.match(command, /& \$program login status/);
  const [[, args]] = candidates(command, 'win32', "C:\\João's\\status");
  const decoded = Buffer.from(args.at(-1), 'base64').toString('utf16le');
  assert.match(decoded, /João''s/);
  assert.ok(decoded.endsWith(command));
  assert.match(decoded, /Não feche esta janela/);
  assert.ok(args.join(' ').length < 8191);
});

test('o comando único de macOS e Linux instala, entra, verifica e distingue falha de instalação e de login', { skip: process.platform === 'win32' }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mybots-connect-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const marker = join(dir, 'andamento');
  const record = join(dir, 'chamadas');
  const binary = join(dir, 'codex');
  const env = { ...process.env, MYBOTS_CONNECT_STATUS: marker, HOME: dir, RECORD: record };
  const item = { ...assistants('linux')[0], install: `printf 'install\\n' >> "$RECORD"; cat > '${binary}' <<'SCRIPT'
#!/bin/sh
printf '%s\\n' "$*" >> "$RECORD"
[ "${'$'}{FAIL_LOGIN:-0}" = 0 ]
SCRIPT
chmod +x '${binary}'` };
  for (const platform of ['darwin', 'linux']) {
    await rm(binary, { force: true });
    await writeFile(record, '');
    const command = connectCommand(item, { platform, binary });
    const { stdout } = await run('sh', ['-c', command], { env });
    assert.match(stdout, /instalando[\s\S]*Agora entre[\s\S]*Tudo certo/);
    assert.equal(await readFile(marker, 'utf8'), 'ready');
    assert.equal(await readFile(record, 'utf8'), 'install\nlogin\nlogin status\n');
    const existing = await run('sh', ['-c', connectCommand({ ...item, available: true }, { platform, binary })], { env });
    assert.doesNotMatch(existing.stdout, /instalando/);
    await assert.rejects(run('sh', ['-c', command], { env: { ...env, FAIL_LOGIN: '1' } }));
    assert.equal(await readFile(marker, 'utf8'), 'loginFailed');
    await rm(binary);
    await assert.rejects(run('sh', ['-c', connectCommand({ ...item, install: 'false' }, { platform, binary })], { env }));
    assert.equal(await readFile(marker, 'utf8'), 'installFailed');
  }
});

test('o cartão mostra o passo atual e oferece recuperação quando falha', async () => {
  const mobileRequire = createRequire(new URL('../mobile/package.json', import.meta.url));
  const React = mobileRequire('react'), babel = mobileRequire('@babel/core');
  const source = await readFile(new URL('../mobile/components/Guide.js', import.meta.url), 'utf8');
  const { code } = babel.transformSync(source, { babelrc: false, configFile: false, plugins: [
    [mobileRequire('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], mobileRequire('@babel/plugin-transform-modules-commonjs')
  ] });
  const host = tag => ({ children }) => React.createElement(tag, null, children);
  const deps = {
    react: React, 'react/jsx-runtime': mobileRequire('react/jsx-runtime'),
    'react-native': { View: host('div'), Text: host('span') },
    '../styles': { styles: {} }, '../theme': { C: {}, Icon: () => null },
    './kit': { Card: host('article'), Pill: ({ title }) => React.createElement('button', null, title) }
  };
  const exports = {};
  runInNewContext(code, { exports, require: key => deps[key] || {} });
  const item = { name: 'ChatGPT', program: 'Codex', command: 'comando' };
  const render = (phase, state) => mobileRequire('react-dom/server').renderToStaticMarkup(React.createElement(exports.AiConnectionCard, { item: { ...item, ...state }, phase }));
  assert.match(render(), /ChatGPT.*Codex.*>Conectar</);
  assert.match(render('opening'), /Abrindo…/);
  assert.match(render('installing'), /Instalando…/);
  assert.match(render('login'), /página que abriu no navegador/);
  assert.match(render('login', { loginNote: 'Escolha a conta Google.' }), /Escolha a conta Google/);
  assert.match(render('ready'), /Pronto/);
  assert.match(render(undefined, { unknown: true, message: 'A verificação demorou.' }), /A verificação demorou/);
  for (const phase of ['installFailed', 'loginFailed', 'openFailed', 'expired']) assert.match(render(phase), /Tentar de novo.*Copiar comando/);
  assert.match(render('login'), /<button>Abrir de novo</, 'quem fechou a página de login não fica preso');
  for (const phase of ['opening', 'installing', 'ready']) assert.doesNotMatch(render(phase), /<button>/);
});

test('um número solto ou um aviso de ferramenta local não esconde a causa verdadeira', async () => {
  const kind = async text => (await errors.classify(text, 'Claude', async () => true)).kind;
  assert.equal(await kind('read 512 tokens at line 529'), 'unknown');
  assert.equal(await kind('saved 407 lines'), 'unknown');
  assert.equal(await kind('API Error: 529 {"type":"overloaded_error"}'), 'service');
  assert.equal(await kind('HTTP/1.1 503 Service Unavailable'), 'service');
  assert.equal(await kind('unexpected status 502 Bad Gateway'), 'service');
  assert.equal(await kind('mcp server mybots-tools connection failed\nOAuth token has expired. Please run /login'), 'login');
  assert.equal(await kind('mcp server mybots-tools connection failed\ngetaddrinfo ENOTFOUND api.anthropic.com'), 'network');
  assert.equal(await kind('connect ECONNREFUSED 127.0.0.1:4100 connection refused'), 'local');
});
