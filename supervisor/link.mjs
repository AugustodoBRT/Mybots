import { memoryMethods } from './person-memory.mjs';
import { goalMethods } from './goals.mjs';
import { noteMethods } from './notes.mjs';
import { browserMode, browserSlot } from '../mobile/local.js';
import { createHmac, randomUUID } from 'node:crypto';
import WebSocket from 'ws';
import { decodeFrame, frameMetadata, viewSize } from './browser-frame.mjs';
import { discover, pathOf } from './discovery.mjs';
import { connect as tlsConnect } from 'node:tls';
import { dialRelay, roomFor, validRelay } from './relay.mjs';

// What the computer may ask the phone's supervisor for: only the IA's tool calls, each checked by its run token.
export const TUNNEL_PATHS = ['/mcp', '/tools/claim', '/tools/call', '/tools/list', '/tools/chrome', '/tools/approval'];
export const MAX_FRAME = 32 * 1024 * 1024;
const NOT_FOUND = 'Não achei o computador. Confira se ele está ligado, com o MyBots aberto e com internet.';
const RETRY_MS = [2000, 5000, 10000, 20000, 30000];
const HEADERS = ['authorization', 'content-type', 'mcp-session-id', 'accept'];
// What the MyBots window on the computer may do on the phone: the conversation and the bots, not secrets,
// backups, connectors with passwords, pairing or the phone's own hardware.
export const DESKTOP_METHODS = [...noteMethods, ...memoryMethods, ...goalMethods, 'state.get', 'approval.history', 'notices.list', 'notices.read', 'notices.reply', 'app.reset', 'ai.accounts', 'pc.update', 'ai.status', 'ai.update', 'ai.auto', 'decision.answer', 'chief.weekly', 'budget.set', 'table.access', 'tables.list', 'google.accounts.add', 'google.login', 'bot.phoneControl', 'connection.refresh', 'bots.list', 'bot.create', 'bot.update', 'character.draw', 'character.clear', 'bot.delete', 'bot.apps', 'bot.profile', 'chat.page', 'bot.newSession', 'bot.resumeSession', 'room.newSession', 'chat.read', 'chat.search', 'search.all', 'message.pin', 'message.react', 'message.delete', 'queue.pause', 'task.steer', 'chat.send',
  'tasks.list', 'jobs.list', 'jobs.log', 'jobs.stop', 'task.cancel', 'grants.set', 'approval.respond', 'room.create', 'room.update', 'room.delete', 'room.send', 'side.create', 'side.rename', 'side.delete', 'person.update', 'activity.timeline', 'approval.permission.revoke', 'negotiation.respond',
  'limits.refresh', 'account.connectors', 'routines.list', 'routine.confirm', 'routine.preferences', 'routine.runs', 'routine.update', 'routine.delete', 'routine.run', 'initiative.set', 'initiative.unwatch', 'feed.get', 'feed.instructions', 'feed.less', 'tour.show', 'style.set', 'diary.latest', 'item.complete', 'library.files', 'library.save_reply', 'file.read', 'file.resolve', 'file.uploadStart', 'file.uploadChunk', 'computer.retry', 'skill.run', 'skill.remove', 'browser.control',
  'agent.skills', 'browser.steps', 'browser.stepImage', 'browser.downloads', 'browser.download.open', 'browser.download.send', 'phone.status', 'phone.stop', 'phone.frame', 'browser.phoneFrame', 'browser.phoneInput', 'passwords.list', 'passwords.save', 'passwords.remove', 'passwords.import'];
// What only the computer's own node may ask (the sync between the two supervisors); never the window.
export const SYNC_METHODS = ['sync.phone', 'sync.status', 'sync.changes', 'sync.apply', 'sync.mark', 'sync.have', 'sync.file', 'sync.fileWrite', 'passwords.sync', 'passwords.export', 'passwords.merge'];
// Events the window needs to refresh; the phone's notice delivery (bot.notify) stays on the phone.
const DESKTOP_EVENTS = ['phone.stopped', 'app.reset', 'approval.request', 'notices.changed', 'feed.changed', 'tour.changed', 'goal.changed', 'routine.changed', 'memory.changed', 'notes.changed', 'task.progress', 'task.settled', 'chat.read', 'passwords.changed', 'message.draft', 'task.done', 'activity.new', 'connection.changed', 'browser.changed', 'message.added', 'message.updated', 'message.deleted', 'bot.updated', 'chat.reset', 'room.deleted', 'browser.step', 'browser.download', 'phone.changed'];

/** What the phone proves at each connection: it holds the secret the computer gave it at pairing. */
export const proof = (secret, nonce) => createHmac('sha256', secret).update('mybots-link:' + nonce).digest('base64url');

/** The pairing link the computer's QR carries: who it is, where, its certificate and a one-use code. */
export function pairingLink({ id, name, port, fingerprint, code, addresses, relay, appPort }) {
  // The certificate's SHA-256 goes as base64url (43 characters instead of 95), so the QR stays small.
  return 'mybots://computador?' + new URLSearchParams({ v: '1', id, n: name, p: String(port), f: Buffer.from(fingerprint.replace(/:/g, ''), 'hex').toString('base64url'), c: code, a: addresses.join(','), ...(validRelay(relay) ? { r: relay } : {}), ...(Number.isInteger(appPort) && appPort > 0 ? { q: String(appPort) } : {}) });
}
export function parsePairing(text) {
  let url; try { url = new URL(String(text).trim()); } catch { url = null; }
  const get = name => url?.searchParams.get(name) || '';
  const port = Number(get('p')); const addresses = get('a').split(',').filter(item => /^[0-9a-z.:-]{1,253}$/i.test(item)).slice(0, 6);
  if (!url || url.protocol !== 'mybots:' || url.host !== 'computador' || get('v') !== '1' || !/^[A-Za-z0-9_-]{1,64}$/.test(get('id')) || !Number.isInteger(port) || port < 1 || port > 65535
    || !/^[A-Za-z0-9_-]{43}$/.test(get('f')) || !/^[A-Za-z0-9_-]{8,64}$/.test(get('c')) || !addresses.length) throw new Error('Este QR não é de um computador com o MyBots.');
  const fingerprint = Buffer.from(get('f'), 'base64url').toString('hex').toUpperCase().match(/../g).join(':');
  const relay = validRelay(get('r')) ? get('r').replace(/\/$/, '') : '';
  return { id: get('id'), name: get('n').slice(0, 40) || 'Computador', port, fingerprint, code: get('c'), addresses, ...(relay ? { relay } : {}) };
}

/**
 * The phone's side of the link to the paired computer. The phone always dials out (its supervisor keeps listening
 * on 127.0.0.1 only), checks the computer's certificate against the one pinned at pairing, proves itself with
 * the pairing secret, and then lends the computer to the queue as a node (`nodes.connect`) until the link drops.
 */
export class Link {
  constructor(db, nodes, { port, changed = () => {}, rpc = null, WebSocketClass = WebSocket, discoveryTargets, discoveryPort, discoveryTimeout = 2000 } = {}) {
    Object.assign(this, { db, nodes, port, changed, rpc, WebSocketClass, discoveryTargets, discoveryPort, discoveryTimeout });
    this.lastDiscovery = -Infinity; this.generation = 0;
    this.runs = new Map(); this.state = 'offline'; this.error = ''; this.attempt = 0; this.closed = false;
    this.commands = new Map(); this.statusWaiting = [];
    // The bots' Chrome live views the app is watching, and who controls each browser; both are sent again on reconnect.
    this.watching = new Set(); this.viewOptions = new Map(); this.controls = {}; this.onFrame = () => {}; this.onJob = () => {}; this.onPhone = () => {};
  }
  /** Usage windows the computer read (Antigravity's): kept like the ones that come with a reply. */
  takeLimits(limits) {
    if (!limits || typeof limits !== 'object') return;
    for (const provider of ['codex', 'claude', 'agy']) if (limits[provider]) try { this.db.setLimits(provider, limits[provider]); } catch {}
  }
  saved() { try { return JSON.parse(this.db.get("SELECT value FROM metadata WHERE key='link.computer'")?.value || 'null'); } catch { return null; } }
  save(value) { this.db.run("INSERT INTO metadata VALUES('link.computer',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify(value)); }
  phoneId() {
    let id = this.db.get("SELECT value FROM metadata WHERE key='link.phone'")?.value;
    if (!id) { id = randomUUID(); this.db.run("INSERT INTO metadata VALUES('link.phone',?)", id); }
    return id;
  }
  status() {
    const saved = this.saved();
    return saved ? { paired: true, id: saved.id, name: saved.name, addresses: saved.addresses, relay: Boolean(saved.relay), via: this.state === 'online' ? this.via || 'direct' : null, path: this.state === 'online' ? this.path || null : null, state: this.state, error: this.error } : { paired: false, state: 'offline' };
  }
  set(state, error = '') { if (state === this.state && error === this.error) return; this.state = state; this.error = error; this.changed('connection.changed'); }
  start() { if (this.saved() && !this.socket && !this.timer) void this.connect().catch(() => {}); }
  /** Opens a TLS WebSocket to one address and waits for the computer's hello, refusing any other certificate. */
  async open(address, port, fingerprint, via = null) {
    // Through the relay the same TLS runs inside the tunnel, still checked against the pinned certificate.
    const tunnel = via ? await dialRelay(via.relay, via.room) : null;
    return new Promise((resolve, reject) => {
      let ws, settled = false;
      const onUpgrade = response => { if (response.socket.getPeerCertificate?.()?.fingerprint256 !== fingerprint) fail(new Error('Outro aparelho respondeu no lugar do computador pareado.')); };
      const onClose = () => fail(new Error('A conexão fechou antes da resposta.'));
      const fail = error => {
        if (settled) return; settled = true; clearTimeout(timer);
        ws?.removeAllListeners('message'); ws?.off('close', onClose); ws?.off('upgrade', onUpgrade); ws?.off('error', fail);
        ws?.on('error', () => {});
        ws?.terminate(); tunnel?.destroy(); reject(error);
      };
      const timer = setTimeout(() => fail(new Error('timeout')), 8000);
      try {
        ws = new this.WebSocketClass(via ? 'wss://relay.mybots/' : `wss://${address.includes(':') ? `[${address}]` : address}:${port}/`,
          { rejectUnauthorized: false, handshakeTimeout: 5000, maxPayload: MAX_FRAME, ...(tunnel ? { createConnection: () => tlsConnect({ socket: tunnel, rejectUnauthorized: false, servername: 'mybots-pc', minVersion: 'TLSv1.3' }) } : {}) });
      } catch (error) { fail(error); return; }
      ws.on('upgrade', onUpgrade);
      ws.on('error', fail);
      ws.once('close', onClose);
      ws.once('message', raw => {
        if (settled) return; clearTimeout(timer);
        try {
          const hello = JSON.parse(raw);
          if (hello.type !== 'hello' || typeof hello.nonce !== 'string') throw new Error();
          settled = true; ws.off('error', fail); ws.off('close', onClose); ws.off('upgrade', onUpgrade);
          resolve({ ws, hello });
        } catch { fail(new Error('O computador respondeu algo inesperado.')); }
      });
    });
  }
  async reachDirect(target) {
    let last;
    for (const address of target.addresses) {
      try { const connection = await this.open(address, target.port, target.fingerprint); connection.path = pathOf(address); return connection; }
      catch (error) { last = error; if (/Outro aparelho/.test(error.message)) throw error; }
    }
    throw last || new Error('Sem endereço.');
  }
  /**
   * The direct way first (home network). The relay joins in when that fails or is slow, so at home it is
   * never touched and away from home the wait is short. The first to answer wins; the other is dropped.
   */
  async reach(target) {
    this.via = 'direct';
    if (!target.relay || !target.secret) { const connection = await this.reachDirect(target); this.path = connection.path; return connection; }
    const direct = this.reachDirect(target).then(connection => ({ connection, via: 'direct' }));
    const later = new Promise(resolve => { const timer = setTimeout(resolve, this.relayDelay ?? 1500); direct.then(() => { clearTimeout(timer); resolve('direct'); }, () => { clearTimeout(timer); resolve(); }); });
    const relayed = later.then(outcome => {
      if (outcome === 'direct') return new Promise(() => {});
      return this.open('relay', 0, target.fingerprint, { relay: target.relay, room: roomFor(target.secret) }).then(connection => ({ connection, via: 'relay' }));
    });
    const winner = await new Promise((resolve, reject) => {
      const errors = []; let done = false, failed = 0;
      [direct, relayed].forEach((attempt, index) => attempt.then(value => { if (done) { value.connection.ws.terminate(); return; } done = true; resolve(value); },
        error => { errors[index] = error; if (++failed === 2 && !done) reject(errors.find(item => /Outro aparelho/.test(item?.message || '')) || errors[0]); }));
    });
    this.via = winner.via; this.path = winner.via === 'relay' ? 'relay' : winner.connection.path; return winner.connection;
  }
  /** Connected through the relay: now and then, check whether the direct way works again and move to it. */
  watchDirect() {
    clearTimeout(this.directTimer); this.directTimer = null;
    if (this.closed || this.via !== 'relay') return;
    this.directTimer = setTimeout(async () => {
      const target = this.saved(); const socket = this.socket;
      if (!target || !socket || this.via !== 'relay') return;
      try { const probe = await this.reachDirect(target); probe.ws.terminate(); if (this.socket === socket && this.via === 'relay') { this.db.record('computer_direct', 'De volta à conexão direta com o computador.'); socket.terminate(); return; } }
      catch (error) { if (/Outro aparelho/.test(error.message)) return; }
      this.watchDirect();
    }, this.directEvery ?? 45000);
    this.directTimer.unref?.();
  }
  /** Pairs with the computer whose QR was scanned. The one-use code is traded for a secret kept on the phone. */
  async pair(text) {
    const target = parsePairing(text);
    let connection;
    try { connection = await this.reachDirect(target); }
    catch (error) { throw new Error(/Outro aparelho/.test(error.message) ? error.message : 'Não encontrei o computador. Confira se o MyBots está rodando nele e se os dois aparelhos estão com internet.'); }
    const { ws, hello } = connection; this.via = 'direct'; this.path = connection.path || 'lan';
    if (hello.id !== target.id) { ws.terminate(); throw new Error('Outro aparelho respondeu no lugar do computador.'); }
    const name = hello.name || target.name;
    // The answer is handled inside the link itself, so the computer's "ready" right after it is never missed.
    await new Promise((resolve, reject) => {
      this.drop();
      this.attach(ws, { reject, resolve: secret => {
        this.save({ id: target.id, name, port: target.port, fingerprint: target.fingerprint, addresses: target.addresses, ...(target.relay ? { relay: target.relay } : {}), secret, pairedAt: new Date().toISOString() });
        this.db.record('computer_paired', `${name} pareado.`); resolve();
      } });
      ws.send(JSON.stringify({ type: 'pair', code: target.code, phoneId: this.phoneId(), phoneName: 'Celular' }));
    });
    return { name };
  }
  forget() {
    const saved = this.saved();
    this.drop(); this.db.run("DELETE FROM metadata WHERE key='link.computer'");
    if (saved) this.db.record('computer_forgotten', `${saved.name} esquecido. Para usar de novo, pareie outra vez.`);
    this.set('offline');
    return { forgotten: true };
  }
  async connect(searchFirst = false) {
    this.timer = null;
    const target = this.saved(); const generation = this.generation;
    if (this.closed || !target || this.socket || this.connecting) return;
    this.connecting = true;
    const stale = () => this.closed || this.generation !== generation || this.socket;
    this.set('connecting', this.error);
    let connection, discoveredTarget, lastError;
    const recordDiscoveryError = error => {
      const reason = error?.code || 'erro de rede';
      if (!stale() && this.discoveryError !== reason) {
        this.discoveryError = reason;
        try { this.db.record('computer_discovery_error', `Descoberta local indisponível (${reason}). O pareamento por QR continua disponível.`); } catch {}
      }
    };
    const search = async () => {
      if (Date.now() - this.lastDiscovery < 15000) return;
      this.lastDiscovery = Date.now(); this.discoveryAbort = new AbortController();
      let candidates = [];
      try {
        candidates = await discover(target.id, { targets: this.discoveryTargets, port: this.discoveryPort, timeout: this.discoveryTimeout, signal: this.discoveryAbort.signal, onError: recordDiscoveryError });
      } catch (error) { recordDiscoveryError(error); return; }
      for (const candidate of candidates) {
        if (stale()) return;
        try {
          connection = await this.reachDirect({ ...target, ...candidate });
          if (connection.hello.id !== target.id) { connection.ws.terminate(); connection = null; lastError = new Error('Outro aparelho respondeu no lugar do computador pareado.'); continue; }
          discoveredTarget = candidate; return;
        } catch (error) { if (/Outro aparelho/.test(error.message)) lastError = error; }
      }
    };
    try {
      if (searchFirst) await search();
      if (!connection && !stale()) {
        try { connection = await this.reach(target); } catch (error) { lastError = error; }
      }
      if (!connection && !stale()) await search();
      if (stale()) { connection?.ws.terminate(); return; }
      if (!connection) return this.retry(/Outro aparelho/.test(lastError?.message || '') ? lastError.message : NOT_FOUND);
      const { ws, hello } = connection;
      if (discoveredTarget) { this.via = 'direct'; this.path = connection.path || 'lan'; }
      if (hello.id !== target.id) { ws.terminate(); return this.retry('Outro computador respondeu no endereço salvo.'); }
      // Persist discovery hints only after TLS and the computer's identity have been checked.
      if (discoveredTarget) this.save({ ...target, port: discoveredTarget.port, addresses: [...new Set([...discoveredTarget.addresses, ...target.addresses])].slice(0, 8) });
      ws.send(JSON.stringify({ type: 'auth', phoneId: this.phoneId(), proof: proof(target.secret, hello.nonce) }));
      this.attach(ws);
    } catch (error) {
      connection?.ws?.terminate();
      if (!stale()) this.retry(/Outro aparelho/.test(error?.message || '') ? error.message : NOT_FOUND);
    } finally {
      if (this.generation === generation) this.connecting = false;
    }
  }
  retry(error) {
    this.set('offline', error);
    if (this.closed || !this.saved()) return;
    this.timer = setTimeout(() => void this.connect().catch(() => {}), RETRY_MS[Math.min(this.attempt++, RETRY_MS.length - 1)]);
  }
  /** Asks the computer to look at its IAs now and waits for the answer (or gives up: an older computer ignores the request). */
  refreshStatus(timeout = 30000) {
    const ws = this.socket;
    if (this.state !== 'online' || ws?.readyState !== 1) { this.kick(); return Promise.resolve(); }
    return new Promise(resolve => {
      const done = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(done, timeout); timer.unref?.();
      this.statusWaiting.push(done);
      ws.send(JSON.stringify({ type: 'status_refresh' }));
    });
  }
  /** Connects again right away (the app came to the foreground or the network changed). */
  kick() { if (!this.socket && !this.connecting && !this.closed) { clearTimeout(this.timer); this.attempt = 0; void this.connect(this.state === 'offline').catch(() => {}); } }
  attach(ws, pairing = null) {
    const frames = new Map();
    this.socket = ws; let leave = null, refusal = ''; ws.alive = true;
    const send = value => { if (ws.readyState === 1) ws.send(JSON.stringify(value)); };
    ws.on('error', () => {});
    ws.on('pong', () => { ws.alive = true; });
    const ping = setInterval(() => { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } }, 20000);
    ws.on('message', async (raw, binary) => {
      if (binary) { try { const decoded = decodeFrame(raw); const frame = { ...frames.get(decoded.botId), ...decoded }; frames.set(frame.botId, frameMetadata(frame)); this.onFrame(frame); } catch { ws.close(1008); } return; }
      let message; try { message = JSON.parse(raw); } catch { ws.terminate(); return; }
      if (message.type === 'refused') { refusal = message.error || 'O computador recusou a conexão.'; pairing?.reject(new Error(refusal)); pairing = null; ws.close(); return; }
      if (message.type === 'paired' && pairing && typeof message.secret === 'string') { pairing.resolve(message.secret); pairing = null; return; }
      if (message.type === 'ready') {
        const saved = this.saved();
        // The computer's addresses change with the network; the ones it reports are tried first next time.
        if (saved && Array.isArray(message.addresses)) this.save({ ...saved, name: message.name || saved.name, port: Number.isInteger(message.port) && message.port > 0 && message.port <= 65535 ? message.port : saved.port, addresses: [...new Set([...message.addresses.filter(item => typeof item === 'string'), ...saved.addresses])].slice(0, 8), ...(validRelay(message.relay) ? { relay: message.relay.replace(/\/$/, '') } : {}) });
        this.attempt = 0; this.set('online'); this.watchDirect();
        for (const botId of this.watching) send({ type: 'browser_view', botId, on: true, ...this.viewOptions.get(botId), browserMode: browserMode(this.db.bot(botId)) });
        const bots = this.db.bots();
        send({ type: 'browser_control', control: this.controls, modes: Object.fromEntries(bots.filter(bot => !bot.deletedAt).map(bot => [bot.id, browserSlot(bot)])) });
        // A phone may have reset with the node off, including without a second local supervisor.
        // Replay cleanup for deleted bots when this authenticated link comes back.
        const reset = this.db.resetGeneration();
        const botIds = reset ? bots.filter(bot => bot.deletedAt).map(bot => bot.id) : [];
        if (botIds.length) send({ type: 'event', event: 'app.reset', data: { reset, botIds, replay: true } });
        this.takeLimits(message.limits);
        leave = this.nodes.connect({ id: message.id, name: message.name || saved?.name, connections: message.connections, models: message.models, accounts: message.accounts, desktop: message.desktop, execute: (bot, prompt, options) => this.run(send, bot, prompt, options) });
        return;
      }
      if (message.type === 'status') { for (const done of this.statusWaiting.splice(0)) done(); this.takeLimits(message.limits); this.nodes.update?.(this.saved()?.id, { connections: message.connections, models: message.models, accounts: message.accounts }); this.changed('connection.changed'); return; }
      if (message.type === 'http') { send({ type: 'http_reply', rid: message.rid, ...await this.local(message) }); return; }
      if (message.type === 'rpc') { send({ type: 'rpc_reply', rid: message.rid, ...await this.desktop(message) }); return; }
      if (message.type === 'job_done' && typeof message.botId === 'string' && message.job && typeof message.job.id === 'string') { try { this.onJob({ botId: message.botId, job: { ...message.job, label: String(message.job.label || '').slice(0, 80), note: typeof message.job.note === 'string' ? message.job.note.slice(0, 200) : undefined }, tail: String(message.tail || '').slice(-3000) }); send({ type: 'job_ack', id: message.job.id }); } catch {} return; }
      if (message.type === 'phone_state') { this.onPhone(message.event, message.data); return; }
      if (message.type === 'pc_result') { this.commands.get(message.rid)?.(message); return; }
      if (message.type === 'browser_frame' && typeof message.botId === 'string') { const { type, ...frame } = message; this.onFrame(frame); return; }
      const run = this.runs.get(message.id);
      if (!run) return;
      if (message.type === 'session') await run.onSession?.(message.sessionId);
      else if (message.type === 'progress' && typeof message.draft === 'string') run.onDelta?.(message.draft.slice(0, 20000));
      else if (message.type === 'progress') run.onProgress?.({ say: typeof message.say === 'string' ? message.say : undefined, step: typeof message.step === 'string' ? message.step : undefined });
      else if (message.type === 'done') run.resolve(Array.isArray(message.reply?.images) ? { ...message.reply, images: message.reply.images.filter(image => typeof image?.data === 'string').map(({ data, ...image }) => ({ ...image, bytes: Buffer.from(data, 'base64') })) } : message.reply);
      else if (message.type === 'failed') run.reject(Object.assign(new Error(message.error || 'O computador não concluiu a resposta.'), message.output ? { output: message.output } : {}, message.codexSessionId ? { codexSessionId: message.codexSessionId } : {}));
    });
    ws.on('close', () => {
      clearInterval(ping);
      if (this.closed) return;
      if (this.socket !== ws) { leave?.(); return; }
      for (const done of this.commands.values()) done({ error: 'O computador desconectou.' });
      if (this.socket === ws) this.socket = null;
      if (this.closed) return;
      // Interrupt first (the queue marks the turn "computer disconnected"), then end the waiting promises.
      leave?.();
      for (const run of this.runs.values()) run.reject(new Error('O computador desconectou.'));
      pairing?.reject(new Error('O computador fechou a conexão durante o pareamento.'));
      this.retry(refusal);
    });
  }
  drop() { clearTimeout(this.directTimer); this.generation++; this.connecting = false; this.lastDiscovery = -Infinity; this.discoveryAbort?.abort(); if (!this.closed) this.set('offline'); clearTimeout(this.timer); this.timer = null; const ws = this.socket; this.socket = null; ws?.terminate(); }
  /** Answers one forwarded tool request with the phone's own supervisor, on loopback. */
  async local({ method, path, headers = {}, body = '' }) {
    if (!TUNNEL_PATHS.includes(path) || !['GET', 'POST', 'DELETE'].includes(method)) return { status: 403, headers: {}, body: '' };
    try {
      const response = await fetch(`http://127.0.0.1:${this.port()}${path}`, { method, body: method === 'POST' ? body : undefined, signal: AbortSignal.timeout(145000),
        headers: Object.fromEntries(HEADERS.filter(name => typeof headers[name] === 'string').map(name => [name, headers[name]])) });
      return { status: response.status, body: await response.text(), headers: Object.fromEntries(['content-type', 'mcp-session-id'].filter(name => response.headers.get(name)).map(name => [name, response.headers.get(name)])) };
    } catch { return { status: 502, headers: {}, body: '' }; }
  }
  /** A request from the MyBots window on the computer, answered by the phone's supervisor like the app's own. */
  async desktop({ method, params }) {
    if (!(DESKTOP_METHODS.includes(method) || SYNC_METHODS.includes(method)) || !this.rpc) return { error: 'Isto só pode ser feito no celular.' };
    // The Livre level is chosen on the phone only, with its warning, never from the computer.
    if (['bot.create', 'bot.update'].includes(method) && params?.access === 'free') return { error: 'O nível Livre só se escolhe no app do celular.' };
    if (method === 'phone.stop') params = { source: 'computer' };
    if (noteMethods.includes(method) && params !== undefined && (!params || typeof params !== 'object' || Array.isArray(params))) return { error: 'Parâmetros de notas inválidos.' };
    try { return { result: await this.rpc(method, params && typeof params === 'object' && !Array.isArray(params) ? params : {}) }; }
    catch (error) { return { error: error.code ? 'Não foi possível gravar ou ler os dados do supervisor.' : error.message }; }
  }
  /** Supervisor events, for the window on the computer to refresh. */
  event(event, data) { if (DESKTOP_EVENTS.includes(event) && this.socket?.readyState === 1 && this.state === 'online') this.socket.send(JSON.stringify({ type: 'event', event, data })); }
  /** Starts or stops the live view of a bot's Chrome on the computer. */
  view(botId, on, options = {}) {
    if (on) this.viewOptions.set(botId, { ...viewSize(options), congested: Boolean(options.congested) }); else this.viewOptions.delete(botId);
    if (on) this.watching.add(botId); else this.watching.delete(botId);
    this.post({ type: 'browser_view', botId, on: Boolean(on), ...this.viewOptions.get(botId), browserMode: browserMode(this.db.bot(botId)) });
  }
  /** Who controls each bot's browser: the computer takes the person's taps only for a browser taken over here. */
  control(controls) { this.controls = { ...controls }; this.post({ type: 'browser_control', control: this.controls, modes: Object.fromEntries(this.db.bots().map(bot => [bot.id, browserSlot(bot)])) }); }
  /** A tap, key or address from the person, already checked against "Assumir" on the phone. */
  input(botId, input) {
    if (!this.post({ type: 'browser_input', botId, input })) throw new Error('O computador está desconectado.');
  }
  userInput(botId, input) {
    return new Promise((resolve, reject) => {
      const rid = randomUUID();
      const timer = setTimeout(() => done({ error: 'A entrada demorou para chegar ao computador.' }), 10000);
      const done = message => { clearTimeout(timer); this.commands.delete(rid); message.error ? reject(new Error('Não consegui enviar a entrada ao navegador.')) : resolve({ sent: true }); };
      this.commands.set(rid, done);
      if (!this.post({ type: 'browser_input', rid, botId, input })) done({ error: 'offline' });
    });
  }
  /** The downloads of a bot's browser on the computer: list, get (bytes) or delete. */
  files(botId, op, name) {
    return new Promise((resolve, reject) => {
      const rid = randomUUID();
      const timer = setTimeout(() => done({ error: 'O computador demorou para responder.' }), 60000);
      const done = ({ result, error }) => { clearTimeout(timer); this.commands.delete(rid); error ? reject(new Error(error === 'offline' ? 'O computador está desconectado.' : error)) : resolve(result || {}); };
      this.commands.set(rid, done);
      if (!this.post({ type: 'browser_files', rid, botId, op, ...(name ? { name } : {}) })) done({ error: 'offline' });
    });
  }
  /** One part of a file on the computer that a bot there asked to send (file_send with a path). */
  pcFile(botId, path, offset) {
    return new Promise((resolve, reject) => {
      const rid = randomUUID();
      const timer = setTimeout(() => done({ error: 'O computador demorou para responder.' }), 60000);
      const done = ({ result, error }) => { clearTimeout(timer); this.commands.delete(rid); error ? reject(new Error(error === 'offline' ? 'O computador está desconectado.' : error)) : resolve(result || {}); };
      this.commands.set(rid, done);
      if (!this.post({ type: 'pc_file', rid, botId, path, offset })) done({ error: 'offline' });
    });
  }
  /** The extra IA accounts of the computer: list, add, remove or verify one (the node does it on its own disk). */
  aiAccounts(op, params = {}) {
    return new Promise((resolve, reject) => {
      const rid = randomUUID();
      const timer = setTimeout(() => done({ error: 'O computador demorou para responder.' }), 60000);
      const done = ({ result, error }) => { clearTimeout(timer); this.commands.delete(rid); error ? reject(new Error(error === 'offline' ? 'O computador está desconectado.' : error)) : resolve(result || {}); };
      this.commands.set(rid, done);
      if (!this.post({ type: 'ai_accounts', rid, op, ...params })) done({ error: 'offline' });
    });
  }
  /** From the computer's own supervisor: a command for the paired phone's other apps, answered by the phone (see Phone.lend). */
  toPhone({ op, args, signal }) {
    return new Promise((resolve, reject) => {
      const rid = randomUUID(), stop = () => done({ error: 'Parado.' });
      const done = ({ result, error }) => { clearTimeout(timer); this.commands.delete(rid); signal?.removeEventListener('abort', stop); error ? reject(new Error(error)) : resolve(result || {}); };
      const timer = setTimeout(() => done({ error: 'O celular demorou para responder.' }), 70000);
      if (signal?.aborted) return stop();
      this.commands.set(rid, done); signal?.addEventListener('abort', stop, { once: true });
      if (!this.post({ type: 'phone_command', rid, op, args })) done({ error: 'O MyBots deste computador ainda está iniciando. Tente de novo em instantes.' });
    });
  }
  /** The computer's own update (its window's button): op is state, check or install. */
  pcUpdate(op) {
    return new Promise((resolve, reject) => {
      const rid = randomUUID();
      const timer = setTimeout(() => done({ error: 'O computador demorou para responder.' }), 30000);
      const done = ({ result, error }) => { clearTimeout(timer); this.commands.delete(rid); error ? reject(new Error(error === 'offline' ? 'O computador está desconectado.' : error)) : resolve(result || {}); };
      this.commands.set(rid, done);
      if (!this.post({ type: 'pc_update', rid, op })) done({ error: 'offline' });
    });
  }
  /** The IAs installed on the computer (lib/ai-runtimes.mjs): op is status or update (which may take minutes). */
  aiRuntime(op) {
    return new Promise((resolve, reject) => {
      const rid = randomUUID();
      const timer = setTimeout(() => done({ error: 'O computador demorou para responder.' }), op === 'update' ? 20 * 60000 : 60000);
      const done = ({ result, error }) => { clearTimeout(timer); this.commands.delete(rid); error ? reject(new Error(error === 'offline' ? 'O computador está desconectado.' : error)) : resolve(result || {}); };
      this.commands.set(rid, done);
      if (!this.post({ type: 'ai_runtime', rid, op })) done({ error: 'offline' });
    });
  }
  /** The skills (folders with SKILL.md) found on the computer, for the profile's list and to check what a bot turns on. */
  skills() {
    return new Promise((resolve, reject) => {
      const rid = randomUUID();
      const timer = setTimeout(() => done({ error: 'O computador demorou para responder.' }), 15000);
      const done = ({ result, error }) => { clearTimeout(timer); this.commands.delete(rid); error ? reject(new Error(error === 'offline' ? 'O computador está desconectado.' : error)) : resolve(result || {}); };
      this.commands.set(rid, done);
      if (!this.post({ type: 'agent_skills', rid })) done({ error: 'offline' });
    });
  }
  /** Installs on the computer a skill from GitHub the person already approved (lib/agent-skills.cjs installFromGithub). */
  installSkill({ url, path = '' }) {
    return new Promise((resolve, reject) => {
      const rid = randomUUID();
      const timer = setTimeout(() => done({ error: 'O computador demorou demais para baixar a skill.' }), 180000);
      const done = ({ result, error }) => { clearTimeout(timer); this.commands.delete(rid); error ? reject(new Error(error === 'offline' ? 'O computador está desconectado.' : error)) : resolve(result); };
      this.commands.set(rid, done);
      if (!this.post({ type: 'agent_skill_install', rid, url, path })) done({ error: 'offline' });
    });
  }
  post(value) { if (this.socket?.readyState !== 1 || this.state !== 'online') return false; this.socket.send(JSON.stringify(value)); return true; }
  stopResetJobs(botIds) {
    if (!botIds.length) return Promise.resolve();
    return new Promise(resolve => {
      const rid = randomUUID();
      const done = () => { clearTimeout(timer); this.commands.delete(rid); resolve(); };
      const timer = setTimeout(done, 5000);
      this.commands.set(rid, done);
      // With the computer offline, the cleanup event is replayed on reconnection.
      if (!this.post({ type: 'app_reset_stop', rid, botIds })) done();
    });
  }
  /** Whether the computer's Chromium can serve a bot whose turn runs on the phone (not Meu Chrome or the main Chrome). */
  browserFor(bot) { return this.state === 'online' && this.socket?.readyState === 1 && ['shared', 'separate'].includes(browserMode(bot)); }
  /** An action already authorized on the phone, only for its currently running turn on this connection. */
  command(run, op, args) {
    // A bot answering on the phone has no run on the computer; its browser still lives there (browser.* only, by bot).
    const entry = [...this.runs.entries()].find(([, item]) => item.taskId === run.taskId) || (run.lane !== 'pc' && /^(browser|job)\./.test(op) ? [null] : null);
    if (!entry || run.signal?.aborted || this.socket?.readyState !== 1) return Promise.reject(new Error('A resposta no computador já foi interrompida.'));
    return new Promise((resolve, reject) => {
      const rid = randomUUID();
      const stop = () => done({ error: 'Ação interrompida.' });
      const done = ({ result, error }) => { clearTimeout(timer); this.commands.delete(rid); run.signal?.removeEventListener('abort', stop); error ? reject(new Error(error)) : resolve(result || {}); };
      const timer = setTimeout(() => done({ error: 'O computador demorou para executar a ferramenta.' }), 135000);
      this.commands.set(rid, done); run.signal?.addEventListener('abort', stop, { once: true });
      this.socket.send(JSON.stringify({ type: 'pc_command', rid, id: entry[0], op, args, ...(entry[0] ? {} : { botId: run.botId, mode: browserSlot(this.db.bot(run.botId)) }) }));
    });
  }
  /** One turn on the computer: same contract as the local runner (resolves the reply, rejects with output). */
  run(send, bot, prompt, { signal, tools, onSession, onProgress, onDelta, mold } = {}) {
    return new Promise((resolve, reject) => {
      const id = randomUUID(); let timer;
      const end = () => { clearTimeout(timer); this.runs.delete(id); };
      this.runs.set(id, { taskId: tools?.taskId, onSession, onProgress, onDelta, resolve: value => { end(); resolve(value); }, reject: error => { end(); reject(error); } });
      const { messages, ...settings } = bot;
      send({ type: 'run', id, bot: settings, prompt, ...(mold ? { mold: true } : {}), tools: tools ? { token: tools.token, desktop: Boolean(tools.desktop), github: Boolean(tools.github), browser: Boolean(tools.browser), connectors: tools.connectors, connectorDeny: tools.connectorDeny, connectorWrites: tools.connectorWrites, phone: Boolean(tools.phone), computer: tools.computer ? { folders: tools.computer.folders || [], full: Boolean(tools.computer.full) } : false } : null });
      signal?.addEventListener('abort', () => {
        send({ type: 'cancel', id });
        timer = setTimeout(() => this.runs.get(id)?.reject(new Error('Pedido cancelado.')), 8000);
      }, { once: true });
    });
  }
  /** Shutting down: the turns still waiting on the computer end now (the queue records them as interrupted). */
  close() { this.closed = true; this.drop(); for (const done of this.commands.values()) done({ error: 'Supervisor reiniciado.' }); for (const run of this.runs.values()) run.reject(new Error('Supervisor reiniciado.')); }
}
