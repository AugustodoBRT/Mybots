import { addPage, applyMessage, applyToLists, applyBot, applyStep, inSequence } from '../chat-events.js';

// Preserve references for unchanged slices, including fresh state.get responses.
export function share(previous, next) {
  if (Object.is(previous, next) || !previous || !next || typeof previous !== 'object' || typeof next !== 'object' || Array.isArray(previous) !== Array.isArray(next)) return next;
  const keys = Object.keys(next); let same = keys.length === Object.keys(previous).length;
  const result = Array.isArray(next) ? [] : {};
  for (const key of keys) { result[key] = share(previous[key], next[key]); if (!Object.hasOwn(previous, key) || result[key] !== previous[key]) same = false; }
  return same ? previous : result;
}

const withoutChatDrafts = (entries, key) => Object.fromEntries(Object.entries(entries).filter(([id]) => id !== key && !id.startsWith(key + ':')));

export function createStore() {
  let state = { data: null, chats: {}, drafts: {}, draftKeys: {}, outgoing: {}, roomEvents: [] }; let seq = null; let draftNumber = 0;
  const deletedRooms = new Set();
  const listeners = new Set();
  const update = patch => { const next = share(state, { ...state, ...patch }); if (next === state) return; state = next; for (const listener of listeners) listener(); };
  const outgoingWith = (key, messages) => {
    const outgoing = { ...state.outgoing };
    if (messages.length) outgoing[key] = messages;
    else delete outgoing[key];
    return outgoing;
  };
  const confirmed = (key, message) => state.outgoing[key]?.find(item => item.id === message?.requestId || item.id === message?.id);
  const withoutDeletedDrafts = entries => Object.fromEntries(Object.entries(entries).filter(([id]) => !deletedRooms.has(id.split(':')[0])));
  return {
    getSnapshot: () => state,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    setData(value) {
      const data = typeof value === 'function' ? value(state.data) : value;
      const known = data?.supervisorConnected && new Set([...(data.bots || []), ...(data.rooms || [])].map(item => item.id));
      const reset = data?.reset && data.reset !== state.data?.reset;
      if (!data || reset) deletedRooms.clear();
      const removed = !reset && known && state.data?.rooms?.filter(room => room.side && !known.has(room.id));
      for (const room of removed || []) deletedRooms.add(room.id);
      update({ data, ...(!data ? { roomEvents: [] } : {}), ...(known ? { chats: Object.fromEntries(Object.entries(state.chats).filter(([id]) => known.has(id))) } : {}),
        ...(removed?.length ? { drafts: withoutDeletedDrafts(state.drafts), draftKeys: withoutDeletedDrafts(state.draftKeys) } : {}),
        ...(reset ? { chats: {}, drafts: {}, draftKeys: {}, outgoing: {}, roomEvents: [] } : {}) });
    },
    hydrate: ({ data, chats }) => update({ data, chats }),
    setChats: value => update({ chats: typeof value === 'function' ? value(state.chats) : value }),
    sequence: value => { seq = value; },
    // The number in a state.get: behind what the events already brought it says nothing, and going back would make the next event look like a lost one.
    catchUp: value => { if (seq === null || value === null || value > seq) seq = value; },
    snapshot(data) {
      if (seq !== null && typeof data.seq === 'number' && data.seq < seq) return false;
      this.catchUp(data.seq); this.setData(data); return true;
    },
    // The reply being written, by conversation (a room keeps one per bot); the finished message or an empty text clears it.
    draft: ({ botId, roomId, text }) => {
      if (deletedRooms.has(roomId)) return;
      const key = roomId ? roomId + ':' + botId : botId; if (!key) return;
      const drafts = { ...state.drafts }; if (text) drafts[key] = text; else delete drafts[key];
      const draftKeys = { ...state.draftKeys };
      if (text && !draftKeys[key]) draftKeys[key] = `stream:${++draftNumber}`;
      if (!text) delete draftKeys[key];
      update({ drafts, draftKeys });
    },
    showOutgoing(key, id, text) {
      const message = { id, role: 'user', text, status: 'pending', optimistic: true, createdAt: new Date().toISOString() };
      update({ outgoing: outgoingWith(key, [...(state.outgoing[key] || []), message]) });
    },
    clearOutgoing(key, id) {
      update({ outgoing: outgoingWith(key, (state.outgoing[key] || []).filter(message => message.id !== id)) });
    },
    awaiting(key, id) {
      return state.outgoing[key]?.some(message => message.id === id);
    },
    page(key, page, older = false, baseline) {
      if (deletedRooms.has(key)) return;
      const current = state.chats[key]?.messages || [];
      const previous = new Map(current.map(message => [message.id, message]));
      const sent = new Set();
      let messages = page.messages.map(message => {
        const local = confirmed(key, message);
        if (local) sent.add(local.id);
        const renderKey = local?.id || previous.get(message.id)?.renderKey;
        return renderKey ? { ...message, renderKey } : message;
      });
      if (baseline && !older) {
        const before = new Map(baseline.map(message => [message.id, message]));
        const changed = current.filter(message => before.get(message.id) !== message);
        const fresh = new Map(changed.map(message => [message.id, message]));
        const received = new Set(messages.map(message => message.id));
        messages = [...messages.map(message => fresh.get(message.id) || message), ...changed.filter(message => !received.has(message.id))];
      }
      update({ chats: addPage(state.chats, key, { ...page, messages }, older),
        ...(sent.size ? { outgoing: outgoingWith(key, state.outgoing[key].filter(item => !sent.has(item.id))) } : {}) });
    },
    event(event, payload, open) {
      if (typeof payload?.seq === 'number') {
        if (seq !== null && payload.seq <= seq) return { duplicate: true };
        if (!inSequence(seq, payload.seq)) return { gap: true };
        seq = payload.seq;
      }
      if (event === 'room.deleted') {
        const { roomId } = payload;
        deletedRooms.add(roomId);
        const chats = { ...state.chats }; delete chats[roomId];
        update({ chats, outgoing: outgoingWith(roomId, []), drafts: withoutDeletedDrafts(state.drafts), draftKeys: withoutDeletedDrafts(state.draftKeys),
          roomEvents: state.roomEvents.filter(item => item.roomId !== roomId),
          data: state.data && { ...state.data, rooms: state.data.rooms?.filter(room => room.id !== roomId) } });
      }
      else if (deletedRooms.has(payload?.roomId)) return {};
      else if (event === 'chat.reset') {
        const key = payload.botId || payload.roomId;
        const chats = { ...state.chats }; delete chats[key];
        update({ chats, outgoing: outgoingWith(key, []), drafts: withoutChatDrafts(state.drafts, key), draftKeys: withoutChatDrafts(state.draftKeys, key) });
      }
      else if (event === 'chat.read' && state.data) {
        const { botId, roomId, unread, firstUnreadId } = payload;
        const list = roomId ? 'rooms' : 'bots';
        update({ data: { ...state.data, [list]: state.data[list]?.map(item =>
          item.id === (roomId || botId) ? { ...item, unread, firstUnreadId } : item) } });
      }
      else if (event === 'task.progress' && payload.task && state.data) {
        const task = payload.task;
        const tasks = [...(state.data.tasks || []).filter(item => item.id !== task.id), task];
        const active = [...new Set([...(state.data.active || []), task.bot_id])];
        update({ data: { ...state.data, tasks, active,
          delegations: state.data.delegations?.map(item => item.id === task.id ? { ...item, state: task.state, step: task.step } : item) } });
      }
      else if (event === 'message.deleted') {
        update({ chats: applyMessage(state.chats, event, payload), data: applyToLists(state.data, event, payload, open) });
      }
      else if (event === 'message.added' || event === 'message.updated') {
        const key = payload.botId || payload.roomId;
        const local = event === 'message.added' && confirmed(key, payload.message);
        if (local) payload = { ...payload, message: { ...payload.message, renderKey: local.id } };
        const latest = local && !state.chats[key] ? { ...state.chats, [key]: { messages: [], before: null, more: false } } : state.chats;
        // The finished message takes the draft's place.
        const drafts = { ...state.drafts }, draftKeys = { ...state.draftKeys };
        const draftKey = payload.roomId ? payload.roomId + ":" + payload.message?.botId : payload.botId;
        if (event === "message.added" && payload.message?.role === "assistant" && draftKeys[draftKey]) {
          payload = { ...payload, message: { ...payload.message, renderKey: draftKeys[draftKey] } };
          delete draftKeys[draftKey];
        }
        if (event === 'message.added' && payload.message?.role === 'assistant') delete drafts[payload.roomId ? payload.roomId + ':' + payload.message.botId : payload.botId];
        const exists = state.chats[key]?.messages.some(message => message.id === payload.message?.id) || [...(state.data?.bots || []), ...(state.data?.rooms || [])].find(item => item.id === key)?.lastMessage?.id === payload.message?.id;
        // Unopened rooms only keep a short trail of delegation evidence; receiving an event never marks a room read.
        const { message, roomId } = payload;
        const room = state.data?.rooms?.find(item => item.id === roomId);
        const chief = room && !room.side && state.data?.bots?.find(bot => bot.isChief);
        let roomEvents = state.roomEvents;
        if (chief && message?.role === 'assistant' && message.status === 'complete' && !message.progress &&
            (message.botId === chief.id || message.replyTo)) {
          const { id, botId, role, status, replyTo, createdAt } = message;
          const last = room.lastMessage;
          if (last?.botId === chief.id && last.text?.includes('@') && last.text.length < 280 && !roomEvents.some(item => item.id === last.id))
            roomEvents = [...roomEvents, { ...last, roomId }];
          roomEvents = [...roomEvents.filter(item => item.id !== id), { roomId, id, botId, role, status, replyTo, createdAt,
            ...(botId === chief.id ? { text: message.text } : {}) }].slice(-100);
        }
        update({ drafts, draftKeys, roomEvents, chats: applyMessage(latest, event, payload),
          ...(local ? { outgoing: outgoingWith(key, state.outgoing[key].filter(item => item.id !== local.id)) } : {}), data: applyToLists(state.data, exists ? 'message.updated' : event, payload, open) });
      }
      else if (event === 'task.settled' && state.data) {
        const tasks = (state.data.tasks || []).map(task => task.id === payload.taskId ? { ...task, state: payload.state, step: undefined } : task);
        const active = tasks.filter(task => ['queued', 'running', 'waiting_approval'].includes(task.state));
        update({ data: { ...state.data, tasks, delegations: state.data.delegations?.map(item => item.id === payload.taskId ? { ...item, state: payload.state, endedAt: item.endedAt || new Date().toISOString(), step: undefined } : item), active: state.data.active?.filter(id => id !== payload.botId || active.some(task => task.bot_id === id)),
          rooms: state.data.rooms?.map(room => room.id !== payload.roomId ? room : { ...room, activeTasks: room.activeTasks?.filter(id => id !== payload.taskId), active: room.active?.filter(id => id !== payload.botId || active.some(task => task.bot_id === id && room.activeTasks?.includes(task.id))) }) } });
      }
      else if (event === 'bot.updated') {
        const chats = { ...state.chats };
        if (payload.bot === null || payload.bot?.deletedAt) delete chats[payload.botId];
        update({ data: applyBot(state.data, payload), chats });
      } else if (event === 'task.progress' && 'step' in payload && state.data) {
        const data = applyStep(state.data, payload);
        update({ data: { ...data, delegations: data.delegations?.map(item => item.id === payload.taskId ? { ...item, step: payload.step } : item) } });
      }
      return {};
    }
  };
}

export const appStore = createStore();
const withoutSummary = ({ lastMessage, messageCount, unread, firstUnreadId, updatedAt, messages, ...item }) => item;
const withoutStep = ({ step, ...task }) => task;

function dataSelector(project) {
  let previous, value;
  return ({ data }) => {
    if (data !== previous) {
      value = data && project(data);
      previous = data;
    }
    return value;
  };
}

// Navigation and settings do not subscribe to message lists or tool steps.
export const selectShell = dataSelector(data => ({ ...data, seq: undefined, delegations: undefined,
  bots: data.bots?.map(withoutSummary).sort((a, b) => a.id.localeCompare(b.id)),
  rooms: data.rooms?.map(withoutSummary).sort((a, b) => a.id.localeCompare(b.id)), tasks: data.tasks?.map(withoutStep) }));
export const selectHome = dataSelector(data => ({ ...data, seq: undefined, delegations: undefined, tasks: data.tasks?.map(withoutStep) }));

export const selectConversation = (key, isRoom = false) => ({ data, chats, outgoing, draftKeys = {} }) => {
  if (!data) return null;
  const room = isRoom ? data.rooms?.find(item => item.id === key) : null;
  const bots = data.bots?.filter(bot => room ? room.botIds.includes(bot.id) : bot.id === key) || [];
  const ids = new Set(bots.map(bot => bot.id));
  const pick = source => Object.fromEntries(Object.entries(source || {}).filter(([id]) => ids.has(id)));
  const chat = chats[key]; const item = room || bots[0];
  const stored = item?.messages || chat?.messages || [];
  const pending = outgoing?.[key];
  const messages = pending?.length ? [...stored, ...pending] : stored;
  const tasks = data.tasks?.filter(task => isRoom ? room?.activeTasks?.includes(task.id) : task.bot_id === key && !task.side);
  const active = isRoom ? room?.active : data.active?.filter(id => ids.has(id) &&
    (tasks?.some(task => task.bot_id === id) || !data.tasks?.some(task => task.bot_id === id && task.side)));
  const context = { models: data.models, defaultSelection: data.defaultSelection, connections: data.connections, aiAccounts: data.aiAccounts, connection: data.connection, modelsError: data.modelsError,
    bots, nodes: data.nodes, presence: pick(data.presence), active, tasks,
    approvals: data.approvals?.filter(approval => isRoom ? approval.roomId === key || !approval.roomId && room?.activeTasks?.includes(approval.taskId) : approval.botId === key && !approval.roomId),
    activity: data.activity?.filter(activity => ids.has(activity.bot_id)), usage: data.usage?.limits && { limits: data.usage.limits },
    phone: data.phone, browser: Object.fromEntries(['pages', 'help', 'control'].map(name => [name, pick(data.browser?.[name])])) };
  return { draftKeys: Object.fromEntries(Object.entries(draftKeys).filter(([id]) => id === key || id.startsWith(key + ':'))), [isRoom ? 'room' : 'bot']: item && { ...item, messages }, data: context, more: Boolean(chat?.more) && !Array.isArray(item?.messages) };
};

export const selectBots = ({ data }) => data?.bots || [];
export const selectShareTargets = state => [...selectBots(state)].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
  .map(({ id, name, color, avatar, face }) => ({ id, name, color: color || 'green', avatar: avatar || '', ...(face ? { face } : {}) }));
