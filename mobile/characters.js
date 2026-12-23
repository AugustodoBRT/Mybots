import { useSyncExternalStore } from 'react';
import { readCharacter, saveCharacter } from './native';

// The custom looks (supervisor/character.mjs): each is one file of the bot, fetched once, kept on the device and handed to the mascot
// as pictures. While it is on its way the mascot waits; if it cannot come, the standard mascot stays.
const looks = new Map(), listeners = new Set(), waiting = new Set(), failedAt = new Map();
let call = null, drawing = {};
const tell = () => { for (const listener of listeners) listener(); };
const subscribe = listener => { listeners.add(listener); return () => { listeners.delete(listener); }; };

function unpack(raw) {
  const file = JSON.parse(raw);
  if (file?.v !== 1 || !file.box || !file.pieces?.head) throw new Error('Personagem inválido.');
  return { box: file.box, tone: file.tone, crop: file.crop, text: file.text, pieces: Object.fromEntries(Object.entries(file.pieces).map(([name, data]) => [name, { uri: 'data:image/png;base64,' + data }])) };
}
async function load(id) {
  if (looks.get(id) || waiting.has(id) || Date.now() - (failedAt.get(id) || 0) < 15000) return;
  waiting.add(id);
  try {
    let raw = await readCharacter(id).catch(() => null), look = null;
    if (raw) try { look = unpack(raw); } catch { raw = null; }
    if (!look) {
      if (!call) throw new Error('Sem conexão.');
      const parts = []; let offset = 0;
      do { const part = await call('file.read', { id, offset }); parts.push(globalThis.atob(part.chunk)); offset = part.next; } while (offset !== null);
      const bytes = parts.join(''); look = unpack(decodeURIComponent(bytes.replace(/[%\u0080-\u00ff]/g, char => '%' + char.charCodeAt(0).toString(16).padStart(2, '0'))));
      Promise.resolve(saveCharacter(id, JSON.stringify({ v: 1, text: look.text, tone: look.tone, crop: look.crop, box: look.box, pieces: Object.fromEntries(Object.entries(look.pieces).map(([name, { uri }]) => [name, uri.slice(22)])) }))).catch(() => {});
    }
    looks.set(id, look); failedAt.delete(id);
  } catch { failedAt.set(id, Date.now()); if (!looks.has(id)) looks.set(id, null); }
  finally { waiting.delete(id); tell(); }
}

/** App: how to ask the supervisor for a file, and who is being drawn now (state.drawing). */
export function connectCharacters(next) { call = next; for (const [id, look] of looks) if (!look) { failedAt.delete(id); load(id); } }
export function syncDrawing(next) { const value = next || {}; if (JSON.stringify(value) === JSON.stringify(drawing)) return; drawing = value; tell(); }

/** A bot's look: null for the standard mascot, undefined while it loads. */
export function useCharacter(bot) {
  const id = bot?.character?.id || null;
  if (id && !looks.get(id)) load(id); // a look that failed is asked again, at most every 15 s (load)
  return useSyncExternalStore(subscribe, () => id ? looks.get(id) : null, () => null);
}
/** { text, startedAt, error } while the bot is being drawn, or after it failed. */
export const useDrawing = botId => useSyncExternalStore(subscribe, () => (botId && drawing[botId]) || null, () => null);
