// Side conversations: one subject apart with one bot (a room with `side: true`, supervisor/rooms.mjs).
export const isSideChat = room => Boolean(room?.side && !room?.deletedAt);
export const regularRooms = (rooms = []) => rooms.filter(room => !room.deletedAt && !room.side);

export function sideChatsOf(rooms = [], botId) {
  return rooms
    .filter(room => isSideChat(room) && (!botId || room.botIds?.includes(botId)))
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
}

export async function createSideChat(call, reload, { botId, title = '' }) {
  const subject = title.trim();
  const created = await call('side.create', { botId, ...(subject ? { title: subject } : {}) });
  await reload?.();
  return created;
}

export async function renameSideChat(call, reload, id, title) {
  const subject = String(title || '').trim();
  if (!subject) throw new Error('Informe um assunto para a conversa.');
  const room = await call('side.rename', { id, title: subject });
  await reload?.();
  return room;
}

/** What will be lost, for the person to confirm; nothing is deleted yet. */
export async function sideDeleteCopy(call, id, botName) {
  const { title, messageCount, activeTasks } = await call('side.delete', { id });
  const what = messageCount ? `${messageCount} ${messageCount === 1 ? 'mensagem' : 'mensagens'} e a sessão da IA deste assunto somem` : 'Ela some';
  return { title: `Apagar “${title}”?`, message: `${what} deste aparelho e do outro.${activeTasks ? ' O que ela está fazendo agora será parado.' : ''}\n\nA conversa principal com ${botName || 'o bot'} continua como está.` };
}

export async function deleteSideChat(call, reload, id) {
  const result = await call('side.delete', { id, confirmation: true });
  if (!result?.deleted) throw new Error('Não consegui apagar a conversa.');
  await reload?.();
  return result;
}
