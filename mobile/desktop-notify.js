import { desktop } from './desktop';
import { plain } from './components/shared';
import { mascotSource } from './Mascot';
import { quietHoursState } from './mascot-state';

// The computer's window tells the person when a bot answers and they are not looking at that conversation
// (another conversation or page open, or the window in the background). Clicking it opens the conversation.
const recent = new Map();

export function mascotIcon(bot, pose = 'parado') {
  try {
    const src = mascotSource(bot || { name: 'MyBots' }, pose);
    if (typeof src === 'string') return src;
    if (src && typeof src.uri === 'string') return src.uri;
    if (src && typeof src.default === 'string') return src.default;
  } catch {}
  return undefined;
}

export function notifyReply(payload, { snapshot, openKey, open, NotificationClass = globalThis.Notification, now = Date.now() }) {
  if (!desktop || typeof NotificationClass === 'undefined') return null;
  const message = payload?.message;
  if (!message || message.role !== 'assistant' || message.status !== 'complete' || message.progress || !String(message.text || '').trim()) return null;
  // The supervisor already handles notices for these messages, including the quiet hours.
  if (message.routineProposal || message.routineDelivery || message.initiativeDelivery || message.decision || message.noticeDelivery) return null;
  const data = snapshot?.data;
  if (data?.botNotices?.prefs?.enabled === false) return null;
  const roomId = payload.roomId || null, botId = message.botId || payload.botId;
  const key = roomId || botId;
  // The answer to a direct message from the Chefe is for the Chefe, not for the person.
  const chief = data?.bots?.find(bot => bot.isChief);
  if (!roomId && chief && botId !== chief.id && message.replyTo && !message.routineDelivery) return null;
  if (globalThis.document?.hasFocus?.() && openKey === key) return null;
  const bot = data?.bots?.find(item => item.id === botId), room = roomId ? data?.rooms?.find(item => item.id === roomId) : null;
  // One notice at a time per conversation: a bot that writes several messages in a row does not pile them up.
  if (now - (recent.get(key) || 0) < 4000) return null;
  recent.set(key, now);
  try {
    if (NotificationClass.permission === 'default') NotificationClass.requestPermission?.();
    if (NotificationClass.permission === 'denied') return null;
    const quiet = quietHoursState(data?.initiative, data?.timeZone, now).active;
    const text = plain(message.text);
    const icon = mascotIcon(bot, 'parado');
    const notice = new NotificationClass(room ? `${bot?.name || 'Bot'} · ${room.name}` : bot?.name || 'MyBots', {
      body: text.length > 160 ? text.slice(0, 159) + '…' : text,
      tag: roomId ? `room:${roomId}` : `bot:${botId}`,
      silent: Boolean(quiet),
      ...(icon ? { icon } : {})
    });
    notice.onclick = () => { try { globalThis.focus(); } catch {} open(roomId ? { room: roomId } : { bot: botId }); notice.close?.(); };
    return notice;
  } catch {
    return null;
  }
}

export function notifyBot(item, { snapshot, openKey, open, NotificationClass = globalThis.Notification, now = Date.now() }) {
  if (!desktop || typeof NotificationClass === 'undefined' || !item || item.dismiss) return null;
  const data = snapshot?.data;
  if (data?.botNotices?.prefs?.enabled === false) return null;
  if (globalThis.document?.hasFocus?.() && openKey === item.botId && !item.approvalId) return null;
  const bot = data?.bots?.find(entry => entry.id === item.botId) || (item.mascot?.color ? { name: item.botName, face: { color: '#' + item.mascot.color } } : null);
  try {
    if (NotificationClass.permission === 'default') NotificationClass.requestPermission?.();
    if (NotificationClass.permission === 'denied') return null;
    const quiet = Boolean(item.silent || quietHoursState(data?.initiative, data?.timeZone, now).active);
    const icon = mascotIcon(bot, item.mascot?.pose || 'parado');
    const notice = new NotificationClass(item.title || item.botName || 'MyBots', {
      body: String(item.text || '').slice(0, 240),
      tag: item.groupKey || (item.botId ? `bot:${item.botId}` : item.id),
      silent: quiet,
      ...(icon ? { icon } : {})
    });
    notice.onclick = () => { try { globalThis.focus(); } catch {} if (item.botId) open({ bot: item.botId, noticeId: item.id }); notice.close?.(); };
    return notice;
  } catch {
    return null;
  }
}
