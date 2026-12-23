import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AccessibilityInfo, Animated, Easing, Platform, Pressable, Vibration } from 'react-native';
import { desktop } from '../desktop';

// Motion for the phone (redesign, stage 5): short, soft and always on the native thread, so the conversation feels like one
// piece instead of screens that swap. Everything here stands still when the phone asks for less motion.

// The curve Android and iOS use for things that arrive on screen: quick at first, settling gently.
export const EASE = Easing.bezier(0.2, 0, 0, 1);
export const DURATION = { quick: 140, base: 220, slow: 320 };

// "Remover animações" in the phone's accessibility settings, read once and kept up to date.
const reduce = { value: false, ready: false, listeners: new Set() };
function watchReduce() {
  if (reduce.ready) return; reduce.ready = true;
  AccessibilityInfo?.isReduceMotionEnabled?.().then(value => { reduce.value = Boolean(value); for (const fn of reduce.listeners) fn(reduce.value); }).catch(() => {});
  AccessibilityInfo?.addEventListener?.('reduceMotionChanged', value => { reduce.value = Boolean(value); for (const fn of reduce.listeners) fn(reduce.value); });
}
export function reducedMotion() { watchReduce(); return reduce.value; }
export function useReducedMotion() {
  const [value, setValue] = useState(reducedMotion);
  useEffect(() => { reduce.listeners.add(setValue); return () => { reduce.listeners.delete(setValue); }; }, []);
  return value;
}

/** A short tap of the phone's motor, like the keyboard's: on sending, on changing tab, on answering a question. Only on Android. */
export function haptic(kind = 'tick') {
  if (desktop || Platform.OS !== 'android') return;
  try { Vibration.vibrate(kind === 'confirm' ? 18 : 8); } catch {}
}

/**
 * Fades and lifts a piece in when it first appears. `skip` shows it at once (what was already there when the screen opened).
 * Inside an inverted list the lift runs the other way, so the piece still rises from below.
 */
export function Appear({ children, skip = false, inverted = false, delay = 0, distance = 10, style }) {
  // Decided once: a piece that was already there never starts moving later.
  const still = useRef(skip || reducedMotion()).current;
  const progress = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return undefined;
    const motion = Animated.timing(progress, { toValue: 1, duration: DURATION.base, delay, easing: EASE, useNativeDriver: true });
    motion.start(); return () => motion.stop();
  }, []);
  if (still) return style ? <Animated.View style={style}>{children}</Animated.View> : children;
  const lift = progress.interpolate({ inputRange: [0, 1], outputRange: [inverted ? -distance : distance, 0] });
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY: lift }, { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] }) }] }]}>{children}</Animated.View>;
}

/**
 * Keeps a piece on screen while it fades out, so it leaves instead of vanishing. `show` false starts the fade; the children
 * are unmounted when it ends. `pointerEvents` follows what can be touched.
 */
export function FadePresence({ show, children, style, duration = DURATION.base }) {
  const [mounted, setMounted] = useState(show);
  const progress = useRef(new Animated.Value(show ? 1 : 0)).current;
  useEffect(() => {
    if (show) setMounted(true);
    if (reducedMotion()) { progress.setValue(show ? 1 : 0); if (!show) setMounted(false); return undefined; }
    const motion = Animated.timing(progress, { toValue: show ? 1 : 0, duration, easing: EASE, useNativeDriver: true });
    motion.start(({ finished }) => { if (finished && !show) setMounted(false); });
    return () => motion.stop();
  }, [show]);
  if (!mounted) return null;
  return <Animated.View pointerEvents={show ? 'box-none' : 'none'} style={[style, { opacity: progress }]}>{children}</Animated.View>;
}

/** A piece whose height opens and closes (the bot's face in the top bar once the conversation starts). */
export function Collapse({ open, size, children }) {
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) setShown(true);
    if (reducedMotion()) { progress.setValue(open ? 1 : 0); if (!open) setShown(false); return undefined; }
    // Height cannot run on the native thread; it is one small view, and the face inside scales on the native side anyway.
    const motion = Animated.timing(progress, { toValue: open ? 1 : 0, duration: DURATION.slow, easing: EASE, useNativeDriver: false });
    motion.start(({ finished }) => { if (finished && !open) setShown(false); });
    return () => motion.stop();
  }, [open]);
  if (!shown) return null;
  return <Animated.View style={{ height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, size] }), opacity: progress, alignItems: 'center', overflow: 'hidden' }}>
    <Animated.View style={{ transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>{children}</Animated.View>
  </Animated.View>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A Pressable that sinks a little under the finger and springs back, instead of only fading. Same props as Pressable. */
export function PressScale({ children, style, onPressIn, onPressOut, scaleTo = 0.95, ...props }) {
  const scale = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);
  const to = value => { if (reducedMotion()) return; Animated.spring(scale, { toValue: value, speed: 40, bounciness: value === 1 ? 6 : 0, useNativeDriver: true }).start(); };
  const state = { pressed };
  return <AnimatedPressable {...props} onPressIn={event => { setPressed(true); to(scaleTo); onPressIn?.(event); }} onPressOut={event => { setPressed(false); to(1); onPressOut?.(event); }}
    style={[typeof style === 'function' ? style(state) : style, { transform: [{ scale }] }]}>
    {typeof children === 'function' ? children(state) : children}
  </AnimatedPressable>;
}

// ---- Days in the conversation (like Muse: one long conversation, split by day) ----

const DAY = 24 * 3600 * 1000;
const dayKey = date => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/** "Hoje", "Ontem", a weekday for this week, or the date. */
export function dayLabel(iso, now = Date.now()) {
  const date = new Date(iso); if (Number.isNaN(date.getTime())) return '';
  const today = new Date(now); const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const that = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((start - that) / DAY);
  if (days === 0) return 'Hoje';
  if (days === 1) return 'Ontem';
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long' });
  if (days > 1 && days < 7) return weekday.charAt(0).toUpperCase() + weekday.slice(1);
  const label = date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
  return label;
}

/**
 * Puts a day line between messages of different days, for a list drawn newest first (inverted). Each line goes after the
 * oldest message of its day, so on screen it sits above that day. A conversation of one day today gets no line at all.
 */
export function withDays(rows, now = Date.now()) {
  if (!rows.length) return rows;
  const out = [];
  let older = null, hasOtherDay = false;
  const today = dayKey(new Date(now));
  for (let index = rows.length - 1; index >= 0; index--) {
    const row = rows[index];
    const date = new Date(row.createdAt);
    if (Number.isFinite(date.getTime())) {
      const day = dayKey(date);
      hasOtherDay ||= day !== today;
      if (day !== older) out.push({ id: `day:${day}`, role: 'day', text: dayLabel(row.createdAt, now), createdAt: row.createdAt });
      older = day;
    }
    out.push(row);
  }
  return hasOtherDay ? out.reverse() : rows;
}

/** Counts the bot's messages that arrived while the person was reading further up; zero again once they come back down. */
export function useNewWhileAway(rows, away) {
  const [count, setCount] = useState(0);
  const seen = useRef(new Set(rows.map(row => row.id)));
  useEffect(() => {
    const fresh = rows.filter(row => !seen.current.has(row.id));
    for (const row of fresh) seen.current.add(row.id);
    if (!away) { setCount(0); return; }
    const theirs = fresh.filter(row => row.role === 'assistant' && !row.streaming).length;
    if (theirs) setCount(old => old + theirs);
  }, [rows, away]);
  return count;
}

// Remember the divider for this visit even after the visible messages are acknowledged.
export function useUnreadLine(rows, firstUnreadId) {
  const boundary = useRef(null);
  if (!boundary.current && firstUnreadId) boundary.current = firstUnreadId;
  return useMemo(() => {
    const index = rows.findIndex(row => row.id === boundary.current);
    if (index < 0) return rows;
    const line = { id: 'unread:' + boundary.current, role: 'day', text: 'Novas mensagens' };
    return [...rows.slice(0, index + 1), line, ...rows.slice(index + 1)];
  }, [rows, firstUnreadId]);
}

const visibleConfig = { viewAreaCoveragePercentThreshold: 30, minimumViewTime: 250 };

export function useVisibleMessages(onVisible, firstUnreadId) {
  const visible = useRef([]);
  const callback = useRef(onVisible); callback.current = onVisible;
  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    visible.current = viewableItems.filter(({ item }) => item.role !== 'day' && !item.streaming && !item.progress && !item.feedOnly).map(({ item }) => item.id);
    callback.current?.(visible.current);
  }).current;
  useEffect(() => {
    const report = () => { if (visible.current.length) callback.current?.(visible.current); };
    report();
    const app = AppState?.addEventListener?.('change', state => { if (state === 'active') report(); });
    globalThis.addEventListener?.('focus', report);
    globalThis.document?.addEventListener?.('visibilitychange', report);
    return () => { app?.remove(); globalThis.removeEventListener?.('focus', report); globalThis.document?.removeEventListener?.('visibilitychange', report); };
  }, [onVisible, firstUnreadId]);
  return { onViewableItemsChanged, viewabilityConfig: visibleConfig };
}
