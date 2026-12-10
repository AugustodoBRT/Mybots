import { createHash, randomUUID } from 'node:crypto';
import { fold } from './validation.mjs';
import { checkBody, PERSON_NOTE } from './notes.mjs';

export const TOPICS = Object.freeze({
  about: 'Sobre você', work: 'Trabalho e estudos', people: 'Pessoas e lugares',
  preferences: 'Preferências', projects: 'Projetos', routine: 'Rotina'
});
const PREFIX = 'person.memory.';
const LINE = PREFIX + 'line.';
const DAY = 86400000;
const REQUIRED_VAULT = 'Números de documento, cartão e conta não podem ficar na memória. Guarde-os no cofre ou na Carteira.';
const sensitiveWords = /\b(?:saude|medicamentos?|diagnostic\w*|doenca\w*|diabet\w*|hipertens\w*|depress\w*|ansiedade|autis\w*|tdah|hiv|cancer|lupus|bipolar\w*|alerg\w*|gravide\w*|terapia|psiquiatr\w*|raca|racial|etni\w*|indigena\w*|negra|negro|religia\w*|religios\w*|catolic\w*|evangelic\w*|ateu|ateia|islam\w*|muculman\w*|judeu|judia|budis\w*|umband\w*|candomble|politic\w*|partido|bolsonar\w*|petista|voto em|votei|orientacao sexual|gay|lesbica|bissexua\w*|transgener\w*|transg[eê]nero|nao binari\w*|identidade de genero|deficiencia\w*|biometri\w*)\b/;
const prohibited = /\b(?:antecedentes? criminais?|historico criminal|ficha criminal|situacao migratoria|imigrante ilegal|sem documentos|visto vencido|condenad[oa] por)\b/;
const labels = /\b(?:cpf|cnpj|rg|cnh|passaporte|titulo de eleitor|identidade|documento|cartao|conta(?: bancaria| corrente| poupanca)?|agencia|iban|nis|pis|cns)\b/;
const identifier = /(?<!\d)(?:\d[\p{Zs}.\-–/_]*){11,}(?!\d)/u;
const account = /\b(?:[a-z]{2}\d{2}(?:[ -]?[a-z0-9]){10,30}|\d{4,}[-–]\d)\b/i;
const hash = value => createHash('sha256').update(value).digest('hex');
const date = value => new Date(value).toISOString();
const read = (db, key) => db.get('SELECT value FROM metadata WHERE key=?', key)?.value;
const put = (db, key, value) => db.run('INSERT INTO metadata VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, value);
const remove = (db, key) => db.run('DELETE FROM metadata WHERE key=?', key);
const normalized = text => fold(text).normalize('NFKC').toLowerCase();
export const memoryGeneration = db => read(db, PREFIX + 'epoch') || '';
const notify = db => db.notify('memory.changed', {});
const idOK = id => typeof id === 'string' && /^[a-f0-9-]{36,64}$/.test(id);
const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

export function memoryRisk(text, sensitive = false) {
  const value = normalized(String(text)).replace(/\p{Cf}/gu, '');
  if (identifier.test(value) || account.test(value) || value.split(/\r?\n/).some(line => labels.test(line) && /(?:\d\D*){3}/.test(line))) throw new Error(REQUIRED_VAULT);
  if (prohibited.test(value)) throw new Error('Histórico criminal e situação migratória não podem ficar na memória.');
  checkBody(text);
  return sensitive || sensitiveWords.test(value);
}

export function validMemorySetting(key, value) {
  if (key === PREFIX + 'paused' || key === PREFIX + 'sensitive' || key.startsWith('chat.memoryless.')) {
    if (!['true', 'false'].includes(value)) throw new Error('Opção de memória inválida.');
  } else if (key === PREFIX + 'epoch' && !idOK(value)) throw new Error('Versão da memória inválida.');
  else if (key.startsWith(LINE)) {
    const row = JSON.parse(value);
    if (!row || row.id !== key.slice(LINE.length) || !idOK(row.id) || !Object.hasOwn(TOPICS, row.topic) ||
        typeof row.text !== 'string' || !row.text.trim() || row.text.length > 8000 || typeof row.sensitive !== 'boolean' ||
        typeof row.epoch !== 'string' || (row.epoch && !idOK(row.epoch)) || !validTime(row.at) ||
        (row.archivedAt !== undefined && !validTime(row.archivedAt)) ||
        !row.source || typeof row.source.label !== 'string' || row.source.label.length > 100 ||
        (row.related !== undefined && (!Array.isArray(row.related) || row.related.length > 10 || !row.related.every(idOK))) ||
        (memoryRisk(row.text) && !row.sensitive)) throw new Error('Linha de memória inválida.');
  } else if (key !== PREFIX + 'epoch') throw new Error('Opção de memória inválida.');
}

export function memorySettings(db) {
  return { paused: read(db, PREFIX + 'paused') === 'true', sensitive: read(db, PREFIX + 'sensitive') === 'true' };
}

function lines(db) {
  const generation = memoryGeneration(db);
  return db.all("SELECT value FROM metadata WHERE key GLOB 'person.memory.line.*'")
    .map(({ value }) => JSON.parse(value)).filter(row => row.epoch === generation)
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
}

const active = db => lines(db).filter(row => !row.archivedAt);

export function memoryView(db, now = Date.now()) {
  const rows = lines(db);
  return { ...memorySettings(db),
    topics: Object.entries(TOPICS).map(([id, title]) => ({ id, title, lines: rows.filter(row => row.topic === id && !row.archivedAt) })),
    history: rows.filter(row => row.archivedAt && Date.parse(row.archivedAt) + 30 * DAY > now)
      .sort((a, b) => b.archivedAt.localeCompare(a.archivedAt))
  };
}

function memoryMarkdown(db, now) {
  const { topics, history } = memoryView(db, now);
  const usable = new Set(topics.flatMap(topic => topic.lines.map(row => row.id)));
  const line = row => `- ${row.text} — ${row.source.label}, ${new Date(row.at).toLocaleDateString('pt-BR')}`;
  const sections = topics.filter(topic => topic.lines.length).map(topic => [
    '## ' + topic.title,
    ...topic.lines.map(row => line(row) + (row.related?.some(id => usable.has(id)) ? ' (ligada a outras lembranças)' : ''))
  ].join('\n'));
  if (history.length) sections.push(['## Histórico', ...history.map(row => line(row) +
    ` · ${TOPICS[row.topic]}, revisto em ${new Date(row.archivedAt).toLocaleDateString('pt-BR')}`)].join('\n'));
  return sections.join('\n\n');
}

export function memoryContext(db, blocked = false) {
  const text = blocked ? '' : memoryView(db).topics.filter(topic => topic.lines.length)
    .map(topic => '## ' + topic.title + '\n' + topic.lines.map(row => '- ' + row.text).join('\n').slice(0, 640)).join('\n\n');
  return { text, stamp: hash((blocked ? 'off:' : 'on:') + text).slice(0, 16) };
}

export function conversationScope(db, { botId, roomId, session } = {}) {
  return roomId ? 'room.' + roomId : 'bot.' + botId + '.' + (session === undefined ? db.chatSession(botId) || 'base' : session || 'base');
}

export function conversationMemoryless(db, target) {
  return read(db, 'chat.memoryless.' + conversationScope(db, target)) === 'true';
}

function conversationMemoryStatus(db, target) {
  const { botId, roomId } = target;
  if (Boolean(botId) === Boolean(roomId)) throw new Error('Escolha a conversa.');
  if (roomId) db.requireRoom(roomId); else db.requireBot(botId);
  const scope = { botId, roomId };
  const started = roomId
    ? db.get("SELECT 1 FROM room_messages WHERE room_id=? AND json_extract(body,'$.role')='user' LIMIT 1", roomId)
    : db.get("SELECT 1 FROM messages WHERE bot_id=? AND coalesce(json_extract(body,'$.session'),'base')=? AND json_extract(body,'$.role')='user' AND json_extract(body,'$.origin') IS NULL LIMIT 1", botId, db.chatSession(botId) || 'base');
  return { memoryless: conversationMemoryless(db, scope), canChange: !started };
}

export function setConversationMemory(db, target, enabled) {
  if (typeof enabled !== 'boolean') throw new Error('Escolha se a conversa começa sem memória.');
  const status = conversationMemoryStatus(db, target);
  if (status.memoryless === enabled) return status;
  if (!status.canChange) throw new Error('Escolha antes da primeira mensagem da conversa.');
  const key = 'chat.memoryless.' + conversationScope(db, { botId: target.botId, roomId: target.roomId });
  put(db, key, String(enabled)); notify(db);
  return { memoryless: enabled, canChange: true };
}

export function memoryForTask(db, taskId, liveMessage) {
  const task = db.task(taskId);
  const turn = task && db.roomTurn(taskId);
  const message = task && (turn ? db.get('SELECT body FROM room_messages WHERE id=?', turn.message_id) : db.message(liveMessage || task.message_id));
  const source = turn && message ? JSON.parse(message.body) : message;
  const target = { botId: task?.bot_id, roomId: turn?.room_id, session: source?.session || null };
  return { ...memorySettings(db), memoryless: Boolean(source?.memoryless) || Boolean(task && conversationMemoryless(db, target)), source,
    label: turn ? db.room(turn.room_id)?.name || 'Conversa em grupo' : db.bot(task?.bot_id)?.name || 'Conversa',
    messageId: source?.id, roomId: turn?.room_id || null };
}

function writeLine(db, row) {
  const value = JSON.stringify(row);
  validMemorySetting(LINE + row.id, value);
  put(db, LINE + row.id, value);
}

export function saveMemory(db, args, { source = { label: 'Você' }, automatic = false, now = Date.now(), taskId, liveMessage } = {}) {
  const state = taskId ? memoryForTask(db, taskId, liveMessage) : memorySettings(db);
  const text = typeof args.text === 'string' ? args.text.trim().replace(/^[-*] +/, '') : '';
  if (!Object.hasOwn(TOPICS, args.topic) || !text || text.length > 600 || /[\r\n\u0000]/.test(text)) throw new Error('Escolha um tópico e escreva uma lembrança de até 600 caracteres em uma linha.');
  let sensitive = memoryRisk(text, args.sensitive === true);
  if (state.memoryless || (state.paused && (automatic || !args.id))) throw new Error('A memória está desligada nesta conversa.');
  if (sensitive && !state.sensitive) throw new Error('Assuntos sensíveis estão desligados nos Ajustes.');
  if (taskId) {
    if (!state.source || state.source.role !== 'user' || state.source.origin || state.source.botId) throw new Error('Guarde apenas o que a pessoa contou nesta conversa.');
    // A tool cannot remove the sensitive marker from data the person just shared.
    sensitive = memoryRisk(state.source.text, sensitive);
    if (sensitive && !state.sensitive) throw new Error('Assuntos sensíveis estão desligados nos Ajustes.');
  }
  const rows = active(db);
  const prior = args.id && rows.find(row => row.id === args.id);
  if (args.id && !prior) throw new Error('Essa lembrança não está mais no tópico.');
  const same = rows.find(row => row.topic === args.topic && normalized(row.text) === normalized(text));
  if (same && (!prior || same.id === prior.id && same.sensitive === sensitive)) return { saved: false, id: same.id, message: 'Essa lembrança já estava salva.' };
  const row = { id: prior?.id || randomUUID(), topic: args.topic, text, sensitive, at: date(now), source, epoch: memoryGeneration(db) };
  writeLine(db, row); notify(db);
  const warning = sensitive ? 'Guardei uma informação sensível na memória.' : undefined;
  if (warning && taskId) db.progressMessage(taskId, warning);
  return { saved: true, id: row.id, ...(warning ? { warning } : {}) };
}

export function forgetSubject(text) {
  const request = text.match(/^\s*(?:@[\p{L}\p{N}_-]+[, ]+)?(?:(?:por favor|pode|quero que você)\s*[, ]\s*)?(?:esquec[ea]r?|esqueça|apag[ae]r?|remov[ae]r?)\b([^\n!?]*)/iu);
  return request?.[1].trim().replace(/^[\s:]+/, '').replace(/^(?:tudo (?:que|o que) (?:você )?sabe sobre|tudo sobre|sobre)\s+/iu, '')
    .replace(/^(?:o|a|os|as|meu|minha|meus|minhas)\s+/iu, '').replace(/,?\s+por favor[. ]*$/iu, '').replace(/[. ]+$/, '').trim();
}

export function matchingSubject(text, subject) {
  const tokens = value => normalized(value).match(/[\p{L}\p{N}]+/gu) || [];
  const query = tokens(subject).join(' ');
  return Boolean(query) && (' ' + tokens(text).join(' ') + ' ').includes(' ' + query + ' ');
}

export async function forgetMemory(db, subject, { attachments, signal } = {}) {
  const query = typeof subject === 'string' ? subject.trim() : '';
  if (query.length < 2 || query.length > 200 || /^(?:a|o|as|os|um|uma|de|e|tudo|todos?)$/i.test(query) || !matchingSubject(query, query)) throw new Error('Diga qual assunto deve ser esquecido.');
  const match = value => matchingSubject(value, query);
  const { files, unreadable } = attachments ? await attachments.forgetMatches(match, signal) : { files: [], unreadable: 0 };
  signal?.throwIfAborted();
  const result = db.transaction(() => {
    const memories = lines(db).filter(row => match(row.text));
    for (const row of memories) remove(db, LINE + row.id);
    const documents = db.all('SELECT path,title,body FROM notes').filter(row => match(row.path + ' ' + row.title + ' ' + row.body));
    if (match(read(db, 'person.profile'))) remove(db, 'person.profile');
    for (const row of documents) db.run('DELETE FROM notes WHERE path=?', row.path);
    const privateRows = db.all('SELECT id,body FROM memory').filter(row => match(row.id + ' ' + row.body));
    for (const row of privateRows) db.run('DELETE FROM memory WHERE id=?', row.id);
    const botProfiles = [];
    for (const bot of db.bots()) {
      if (!bot.soul || !match(bot.soul)) continue;
      db.putBot({ ...bot, soul: bot.soul.split('\n').filter(line => !match(line)).join('\n'), updatedAt: date(Date.now()) });
      botProfiles.push(bot.name);
    }
    for (const row of documents) db.notify('notes.changed', { path: row.path });
    return { memories: memories.length, documents: documents.map(row => row.title), botMemories: privateRows.length, botProfiles };
  });
  attachments?.discard(files);
  if (files.length) db.notify('activity.new', {});
  notify(db);
  return { ...result, files: files.map(file => file.name), ...(unreadable ? { unreadable, notice: 'Alguns arquivos só puderam ser procurados pelo nome.' } : {}) };
}

export const memoryMethods = ['memory.get', 'memory.settings', 'memory.save', 'memory.remove', 'memory.undo', 'memory.clear', 'memory.export', 'chat.memory'];
export function memoryRpc(db, method, params = {}, now = Date.now()) {
  switch (method) {
    case 'memory.get': return memoryView(db, now);
    case 'memory.export': {
      const markdown = '# Minha memória\n\n' + (memoryMarkdown(db, now) || 'Ainda não há lembranças.') + '\n';
      return { markdown, base64: Buffer.from(markdown).toString('base64') };
    }
    case 'chat.memory': return params.memoryless === undefined ? conversationMemoryStatus(db, params) : setConversationMemory(db, params, params.memoryless);
    case 'memory.settings':
      for (const key of ['paused', 'sensitive']) if (params[key] !== undefined && typeof params[key] !== 'boolean') throw new Error('Opção de memória inválida.');
      for (const key of ['paused', 'sensitive']) if (params[key] !== undefined) put(db, PREFIX + key, String(params[key]));
      notify(db); return memorySettings(db);
    case 'memory.save': return saveMemory(db, params, { now });
    case 'memory.remove': {
      if (params.confirm !== true || (!idOK(params.id) && !Object.hasOwn(TOPICS, params.topic))) throw new Error('Confirme o que deseja apagar.');
      const rows = lines(db).filter(row => params.id ? row.id === params.id : row.topic === params.topic);
      db.transaction(() => { for (const row of rows) remove(db, LINE + row.id); });
      notify(db); return { removed: rows.length };
    }
    case 'memory.undo': {
      const row = memoryView(db, now).history.find(item => item.id === params.id);
      if (!row) throw new Error('Essa lembrança já saiu do Histórico.');
      if (row.sensitive && !memorySettings(db).sensitive) throw new Error('Assuntos sensíveis estão desligados nos Ajustes.');
      delete row.archivedAt; writeLine(db, row); notify(db); return { restored: true };
    }
    case 'memory.clear':
      if (params.confirm !== 'ZERAR') throw new Error('Digite ZERAR para apagar a memória.');
      db.transaction(() => {
        put(db, PREFIX + 'epoch', randomUUID());
        for (const { key } of db.all("SELECT key FROM metadata WHERE key GLOB 'person.memory.line.*'")) remove(db, key);
        db.run('DELETE FROM memory');
        db.run("DELETE FROM notes WHERE path=? OR path GLOB 'arquivo/historico/voce-*'", PERSON_NOTE);
        remove(db, 'person.profile');
      });
      notify(db); return { cleared: true };
  }
}

function guessTopic(text) {
  const value = normalized(text);
  if (/\b(?:prefir[oa]|prefere|gosto|gosta|preferencia|respostas)\b/.test(value)) return 'preferences';
  if (/\b(?:trabalho|trabalha|estudo|estuda|curso|faculdade|profissao)\b/.test(value)) return 'work';
  if (/\b(?:moro|mora|amig[oa]|familia|cidade)\b/.test(value)) return 'people';
  if (/\bprojetos?\b/.test(value)) return 'projects';
  if (/\b(?:rotina|todo dia|horario|toda semana)\b/.test(value)) return 'routine';
  return 'about';
}

// Official personal notes are known input. For ambiguous legacy notes, only convert clearly personal content.
// Every other note stays readable at its existing Library address, including old diary entries and deliveries.
export function migrateMemory(db, { restore = false } = {}) {
  const stamp = date(Date.now());
  const botLabel = id => db.bot(id)?.name || 'Memória anterior';
  const legacy = db.all('SELECT * FROM memory');
  const personal = /\b(?:a pessoa|o usuario|a usuaria|meu nome|minha|eu|prefiro|moro|gosto)\b/;
  const noteIsProfile = path => path === PERSON_NOTE || path.startsWith('arquivo/historico/voce-') ||
    /^chefe\/(?:perfil|preferencias|pessoa|sobre-voce)\.md$/.test(path);
  const notes = db.all("SELECT * FROM notes WHERE path LIKE 'chefe/%' OR path LIKE 'arquivo/historico/voce-%'")
    .filter(row => noteIsProfile(row.path) || /^chefe\/(?!index\.|jeito\.)[^/]+$/.test(row.path) &&
      row.body.split(/\r?\n/).filter(line => line.trim() && !line.startsWith('#')).every(line => personal.test(normalized(line))));
  const profile = read(db, 'person.profile');
  if (!notes.some(row => row.path === PERSON_NOTE) && profile) notes.push({ path: PERSON_NOTE, title: 'Você', body: profile, bot_id: null, updated_at: stamp, created_at: stamp });
  if (!legacy.length && !notes.length) return;
  db.transaction(() => {
    const migrate = (text, { legacyId, label, at, archived, explicit }) => {
      const entries = text.split(/\r?\n/).map(line => line.trim().replace(/^[-*] +/, '')).filter(Boolean);
      if (!entries.length || entries.some(line => /^\s*#|^---$/.test(line)) && !explicit) return false;
      if (!explicit && !entries.every(line => personal.test(normalized(line)))) return false;
      const facts = entries.filter(line => !/^\s*#/.test(line));
      if (!facts.length || facts.some(line => { try { return memoryRisk(line); } catch { return true; } })) return false;
      entries.forEach((line, index) => {
        if (!facts.includes(line)) return;
        const id = hash(legacyId + ':' + index + ':' + line);
        if (!restore && db.get("SELECT 1 FROM changes WHERE tbl='metadata' AND key=?", LINE + id)) return;
        writeLine(db, { id, topic: guessTopic(line), text: line, source: { label }, at, epoch: memoryGeneration(db), sensitive: false,
          ...(archived ? { archivedAt: stamp } : {}) });
      });
      return true;
    };
    const preserve = (id, title, body, bot_id, at) => {
      let restricted;
      try { restricted = memoryRisk(title + '\n' + body); } catch { restricted = true; }
      const path = (restricted ? 'arquivo/importado-privado/' : 'arquivo/migrado/') + hash(id) + '.md';
      if (!restore && db.get("SELECT 1 FROM changes WHERE tbl='notes' AND key=?", path)) return;
      // These bytes already existed in this installation. Preserve them even when modern writing rules would reject them.
      db.run('INSERT OR IGNORE INTO notes VALUES(?,?,?,?,?,?,?)', path, bot_id, 'arquivo', title, body, at, at);
      db.notify('notes.changed', { path });
    };
    for (const row of legacy) {
      let item;
      try { item = JSON.parse(row.body); } catch { item = {}; }
      const text = typeof item?.text === 'string' ? item.text : row.body;
      if (!migrate(text, { legacyId: row.id, label: botLabel(row.bot_id), at: row.updated_at })) preserve(row.id, item?.key || 'Lembrança anterior', text, row.bot_id, row.updated_at);
      db.run('DELETE FROM memory WHERE id=?', row.id);
    }
    for (const row of notes) {
      if (!migrate(row.body, { legacyId: row.path, label: row.bot_id ? botLabel(row.bot_id) : 'Você', at: row.updated_at, archived: row.path.startsWith('arquivo/'), explicit: true })) {
        if (!noteIsProfile(row.path)) continue;
        preserve(row.path, row.title, row.body, row.bot_id, row.updated_at);
      }
      db.run('DELETE FROM notes WHERE path=?', row.path);
      db.notify('notes.changed', { path: row.path });
    }
    remove(db, 'person.profile');
  });
  notify(db);
}

// The reviewer can return only pairs of existing ids and ids of old facts. There is no write operation for new text.
export function memoryReview(db, now = Date.now()) {
  if (memorySettings(db).paused) return null;
  const rows = lines(db);
  for (const row of rows) if (row.archivedAt && Date.parse(row.archivedAt) + 30 * DAY <= now) remove(db, LINE + row.id);
  const current = active(db);
  const signature = hash(JSON.stringify(current));
  if (!current.length || signature === read(db, 'memory.reviewed')) return null;
  return { signature, rows: current.slice(0, 120), generation: memoryGeneration(db) };
}

export function finishMemoryReview(db, review, proposal, now = Date.now()) {
  if (!proposal || typeof proposal !== 'object' || memorySettings(db).paused ||
      memoryGeneration(db) !== review.generation || hash(JSON.stringify(active(db))) !== review.signature) return false;
  const rows = new Map(review.rows.map(row => [row.id, row]));
  const duplicates = new Set(), changed = new Set(), seen = new Set();
  for (const row of rows.values()) {
    const key = row.topic + ':' + normalized(row.text);
    if (seen.has(key)) duplicates.add(row.id);
    seen.add(key);
  }
  const older = id => rows.has(id) && Date.parse(rows.get(id).at) <= now - 90 * DAY;
  const stale = Array.isArray(proposal.archive) ? proposal.archive.filter(older) : [];
  for (const id of new Set([...duplicates, ...stale])) {
    rows.get(id).archivedAt = date(now);
    changed.add(id);
  }
  for (const pair of Array.isArray(proposal.related) ? proposal.related.slice(0, 100) : []) {
    if (!Array.isArray(pair) || pair.length !== 2 || pair[0] === pair[1]) continue;
    const [a, b] = pair.map(id => rows.get(id));
    if (!a || !b || a.archivedAt || b.archivedAt) continue;
    if ((a.related || []).length >= 10 || (b.related || []).length >= 10) continue;
    for (const [row, other] of [[a, b], [b, a]]) {
      if (row.related?.includes(other.id)) continue;
      row.related = [...row.related || [], other.id];
      changed.add(row.id);
    }
  }
  db.transaction(() => {
    for (const id of changed) writeLine(db, rows.get(id));
    put(db, 'memory.reviewed', hash(JSON.stringify(active(db))));
  });
  if (changed.size) notify(db);
  return true;
}
