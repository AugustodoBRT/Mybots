const NETWORK = /\b(?:ENOTFOUND|EAI_AGAIN|ENETUNREACH|ENETDOWN|EHOSTUNREACH)\b|dns (?:error|lookup failed)|could not resolve host|error sending request|routing discovery failed/i;
const BLOCKED = /certificate|(?:status|http|error|code)\W{0,12}407\b|proxy authentication|proxy (?:error|connect|refused)|tunnel connection failed/i;
const LOCAL = /127\.0\.0\.1|localhost|\[::1\]|mybots-tools|\bmcp\b/i;
// A bare number is not a status: line 512 or 529 tokens say nothing about the service.
const SERVICE = /(?:status|http(?:\/[\d.]+)?|error|code)(?: code)?\W{0,12}5\d{2}\b|\b5\d{2} (?:internal|bad gateway|service|gateway|server error|overloaded)|overloaded|\bunavailable\b|internal server error|bad gateway/i;
const LOGIN = /not logged in|not authenticated|please run \/login|invalid (?:api key|authentication)|oauth token has expired|\b(?:unauthorized|unauthenticated|401)\b|(?:please |must |need to |first )?(?:log in|sign in) (?:first|to continue|to use)|login required|authentication required|please (?:log in|sign in)|no (?:api key|credentials)|(?:MissingAuth|ProviderAuth)Error/i;
const MODEL = /model.*(?:not found|not available|invalid|unsupported|not supported|not exist)|not.*access.*model|unsupported.*(?:model|reasoning)|unknown model|ProviderModelNotFound|invalid.*(?:reasoning|effort)|(?:reasoning|effort).*not.*support|does not support.*effort/i;
const LIMIT = /usage.limit|quota|rate.?limit|limit reached|resource.?exhausted|\b429\b/i;
const TIMEOUT = /ETIMEDOUT|timed? out|deadline exceeded|demorou/i;
const SESSION = /no rollout found for thread|no conversation found with session id|session not found/i;
const PATH = 'Ajustes → IAs e contas';

let probe;
function online() {
  // Behind a configured proxy this direct probe proves nothing: the IA may be reaching its service through it.
  if (process.env.HTTPS_PROXY || process.env.https_proxy || process.env.ALL_PROXY || process.env.all_proxy) return Promise.resolve(true);
  if (!probe) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    probe = Promise.any(['https://www.google.com/generate_204', 'https://www.cloudflare.com/cdn-cgi/trace'].map(url =>
      fetch(url, { method: 'HEAD', signal: controller.signal }).catch(error => {
        // A TLS rejection still confirms that the remote endpoint answered.
        if (BLOCKED.test(String(error.cause?.message || '') + ' ' + String(error.cause?.code || ''))) return true;
        throw error;
      })
    )).then(() => true, () => false).finally(() => {
      clearTimeout(timer);
      controller.abort();
      probe = null;
    });
  }
  return probe;
}

const OFFLINE = { kind: 'offline', message: 'Este aparelho parece estar sem internet. Confira a internet e tente novamente.' };
const isOffline = checkOnline => Promise.resolve().then(checkOnline).then(up => up === false, () => false);

async function classify(output, name, checkOnline = online) {
  const cause = classifyText(output, name);
  // Without internet the IAs do not say so: Antigravity says the model does not exist, Codex that a "routing discovery" failed.
  // An answer that can only come from the service (login, limit, 5xx) stands; opencode may be using a model of this very device.
  const doubtful = cause.kind === 'network' || (name !== 'opencode' && ['model', 'timeout', 'unknown'].includes(cause.kind));
  return doubtful && await isOffline(checkOnline) ? { ...OFFLINE } : cause;
}

function classifyText(output, name) {
  const lines = String(output || '').split('\n');
  // A local tool that did not start is often only a warning beside the real cause: it answers only when nothing else explains the failure.
  const isLocal = line => LOCAL.test(line) && /refused|failed|error|connection|timeout|disconnect|unavailable/i.test(line);
  const text = lines.filter(line => !isLocal(line)).join('\n');
  if (BLOCKED.test(text)) return { kind: 'blocked', message: 'Um antivírus, VPN ou a rede do trabalho pode estar bloqueando a conexão. Tente novamente em outra rede.' };
  if (SESSION.test(text)) return { kind: 'session', message: `O ${name} não encontrou a sessão anterior da conversa.` };
  if (LOGIN.test(text)) return { kind: 'login', message: `Para entrar na sua conta, toque em Conectar em ${PATH}.` };
  if (LIMIT.test(text)) return { kind: 'limit', message: `O limite de uso do ${name === 'opencode' ? 'provedor usado pelo opencode' : name} foi atingido. Tente novamente mais tarde.` };
  if (MODEL.test(text)) return { kind: 'model', message: 'A conta recusou este modelo ou nível de raciocínio. Escolha outra combinação e tente novamente.' };
  if (SERVICE.test(text)) return { kind: 'service', message: `O serviço do ${name} está com problema. Tente novamente daqui a pouco.` };
  if (NETWORK.test(text)) return { kind: 'network', message: `O ${name} não conseguiu se conectar ao serviço. Tente novamente daqui a pouco.` };
  if (TIMEOUT.test(text)) return { kind: 'timeout', message: `O ${name} demorou para responder. Tente novamente daqui a pouco.` };
  if (/unexpected argument|unrecognized (?:option|argument)|unknown (?:flag|option)|error: option/i.test(text)) {
    return { kind: 'version', message: `Esta versão do ${name} não aceita a configuração da conversa. Atualize o programa e tente novamente.` };
  }
  if (lines.some(isLocal)) return { kind: 'local', message: 'Uma ferramenta local não respondeu. Tente novamente daqui a pouco.' };
  return { kind: 'unknown', message: `O ${name} não conseguiu concluir a resposta. Tente novamente.` };
}

// CLI stderr can contain complete prompts, URLs and credentials. Keep recognizable fragments
// from the original tail and omit everything outside the diagnostic vocabulary.
function diagnosticTail(output) {
  const signals = [NETWORK, BLOCKED, LOCAL, SERVICE, LOGIN, MODEL, LIMIT, TIMEOUT, SESSION,
    /\b(?:ECONNREFUSED|ECONNRESET|EACCES|ENOENT|EPIPE|EHOSTUNREACH)\b|connection refused|fetch failed|stream disconnected/i];
  return String(output || '').slice(-4000).split('\n').slice(-12).map(line =>
    signals.map(pattern => line.match(pattern)?.[0]).filter(Boolean)
      .map(signal => MODEL.test(signal) ? 'modelo recusado' : signal.slice(0, 42))
      .join(' ')
  ).filter(Boolean).join(' / ').slice(-500);
}

async function explain(error, name) {
  if (error.output) {
    const { kind, message } = await classify(error.output, name);
    error.kind = kind;
    error.message = message;
    error.diagnostic = diagnosticTail(error.output);
    delete error.output;
  }
  return error;
}

/**
 * Tells the person why a reply stopped moving: with the internet gone the IAs keep retrying in silence for minutes. After `quietMs`
 * without any sign from the IA the connection is checked; the turn itself goes on, so a short drop does not lose the work.
 */
function watchNetwork({ onProgress, onDelta, ...options }, { quietMs = 15000, everyMs = 5000, checkOnline = online } = {}) {
  let last = Date.now(), offline = false, dropped = false, checking = false, stopped = false;
  const step = text => { try { onProgress?.({ step: text }); } catch {} };
  const timer = setInterval(async () => {
    if (checking || Date.now() - last < quietMs) return;
    checking = true;
    const down = await isOffline(checkOnline);
    checking = false;
    if (stopped) return;
    if (down) dropped = true;
    if (down && !offline) step('Sem internet. Continuo quando ela voltar.');
    if (!down) { if (offline) step('A internet voltou. Continuando…'); last = Date.now(); }
    offline = down;
  }, everyMs);
  timer.unref?.();
  const alive = listener => listener && (value => { last = Date.now(); offline = false; return listener(value); });
  return { options: { ...options, onProgress: alive(onProgress) || (() => { last = Date.now(); }), ...(onDelta ? { onDelta: alive(onDelta) } : {}) },
    stop() { stopped = true; clearInterval(timer); },
    // An IA that gave up after the drop only says that it could not finish.
    explain(error) {
      if (dropped && [undefined, 'unknown', 'network', 'timeout', 'model'].includes(error.kind) && !options.signal?.aborted) {
        error.kind = 'offline'; error.message = 'A internet caiu durante a resposta. Confira a internet e tente novamente.';
      }
      return error;
    } };
}

async function connectionStatus(name, { code, stdout, stderr, output, timedOut, message } = {}, recent = false) {
  if (code === 'ENOENT' || code === 127) return { available: false, loggedIn: false, message: `Conecte o ${name} em ${PATH}.` };
  if (code === 0) return { available: true, loggedIn: true, message: `${name} conectado` };
  const detail = timedOut ? { kind: 'timeout', message: `O ${name} demorou para responder. Tente novamente daqui a pouco.` }
    : await classify([output, stdout, stderr, message].filter(Boolean).join('\n'), name);
  const unknown = detail.kind !== 'login';
  return { available: true, loggedIn: unknown && recent, ...(unknown ? { unknown: true } : {}),
    message: detail.kind === 'unknown' ? `Não consegui verificar a conexão do ${name} agora. Tente novamente.` : detail.message };
}

module.exports = { classify, explain, connectionStatus, diagnosticTail, online, watchNetwork };
