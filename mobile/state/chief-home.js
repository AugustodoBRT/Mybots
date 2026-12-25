import { instant } from '../routine-text.js';

// Resolve Home against the latest snapshot so a promotion on another device takes effect here too. On the computer Home is the Chefe's
// conversation beside the list; on the phone it is the list itself, with the Chefe pinned at the top (the owner asked, 13/11/2026).
export function destination(data, route = { kind: 'home' }, { chiefHome = true } = {}) {
  const chief = data?.bots?.find(bot => bot.isChief && !bot.deletedAt);
  if (route.kind === 'team') return { selected: null, roomId: null, team: true };
  // The phone's other tabs (redesign): Hoje, Computador and Meu bot are pages of their own.
  if (['today', 'pc', 'me'].includes(route.kind)) return { selected: null, roomId: null, team: false, tab: route.kind };
  if (route.kind === 'room' && data?.rooms?.some(room => room.id === route.id && !room.deletedAt))
    return { selected: null, roomId: route.id, team: false };
  if (route.kind === 'bot' && data?.bots?.some(bot => bot.id === route.id && !bot.deletedAt))
    return { selected: route.id, roomId: null, team: false };
  if (!chiefHome) return { selected: null, roomId: null, team: true };
  return { selected: chief?.id || null, roomId: null, team: false };
}

export function teamStatus(data, now = Date.now()) {
  const bots = (data.bots || []).filter(bot => !bot.deletedAt);
  const waiting = new Set((data.approvals || []).map(item => item.botId));
  const zone = data.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const soon = (data.pendingItems || []).filter(item => {
    if (item.state !== 'open' || !item.due) return false;
    const [date, time] = item.due.split('T');
    const [year, month, day] = date.split('-').map(Number);
    const [hour, minute] = (time || '00:00').split(':').map(Number);
    const start = instant(year, month - 1, day, hour, minute, zone);
    const end = time ? start : instant(year, month - 1, day + 1, 0, 0, zone) - 1;
    return end >= now && start <= now + 86400000;
  }).length;
  return {
    working: bots.filter(bot => data.active?.includes(bot.id) && !waiting.has(bot.id) && data.presence?.[bot.id]?.online !== false).length,
    waiting: bots.filter(bot => waiting.has(bot.id)).length, soon
  };
}

const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function delegationCards({ data, chats, roomEvents = [] }) {
  const chief = data?.bots?.find(bot => bot.isChief && !bot.deletedAt);
  if (!chief) return [];
  const cards = [];
  for (const room of data.rooms || []) {
    if (!room.botIds?.includes(chief.id) || room.deletedAt) continue;
    const members = data.bots.filter(bot => bot.id !== chief.id && room.botIds.includes(bot.id));
    const messages = new Map();
    // A truncated list preview can cut a longer @name in half.
    const last = room.lastMessage;
    if (last?.id && last.text?.length < 280) messages.set(last.id, last);
    for (const msg of [...(room.messages || []), ...(chats[room.id]?.messages || []), ...roomEvents.filter(e => e.roomId === room.id)]) messages.set(msg.id, msg);
    const requests = new Map();
    for (const msg of messages.values()) {
      if (msg.botId !== chief.id || msg.role !== 'assistant' || msg.status !== 'complete' || msg.progress) continue;
      const text = fold(msg.text || '');
      const targets = members.filter(bot => {
        const name = fold(bot.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp('(^|[^\\p{L}\\p{N}_])@' + name + '(?![\\p{L}\\p{N}_])', 'u').test(text);
      });
      if (!targets.length) continue;
      requests.set(msg.id, targets);
      cards.push({ id: msg.id, at: msg.createdAt, roomId: room.id, room: room.name, label: 'O Chefe chamou ' + targets.map(bot => bot.name).join(', ') });
    }
    for (const msg of messages.values()) {
      const target = requests.get(msg.replyTo)?.find(bot => bot.id === msg.botId);
      if (target && msg.role === 'assistant' && msg.status === 'complete' && !msg.progress)
        cards.push({ id: msg.id, at: msg.createdAt, roomId: room.id, room: room.name, label: target.name + ' respondeu' });
    }
  }
  return cards.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3);
}

const delegationSteps = {
  queued: 'Na fila',
  running: 'Pensando…',
  waiting_approval: 'Aguardando sua aprovação',
  done: 'Terminou',
  failed: 'Não conseguiu',
  cancelled: 'Não conseguiu',
};

export function directDelegations({ data }) {
  const grouped = new Map();
  for (const task of data?.delegations || []) {
    const bot = data.bots?.find(bot => bot.id === task.botId);
    if (!bot) continue;
    const group = grouped.get(task.turnId) || { id: task.turnId, tasks: [] };
    group.tasks.push({
      ...task, bot: { id: bot.id, name: bot.name, face: bot.face, avatar: bot.avatar, color: bot.color },
      status: (task.state === 'running' ? task.step : null) || delegationSteps[task.state] || 'Na fila',
    });
    grouped.set(task.turnId, group);
  }
  return [...grouped.values()].map(group => {
    group.tasks.reverse();
    const finished = group.tasks.every(task => ['done', 'failed', 'cancelled'].includes(task.state));
    const names = [...new Set(group.tasks.map(task => task.bot.name))];
    const subject = names.length > 1 ? names.slice(0, -1).join(', ') + ' e ' + names.at(-1) : names[0];
    const success = group.tasks.every(task => task.state === 'done');
    const result = success ? (names.length > 1 ? 'terminaram' : 'terminou')
      : group.tasks.some(task => task.state === 'done') ? 'terminaram com pendências'
      : names.length > 1 ? 'não conseguiram' : 'não conseguiu';
    return { ...group, finished, summary: subject + ' ' + result };
  });
}

let finishedRows = { key: '[]', rows: [] };
/** The bots that finished, as rows of the Chefe's conversation at the hour they did. The same list while nothing changed, so a step of a working bot never redraws the chat. */
export function finishedTeam(state) {
  const rows = directDelegations(state).filter(group => group.finished).map(group => ({ id: 'team:' + group.id, role: 'team', summary: group.summary, finished: true, tasks: group.tasks,
    createdAt: group.tasks.map(task => task.endedAt || task.at || '').sort().at(-1) }));
  const key = JSON.stringify(rows);
  if (key !== finishedRows.key) finishedRows = { key, rows };
  return finishedRows.rows;
}

/** Puts those rows among the loaded messages (newest first). What is older than the oldest loaded message waits for its page. */
export function withTeam(messages, team) {
  if (!messages.length || !team.length) return messages;
  const oldest = messages.at(-1).createdAt || '';
  const out = [...messages];
  for (const row of team) if (row.createdAt >= oldest) {
    const index = out.findIndex(item => (item.createdAt || '') <= row.createdAt);
    out.splice(index < 0 ? out.length : index, 0, row);
  }
  return out;
}

export function createdByLine(bot, bots) {
  const creator = bot.createdBy && bots?.find(item => item.id === bot.createdBy);
  return creator ? 'criado por ' + creator.name : '';
}
