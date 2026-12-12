import { randomUUID } from 'node:crypto';
import { now, uuid } from './database.mjs';
import { ALL_DAYS, describeTrigger, hasFixedTime, instant, routineArguments, routineTrigger } from '../mobile/routine-text.js';

const fold = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const tidy = value => value.trim().replace(/^[\s,;:.!?-]+|[\s,;:.!?-]+$/g, '').trim();
const DAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const DAY_RULE = /\b(?:todo|toda)\s+(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/;
const WORKDAYS = /\b(?:todo dia util|(?:todos os |nos )?dias uteis|de segunda a sexta)\b/;
const DAILY = /\b(?:todo dia|todos os dias|diariamente)\b/;
const MONTHLY = /\bdia\s+(\d{1,2})\s+de\s+cada\s+mes\b/;
const RELATIVE = /\bdaqui\s+a\s+(\d+)\s*(horas?|h|minutos?|min|dias?)\b/;
const TOMORROW = /\bamanha\b/;
const TODAY = /\bhoje\b/;
const TIME = /\b(?:as|para(?:\s+as)?)\s+(\d{1,2})(?::(\d{2})|h(\d{2})?|\s+horas?)?(?![\w:])/;
const QUIET = /\bmesmo (?:no silencio|em horario de silencio)\b/;
const RESPECT_QUIET = /\brespeit\w* o silencio\b/;
const NO_NOTICE = /\bsem (?:notificacao|notificacoes)\b/;

export function parseRoutineSchedule(text, { at, timeZone, previous, allowSingleTime = false } = {}) {
  const plain = fold(text);
  const relative = plain.match(RELATIVE);
  if (relative) {
    const [, amount, unit] = relative;
    const ms = Number(amount) * (unit.startsWith('h') ? 3600000 : unit.startsWith('d') ? 86400000 : 60000);
    if (ms <= 0 || ms > 365 * 86400000) throw new Error('Diga um prazo de até um ano.');
    return { trigger: { type: 'once', at: new Date(at + ms).toISOString() }, spans: [relative] };
  }
  const monthly = plain.match(MONTHLY);
  const weekly = plain.match(DAY_RULE);
  const workdays = plain.match(WORKDAYS);
  const daily = plain.match(DAILY);
  const tomorrow = plain.match(TOMORROW);
  const today = plain.match(TODAY);
  const date = monthly || weekly || workdays || daily || tomorrow || today;
  const hour = plain.match(TIME);
  if (!hour || (!date && !previous && !allowSingleTime) || plain.slice(hour.index + hour[0].length).match(TIME)) return null;
  const time = `${hour[1].padStart(2, '0')}:${hour[2] || hour[3] || '00'}`;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Diga um horário válido, como 9h ou 18:30.');
  const spans = [date, hour].filter(Boolean);
  let trigger;
  if (tomorrow || today || (!date && (!previous || previous.type === 'once'))) {
    const base = !date && previous?.type === 'once' ? Date.parse(previous.at) : at;
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(base);
    const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
    const [h, m] = time.split(':').map(Number);
    let scheduled = instant(year, month - 1, day + Number(Boolean(tomorrow)), h, m, timeZone);
    if (!date && !previous && scheduled <= at) scheduled = instant(year, month - 1, day + 1, h, m, timeZone);
    trigger = { type: 'once', at: new Date(scheduled).toISOString() };
  } else if (monthly) trigger = { type: 'monthly', day: Number(monthly[1]), time };
  else if (!date && previous?.type === 'monthly') trigger = { ...previous, time };
  else trigger = { type: 'daily', time, days: weekly ? [DAYS.indexOf(weekly[1])] : workdays ? [1, 2, 3, 4, 5] : daily ? ALL_DAYS : previous?.days };
  return { trigger: routineTrigger(trigger), spans };
}

function subject(text, spans, stripVerb = true) {
  for (const span of [...spans].sort((a, b) => b.index - a.index)) {
    text = text.slice(0, span.index) + ' ' + text.slice(span.index + span[0].length);
  }
  text = tidy(text.replace(/\s+/g, ' '));
  if (!stripVerb) return text;
  return tidy(text.replace(/^(?:por favor,?\s+)?(?:(?:me\s+)?(?:lembra|lembre|lembrar)(?:-me)?(?:\s+(?:de|do|da|sobre))?|(?:me\s+)?(?:manda|mande|envia|envie|traz|traga|diz|diga|avisa|avise)(?:-me)?)\s+/i, '').replace(/\s+por favor$/i, ''));
}

const WORD_STOP = /^(?:a|o|as|os|de|do|da|das|dos|para|me|rotina|horario|lembrete|lembra|lembrar|um|uma|agora)$/;
function matchRoutine(reference, candidates) {
  const quoted = reference.match(/[“"]([^”"]+)[”"]/);
  if (quoted) return candidates.filter(item => fold(item.title) === fold(quoted[1]));
  const words = fold(reference).match(/[a-z0-9]+/g)?.filter(word => !WORD_STOP.test(word)) || [];
  const contains = (value, word) => fold(value).match(/[a-z0-9]+/g)?.includes(word);
  const ranked = candidates.map(item => ({ item, score: words.reduce((n, word) => n + (contains(item.title, word) ? 2 : contains(item.instructions, word) ? 1 : 0), 0) }))
    .filter(item => item.score > 0).sort((a, b) => b.score - a.score);
  return ranked.filter(item => item.score === ranked[0].score).map(({ item }) => item);
}

export class RoutineConversation {
  constructor(db, routines, kind, executor = () => kind) { Object.assign(this, { db, routines, executor }); }
  recent(botId) {
    return this.db.page({ botId, limit: 14 }).messages.reverse().find(message => message.routineProposal?.state === 'pending');
  }
  interpret(bot, text, selected, followUp = false) {
    const original = text;
    const prefix = /^\s*(?:crie|criar) uma rotina\s*:\s*/i;
    const explicit = prefix.test(text);
    text = text.replace(prefix, '');
    if (explicit && !text.trim()) return { text: 'O que você quer agendar e quando? Por exemplo, “me lembra de pagar o aluguel toda sexta às 9h”.' };
    const plain = fold(text.trim());
    const command = plain.match(/^(?:por favor,?\s+)?(para de me lembr(?:ar|ar-me)|pare de me lembrar|cancela|cancele|apaga|apague|exclui|exclua|muda|mude|altera|altere|troca|troque|remarca|remarque|edita|edite|ajusta|ajuste)\s+/);
    const clock = { at: this.routines.clock(), timeZone: this.routines.timeZone() };
    const last = !selected && !followUp && this.db.page({ botId: bot.id, limit: 1 }).messages.at(-1);
    if (last?.routineQuestion && /^(?:as|para|hoje|amanha|daqui|todo|toda|dia|dias|nos dias)\b/.test(plain)) {
      return this.interpret(bot, `${last.routineQuestion} ${text}`, null, true);
    }
    const recent = selected || this.recent(bot.id);
    if (selected) {
      if (selected.routineProposal.state !== 'pending') return { text: 'Essa proposta já foi resolvida. Abra Rotinas para ver o horário atual.' };
      if (command || (!/\b(?:me\s+lembr[ae]|me\s+mand[ae])\b/.test(plain))) return this.adjust(selected, text, clock);
    }
    if (command) {
      const tail = text.trim().slice(command[0].length);
      const editing = /^(?:muda|mude|altera|altere|troca|troque|remarca|remarque|edita|edite|ajusta|ajuste)/.test(command[1]);
      const end = fold(tail).search(/\s+(?:para|as|no horario)\b/);
      const reference = end < 0 ? tail : tail.slice(0, end);
      const matching = matchRoutine(reference, this.routines.all().filter(item => !this.db.bot(item.botId)?.deletedAt));
      const draft = recent?.routineProposal;
      const draftMatches = draft?.action === 'create' && matchRoutine(reference, [draft]).length;
      if (editing && draftMatches) return this.adjust(recent, tail, clock);
      const strong = /(?:rotina|lembrete|resumo)/.test(fold(reference)) || /lembrar/.test(command[1]) || /[“"]/.test(reference);
      if (!matching.length && (!strong || /\bresumo da manha\b/.test(fold(reference)))) return null;
      if (matching.length !== 1) return { text: matching.length ? `Qual rotina você quer mudar? ${matching.map(item => `“${item.title}”`).join(', ')}.` : 'Qual é o nome da rotina? Você encontra os nomes em Rotinas.' };
      const target = matching[0];
      if (!editing) return { action: 'delete', ...this.target(target) };
      const schedule = parseRoutineSchedule(tail, { ...clock, previous: target.trigger });
      const options = this.options(tail);
      if (!schedule && !Object.keys(options).length) return { text: `Quando “${target.title}” deve rodar? Por exemplo, às 7h ou toda sexta às 9h.`, question: original };
      return { action: 'update', ...this.target(target), ...options, trigger: schedule?.trigger || target.trigger };
    }

    const reminder = /\b(?:(?:me\s+)?lemb(?:ra|re)(?:-me)?\s+(?:de|do|da|sobre)|lembrete\s+(?:para|de))\b/.test(plain);
    const task = /\b(?:me\s+(?:manda|mande|envia|envie|avisa|avise|diga|diz|traz|traga)|resume|resuma|verifica|verifique|confere|confira|executa|execute|faz|faca|manda|mande|me\s+da)\b/.test(plain);
    if (!reminder && !task && recent && (/^(?:as|para|amanha|daqui|todo|toda|dia|dias)\b/.test(plain) || QUIET.test(plain) || RESPECT_QUIET.test(plain) || NO_NOTICE.test(plain))) return this.adjust(recent, text, clock);
    const schedule = parseRoutineSchedule(text, { ...clock, allowSingleTime: reminder || explicit });
    if (!schedule || (!reminder && !task && !explicit)) {
      if (reminder || explicit) return { text: 'Quando deve rodar? Por exemplo, amanhã às 9h ou toda sexta às 9h.', question: original };
      return null;
    }
    const spans = [...schedule.spans, plain.match(QUIET), plain.match(RESPECT_QUIET), plain.match(NO_NOTICE)].filter(Boolean);
    const instructions = subject(text, spans);
    if (!instructions) return { text: 'O que você quer que eu faça nesse horário?' };
    const title = instructions.replace(/^(?:o|a|os|as|um|uma)\s+/i, '').trim();
    return { action: 'create', botId: bot.id, title: title.charAt(0).toUpperCase() + title.slice(1, 80), instructions: reminder ? instructions : subject(text, spans, false), kind: reminder ? 'reminder' : 'task', trigger: schedule.trigger, ...this.options(text), ...(selected ? { replaces: selected.id } : {}) };
  }
  target(routine) {
    return { routineId: routine.id, version: routine.version, botId: routine.botId, title: routine.title, instructions: routine.instructions, trigger: routine.trigger, kind: routine.kind, notify: routine.notify, evenQuiet: routine.evenQuiet };
  }
  options(text) {
    const plain = fold(text);
    return { ...(RESPECT_QUIET.test(plain) ? { evenQuiet: false } : QUIET.test(plain) ? { evenQuiet: true } : {}),
      ...(NO_NOTICE.test(plain) ? { notify: false } : /\bcom notificacao\b/.test(plain) ? { notify: true } : {}) };
  }
  adjust(message, text, clock) {
    const draft = message.routineProposal;
    if (draft.action === 'delete') return null;
    const schedule = parseRoutineSchedule(text, { ...clock, previous: draft.trigger });
    const options = this.options(text);
    if (!schedule && !Object.keys(options).length) return { text: `Qual é o novo horário de “${draft.title}”?` };
    return { ...draft, ...options, trigger: schedule?.trigger || draft.trigger, replaces: message.id };
  }
  receive(bot, requestId, text, editId) {
    const already = this.db.message(requestId);
    if (already?.routineControl) {
      if (already.text !== text || !this.db.get('SELECT 1 FROM messages WHERE id=? AND bot_id=?', requestId, bot.id)) throw new Error('Este pedido já foi usado para outra mensagem.');
      return { messageId: requestId, state: 'done' };
    }
    let proposal;
    try {
      const selected = uuid(editId) && this.db.get('SELECT 1 FROM messages WHERE id=? AND bot_id=?', editId, bot.id) && this.db.message(editId);
      proposal = this.interpret(bot, text, selected?.routineProposal ? selected : null);
      if (['create', 'update'].includes(proposal?.action) && proposal.trigger.type === 'once' && !this.routines.next(proposal.trigger))
        proposal = { text: 'Esse horário já passou. Escolha um novo horário.' };
      if (proposal?.action === 'create') routineArguments(proposal);
    }
    catch (error) { proposal = { text: error.message }; }
    if (!proposal) return null;
    return this.db.transaction(() => {
      const message = this.db.appendMessage(bot.id, { id: requestId, role: 'user', text, routineControl: true, status: 'complete', createdAt: now() });
      if (proposal.text) this.db.appendMessage(bot.id, { id: randomUUID(), role: 'assistant', text: proposal.text, ...(proposal.question ? { routineQuestion: proposal.question } : {}), status: 'complete', createdAt: now() });
      else this.offer(bot, proposal, message.id);
      return { messageId: requestId, state: 'done' };
    });
  }
  offer(chief, proposal, replyTo) {
    const bot = this.db.requireBot(proposal.botId);
    const id = randomUUID();
    const { replaces, ...body } = proposal;
    const evenQuiet = body.evenQuiet ?? (body.action === 'create' && hasFixedTime(body.trigger));
    const saved = { ...body, id, conversationId: chief.id, executor: body.executor || this.executor(bot, body.trigger, body.kind === 'reminder'), state: 'pending', botName: bot.name, when: describeTrigger(body.trigger, this.routines.timeZone(), true), kind: body.kind || 'task', notify: body.notify !== false, evenQuiet };
    if (saved.action === 'create') Object.assign(saved, routineArguments(saved));
    if (['create', 'update'].includes(saved.action) && saved.trigger.type === 'once' && !this.routines.next(saved.trigger))
      throw new Error('Esse horário já passou. Escolha um novo horário.');
    if (replaces) this.setState(replaces, 'replaced');
    this.db.appendMessage(chief.id, { id, replyTo, role: 'assistant', text: `${saved.title} · ${saved.when} · ${saved.botName}`, routineProposal: saved, status: 'complete', createdAt: now() });
    return saved;
  }
  fromTool(chief, taskId, action, botId, args) {
    const task = this.db.task(taskId);
    const source = task && this.db.message(task.message_id);
    if (!['create', 'update', 'delete', 'pause', 'resume'].includes(action)) return null;
    if (!chief.isChief || source?.role !== 'user' || source.origin || source.via || this.db.roomTurn(taskId)) return null;
    let proposal;
    if (action === 'create') proposal = { action, botId, ...routineArguments(args), ...this.options(source.text), ...(args.kind === 'reminder' ? { kind: 'reminder' } : {}) };
    else {
      const target = this.routines.get(args.id, botId);
      proposal = { action, ...this.target(target), ...(action === 'update' ? { trigger: routineTrigger(args.trigger), ...this.options(source.text) } : {}) };
    }
    const recent = this.recent(chief.id);
    if (recent?.replyTo === source.id) return { proposed: true, id: recent.id, message: 'A proposta já está na conversa. A pessoa confirma pelo cartão.' };
    const saved = this.db.transaction(() => this.offer(chief, proposal, source.id));
    return { proposed: true, id: saved.id, message: 'A proposta está na conversa. A pessoa confirma pelo cartão.' };
  }
  setState(id, state, options = {}) {
    const message = this.db.message(id);
    this.db.updateMessage(id, { routineProposal: { ...message.routineProposal, ...options, state } });
  }
  confirm(id, evenQuiet) {
    if (!uuid(id)) throw new Error('Proposta inválida.');
    if (evenQuiet !== undefined && typeof evenQuiet !== 'boolean') throw new Error('Opção de silêncio inválida.');
    return this.db.transaction(() => {
      const proposal = this.db.message(id)?.routineProposal;
      if (!proposal) throw new Error('Proposta de rotina não encontrada.');
      if (proposal.state === 'accepted') return { accepted: true };
      if (proposal.state !== 'pending') throw new Error('Esta proposta já foi substituída.');
      if (evenQuiet !== undefined && ['create', 'update'].includes(proposal.action)) proposal.evenQuiet = evenQuiet;
      if (proposal.action === 'create') {
        if (!this.db.get('SELECT 1 FROM routines WHERE id=?', id)) this.routines.create(proposal.botId, proposal, 'conversation', { id, executor: proposal.executor, conversationId: proposal.conversationId });
      } else {
        const routine = this.routines.get(proposal.routineId);
        if (routine.version !== proposal.version) throw new Error('A rotina mudou. Abra Rotinas para conferir antes de tentar de novo.');
        if (proposal.action === 'delete') this.routines.remove(routine.id);
        else if (['pause', 'resume'].includes(proposal.action)) this.routines.update(routine.id, { enabled: proposal.action === 'resume' });
        else this.routines.reschedule(routine.id, proposal.trigger, { notify: proposal.notify, evenQuiet: proposal.evenQuiet });
      }
      this.setState(id, 'accepted', { evenQuiet: proposal.evenQuiet });
      return { accepted: true };
    });
  }
}
