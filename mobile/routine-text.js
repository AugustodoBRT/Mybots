// Routine triggers, shared by the supervisor (validation, scheduling) and the app (labels).
const DAY_NAMES = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const WEEKDAYS = [1, 2, 3, 4, 5];
const FULL_DAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const MIN_INTERVAL = 15;

export function validTimeZone(value) {
  if (typeof value !== 'string' || !value || value.length > 64) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }); return true; } catch { return false; }
}

export function routineTrigger(trigger) {
  if (!trigger || typeof trigger !== 'object' || Array.isArray(trigger)) throw new Error('Informe o gatilho da rotina.');
  const keys = { interval: ['type', 'everyMinutes'], daily: ['type', 'time', 'days'], monthly: ['type', 'time', 'day'], once: ['type', 'at'], notification: ['type', 'app', 'query'], after: ['type', 'routine', 'title'] }[trigger.type];
  if (!keys || Object.keys(trigger).some(key => !keys.includes(key))) throw new Error('Informe um tipo de horário ou evento válido.');
  // Chained: runs when another routine (of any bot) ends well. `title` is filled in by the supervisor, for the label.
  if (trigger.type === 'after') {
    if (typeof trigger.routine !== 'string' || !/^[0-9a-f-]{36}$/i.test(trigger.routine)) throw new Error('Em after, routine é o id da rotina que vem antes (veja em routine_list ou team_routines).');
    return { type: 'after', routine: trigger.routine.toLowerCase(), ...(typeof trigger.title === 'string' && trigger.title.length <= 120 ? { title: trigger.title } : {}) };
  }
  if (trigger.type === 'interval') {
    if (!Number.isInteger(trigger.everyMinutes) || trigger.everyMinutes < MIN_INTERVAL || trigger.everyMinutes > 10080) throw new Error(`O intervalo precisa ficar entre ${MIN_INTERVAL} minutos e 7 dias.`);
    return { type: 'interval', everyMinutes: trigger.everyMinutes };
  }
  if (trigger.type === 'once') {
    if (typeof trigger.at !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(trigger.at) || !/(?:Z|[+-]\d{2}:\d{2})$/.test(trigger.at) || !Number.isFinite(Date.parse(trigger.at))) throw new Error('Informe uma data e um horário com fuso.');
    return { type: 'once', at: new Date(trigger.at).toISOString() };
  }
  if (['daily', 'monthly'].includes(trigger.type)) {
    if (typeof trigger.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(trigger.time)) throw new Error('Use o horário no formato HH:MM.');
    if (trigger.type === 'monthly') {
      if (!Number.isInteger(trigger.day) || trigger.day < 1 || trigger.day > 31) throw new Error('Informe um dia do mês entre 1 e 31.');
      return { type: 'monthly', day: trigger.day, time: trigger.time };
    }
    const days = trigger.days === undefined ? ALL_DAYS : trigger.days;
    if (!Array.isArray(days) || !days.length || days.some(day => !Number.isInteger(day) || day < 0 || day > 6) || new Set(days).size !== days.length) throw new Error('Use dias da semana de 0 (domingo) a 6 (sábado).');
    return { type: 'daily', time: trigger.time, days: [...days].sort() };
  }
  const text = (value, max) => {
    if (value === undefined) return '';
    if (typeof value !== 'string' || value.length > max || /\u0000/.test(value)) throw new Error('Filtro de notificação inválido.');
    return value.trim();
  };
  const app = text(trigger.app, 100), query = text(trigger.query, 200);
  if (!app && !query) throw new Error('Diga de qual app ou com qual texto a notificação deve disparar a rotina.');
  return { type: 'notification', app, query };
}

export function describeTrigger(trigger, timeZone, friendly = false) {
  if (trigger.type === 'interval') return trigger.everyMinutes % 60 ? `A cada ${trigger.everyMinutes} min` : `A cada ${trigger.everyMinutes / 60} h`;
  if (trigger.type === 'once') return new Intl.DateTimeFormat('pt-BR', { timeZone, dateStyle: 'long', timeStyle: 'short' }).format(Date.parse(trigger.at));
  if (trigger.type === 'monthly') return `Dia ${trigger.day} de cada mês às ${trigger.time}`;
  if (trigger.type === 'daily') {
    const days = trigger.days || ALL_DAYS;
    if (!friendly && days.length !== 7) return `${days.map(day => DAY_NAMES[day]).join(', ')} às ${trigger.time}`;
    const label = days.length === 7 ? 'Todo dia' : days.join() === WEEKDAYS.join() ? 'Dias úteis'
      : days.length === 1 ? `${[0, 6].includes(days[0]) ? 'Todo' : 'Toda'} ${FULL_DAYS[days[0]]}` : days.map(day => DAY_NAMES[day]).join(', ');
    return `${label} às ${trigger.time}`;
  }
  if (trigger.type === 'after') return trigger.title ? `Depois de “${trigger.title}”` : 'Depois de outra rotina';
  return `Quando chegar notificação${trigger.app ? ` do ${trigger.app}` : ''}${trigger.query ? ` com “${trigger.query}”` : ''}`;
}

export function matchesNotification(trigger, item) {
  if (trigger.type !== 'notification') return false;
  const app = trigger.app.toLowerCase(), query = trigger.query.toLowerCase();
  return (!app || item.app.toLowerCase().includes(app) || item.package.toLowerCase().includes(app))
    && (!query || `${item.title}\n${item.text}\n${item.subText}`.toLowerCase().includes(query));
}

function wallClock(ms, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(ms).filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

// The UTC instant when the wall clock in timeZone shows the given date and time.
export function instant(year, month, day, hour, minute, timeZone) {
  const guess = Date.UTC(year, month, day, hour, minute);
  const first = guess - (wallClock(guess, timeZone) - guess);
  return guess - (wallClock(first, timeZone) - first);
}

/** Next run strictly after `from` (ms), or null for event triggers. */
export function nextRun(trigger, from, timeZone) {
  if (trigger.type === 'interval') return from + trigger.everyMinutes * 60000;
  if (trigger.type === 'once') return Date.parse(trigger.at) > from ? Date.parse(trigger.at) : null;
  if (!['daily', 'monthly'].includes(trigger.type)) return null;
  const today = new Date(wallClock(from, timeZone));
  const [hour, minute] = trigger.time.split(':').map(Number);
  if (trigger.type === 'monthly') {
    for (let offset = 0; offset < 3; offset++) {
      const month = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1));
      const date = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), trigger.day));
      if (date.getUTCMonth() !== month.getUTCMonth()) continue;
      const at = instant(date.getUTCFullYear(), date.getUTCMonth(), trigger.day, hour, minute, timeZone);
      if (at > from) return at;
    }
    return null;
  }
  for (let offset = 0; offset <= 7; offset++) {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset));
    if (!(trigger.days || ALL_DAYS).includes(date.getUTCDay())) continue;
    const at = instant(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute, timeZone);
    if (at > from) return at;
  }
  return null;
}

export const hasFixedTime = trigger => ['once', 'daily', 'monthly'].includes(trigger?.type);

export function routineArguments(args) {
  const text = (name, max) => {
    if (typeof args[name] !== 'string' || !args[name].trim() || args[name].length > max || /\u0000/.test(args[name])) throw new Error('Preencha título (até 80) e instruções (até 2.000 caracteres).');
    return args[name].trim();
  };
  const room = args.room === undefined || args.room === null || args.room === '' ? null : args.room;
  if (room !== null && (typeof room !== 'string' || room.length > 80 || /\u0000/.test(room))) throw new Error('A sala da rotina é o nome ou o id de uma sala em que este bot está.');
  return { title: text('title', 80), instructions: text('instructions', 2000), trigger: routineTrigger(args.trigger), ...(room ? { room: room.trim() } : {}) };
}
