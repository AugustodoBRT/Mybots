import { Platform } from 'react-native';
import { prefGet, prefSet } from '../native';

const KEY = 'mybots.dismissals';
export const DAY_MS = 86_400_000;
export const WEEK_MS = 7 * DAY_MS;

export function endOfLocalDay(now = Date.now()) {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

export function readDismissals(now = Date.now(), storage = null) {
  try {
    const raw = storage ? storage.get(KEY)
      : Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : prefGet(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const active = {};
    for (const [key, until] of Object.entries(parsed)) {
      if (typeof until === 'number' && until > now) active[key] = until;
    }
    return active;
  } catch {
    return {};
  }
}

export function saveDismissal(key, until, now = Date.now(), storage = null) {
  const next = { ...readDismissals(now, storage), [key]: until };
  try {
    const serialized = JSON.stringify(next);
    if (storage) storage.set(KEY, serialized);
    else if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, serialized);
    else prefSet(KEY, serialized);
  } catch {}
  return next;
}

export function isDismissed(map, key, now = Date.now()) {
  const until = map?.[key];
  return typeof until === 'number' && until > now;
}
