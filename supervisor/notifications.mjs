import { randomUUID } from 'node:crypto';
import { botColor } from '../lib/mimo.mjs';
import { quietHoursState, poseOf } from '../mobile/mascot-state.js';
import { uuid } from './validation.mjs';

const MASCOT_COLORS = new Set(['34c9a8', '8fa6ff', 'b58cff', 'ffb27a', 'ff8fb1', 'b7c86a', 'f2c14e', 'ff7b67']);
const MAX_HISTORY = 200;
const PREFS_KEY = 'notifications.prefs';
const DEFAULT_PREFS = { enabled: true, approvals: true, routines: true, reminders: true, initiative: true, quietBehavior: 'silent' };

const clip = (value, max) => {
  const text = String(value || '').trim();
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
};

export const plainNoticeText = value => String(value || '').replace(/\*\*|__|`/g, '').replace(/^#{1,6}\s+/gm, '').trim();

export function mascotForBot(bot, state = 'idle') {
  const hex = String(botColor(bot) || '').slice(1).toLowerCase();
  return {
    color: MASCOT_COLORS.has(hex) ? hex : '34c9a8',
    pose: poseOf(state)
  };
}

export function formatExpiry(expiresAt, timeZone) {
  if (!expiresAt) return '';
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return `Expira às ${new Intl.DateTimeFormat('pt-BR', { timeZone: timeZone || undefined, hour: '2-digit', minute: '2-digit' }).format(date)}`;
  } catch {
    return `Expira às ${date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  }
}

export function isQuietTime(initiativeConfig, timeZone, at = Date.now()) {
  return quietHoursState(initiativeConfig, timeZone, at).active;
}

export function inferNoticeKind(options = {}) {
  if (options.kind) return options.kind;
  if (options.approval) return 'approval';
  const id = String(options.id || '');
  if (id.startsWith('mybots-initiative-')) return 'initiative';
  if (id.startsWith('mybots-routine-')) return 'routine';
  if (id.startsWith('mybots-item-')) return 'item_reminder';
  if (id.startsWith('mybots-decision-')) return 'decision';
  if (id.startsWith('mybots-negotiation-')) return 'negotiation';
  if (id.startsWith('mybots-budget-')) return 'budget';
  if (id.startsWith('mybots-skill-')) return 'skill';
  if (options.source === 'notify_user') return 'notify_user';
  return 'notice';
}

export function notificationPrefs(db) {
  try {
    const saved = JSON.parse(db.get('SELECT value FROM metadata WHERE key=?', PREFS_KEY)?.value || '{}');
    return { ...DEFAULT_PREFS, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function setNotificationPrefs(db, patch = {}) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Preferências inválidas.');
  const next = { ...notificationPrefs(db) };
  for (const key of ['enabled', 'approvals', 'routines', 'reminders', 'initiative']) {
    if (patch[key] !== undefined) {
      if (typeof patch[key] !== 'boolean') throw new Error(`${key} precisa ser verdadeiro ou falso.`);
      next[key] = patch[key];
    }
  }
  if (patch.quietBehavior !== undefined) {
    if (!['silent', 'suppress'].includes(patch.quietBehavior)) throw new Error('quietBehavior precisa ser silent ou suppress.');
    next.quietBehavior = patch.quietBehavior;
  }
  db.run('INSERT INTO metadata VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', PREFS_KEY, JSON.stringify(next));
  return next;
}

export function shouldNotify(db, options = {}, initiativeConfig = null, timeZone = 'UTC', at = Date.now()) {
  if (options.dismiss) return { allowed: true, silent: false, silenced: false };
  const prefs = notificationPrefs(db);
  if (!prefs.enabled) return { allowed: false, silent: false, silenced: false, reason: 'disabled' };
  const kind = inferNoticeKind(options);
  if (kind === 'approval' && !prefs.approvals) return { allowed: false, silent: false, silenced: false, reason: 'category' };
  if (kind === 'routine' && !prefs.routines) return { allowed: false, silent: false, silenced: false, reason: 'category' };
  if (kind === 'item_reminder' && !prefs.reminders) return { allowed: false, silent: false, silenced: false, reason: 'category' };
  if (kind === 'initiative' && !prefs.initiative) return { allowed: false, silent: false, silenced: false, reason: 'category' };

  const quiet = !options.ignoreQuiet && isQuietTime(initiativeConfig, timeZone, at);
  if (quiet && prefs.quietBehavior === 'suppress' && !options.approval) {
    return { allowed: false, silent: true, silenced: true, reason: 'quiet' };
  }
  return { allowed: true, silent: quiet, silenced: false };
}

/**
 * Formats a notification for Android, PC and the notification history screen:
 * includes the bot's mascot (color + pose), bot name, clear text, grouping key,
 * approval reason & expiry, and quiet-hours silent flag.
 */
export function formatNotification(raw = {}, options = {}, bot = null, { timeZone, quiet = false } = {}) {
  const tag = String(options.id || '');
  const botId = String(options.botId || bot?.id || '');
  if (options.dismiss) {
    return { id: randomUUID(), tag, botId, dismiss: true, title: '', text: '' };
  }
  const kind = inferNoticeKind(options);
  const botName = String(options.botName || bot?.name || '').trim();
  const rawTitle = plainNoticeText(raw.title || '');
  const rawBody = plainNoticeText(raw.body || '');
  const reason = plainNoticeText(options.reason || raw.reason || (options.approval ? rawBody : ''));
  const expiresAt = options.expiresAt || options.approval?.expiresAt || '';
  const expiresLabel = expiresAt ? formatExpiry(expiresAt, timeZone) : '';

  let title;
  let text;
  if (options.approval) {
    const action = rawTitle ? rawTitle.replace(/^./, letter => letter.toLocaleLowerCase()).replace(/[.?!]+$/, '') : 'executar uma ação';
    title = botName ? `${botName} quer ${action}` : rawTitle || 'Pedido de aprovação';
    const summary = reason || rawBody || 'Toque para ver.';
    text = expiresLabel && !summary.includes('Expira às') ? `${summary}\n${expiresLabel}.` : summary;
  } else if (options.source === 'notify_user' || options.preserveTitle) {
    title = botName || rawTitle || 'MyBots';
    text = botName && rawTitle && rawTitle.toLowerCase() !== botName.toLowerCase() ? `${rawTitle}: ${rawBody}` : rawBody;
  } else {
    if (botName) {
      const hasName = rawTitle.toLowerCase().startsWith(botName.toLowerCase());
      title = rawTitle ? (hasName ? rawTitle : `${botName} · ${rawTitle}`) : botName;
    } else {
      title = rawTitle || 'MyBots';
    }
    text = rawBody;
  }

  const state = options.approval || kind === 'decision' || kind === 'negotiation'
    ? 'waiting'
    : kind === 'budget' || kind === 'routine_failed'
      ? 'error'
      : kind === 'skill'
        ? 'done'
        : 'idle';

  const extra = options.approval
    ? {
        approvalId: options.approval.id,
        actionHash: options.approval.hash,
        ...(reason ? { reason } : {}),
        ...(expiresAt ? { expiresAt, expiresLabel } : {}),
        canAlways: Boolean(options.approval.canAlways)
      }
    : uuid(botId)
      ? { canReply: true }
      : {};

  return {
    id: randomUUID(),
    tag,
    kind,
    botId,
    botName: botName || 'MyBots',
    groupKey: botId ? `bot:${botId}` : 'mybots',
    mascot: mascotForBot(bot || { name: botName || 'MyBots' }, state),
    silent: Boolean(quiet && !options.ignoreQuiet),
    ...extra,
    title: clip(title, 90),
    text: clip(text, 1000)
  };
}

export function recordNotice(db, item, { read = false, silenced = false, at } = {}) {
  if (!db || !item || item.dismiss) return null;
  const stamp = at || new Date().toISOString();
  const id = item.id || randomUUID();
  const payload = {
    id,
    tag: item.tag || '',
    kind: item.kind || 'notice',
    botId: item.botId || '',
    botName: item.botName || 'MyBots',
    groupKey: item.groupKey || (item.botId ? `bot:${item.botId}` : 'mybots'),
    mascot: item.mascot || { color: '34c9a8', pose: 'parado' },
    title: item.title || 'MyBots',
    text: item.text || '',
    silent: Boolean(item.silent),
    silenced: Boolean(silenced),
    canReply: Boolean(item.canReply),
    ...(item.roomId ? { roomId: item.roomId } : {}),
    ...(item.messageId ? { messageId: item.messageId } : {}),
    ...(item.decisionId ? { decisionId: item.decisionId } : {}),
    ...(item.approvalId ? {
      approvalId: item.approvalId,
      actionHash: item.actionHash || '',
      reason: item.reason || '',
      expiresAt: item.expiresAt || '',
      expiresLabel: item.expiresLabel || ''
    } : {})
  };
  db.run('INSERT OR REPLACE INTO events(id,kind,body,created_at,consumed_at) VALUES(?,?,?,?,?)',
    id, 'bot.notice', JSON.stringify(payload), stamp, read ? stamp : null);
  db.run("DELETE FROM events WHERE kind='bot.notice' AND id NOT IN (SELECT id FROM events WHERE kind='bot.notice' ORDER BY rowid DESC LIMIT ?)", MAX_HISTORY);
  return { ...payload, createdAt: stamp, readAt: read ? stamp : null };
}

export function unreadNoticeSummary(db) {
  const rows = db.all(`SELECT coalesce(json_extract(body,'$.approvalId'),
    CASE WHEN json_extract(body,'$.kind')='decision' THEN substr(json_extract(body,'$.tag'), length('mybots-decision-') + 1) END) AS pendingId,
    count(*) AS count FROM events WHERE kind='bot.notice' AND consumed_at IS NULL GROUP BY pendingId`);
  return {
    unreadNotices: rows.reduce((sum, row) => sum + row.count, 0),
    unreadNoticesByPending: Object.fromEntries(rows.filter(row => row.pendingId).map(row => [row.pendingId, row.count]))
  };
}

export function listNotices(db, { botId, unreadOnly = false, limit = 100 } = {}) {
  const rows = db.all("SELECT id, body, created_at, consumed_at FROM events WHERE kind='bot.notice' ORDER BY rowid DESC LIMIT ?", MAX_HISTORY);
  const approvalStates = new Map(
    db.all("SELECT id, state FROM approvals").map(row => [row.id, row.state])
  );
  const bots = new Map();
  const all = [];
  let unreadCount = 0;

  for (const row of rows) {
    let body;
    try { body = JSON.parse(row.body); } catch { continue; }
    const unread = !row.consumed_at;
    if (unread) unreadCount++;
    const key = body.botId || '';
    if (key) {
      const entry = bots.get(key) || { botId: key, botName: body.botName || 'Bot', total: 0, unread: 0 };
      entry.total++;
      if (unread) entry.unread++;
      bots.set(key, entry);
    }
    const approvalState = body.approvalId && body.actionHash ? (approvalStates.get(body.approvalId) || 'expired') : null;
    all.push({
      ...body,
      id: row.id,
      createdAt: row.created_at,
      readAt: row.consumed_at || null,
      approvalState
    });
  }

  const max = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), MAX_HISTORY) : 100;
  const items = all
    .filter(item => (!botId || item.botId === botId) && (!unreadOnly || !item.readAt))
    .slice(0, max);

  return { items, unreadCount, byBot: [...bots.values()] };
}

export function markNoticeRead(db, { id, botId, approvalId, decisionId, all } = {}) {
  const at = new Date().toISOString();
  if (all) {
    db.run("UPDATE events SET consumed_at=? WHERE kind='bot.notice' AND consumed_at IS NULL", at);
  } else if (typeof id === 'string' && id) {
    db.run("UPDATE events SET consumed_at=? WHERE kind='bot.notice' AND id=? AND consumed_at IS NULL", at, id);
  } else if (typeof approvalId === 'string' && approvalId) {
    db.run("UPDATE events SET consumed_at=? WHERE kind='bot.notice' AND json_extract(body,'$.approvalId')=? AND consumed_at IS NULL", at, approvalId);
  } else if (typeof decisionId === 'string' && decisionId) {
    db.run("UPDATE events SET consumed_at=? WHERE kind='bot.notice' AND json_extract(body,'$.tag')=? AND consumed_at IS NULL", at, 'mybots-decision-' + decisionId);
  } else if (typeof botId === 'string' && botId) {
    db.run("UPDATE events SET consumed_at=? WHERE kind='bot.notice' AND json_extract(body,'$.botId')=? AND consumed_at IS NULL", at, botId);
  }
  const summary = unreadNoticeSummary(db);
  return { unreadCount: summary.unreadNotices, ...summary };
}
