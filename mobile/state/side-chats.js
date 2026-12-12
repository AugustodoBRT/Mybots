import { appStore } from './store.js';

const SIDE_RPC = {
  create: ['side', 'create'].join('.'),
  rename: ['side', 'rename'].join('.'),
  remove: ['side', 'delete'].join('.')
};

const simulatedRooms = new Map();
const deletedSimulated = new Set();

export const isSideChat = room => Boolean(room?.side && !room?.deletedAt);
export const regularRooms = (rooms = []) => rooms.filter(room => !room.deletedAt && !room.side);

export function sideChatsOf(rooms = [], botId) {
  return rooms
    .filter(room => isSideChat(room) && (!botId || room.botIds?.includes(botId)))
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
}

export function defaultSideTitle(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Nova conversa';
  const words = clean.split(' ').slice(0, 6).join(' ');
  const clipped = words.length > 44 ? words.slice(0, 43).trimEnd() + '…' : words;
  return clipped || 'Nova conversa';
}

export function sideDeleteCopy(title, botName) {
  return `A conversa “${title || 'sem título'}”, todas as mensagens dela e a sessão da IA deste assunto serão apagadas neste aparelho e no outro.\n\nA conversa principal com ${botName || 'o bot'} continua intacta.`;
}

function isUnsupportedRpc(error) {
  const msg = String(error?.message || error || '');
  return /desconhecido|unknown method|não encontrado|não suportado|not implemented|só pode ser feito|operação não permitida/i.test(msg);
}

export function resetSimulatedSideChats() {
  simulatedRooms.clear();
  deletedSimulated.clear();
}

export function mergeSimulatedSideChats(data) {
  if (!data || (!simulatedRooms.size && !deletedSimulated.size)) return data;
  const baseRooms = (data.rooms || [])
    .filter(room => !deletedSimulated.has(room.id))
    .map(room => simulatedRooms.get(room.id) || room);
  const seen = new Set(baseRooms.map(room => room.id));
  const extras = [...simulatedRooms.values()].filter(room => !seen.has(room.id) && !deletedSimulated.has(room.id));
  return { ...data, rooms: [...extras, ...baseRooms] };
}

function syncStoreRooms() {
  const snap = appStore.getSnapshot();
  if (!snap.data) return;
  appStore.setData(mergeSimulatedSideChats(snap.data));
}

export async function createSideChat(call, reload, { botId, title = '', text = '' }) {
  const cleanTitle = String(title || '').trim();
  const payload = { botId, ...(cleanTitle ? { title: cleanTitle } : {}), ...(text ? { text } : {}) };
  if (typeof call === 'function') {
    try {
      const created = await call(SIDE_RPC.create, payload);
      if (created?.id) {
        await reload?.();
        return created;
      }
    } catch (error) {
      if (!isUnsupportedRpc(error)) throw error;
    }
  }
  const now = new Date().toISOString();
  const id = `side-sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const room = {
    id,
    name: cleanTitle || defaultSideTitle(text),
    botIds: [botId],
    side: true,
    simulated: true,
    unnamed: !cleanTitle && !text,
    createdAt: now,
    updatedAt: now,
    messageCount: 0,
    unread: 0,
    active: [],
    activeTasks: [],
    lastMessage: null,
    messages: []
  };
  simulatedRooms.set(id, room);
  appStore.page(id, { messages: [], earlier: false }, false);
  syncStoreRooms();
  return room;
}

export async function renameSideChat(call, reload, id, title) {
  const clean = String(title || '').trim();
  if (!clean) throw new Error('Informe um assunto para a conversa.');
  const sim = simulatedRooms.get(id);
  if (sim?.simulated) {
    simulatedRooms.set(id, { ...sim, name: clean, unnamed: false, updatedAt: new Date().toISOString() });
    syncStoreRooms();
    return { id, name: clean };
  }
  if (typeof call === 'function') {
    try {
      const res = await call(SIDE_RPC.rename, { id, title: clean });
      simulatedRooms.delete(id);
      await reload?.();
      return res;
    } catch (error) {
      if (!isUnsupportedRpc(error)) throw error;
    }
  }
  const existing = appStore.getSnapshot().data?.rooms?.find(room => room.id === id);
  if (existing) {
    simulatedRooms.set(id, { ...existing, name: clean, unnamed: false, updatedAt: new Date().toISOString() });
    syncStoreRooms();
  }
  return { id, name: clean };
}

export async function deleteSideChat(call, reload, id) {
  if (simulatedRooms.get(id)?.simulated) {
    simulatedRooms.delete(id);
    deletedSimulated.add(id);
    const chats = { ...appStore.getSnapshot().chats };
    delete chats[id];
    appStore.setChats(chats);
    syncStoreRooms();
    return { deleted: true };
  }
  if (typeof call === 'function') {
    try {
      const res = await call(SIDE_RPC.remove, { id });
      simulatedRooms.delete(id);
      deletedSimulated.delete(id);
      await reload?.();
      return res;
    } catch (error) {
      if (!isUnsupportedRpc(error)) throw error;
    }
  }
  simulatedRooms.delete(id);
  deletedSimulated.add(id);
  syncStoreRooms();
  return { deleted: true };
}

export function isSimulatedSideChat(room) {
  return Boolean(room?.simulated || simulatedRooms.get(room?.id)?.simulated);
}

export function sendSimulatedSideMessage(roomId, text, bot) {
  const sim = simulatedRooms.get(roomId);
  if (!sim) return null;
  const now = new Date().toISOString();
  const clean = String(text || '').trim();
  const nextName = sim.unnamed && clean ? defaultSideTitle(clean) : sim.name;
  const userMessage = {
    id: `sim-msg-${Date.now()}-u`,
    role: 'user',
    text: clean,
    createdAt: now,
    status: 'complete'
  };
  const replyMessage = {
    id: `sim-msg-${Date.now()}-a`,
    role: 'assistant',
    botId: bot?.id || sim.botIds[0],
    text: `Conversa lateral simulada sobre “${nextName}”.`,
    createdAt: new Date(Date.now() + 10).toISOString(),
    status: 'complete'
  };
  const current = appStore.getSnapshot().chats[roomId]?.messages || sim.messages || [];
  const nextMessages = [...current, userMessage, replyMessage];
  const updated = {
    ...sim,
    name: nextName,
    unnamed: false,
    updatedAt: replyMessage.createdAt,
    messageCount: nextMessages.length,
    lastMessage: replyMessage,
    messages: nextMessages
  };
  simulatedRooms.set(roomId, updated);
  appStore.page(roomId, { messages: nextMessages, earlier: false }, false);
  syncStoreRooms();
  return updated;
}
