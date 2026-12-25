import aiErrors from '../lib/ai-errors.cjs';
import { createRequire } from 'node:module';
const { JobProcs } = createRequire(import.meta.url)('../lib/job-runner.cjs');
import { personInput as cleanPersonInput } from '../supervisor/browser.mjs';
import { createServer as createHttps } from 'node:https';
import { createServer as createHttp } from 'node:http';
import { createServer as createSocket } from 'node:net';
import { randomBytes, randomUUID, X509Certificate, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync, unlinkSync, renameSync, statSync, readdirSync, realpathSync, openSync, readSync, closeSync, copyFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, sep, relative, isAbsolute, basename } from 'node:path';
import { homedir, hostname, networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dataDirectory, panicEndpoint, hasIsolation, hasDesktopControl } from './platform.mjs';
import { WebSocketServer, createWebSocketStream } from '../supervisor/node_modules/ws/wrapper.mjs';
import { acceptApp } from './app-channel.mjs';
import { runReply } from '../supervisor/queue.mjs';
import { uuid } from '../supervisor/validation.mjs';
import { accounts, DEFAULT_ACCOUNT } from '../lib/accounts.mjs';
import { manageAccounts as manage } from '../supervisor/ai-accounts.mjs';
import { Codex } from '../lib/codex.mjs';
import { Claude } from '../lib/claude.mjs';
import { Agy } from '../lib/agy.mjs';
import { Opencode } from '../lib/opencode.mjs';
import agentSkills from '../lib/agent-skills.cjs';
const { ROOTS, discover, enabledFor, activeSkills, githubSource, installFromGithub } = agentSkills;
import { TUNNEL_PATHS, proof, pairingLink, MAX_FRAME } from '../supervisor/link.mjs';
import { aiStatus, aiUpdate } from '../lib/ai-runtimes.mjs';
import { SENSITIVE, browserMode, browserSlot } from '../supervisor/tool-policy.mjs';
import { ACCOUNT_SLOT } from '../mobile/local.js';
import { createUi, phoneBridge, paced, DEFAULT_UI_PORT } from './ui.mjs';
import { Desktop } from './desktop.mjs';
import { PcBrowser } from './browser.mjs';
import { createDictation } from './dictation.mjs';
import { electronInfo, electronCall } from './electron-link.mjs';
import { createDiscovery } from './discovery.mjs';
import { createLocal } from './local.mjs';
import { hostRelay, roomFor } from '../supervisor/relay.mjs';
import { createSync, worthSyncing } from './sync.mjs';
import { pathOf } from '../supervisor/discovery.mjs';
import { encodeFrame, frameMetadata, viewSize, ViewGovernor } from '../supervisor/browser-frame.mjs';

export const DEFAULT_PORT = 3230;
const PAIRING_MS = 10 * 60000;
const read = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
const write = (file, value) => { writeFileSync(file + '.tmp', JSON.stringify(value, null, 1), { mode: 0o600 }); renameSync(file + '.tmp', file); };

/** The addresses the phone may try on the same network, never loopback nor VPN ranges (100.64.0.0/10); away from home it uses the relay. */
export function addresses() {
  return Object.values(networkInterfaces()).flat().filter(item => item && item.family === 'IPv4' && !item.internal).map(item => item.address)
    .filter(address => !/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(address)).slice(0, 6);
}

/**
 * The computer's identity: an id, a name and a self-signed TLS certificate made once. The phone pins
 * the certificate's fingerprint at pairing, so it never talks to another machine pretending to be this one.
 */
export function identity(directory) {
  mkdirSync(directory, { recursive: true, mode: 0o700 }); chmodSync(directory, 0o700);
  const file = join(directory, 'identity.json');
  const saved = read(file, null) || { id: randomBytes(9).toString('base64url'), name: hostname().slice(0, 40) || 'Computador' };
  if (!existsSync(file)) write(file, saved);
  const key = join(directory, 'key.pem'), cert = join(directory, 'cert.pem');
  if (!existsSync(key) || !existsSync(cert)) {
    // A small process of its own (this function is synchronous): the JavaScript certificate maker, so no system needs openssl.
    execFileSync(process.execPath, [fileURLToPath(new URL('./make-cert.mjs', import.meta.url)), key, cert], { stdio: 'ignore', windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    chmodSync(key, 0o600);
  }
  const pem = readFileSync(cert, 'utf8');
  return { ...saved, key: readFileSync(key, 'utf8'), cert: pem, fingerprint: new X509Certificate(pem).fingerprint256 };
}

/** A one-use pairing code, valid for 10 minutes, and the link the QR carries. */
export function startPairing(directory, port = DEFAULT_PORT, advertise = addresses, { local = false, relay = null, appPort = 0 } = {}) {
  const me = identity(directory);
  const code = randomBytes(12).toString('base64url');
  // The computer's own supervisor pairs with a code of its own, so it never overwrites a QR shown for a phone.
  write(join(directory, local ? 'pairing-local.json' : 'pairing.json'), { code, expiresAt: Date.now() + PAIRING_MS });
  return { link: pairingLink({ id: me.id, name: me.name, port, fingerprint: me.fingerprint, code, addresses: advertise(), ...(local ? {} : { relay, appPort }) }), name: me.name };
}

/**
 * Each bot's own folder on the computer, where it creates and edits freely: ~/MyBots/<name>. The folder keeps its
 * name if the bot is renamed (the mapping is saved), and two bots with the same name get "Nome 2".
 */
export function workspaceFor(directory, projects, bot) {
  const file = join(directory, 'workspaces.json'); const map = read(file, {});
  const id = /^[0-9a-f-]{36}$/i.test(bot.id || '') ? bot.id : 'geral';
  if (!map[id]) {
    const base = String(bot.name || 'Bot').replace(/[\u0000-\u001f/\\:*?"<>|]/g, ' ').replace(/^\.+/, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Bot';
    const taken = new Set(Object.values(map));
    let name = base; for (let n = 2; taken.has(join(projects, name)); n++) name = `${base} ${n}`;
    map[id] = join(projects, name); write(file, map);
  }
  mkdirSync(map[id], { recursive: true, mode: 0o700 });
  return map[id];
}

/** A folder typed on the phone (~/vscodeprojects) found on this disk even if the letters' case differs (~/vscodeProjects). */
function findFolder(path) {
  if (existsSync(path)) return path;
  let current = sep;
  for (const part of path.split(sep).filter(Boolean)) {
    const exact = join(current, part);
    if (existsSync(exact)) { current = exact; continue; }
    let match; try { match = readdirSync(current).find(name => name.toLowerCase() === part.toLowerCase()); } catch { return null; }
    if (!match) return null;
    current = join(current, match);
  }
  return current;
}

/** What the bot may edit here: its own folder, the folders the person freed for it, or the whole home on Acesso total. */
export function computerFor(allowed, workspace, home = homedir(), skills = []) {
  if (!allowed) return false;
  const folders = (Array.isArray(allowed.folders) ? allowed.folders : []).map(path => findFolder(resolve(path.startsWith('~') ? join(home, path.slice(1)) : path)))
    .filter(path => path && !SENSITIVE.test(path) && path !== home && path !== '/' && statSync(path).isDirectory());
  // Skills turned on: Claude may look into their folders (--add-dir); Codex may write only in the ones to improve.
  return { workspace, folders: [...new Set(folders)], full: Boolean(allowed.full), home, skillDirs: skills.map(skill => skill.path), skillWritable: skills.filter(skill => skill.write).map(skill => skill.path) };
}

/** The graphics card's device files that exist here: the DRM nodes and the NVIDIA ones. */
export function gpuDevices(dev = '/dev') {
  const names = []; try { names.push(...readdirSync(dev)); } catch {}
  return [...(names.includes('dri') ? ['dri'] : []), ...names.filter(name => /^nvidia/.test(name))].map(name => join(dev, name));
}

// Folders with keys, passwords and the other IA's login. Every IA turn here runs in a bubblewrap view of the disk where
// they are empty, so no command or file read can reach them, whatever the IA decides.
const HIDDEN = ['.ssh', '.gnupg', '.mybots-pc', '.password-store', '.aws', '.kube', '.docker', '.local/share/keyrings', '.config/gh', '.config/rclone', '.config/google-chrome'];
// Where each IA keeps its login: a turn of one IA cannot see the others'.
const OTHER_LOGINS = [['codex', '.codex'], ['claude', '.claude'], ['agy', '.gemini'], ['opencode', '.local/share/opencode']];
// `accountDir`: the folder of the extra account this turn logs in with (lib/accounts.mjs). The folder of all the accounts is hidden and
// only this one is mounted back, so a turn sees neither the other accounts nor, when it uses an extra one, the IA's own default login.
export function sandboxFor(provider, home = homedir(), bwrap = ['/usr/bin/bwrap', '/bin/bwrap'].find(path => existsSync(path)), directory = join(home, '.mybots-pc'), { skills = [], gpu = false, dev = '/dev', accountDir = null, accountsRoot = accounts.root(), github = false } = {}) {
  if (!bwrap) return null;
  const ownLogin = accountDir ? [] : [provider || 'codex'];   // an extra account hides the default login of its own IA too
  const otherLoginDirs = OTHER_LOGINS.filter(([key]) => !ownLogin.includes(key)).map(([, path]) => path);
  const skillRoots = ROOTS.filter(root => !otherLoginDirs.some(dir => root === dir || root.startsWith(dir + '/')));
  const hidden = [...new Set([...HIDDEN.filter(path => !(github && path === '.config/gh')), ...otherLoginDirs, ...skillRoots].map(path => join(home, path)).concat(directory, accountsRoot))].filter(path => existsSync(path) && statSync(path).isDirectory());
  // Desktop access only through the MCP executor, including for bots with terminal access. A private /proc
  // prevents reaching the host's sockets and browser profiles through another process's root directory.
  const desktop = [process.env.XDG_RUNTIME_DIR, '/tmp/hypr', '/tmp/.X11-unix'].filter(path => path?.startsWith('/') && existsSync(path) && statSync(path).isDirectory());
  // Files with secrets: git's saved logins (the GitHub token in plain text) only reach a bot the person gave GitHub to.
  const holdsSecret = path => { try { return /(_auth|token|password|passwd|secret)/i.test(readFileSync(path, 'utf8').slice(0, 65536)); } catch { return true; } };
  const secretFiles = [...(github ? [] : ['.git-credentials', '.config/git/credentials']), '.netrc', '.npmrc', '.pypirc'].map(path => join(home, path))
    .filter(path => existsSync(path) && !statSync(path).isDirectory() && (path.includes('credentials') || holdsSecret(path)));
  const sockets = ['/tmp/.ydotool_socket', process.env.YDOTOOL_SOCKET, process.env.XAUTHORITY, join(home, '.Xauthority')].filter(path => path?.startsWith('/') && existsSync(path) && !statSync(path).isDirectory());
  // Skills turned on for the bot: only their folder, at the same absolute path, mounted after the folders hidden above
  // (a skill under ~/.claude stays reachable for a Codex bot while the rest of ~/.claude is empty). Read-only unless
  // the person allowed improving it.
  // The launcher of Node that the tools server (MCP) of each IA is started with lives in <directory>/bin, which the empty folder above hides:
  // without it the MyBots tools fail to load ("fork/exec .../bin/node: no such file") and the IA hunts for them on the disk. Only that
  // folder is mounted back, read-only; it holds a one-line script, no keys.
  const nodeLauncher = join(directory, 'bin');
  const folders = [...(existsSync(nodeLauncher) && hidden.includes(directory) ? ['--ro-bind', nodeLauncher, nodeLauncher] : []), ...skills.filter(skill => skill?.path && existsSync(skill.path)).flatMap(skill => [skill.write ? '--bind' : '--ro-bind', skill.path, skill.path]), ...(accountDir && existsSync(accountDir) ? ['--bind', accountDir, accountDir] : [])];
  // The graphics card only when the person turned it on for this bot: the private /dev has no render devices.
  const devices = gpu ? gpuDevices(dev).flatMap(path => ['--dev-bind', path, path]) : [];
  // gh never stops to ask: no one answers a bot's terminal, and its prompts wait forever for a cursor position (ESC[6n).
  return [bwrap, '--dev-bind', '/', '/', '--die-with-parent', '--setenv', 'GH_PROMPT_DISABLED', '1', '--unshare-pid', '--proc', '/proc', '--dev', '/dev',
    ...[...new Set([...hidden, ...desktop])].flatMap(path => ['--tmpfs', path]), ...[...new Set([...sockets, ...secretFiles])].flatMap(path => ['--ro-bind', '/dev/null', path]), ...folders, ...devices];
}

const local = { codex: new Codex(), claude: new Claude(), agy: new Agy(), opencode: new Opencode() };
const clientFor = (provider, env) => provider === 'codex' ? new Codex(undefined, env) : provider === 'claude' ? new Claude(undefined, env) : provider === 'agy' ? new Agy(undefined, env) : new Opencode(undefined, env);
/**
 * Which IAs are logged in on this computer, and their models, for the phone to show and check. An IA counts as connected when any of
 * its accounts is (the IA's own login, or an extra one made in lib/accounts.mjs); `accounts` lists each one's state.
 */
export async function localStatus({ details = true } = {}) {
  const connections = {}, models = [], list = {};
  // All the IAs at once: one that is slow to answer (first run, antivirus) does not hold the others back.
  const checked = await Promise.all(Object.entries(local).map(async ([key, own]) => [key, await Promise.all([{ id: DEFAULT_ACCOUNT, label: 'Conta principal', client: own }, ...accounts.list(key).map(item => ({ id: item.id, label: item.label, client: clientFor(key, accounts.env(key, item.id)) }))]
    .map(async row => {
      const status = await row.client.status().catch(() => ({ available: true, loggedIn: false, unknown: true, message: 'Não consegui verificar a conta agora.' }));
      const id = key + '/' + row.id;
      if (!status.unknown) {
        if (status.loggedIn) recentLogins.set(id, Date.now()); else recentLogins.delete(id);
      } else if (Date.now() - recentLogins.get(id) < 300000) status.loggedIn = true;
      return { ...row, status };
    }))]));
  for (const [key, rows] of checked) {
    const first = rows.find(row => row.status.loggedIn);
    connections[key] = first ? { ...first.status, loggedIn: true } : rows[0].status;
    list[key] = rows.map(row => ({ id: row.id, label: row.label, loggedIn: Boolean(row.status.loggedIn), ...(row.status.unknown ? { unknown: true } : {}), ...(row.id === DEFAULT_ACCOUNT ? { default: true } : {}) }));
    if (first && details) models.push(...(await first.client.models().catch(() => [])).map(item => ({ ...item, provider: key === 'codex' ? item.provider : key })));
  }
  // Antigravity says its usage windows only when asked (agy -p /usage): read at most every 10 minutes, so the window shows them
  // before the first reply too. Codex and Claude bring theirs with each reply.
  const limits = {};
  if (details && connections.agy?.loggedIn && Date.now() - agyLimits.at > 600000) {
    agyLimits.at = Date.now(); agyLimits.value = await local.agy.limits().catch(() => agyLimits.value);
  }
  if (connections.agy?.loggedIn && agyLimits.value) limits.agy = agyLimits.value;
  return { connections, models, accounts: list, ...(Object.keys(limits).length ? { limits } : {}) };
}
const recentLogins = new Map();
const agyLimits = { at: 0, value: null };

const FILE_TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', txt: 'text/plain', csv: 'text/csv', json: 'application/json', html: 'text/html', zip: 'application/zip', mp3: 'audio/mpeg', mp4: 'video/mp4', doc: 'application/msword', xls: 'application/vnd.ms-excel', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
/** The files a bot's browser downloaded here (~/.mybots-pc/downloads/<bot>): listed, read (to open or send to the bot) and removed for the phone. */
export function browserFiles(root, botId, op, name) {
  if (!/^[0-9a-f-]{36}$/i.test(botId || '')) throw new Error('Bot inválido.');
  const folder = join(root, botId);
  const list = () => { try { return readdirSync(folder, { withFileTypes: true }).filter(item => item.isFile()).map(item => { const stat = statSync(join(folder, item.name)); return { name: item.name, size: stat.size, at: stat.mtime.toISOString(), where: 'pc' }; }).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100); } catch { return []; } };
  if (op === 'list') return { files: list() };
  const file = typeof name === 'string' && list().find(item => item.name === name);
  if (!file) throw new Error('Arquivo não encontrado nos downloads do computador.');
  if (op === 'delete') { unlinkSync(join(folder, file.name)); return { deleted: true }; }
  if (op !== 'get') throw new Error('Pedido inválido.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Arquivos de até 20 MB podem ir ao celular.');
  return { ...file, mime: FILE_TYPES[file.name.split('.').pop().toLowerCase()] || 'application/octet-stream', data: readFileSync(join(folder, file.name)).toString('base64') };
}

/**
 * One part (3 MB) of a file the bot asked to send with file_send. Only what the bot may already read: its own folder,
 * the folders freed for it, or the home on Acesso total; never hidden folders or secrets.
 */
export function botFilePart(computer, input, offset = 0, part = 3 * 1024 * 1024) {
  if (!computer || typeof input !== 'string' || !input.trim() || input.length > 1000) throw new Error('Este bot não pode mexer no computador.');
  const home = computer.home || homedir();
  let real; try { real = realpathSync(isAbsolute(input) ? input : input.startsWith('~') ? join(home, input.slice(1)) : resolve(computer.workspace, input)); } catch { throw new Error('Não achei esse arquivo no computador.'); }
  const inside = base => { const rel = relative(base, real); return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel); };
  const roots = [computer.workspace, ...computer.folders, ...(computer.full ? [home] : [])];
  if (!roots.some(inside) || SENSITIVE.test(real) || (computer.full && !inside(computer.workspace) && !computer.folders.some(inside) && relative(home, real).split(sep).some(name => name.startsWith('.')))) throw new Error('Esse arquivo está fora do que este bot pode acessar no computador.');
  const info = statSync(real);
  if (!info.isFile()) throw new Error('Isso não é um arquivo.');
  const fd = openSync(real, 'r');
  try {
    const buffer = Buffer.alloc(Math.max(0, Math.min(part, info.size - offset))); const read = buffer.length ? readSync(fd, buffer, 0, buffer.length, offset) : 0;
    return { name: basename(real), size: info.size, chunk: buffer.subarray(0, read).toString('base64'), next: offset + part < info.size ? offset + part : null };
  } finally { closeSync(fd); }
}

/**
 * The MyBots node on the computer. It waits for the paired phone, which connects to it (the phone never listens on
 * the network), and runs the turns the phone sends with the IA logged in here. The bot's tools stay on the phone:
 * a local endpoint forwards the IA's tool calls through the same connection, with the run's own token.
 */
export async function createNode({ directory = dataDirectory(), port = DEFAULT_PORT, host = '0.0.0.0', execute = runReply, status = localStatus, advertise = addresses, projects = join(homedir(), 'MyBots'), uiPort = DEFAULT_UI_PORT, uiRoot, downloads, discoveryPort, discoveryLoopback = false, desktop = new Desktop(), desktopIdleMs = 60000, browser = new PcBrowser(directory), local: localOptions = null, relay = null, appPort, sync: syncOptions = {}, log = () => {} } = {}) {
  const me = identity(directory);
  const DESKTOP_IDLE_MS = desktopIdleMs;
  // Background jobs of the bots (lib/job-runner.cjs): they outlive the turn that started them; the supervisor is told when each one ends,
  // or on the next connection if it was away.
  // Several supervisors can be connected at once (the computer's own and the phone's): a job ends up told to the one that started it,
  // and counts as told only when that supervisor confirms (job_ack); until then it is handed over again on its next connection.
  const supervisors = new Map();
  const jobs = new JobProcs({ directory: join(directory, 'jobs'), onDone: (job, tail, record) => { const to = record.owner ? supervisors.get(record.owner) : [...supervisors.values()].at(-1); to?.({ type: 'job_done', botId: record.botId, job, tail }); } });
  const controls = new Set(); let owner = null, own = null, relayHost = null, sync = null, phonePath = null;
  const dictation = createDictation(directory);
  // The live view of each bot's Chrome: who watches it (the phone, the window here) and which bots the person took over.
  // Only a taken-over browser accepts the person's taps and keys; the phone decides that and tells the node.
  const viewOptions = new Map(), viewGovernor = new ViewGovernor(); let viewTimer;
  const views = new Map(), browserModes = new Map(); let assumed = new Set();
  const configureBrowser = bot => { const mode = browserSlot(bot); browserModes.set(bot.id, mode); browser.configure?.(bot.id, mode); };
  browser.onFrame = (botId, frame) => { for (const sink of views.get(botId) || []) sink(frame); };
  const updateView = async (botId, force = false) => {
    const sinks = [...(views.get(botId) || [])];
    const sizes = sinks.map(sink => sink.options || viewSize());
    const wanted = { on: sinks.length > 0, maxWidth: sizes.length ? Math.max(...sizes.map(size => size.maxWidth)) : 1280, maxHeight: sizes.length ? Math.max(...sizes.map(size => size.maxHeight)) : 800, interactive: assumed.has(botId) || sinks.some(sink => sink.direct), fast: sinks.some(sink => sink.direct), home: sinks.some(sink => sink.direct), congested: sinks.some(sink => sink.remoteCongested) };
    // The window is on this very computer: its pace is never lowered for congestion.
    const bytes = sinks.some(sink => sink.direct) ? 0 : Math.max(0, ...sinks.map(sink => sink.bufferedAmount?.() || 0), wanted.congested ? 300_000 : 0);
    const options = viewGovernor.next(botId, wanted, bytes);
    if (!options) { if (force && viewOptions.has(botId)) await browser.command(botId, 'view', viewOptions.get(botId)); return; }
    const previous = viewOptions.get(botId);
    if (!force && previous && Object.keys(options).every(key => previous[key] === options[key])) return;
    viewOptions.set(botId, options);
    try { await browser.command(botId, 'view', options); }
    catch (error) { for (const sink of sinks) sink({ error: error.message }); }
  };
  const watch = async (botId, sink, on, mode, options, stateOf) => {
    if (on) {
      if (mode) configureBrowser({ id: botId, browserMode: mode });
      else { const state = await (stateOf ? stateOf() : bridge.call('state.get', {})); const bot = state.bots?.find(bot => bot.id === botId); if (!bot) throw new Error('Bot não encontrado.'); if (browserMode(bot) === 'mine' && (bot.access === 'basic' || state.grants?.[botId]?.find(grant => grant.name === 'browser')?.state !== 'allow')) throw new Error('Libere Navegador no perfil do bot para usar Meu Chrome.'); configureBrowser(bot); }
    }
    if (options) sink.remoteCongested = Boolean(options.congested);
    sink.options = viewSize(options || sink.options);
    const sinks = views.get(botId) || new Set();
    if (on) sinks.add(sink); else sinks.delete(sink);
    if (sinks.size) views.set(botId, sinks); else views.delete(botId);
    if (views.size && !viewTimer) viewTimer = setInterval(() => { for (const id of views.keys()) updateView(id).catch(() => {}); }, 500);
    if (!views.size && viewTimer) { clearInterval(viewTimer); viewTimer = null; }
    await updateView(botId, on);
  };
  // The computer's own window may always use the page (no "Assumir"); the phone's taps still need it.
  const personInput = async (botId, input, direct = false) => {
    if (!direct && !assumed.has(botId)) throw new Error('Toque em Assumir antes de usar a página.');
    return browser.command(botId, 'input', cleanPersonInput(input));
  };
  const panic = () => { for (const run of controls) run.controller.abort('panic'); return browser.close(); };
  const panicPath = panicEndpoint(directory); const pipe = process.platform === 'win32';
  // Refuse a second node using this directory. A stale socket can be removed after an unclean shutdown.
  if (pipe || existsSync(panicPath)) {
    const { createConnection } = await import('node:net');
    const live = await new Promise(resolve => { const socket = createConnection(panicPath); socket.on('connect', () => { socket.destroy(); resolve(true); }); socket.on('error', () => resolve(false)); });
    if (live) throw new Error('Já existe um nó usando esta pasta.');
    if (!pipe) unlinkSync(panicPath);
  }
  const panicServer = createSocket(socket => { socket.once('data', data => { if (data.toString() === 'panic') { panic(); socket.end('ok'); } else socket.end(); }); });
  await new Promise((resolve, reject) => { panicServer.once('error', reject); panicServer.listen(panicPath, resolve); }); if (!pipe) chmodSync(panicPath, 0o600);
  const phonesFile = join(directory, 'phones.json');
  const server = createHttps({ key: me.key, cert: me.cert, minVersion: 'TLSv1.3' }, (request, response) => response.writeHead(404).end());
  const sockets = new WebSocketServer({ server, maxPayload: MAX_FRAME });
  // The phone app that uses this computer's MyBots: its own secure channel (mobile/pc-channel.js), over a WebSocket straight to this
  // port or through the relay. Its devices are kept apart from the phones with their own MyBots (apps.json), with the same kind of secret.
  const appsFile = join(directory, 'apps.json');
  const apps = () => read(appsFile, []);
  const plainServer = createHttp((request, response) => response.writeHead(404).end());
  const appSockets = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 * 1024 + 64, perMessageDeflate: false });
  plainServer.on('upgrade', (request, socket, head) => { socket.on('error', () => {}); appSockets.handleUpgrade(request, socket, head, ws => { ws.on('error', () => {}); app(createWebSocketStream(ws)); }); });
  const appContext = {
    nodeId: me.id, name: me.name,
    // What the app learns each time it connects: where to find this computer next time.
    get info() { return { addresses: advertise(), port: plainServer.address()?.port, ...(relay ? { relay } : {}) }; },
    device: id => apps().find(item => item.id === id) || null,
    code: check => { const pairing = read(join(directory, 'pairing.json'), null); return pairing && Date.now() < pairing.expiresAt && check(pairing.code) ? pairing.code : null; },
    paired: ({ id, name, secret }) => {
      write(appsFile, [...apps().filter(item => item.id !== id), { id, name, secret, pairedAt: new Date().toISOString() }]);
      try { unlinkSync(join(directory, 'pairing.json')); } catch {}
      relayHost?.sync(); log(`${name} (app) pareado.`);
    }
  };
  function app(stream) { acceptApp(stream, appContext, (socket, device) => { log(`${device.name} (app) conectado.`); ui.serve(socket, { remote: true, device }); }); }
  // The relay hands over streams of bytes for both kinds of phone: told apart by the first byte (0x16 is a TLS hello from a
  // phone's own MyBots; "M" is the app's own channel). On a socket straight from the network the two use separate ports.
  const routeStream = stream => {
    stream.on('error', () => {});
    stream.once('data', first => {
      stream.pause?.(); stream.unshift(first);
      if (first[0] === 0x16) server.emit('connection', stream);
      else if (first[0] === 0x4d) app(stream);
      else stream.destroy();
      stream.resume?.();
    });
  };
  let current = { connections: {}, models: [] };
  const refresh = async () => { current = await status(); for (const ws of sockets.clients) if (ws.phone) ws.send(JSON.stringify({ type: 'status', ...current })); return current; };
  await refresh().catch(() => {});
  // With no IA connected it looks again soon, so an install or a login shows up by itself.
  let checkedAt = Date.now(), checking = null;
  const recheck = () => checking ||= refresh().catch(() => {}).finally(() => { checkedAt = Date.now(); checking = null; });
  const statusTimer = setInterval(() => {
    const states = Object.values(current.connections || {}), ready = states.some(item => item?.loggedIn) && !states.some(item => item?.unknown);
    if (Date.now() - checkedAt >= (ready ? 5 * 60000 : 20000)) recheck();
  }, 10000);
  // The MyBots window on this computer talks to the phone through the paired phone's connection.
  const bridge = phoneBridge();
  // The computer's own supervisor is reached the same way (its link to this node), for the sync between the two.
  const localBridge = phoneBridge();
  const ui = createUi({ port: uiPort, phone: bridge, local: () => own, sync: () => sync, apps: () => apps(), forgetApp: id => { write(appsFile, apps().filter(item => item.id !== id)); relayHost?.sync(); ui.dropApp(id); log('Um celular (app) foi esquecido.'); }, link: () => ({ path: phonePath }), sourceFile: join(directory, 'ui-source.json'), log, browser: { watch, input: (botId, input) => personInput(botId, input, true) }, dictation, tokenFile: join(directory, 'ui-token'), pairing: () => { const made = startPairing(directory, server.address().port, advertise, { relay, appPort: plainServer.address().port }); relayHost?.sync(); return made; }, apps: () => apps().map(({ secret, ...rest }) => rest), phones: () => read(phonesFile, []).filter(item => !item.local), ...(uiRoot ? { root: uiRoot } : {}), ...(downloads ? { downloads } : {}) });

  sockets.on('connection', (ws, request) => {
    const nonce = randomBytes(32).toString('base64url');
    const runs = new Map(); const waiting = new Map(); let proxy = null;
    const send = value => { if (ws.readyState === 1) ws.send(JSON.stringify(value)); };
    const timer = setTimeout(() => { if (!ws.phone) ws.terminate(); }, 15000);
    ws.alive = true; ws.on('pong', () => { ws.alive = true; });
    send({ type: 'hello', id: me.id, name: me.name, nonce });

    const ready = phone => {
      clearTimeout(timer); ws.phone = phone;
      // The computer's own supervisor is not a phone: the window reaches it directly (see local.mjs), and it only needs this node as its executor.
      if (!phone.local) { bridge.attach(ws); phonePath = pathOf(request.socket.remoteAddress); ui.broadcast('desktop.phone', { online: true }); sync?.phone(true); }
      else { localBridge.attach(ws); sync?.kick(); }
      log(`${phone.name} conectado (${request.socket.remoteAddress || 'pelo relé'}).`);
      ws.supervisorKey = phone.id || (phone.local ? 'local' : phone.name);
      ws.supervisorSend = value => { if (ws.readyState !== 1) return false; ws.send(JSON.stringify(value)); return true; }; supervisors.set(ws.supervisorKey, ws.supervisorSend);
      for (const item of jobs.unreported(ws.supervisorKey)) ws.supervisorSend({ type: 'job_done', botId: item.botId, job: item.job, tail: item.tail });
      send({ type: 'ready', id: me.id, name: me.name, desktop: hasDesktopControl(), ...(relay && !phone.local ? { relay } : {}), addresses: phone.local ? ['127.0.0.1'] : advertise(), port: server.address().port, ...current });
    };
    // Tool calls of the IA running here go to the phone's supervisor, which checks the run token as usual.
    const tunnel = () => proxy ||= new Promise((resolve, reject) => {
      const http = createHttp(async (request, response) => {
        if (!TUNNEL_PATHS.includes(request.url) || request.headers.origin) { response.writeHead(403).end(); return; }
        const chunks = []; let size = 0;
        for await (const chunk of request) { size += chunk.length; if (size > 4_000_000) { response.writeHead(413).end(); return; } chunks.push(chunk); }
        const rid = randomUUID();
        const answer = await new Promise(done => {
          const timeout = setTimeout(() => { waiting.delete(rid); done({ status: 504, headers: {}, body: '' }); }, 150000);
          waiting.set(rid, value => { clearTimeout(timeout); waiting.delete(rid); done(value); });
          send({ type: 'http', rid, method: request.method, path: request.url, body: Buffer.concat(chunks).toString('utf8'),
            headers: Object.fromEntries(['authorization', 'content-type', 'mcp-session-id', 'accept'].filter(name => request.headers[name]).map(name => [name, request.headers[name]])) });
        });
        response.writeHead(answer.status, answer.headers).end(answer.body);
      });
      http.on('error', reject);
      http.listen(0, '127.0.0.1', () => resolve(http));
    });

    ws.on('message', async raw => {
      let message; try { message = JSON.parse(raw); } catch { ws.terminate(); return; }
      if (!ws.phone) {
        const phones = read(phonesFile, []);
        if (message.type === 'pair' && typeof message.code === 'string' && typeof message.phoneId === 'string') {
          const used = ['pairing.json', 'pairing-local.json'].map(name => ({ name, pairing: read(join(directory, name), null) })).find(({ pairing }) => pairing && Date.now() < pairing.expiresAt && Buffer.byteLength(message.code) === Buffer.byteLength(pairing.code) && timingSafeEqual(Buffer.from(message.code), Buffer.from(pairing.code)));
          if (!used) { send({ type: 'refused', error: 'Código de pareamento inválido ou vencido. Gere outro no computador.' }); ws.close(); return; }
          try { unlinkSync(join(directory, used.name)); } catch {}
          const isLocal = used.name === 'pairing-local.json';
          // A code made for the computer's own supervisor must come from this same machine.
          if (isLocal && !/^(::1|::ffff:)?127\./.test(request.socket.remoteAddress || '') && request.socket.remoteAddress !== '::1') { send({ type: 'refused', error: 'Pareamento local recusado.' }); ws.close(); return; }
          const phone = { id: message.phoneId.slice(0, 64), name: isLocal ? 'Este computador' : String(message.phoneName || 'Celular').slice(0, 40), secret: randomBytes(32).toString('base64url'), pairedAt: new Date().toISOString(), ...(isLocal ? { local: true } : {}) };
          write(phonesFile, [...phones.filter(item => item.id !== phone.id), phone]); relayHost?.sync();
          send({ type: 'paired', secret: phone.secret }); ready(phone); return;
        }
        const phone = message.type === 'auth' && phones.find(item => item.id === message.phoneId);
        const expected = phone && proof(phone.secret, nonce);
        if (!expected || typeof message.proof !== 'string' || Buffer.byteLength(message.proof) !== Buffer.byteLength(expected) || !timingSafeEqual(Buffer.from(message.proof), Buffer.from(expected))) {
          send({ type: 'refused', error: 'Este celular não está pareado com o computador.' }); ws.close(); return;
        }
        ready(phone); return;
      }
      if (message.type === 'rpc_reply') { (ws.phone.local ? localBridge : bridge).answer(message); return; }
      if (message.type === 'app_reset_stop' && typeof message.rid === 'string' && Array.isArray(message.botIds)) {
        await jobs.stopFor(message.botIds.filter(uuid));
        send({ type: 'pc_result', rid: message.rid, result: { stopped: true } });
        return;
      }
      if (message.type === 'event') {
        if (message.event === 'app.reset' && Array.isArray(message.data?.botIds)) {
          const ids = message.data.botIds.filter(uuid);
          for (const id of ids) {
            views.delete(id); assumed.delete(id); viewOptions.delete(id); browserModes.delete(id);
            viewGovernor.next(id, { on: false });
          }
          jobs.discard(ids).catch(error => log(`Não consegui limpar os trabalhos do reset: ${error.message}`));
          for (const id of ids) browser.discard?.(id)?.catch(error => log(`Não consegui limpar os downloads do reset: ${error.message}`));
        }
        if (!ws.phone.local && ['phone.changed', 'phone.stopped'].includes(message.event)) localBridge.tell({ type: 'phone_state', event: message.event, data: message.data });
        if (!ws.phone.local && !(message.event === 'app.reset' && message.data?.replay)) ui.broadcast(message.event, message.data);
        if (worthSyncing(message.event)) sync?.kick();
        return;
      }
      // A bot of this computer's own MyBots using the paired phone: the phone decides and answers (supervisor/phone.mjs, lend).
      if (message.type === 'phone_command' && ws.phone.local && typeof message.rid === 'string') {
        try {
          if (!bridge.online()) throw new Error('O celular está fora de alcance agora. Ele precisa estar ligado, com internet e com o MyBots funcionando nele (Ajustes → Dispositivos → Usar neste celular).');
          send({ type: 'pc_result', rid: message.rid, result: await bridge.call('sync.phone', { op: message.op, args: message.args }) });
        } catch (error) { send({ type: 'pc_result', rid: message.rid, error: /^Isto só pode ser feito no celular/.test(error.message) ? 'O MyBots do celular precisa ser atualizado para isso funcionar pelo computador.' : error.message }); }
        return;
      }
      if (message.type === 'browser_view' && typeof message.botId === 'string') {
        ws.views ||= new Map();
        if (message.on && !ws.views.has(message.botId)) {
          let previous = {};
          ws.views.set(message.botId, paced(frame => {
            if (!frame.image) { send({ type: 'browser_frame', botId: message.botId, ...frame }); return; }
            if (ws.readyState !== 1) return;
            const value = { botId: message.botId, ...frame }; ws.send(encodeFrame(value, previous)); previous = frameMetadata(value);
          }, () => ws.readyState === 1 && ws.bufferedAmount > 1_000_000));
          ws.views.get(message.botId).bufferedAmount = () => ws.bufferedAmount;
        }
        const sink = ws.views.get(message.botId);
        if (!message.on) ws.views.delete(message.botId);
        if (sink) watch(message.botId, sink, Boolean(message.on), message.browserMode || 'shared', message).catch(() => {});
        return;
      }
      if (message.type === 'browser_files' && typeof message.rid === 'string') {
        try { send({ type: 'pc_result', rid: message.rid, result: browserFiles(browser.downloads || join(directory, 'downloads'), message.botId, message.op, message.name) }); }
        catch (error) { send({ type: 'pc_result', rid: message.rid, error: error.message }); }
        return;
      }
      if (message.type === 'pc_file' && typeof message.rid === 'string') {
        try {
          const run = [...runs.values()].find(item => item.bot.id === message.botId && item.computer);
          send({ type: 'pc_result', rid: message.rid, result: botFilePart(run?.computer, message.path, Number.isInteger(message.offset) && message.offset >= 0 ? message.offset : 0) });
        } catch (error) { send({ type: 'pc_result', rid: message.rid, error: error.message }); }
        return;
      }
      // "Tentar" and "Verificar" in the app: look at the IAs again now; the answer is the usual status message.
      if (message.type === 'status_refresh') { await recheck(); return; }
      if (message.type === 'ai_accounts' && typeof message.rid === 'string') {
        try { send({ type: 'pc_result', rid: message.rid, result: await manage(message, { accounts, refresh }) }); }
        catch (error) { send({ type: 'pc_result', rid: message.rid, error: error.message }); }
        return;
      }
      // The phone's "Atualizar o computador": the window of this computer looks for, or installs, its new version.
      if (message.type === 'pc_update' && typeof message.rid === 'string') {
        try {
          const info = electronInfo(directory);
          if (!info) throw new Error('A janela do MyBots não está aberta no computador: abra o app lá para atualizar.');
          const path = { state: '/update/state', check: '/update/check', install: '/update/install' }[message.op];
          if (!path) throw new Error('Pedido inválido.');
          send({ type: 'pc_result', rid: message.rid, result: await electronCall(info, path) });
        } catch (error) { send({ type: 'pc_result', rid: message.rid, error: error.message }); }
        return;
      }
      // The IAs installed here (Codex, Claude Code, Antigravity, opencode): their versions, and updating them, asked by the phone.
      if (message.type === 'ai_runtime' && typeof message.rid === 'string') {
        try { send({ type: 'pc_result', rid: message.rid, result: message.op === 'update' ? await aiUpdate() : await aiStatus() }); }
        catch (error) { send({ type: 'pc_result', rid: message.rid, error: error.message }); }
        return;
      }
      // A skill from GitHub that the person approved on the phone or here (team_install_skill): downloaded and copied to ~/.agents/skills.
      if (message.type === 'agent_skill_install' && typeof message.rid === 'string') {
        try { send({ type: 'pc_result', rid: message.rid, result: await installFromGithub(githubSource(message.url, message.path)) }); }
        catch (error) { send({ type: 'pc_result', rid: message.rid, error: String(error?.message || error).slice(0, 300) }); }
        return;
      }
      if (message.type === 'agent_skills' && typeof message.rid === 'string') {
        try { send({ type: 'pc_result', rid: message.rid, result: { skills: discover().map(({ id, name, description, path, source }) => ({ id, name, description, path, source })) } }); }
        catch (error) { send({ type: 'pc_result', rid: message.rid, error: error.message }); }
        return;
      }
      if (message.type === 'browser_control' && message.control && typeof message.control === 'object') { for (const [id, mode] of Object.entries(message.modes || {})) if (['own','shared','separate','mine','claude'].includes(mode) || ACCOUNT_SLOT.test(mode)) configureBrowser({ id, browserMode: mode }); const previousControl = assumed; assumed = new Set(Object.entries(message.control).filter(([, who]) => who === 'person').map(([botId]) => botId)); for (const botId of previousControl) if (!assumed.has(botId)) browser.command(botId, 'device', { restore: true }).catch(() => {}); for (const botId of views.keys()) updateView(botId).catch(() => {}); return; }
      if (message.type === 'browser_input' && typeof message.botId === 'string') {
        personInput(message.botId, message.input).then(() => { if (message.rid) send({ type: 'pc_result', rid: message.rid, result: { sent: true } }); }, () => message.rid ? send({ type: 'pc_result', rid: message.rid, error: 'Entrada recusada.' }) : send({ type: 'browser_frame', botId: message.botId, error: 'Toque em Assumir antes de usar a página.' }));
        return;
      }
      if (message.type === 'http_reply') { waiting.get(message.rid)?.({ status: message.status, headers: message.headers || {}, body: message.body || '' }); return; }
      if (message.type === 'cancel') { runs.get(message.id)?.controller.abort('cancelled'); return; }
      if (message.type === 'job_ack' && typeof message.id === 'string') { jobs.markReported(message.id); return; }
      if (message.type === 'pc_command' && typeof message.op === 'string' && message.op.startsWith('job.')) {
        try {
          const run = message.id ? runs.get(message.id) : null, args = message.args && typeof message.args === 'object' ? message.args : {};
          const botId = run?.bot?.id || message.botId; if (typeof botId !== 'string' || !botId) throw new Error('Job sem bot.');
          let result;
          if (message.op === 'job.start') {
            if (!run || run.controller.signal.aborted || !run.tools?.computer || !run.workspace) throw new Error('Um job só começa durante uma resposta com o computador liberado.');
            result = jobs.start({ botId, command: args.command, label: args.label, minutes: args.minutes, cwd: run.workspace, wrap: run.wrap, owner: ws.supervisorKey });
          } else if (message.op === 'job.list') result = { jobs: jobs.list(botId) };
          else if (message.op === 'job.log') result = jobs.log(botId, String(args.id || ''), { bytes: args.bytes });
          else if (message.op === 'job.stop') result = jobs.stop(botId, String(args.id || ''));
          else throw new Error('Operação de job desconhecida.');
          send({ type: 'pc_result', rid: message.rid, result });
        } catch (error) { send({ type: 'pc_result', rid: message.rid, error: error.message }); }
        return;
      }
      if (message.type === 'pc_command') {
        // A bot that answers on the phone has no run here: its browser ops are checked by the supervisor, and only the bot's own Chromium is reachable.
        const direct = !message.id && typeof message.botId === 'string' && (['shared', 'separate'].includes(message.mode) || ACCOUNT_SLOT.test(message.mode)) && /^browser\.(act|tabs|find|open|read|inspect|click|type|upload|wait|screenshot|login|login_fill|login_cancel|pay|pay_fill|pay_clear|thumb|viewport)$/.test(message.op);
        if (direct && browserModes.get(message.botId) !== message.mode) configureBrowser({ id: message.botId, browserMode: message.mode });
        const run = direct ? { controller: new AbortController(), bot: { id: message.botId, browserMode: message.mode }, tools: { browser: true } } : runs.get(message.id);
        try {
          if (!run || run.controller.signal.aborted) throw new Error('A resposta no computador já foi interrompida.');
          const isDesktop = typeof message.op === 'string' && message.op.startsWith('desktop.');
          const mainChrome = browserMode(run.bot) === 'claude';
          const chrome = mainChrome && message.op === 'chrome.begin';
          if (isDesktop ? !run.tools?.desktop : !run.tools?.browser || (!chrome && (mainChrome || !/^browser\.(act|tabs|find|open|read|inspect|click|type|upload|wait|screenshot|login|login_fill|login_cancel|pay|pay_fill|pay_clear|thumb|viewport)$/.test(message.op)))) throw new Error('Ferramenta não permitida nesta resposta.');
          if (!isDesktop && browserMode(run.bot) === 'mine' && [...assumed].some(id => browserModes.get(id) === 'mine')) throw new Error('A pessoa assumiu Meu Chrome. Espere ela devolver.');
          // Only the screen and the mouse have one pilot at a time; each bot's browser is its own, so they run side by side.
          // The screen is held by the bot that used it last, until its turn ends or a minute goes by without it touching the screen
          // (a bot that clicked once and went on to other work held it for its whole turn, 13/11/2026). The refusal names who has it.
          if (isDesktop) {
            if (owner && owner !== run && Date.now() - (owner.desktopAt || 0) < DESKTOP_IDLE_MS) throw new Error(`${owner.bot?.name || 'Outro bot'} está controlando o computador (usou a tela há ${Math.round((Date.now() - owner.desktopAt) / 1000)} s). Aguarde: o controle fica livre quando ele terminar ou depois de 1 minuto sem mexer na tela.`);
            owner = run; run.desktopAt = Date.now();
          }
          run.indicator ||= direct ? Promise.resolve(() => {}) : desktop.indicate(run.bot);
          const dismiss = await run.indicator;
          if (run.controller.signal.aborted) { await dismiss(); throw new Error('Controle interrompido.'); }
          const result = chrome ? { ready: true } : isDesktop ? await desktop.command(message.op, message.args, run.controller.signal) : await browser.command(run.bot.id, message.op.slice(8), message.args, run.controller.signal);
          if (run.controller.signal.aborted) throw new Error('Controle interrompido.');
          send({ type: 'pc_result', rid: message.rid, result });
        } catch (error) { send({ type: 'pc_result', rid: message.rid, error: error.message }); }
        return;
      }
      if (message.type !== 'run' || typeof message.id !== 'string' || runs.has(message.id)) return;
      const controller = new AbortController(); const run = { controller, bot: message.bot || {}, tools: message.tools };
      runs.set(message.id, run); controls.add(run);
      controller.signal.addEventListener('abort', () => { if (controller.signal.reason !== 'finished') browser.stop(run.bot.id); run.indicator?.then(dismiss => dismiss(), () => {}); }, { once: true });
      try {
        const bot = message.bot || {}; configureBrowser(bot);
        const workspace = workspaceFor(directory, projects, bot);
        const endpoint = message.tools ? `http://127.0.0.1:${(await tunnel()).address().port}` : null;
        const enabledSkills = message.tools?.computer ? activeSkills(bot, discover()) : enabledFor(bot, discover());
        const wrap = sandboxFor(bot.provider, homedir(), undefined, directory, { skills: enabledSkills, gpu: bot.gpu === true, accountDir: accounts.folder(bot.provider || 'codex', bot.aiAccount), github: Boolean(message.tools?.github) });
        // Linux: bubblewrap is mandatory. Windows and macOS have no isolation yet: the turn runs without it and, as the owner chose
        // (12/11/2026), a bot allowed to use the computer has a free terminal there with every IA (Codex, Claude and Antigravity).
        if (!wrap && hasIsolation()) throw new Error('Instale bubblewrap no computador antes de responder; o isolamento é obrigatório.');
        run.wrap = wrap; run.workspace = workspace;
        log(`Respondendo como ${bot.name}.`);
        const computer = message.tools ? computerFor(message.tools.computer, workspace, undefined, enabledSkills) : undefined; run.computer = computer || null;
        if (computer && wrap) computer.github = Boolean(message.tools.github);
        // Drawing a character: the mold goes in as the picture, copied to the bot's folder, which the isolation can read.
        const mold = message.mold === true ? join(workspace, '.mybots-molde.png') : null; if (mold) copyFileSync(new URL('../supervisor/character-mold.png', import.meta.url), mold);
        const reply = await execute(bot, message.prompt, {
          ...(mold ? { images: [mold] } : {}),
          signal: controller.signal, workspace,
          wrap,
          tools: message.tools ? { ...message.tools, desktop: Boolean(message.tools.desktop) && hasDesktopControl(), isolated: hasIsolation(), chrome: browserMode(bot) === 'claude' && Boolean(message.tools.browser), browserMode: browserMode(bot), device: me.name, computer, skills: enabledSkills, gpu: bot.gpu === true, endpoint, entry: fileURLToPath(new URL('../supervisor/mcp/index.mjs', import.meta.url)) } : undefined,
          onSession: async sessionId => send({ type: 'session', id: message.id, sessionId }), onProcess: () => {},
          onProgress: progress => send({ type: 'progress', id: message.id, ...progress }),
          onDelta: draft => send({ type: 'progress', id: message.id, draft })
        });
        if (controller.signal.aborted) throw new Error(controller.signal.reason === 'panic' ? 'Resposta interrompida pela tecla de pânico no computador.' : 'Resposta interrompida.');
        // Pictures the model drew travel as text (a Buffer inside JSON arrives as something else).
        send({ type: 'done', id: message.id, reply: reply?.images?.length ? { ...reply, images: reply.images.map(({ bytes, ...image }) => ({ ...image, data: Buffer.from(bytes).toString('base64') })) } : reply });
        // Antigravity brings no usage with its replies: the status (which reads it at most every 10 minutes) goes again after one.
        if (bot.provider === 'agy') refresh().catch(() => {});
      } catch (error) {
        if (error.output) await aiErrors.explain(error, { codex: 'ChatGPT', claude: 'Claude', agy: 'Gemini', opencode: 'opencode' }[run.bot.provider] || 'ChatGPT');
        if (error.kind) log(`Falha da IA (${error.kind}): ${error.diagnostic || 'sem detalhe reconhecido'}`);
        send({ type: 'failed', id: message.id, error: controller.signal.reason === 'panic' ? 'Resposta interrompida pela tecla de pânico no computador.' : error.message, ...(error.codexSessionId ? { codexSessionId: error.codexSessionId } : {}) });
      } finally {
        if (message.mold === true && run.workspace) rmSync(join(run.workspace, '.mybots-molde.png'), { force: true });
        runs.delete(message.id); controls.delete(run); if (owner === run) owner = null;
        // A login or payment still pending ends with the turn, and a card left in a checkout's fields is cleared.
        if (!controller.signal.aborted && (browser.running ? browser.running(run.bot.id) : browser.workers?.has(run.bot.id))) {
          await browser.command(run.bot.id, 'login_cancel', {}, controller.signal).catch(() => {});
          await browser.command(run.bot.id, 'pay_clear', {}, controller.signal).catch(() => {});
        }
        controller.abort('finished');
      }
    });
    ws.on('close', () => {
      clearTimeout(timer); if (ws.supervisorKey && supervisors.get(ws.supervisorKey) === ws.supervisorSend) supervisors.delete(ws.supervisorKey);
      // The phone went away: its turns end there (it marks them interrupted) and must not keep running here.
      for (const run of runs.values()) run.controller.abort('phone_lost');
      for (const done of waiting.values()) done({ status: 502, headers: {}, body: '' });
      assumed = new Set();
      for (const [botId, sink] of ws.views || []) watch(botId, sink, false).catch(() => {});
      proxy?.then(http => http.close(), () => {});
      if (ws.phone) { log(`${ws.phone.name} desconectado.`); if (!ws.phone.local) { bridge.detach(ws); phonePath = null; ui.broadcast('desktop.phone', { online: false }); sync?.phone(false); } else localBridge.detach(ws); }
    });
  });
  const ping = setInterval(() => { for (const ws of sockets.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } } }, 20000);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, resolve); });
  // The phone app's own port, next to the main one (3233 by default).
  // The port asked for plus 3 (not the drawn one: with port 0 the app's port is drawn too). If something else holds it, any free port
  // does: the app learns the real one at each connection, and the node must never fail to start for this.
  const listenApp = wanted => new Promise((resolve, reject) => { const failed = error => { plainServer.off('listening', done); reject(error); }; const done = () => { plainServer.off('error', failed); resolve(); }; plainServer.once('error', failed); plainServer.once('listening', done); plainServer.listen(wanted, host); });
  await listenApp(appPort ?? (port ? port + 3 : 0)).catch(async error => { if (error.code !== 'EADDRINUSE') throw error; log(`A porta do app já está em uso; usando outra.`); await listenApp(0); });
  const windowPort = await ui.listen();
  const discovery = await createDiscovery({ id: me.id, port: server.address().port, addresses: advertise, discoveryPort, allowLoopback: discoveryLoopback, log });
  // The relay: the computer waits there (outbound only, nothing opened at home) for each paired phone, and a phone that
  // cannot reach it directly arrives through a tunnel. The tunnel carries the same TLS and proof as a direct connection.
  if (relay) relayHost = hostRelay({ relay, log, rooms: () => {
      // One room per paired phone, and one for a QR that is still valid (named from its code, which only the QR holds).
      const pairing = read(join(directory, 'pairing.json'), null);
      return [...[...read(phonesFile, []).filter(item => !item.local), ...apps()].filter(item => item.secret).map(item => roomFor(item.secret)), ...(pairing && Date.now() < pairing.expiresAt ? [roomFor(pairing.code)] : [])];
    }, onStream: routeStream });
  const relayTimer = relayHost ? setInterval(() => relayHost.sync(), 30000) : null; relayTimer?.unref?.();
  // The computer's own MyBots (a supervisor with its own database), so the computer works with the phone off.
  if (localOptions) {
    own = createLocal({ directory, nodePort: () => server.address().port, identity: () => me, pairing: () => startPairing(directory, server.address().port, () => ['127.0.0.1'], { local: true }), log, ...localOptions });
    own.start().catch(() => {});
    // The two supervisors (the phone's and this computer's) share their bots and conversations while both are on.
    if (syncOptions) sync = createSync({ directory, log, ...syncOptions, phone: { online: () => bridge.online(), call: (method, params) => bridge.call(method, params) }, local: { online: () => localBridge.online(), call: (method, params) => localBridge.call(method, params) } });
  }
  return { id: me.id, name: me.name, fingerprint: me.fingerprint, port: server.address().port, uiPort: windowPort, discoveryPort: discovery.port, refresh,
    pairing: () => { const made = startPairing(directory, server.address().port, advertise, { relay, appPort: plainServer.address().port }); relayHost?.sync(); return made; },
    phones: () => read(phonesFile, []).filter(item => !item.local).map(({ secret, ...phone }) => phone), apps: () => apps().map(({ secret, ...rest }) => rest), panic, local: () => own, relay: () => relayHost, sync: () => sync,
    async close() { const stopped = panic(); jobs.close(); dictation.close(); clearInterval(ping); clearInterval(statusTimer); clearInterval(viewTimer); for (const ws of sockets.clients) ws.terminate(); clearInterval(relayTimer); relayHost?.close(); sync?.close(); for (const ws of appSockets.clients) ws.terminate(); await Promise.all([stopped, own?.close(), new Promise(resolve => server.close(resolve)), new Promise(resolve => { plainServer.close(resolve); plainServer.closeAllConnections?.(); }), new Promise(resolve => panicServer.close(resolve)), ui.close(), discovery.close()]); } };
}
