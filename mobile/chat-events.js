import { openedLine } from './state/sessions.js';

// The open conversations of the app and the events that change them, without asking the supervisor for the state.
// `chats` holds the loaded pages of each bot or room: { [botId | roomId]: { messages, before, more } }.

/** Whether an event continues what the app has seen: a numbered event must be the next one (`last` null: none yet). */
export const inSequence = (last, seq) => typeof seq !== 'number' || last === null || last === undefined || seq === last + 1;

/** A page from chat.page: the latest one renews the end of what was loaded, an older one goes on top without repeats. */
export function addPage(chats, key, page, older = false) {
  const current = chats[key];
  // The latest page again (a reconnection): older pages already read stay, or the list would shrink under the person reading them.
  const overlap = !older && current && page.messages.length ? current.messages.findIndex(message => message.id === page.messages[0].id) : -1;
  if (overlap > 0 && current.before) return { ...chats, [key]: { messages: [...current.messages.slice(0, overlap), ...page.messages], before: current.before, more: current.more } };
  if (!older || !current) return { ...chats, [key]: { messages: page.messages, before: page.before, more: page.more } };
  const known = new Set(current.messages.map(message => message.id));
  return { ...chats, [key]: { messages: [...page.messages.filter(message => !known.has(message.id)), ...current.messages], before: page.before ?? current.before, more: page.more } };
}

/** message.added / message.updated / message.deleted on a loaded conversation; others are left alone (they load when opened). */
export function applyMessage(chats, event, { botId, roomId, message, messageId } = {}) {
  const key = botId || roomId; const chat = key && chats[key];
  if (!chat) return chats;
  if (event === 'message.deleted') {
    if (!messageId) return chats;
    return { ...chats, [key]: { ...chat, messages: chat.messages.filter(item => item.id !== messageId) } };
  }
  if (!message?.id) return chats;
  const index = chat.messages.findIndex(item => item.id === message.id);
  if (index >= 0) return { ...chats, [key]: { ...chat, messages: chat.messages.map((item, at) => at === index ? { ...message, ...(item.renderKey ? { renderKey: item.renderKey } : {}) } : item) } };
  return event === 'message.added' ? { ...chats, [key]: { ...chat, messages: [...chat.messages, message] } } : chats;
}

/**
 * The same event on the lists (home, sidebar): the latest message, the count, the unseen ones and the order.
 * `open` is the conversation on screen, whose new messages are already seen.
 */
export function applyToLists(data, event, { botId, roomId, message, messageId } = {}, open = null) {
  if (!data) return data;
  if (event === 'message.deleted') {
    if (!messageId) return data;
    const drop = item => ({ ...item, messageCount: Math.max(0, (item.messageCount || 1) - 1), ...(item.lastMessage?.id === messageId ? { lastMessage: null } : {}) });
    if (botId && data.bots?.some(bot => bot.id === botId)) return { ...data, bots: data.bots.map(bot => bot.id === botId ? drop(bot) : bot) };
    if (roomId && data.rooms?.some(room => room.id === roomId)) return { ...data, rooms: data.rooms.map(room => room.id === roomId ? drop(room) : room) };
    return data;
  }
  if (!message?.id) return data;
  const update = item => {
    const added = event === 'message.added';
    const latest = item.lastMessage;
    const unseen = added && (botId || roomId) !== open && message.role !== 'user' && !openedLine(message) && !message.feedOnly && !message.progress;
    const shown = roomId && message.role === 'system' ? latest : added || latest?.id === message.id ? message : latest;
    return { ...item, lastMessage: shown, ...(added ? { messageCount: (item.messageCount || 0) + 1, updatedAt: message.createdAt > (item.updatedAt || '') ? message.createdAt : item.updatedAt,
      unread: Math.min((item.unread || 0) + Number(unseen), 100),
      ...(unseen && !item.firstUnreadId ? { firstUnreadId: message.id } : {}) } : {}) };
  };
  if (botId && data.bots?.some(bot => bot.id === botId)) return { ...data, bots: data.bots.map(bot => bot.id === botId ? update(bot) : bot) };
  if (roomId && data.rooms?.some(room => room.id === roomId)) return { ...data, rooms: data.rooms.map(room => room.id === roomId ? update(room) : room).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')) };
  return data;
}

/** bot.updated: the bot's new profile (with its list summary); a deleted bot leaves the list. */
export function applyBot(data, { botId, bot } = {}) {
  if (!data?.bots || !botId) return data;
  if (bot === undefined) return data;
  const rest = data.bots.filter(item => item.id !== botId);
  if (!bot || bot.deletedAt) return { ...data, bots: rest };
  return { ...data, bots: [...rest, bot].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')) };
}

/** task.progress with a step: what the bot is doing now, shown under its name. */
export function applyStep(data, { taskId, step } = {}) {
  if (!data?.tasks?.some(task => task.id === taskId)) return data;
  return { ...data, tasks: data.tasks.map(task => { if (task.id !== taskId) return task; const { step: old, ...rest } = task; return step ? { ...rest, step } : rest; }) };
}
