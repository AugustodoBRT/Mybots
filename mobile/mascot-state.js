// Pure helpers mapping a bot's live state in the app to the mascot pose and written status label.
export const POSE = {
  normal: 'parado',
  idle: 'parado',
  falando: 'parado',
  trabalhando: 'trabalhando',
  working: 'trabalhando',
  pensando: 'pensando',
  thinking: 'pensando',
  erro: 'pensando',
  error: 'pensando',
  domal: 'pensando',
  esperando: 'acenando',
  waiting: 'acenando',
  acenando: 'acenando',
  concluido: 'comemorando',
  done: 'comemorando',
  comemorando: 'comemorando',
  dormindo: 'dormindo',
  sleeping: 'dormindo',
  sleep: 'dormindo'
};

export const poseOf = (state, mood) => POSE[mood] || POSE[state] || 'parado';

const parseMinutes = hhmm => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return null;
  const h = Number(match[1]), m = Number(match[2]);
  return h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : null;
};

export function formatQuietHour(hhmm) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return '';
  const h = Number(match[1]), m = Number(match[2]);
  if (h < 0 || h >= 24 || m < 0 || m >= 60) return '';
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

function wallMinutes(now, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || undefined,
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit'
    }).formatToParts(now);
    const map = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return Number(map.hour) * 60 + Number(map.minute);
  } catch {
    const date = new Date(now);
    return date.getHours() * 60 + date.getMinutes();
  }
}

export function quietHoursState(initiative, timeZone, now = Date.now()) {
  if (!initiative?.quietOn || !Array.isArray(initiative.quiet) || initiative.quiet.length !== 2) {
    return { active: false, until: '', untilLabel: '' };
  }
  const start = parseMinutes(initiative.quiet[0]);
  const end = parseMinutes(initiative.quiet[1]);
  if (start === null || end === null || start === end) {
    return { active: false, until: '', untilLabel: '' };
  }
  const minute = wallMinutes(now, timeZone);
  const active = start < end ? minute >= start && minute < end : minute >= start || minute < end;
  return { active, until: initiative.quiet[1], untilLabel: formatQuietHour(initiative.quiet[1]) };
}

function cleanStepText(raw) {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length > 64 ? text.slice(0, 63) + '…' : text;
}

/**
 * Computes the mascot state, pose and written Portuguese status for a bot from the app's store snapshot.
 * Priority: waiting for decision/approval > PC offline > working > quiet hours sleeping > connected/idle.
 */
export function botStateInfo(bot, data, options = {}) {
  if (!bot) {
    return { state: 'idle', pose: 'parado', label: 'conectado', headline: 'Conectado', chatLabel: '', step: '', untilLabel: '', toneKey: 'good' };
  }
  const now = options.now ?? Date.now();
  const waiting = Boolean(
    data?.approvals?.some(item => item.botId === bot.id) ||
    data?.decisions?.some(item => item.botId === bot.id || item.bot === bot.name)
  );
  const active = Boolean(data?.active?.includes(bot.id));
  const offline = data?.presence?.[bot.id]?.online === false;
  if (waiting) {
    return { state: 'waiting', pose: 'acenando', label: 'esperando você', headline: 'Esperando você', chatLabel: 'esperando você', step: '', untilLabel: '', toneKey: 'amber' };
  }
  if (offline) {
    const label = active ? 'esperando o computador' : 'dormindo';
    const headline = active ? 'Esperando o computador' : 'Dormindo';
    return { state: 'sleeping', pose: 'dormindo', label, headline, chatLabel: label, step: '', untilLabel: '', toneKey: 'muted' };
  }
  if (active) {
    const runningTask = data?.tasks?.find(task => task.bot_id === bot.id && ['queued', 'running', 'waiting_approval'].includes(task.state));
    const activityStep = runningTask && data?.activity?.find(item => item.task_id === runningTask.id && /^tool_|^approval_/.test(item.kind))?.detail;
    const step = cleanStepText(options.stepDetail ?? runningTask?.step ?? activityStep ?? '');
    // The step already says what is being done ("Lendo página…"): it stands alone.
    const lower = step && /^\p{Lu}\p{Ll}/u.test(step) ? step[0].toLowerCase() + step.slice(1) : step;
    const label = step ? lower : runningTask ? 'trabalhando em…' : 'trabalhando';
    const headline = step ? step : 'Trabalhando em…';
    const chatLabel = step ? lower : 'trabalhando em…';
    return { state: 'working', pose: 'trabalhando', label, headline, chatLabel, step, untilLabel: '', toneKey: 'accent' };
  }
  const quiet = quietHoursState(data?.initiative, data?.timeZone, now);
  if (quiet.active) {
    const label = quiet.untilLabel ? `dormindo até ${quiet.untilLabel}` : 'dormindo';
    const headline = quiet.untilLabel ? `Dormindo até ${quiet.untilLabel}` : 'Dormindo';
    return { state: 'sleeping', pose: 'dormindo', label, headline, chatLabel: label, step: '', untilLabel: quiet.untilLabel, toneKey: 'muted' };
  }
  return { state: 'idle', pose: 'parado', label: 'conectado', headline: 'Conectado', chatLabel: '', step: '', untilLabel: '', toneKey: 'good' };
}
