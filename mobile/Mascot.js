import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, Platform, Text, View, AccessibilityInfo } from 'react-native';
import { botColor, moodFor } from '../lib/mimo.mjs';
import { useBotMood } from './mood-director';
import { MASCOT, HEAD } from './assets/mascot';
import { MascotRig } from './MascotRig';
import { useCharacter, useDrawing } from './characters';
import { POSE, poseOf } from './mascot-state';
import { C, F } from './theme';

export { POSE, poseOf };

const NAMES = { trabalhando: 'trabalhando', acenando: 'esperando você', dormindo: 'dormindo', vestindo: 'trocando de visual', pensando: 'pensando', comemorando: 'feliz' };
const SAD = new Set(['erro', 'domal']);
const CROSSFADE_MS = 220;
const BIG_MIN = 64;
const EASE_OUT = Easing.out ? Easing.out(Easing.cubic || (x => x)) : x => x;
const EASE_LINEAR = Easing.linear || (x => x);

// Reactive reduce-motion flag (AccessibilityInfo + web prefers-reduced-motion).
const reduceListeners = new Set();
let reduceMotionValue = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
let reduceWatched = false;
function watchReduceMotion() {
  if (reduceWatched) return;
  reduceWatched = true;
  const set = next => {
    const value = Boolean(next);
    if (value === reduceMotionValue) return;
    reduceMotionValue = value;
    for (const fn of reduceListeners) fn(value);
  };
  AccessibilityInfo?.isReduceMotionEnabled?.().then(set).catch(() => {});
  AccessibilityInfo?.addEventListener?.('reduceMotionChanged', set);
  const mq = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  mq?.addEventListener?.('change', event => set(event.matches));
}

function useReduceMotion() {
  watchReduceMotion();
  const [value, setValue] = useState(reduceMotionValue);
  useEffect(() => {
    let alive = true;
    const onUpdate = next => { if (alive) setValue(Boolean(next)); };
    reduceListeners.add(onUpdate);
    AccessibilityInfo?.isReduceMotionEnabled?.().then(onUpdate).catch(() => {});
    const mq = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq) onUpdate(mq.matches);
    return () => { alive = false; reduceListeners.delete(onUpdate); };
  }, []);
  return value;
}

// Reactive foreground/visibility flag so loops stop completely when the app or window goes to the background.
const activeListeners = new Set();
const readAppActive = () => (AppState?.currentState ? AppState.currentState === 'active' : true) && globalThis.document?.visibilityState !== 'hidden';
let appActiveValue = readAppActive();
let activeWatched = false;
function watchAppActive() {
  if (activeWatched) return;
  activeWatched = true;
  const set = next => {
    const value = Boolean(next);
    if (value === appActiveValue) return;
    appActiveValue = value;
    for (const fn of activeListeners) fn(value);
  };
  AppState?.addEventListener?.('change', state => set(state === 'active' && globalThis.document?.visibilityState !== 'hidden'));
  globalThis.document?.addEventListener?.('visibilitychange', () => set(readAppActive()));
}

function useAppActive() {
  watchAppActive();
  const [value, setValue] = useState(appActiveValue);
  useEffect(() => {
    activeListeners.add(setValue);
    setValue(readAppActive());
    return () => { activeListeners.delete(setValue); };
  }, []);
  return value;
}

export const mascotKey = bot => {
  const key = String(botColor(bot) || '').slice(1).toLowerCase();
  return MASCOT[key] ? key : '34c9a8';
};
export const mascotSource = (bot, pose = 'parado') => MASCOT[mascotKey(bot)][pose] || MASCOT[mascotKey(bot)].parado;

/**
 * A bot as the mascot in a size×size box. Small sizes (under 96, or `head`) show the head in a round tile, like a contact photo;
 * larger ones the whole body. Only featured mascots (`size >= 64` and `animated`) animate while visible in the foreground,
 * and stand still when "reduce motion" is active. Pose transitions crossfade softly.
 */
function Mascot({ bot, size = 54, state = 'idle', mood: forced, animated = false, head, visible = true }) {
  const big = size >= BIG_MIN;
  const round = head ?? size < 96;
  const reduceMotion = useReduceMotion();
  const appActive = useAppActive();
  const live = useBotMood(animated && big ? bot?.id : null);
  const effectiveMood = forced || (state === 'idle' && live && live !== 'domal' && live !== 'normal' && live !== 'falando' ? live : moodFor(state));
  // Its own look, when the person asked for one: it twirls while being drawn and celebrates once it is on.
  const look = useCharacter(bot), dressing = useDrawing(animated && big ? bot?.id : null);
  const [proud, setProud] = useState(false); const worn = useRef(bot?.character?.id);
  useEffect(() => {
    if (worn.current === bot?.character?.id || !bot?.character?.id || !look) { if (!bot?.character?.id) worn.current = undefined; return undefined; }
    worn.current = bot.character.id; setProud(true);
    const timer = setTimeout(() => setProud(false), 4200);
    return () => clearTimeout(timer);
  }, [bot?.character?.id, look]);
  const pose = proud ? 'comemorando' : dressing && !dressing.error && (state === 'idle' || state === 'sleeping' || effectiveMood === 'dormindo') ? 'vestindo' : poseOf(state, effectiveMood);
  const key = mascotKey(bot);

  const hostRef = useRef(null);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    if (Platform.OS !== 'web' || !animated || !big || !visible || typeof IntersectionObserver !== 'function') {
      setOnScreen(true);
      return undefined;
    }
    const node = hostRef.current?.getNode?.() || hostRef.current;
    if (!node || typeof node.getBoundingClientRect !== 'function') return undefined;
    const observer = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      if (entry) setOnScreen(Boolean(entry.isIntersecting));
    }, { threshold: 0.05 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [animated, big, visible]);

  const canAnimate = Boolean(animated) && big && !reduceMotion && appActive && visible && onScreen;
  const noTransition = reduceMotion || animated || !big || !appActive || !visible;

  // Smooth crossfade between poses (instant swap when reduceMotion is active or in static lists).
  const [layer, setLayer] = useState(() => ({ pose, key, prevPose: null, prevKey: null }));
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (pose === layer.pose && key === layer.key) return undefined;
    if (noTransition) {
      fade.setValue(1);
      setLayer({ pose, key, prevPose: null, prevKey: null });
      return undefined;
    }
    const prevPose = layer.pose, prevKey = layer.key;
    setLayer({ pose, key, prevPose, prevKey });
    fade.setValue(0);
    const cross = Animated.timing(fade, { toValue: 1, duration: CROSSFADE_MS, easing: EASE_OUT, useNativeDriver: true, isInteraction: false });
    cross.start(({ finished }) => {
      if (finished) setLayer(cur => (cur.pose === pose && cur.key === key ? { ...cur, prevPose: null, prevKey: null } : cur));
    });
    return () => cross.stop();
  }, [pose, key, noTransition]);

  const shownPose = noTransition ? pose : layer.pose;
  const shownKey = noTransition ? key : layer.key;
  const prevPose = noTransition ? null : layer.prevPose;
  const prevKey = noTransition ? null : layer.prevKey;

  // Large and animated: the mascot in pieces, which moves by itself. Otherwise the still picture of the pose.
  // Once in pieces it stays so: pausing (a sheet on top, another tab) only holds it still, never swaps the picture.
  const moved = useRef(false); moved.current = moved.current || Boolean(animated);
  const rigged = moved.current && big && !reduceMotion;
  const zzz = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    zzz.setValue(0);
    if (!canAnimate || pose !== 'dormindo') return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(zzz, { toValue: 1, duration: 2400, easing: EASE_LINEAR, useNativeDriver: true, isInteraction: false }),
      Animated.timing(zzz, { toValue: 0, duration: 1, easing: EASE_LINEAR, useNativeDriver: true, isInteraction: false }),
      Animated.timing(zzz, { toValue: 0, duration: 600, easing: EASE_LINEAR, useNativeDriver: true, isInteraction: false })
    ]));
    loop.start();
    return () => loop.stop();
  }, [pose, canAnimate]);

  const label = `${bot?.name || 'Bot'}${NAMES[shownPose] ? `, ${NAMES[shownPose]}` : ''}`;
  const dataSet = {
    mascotPose: shownPose,
    mascotAnimating: String(Boolean(canAnimate)),
    mascotAnimated: String(Boolean(canAnimate)),
    mascotRound: String(Boolean(round))
  };

  const renderPoseLayer = (poseName, keyName, opacityValue, reactKey) => {
    const src = MASCOT[keyName]?.[poseName] || MASCOT[keyName]?.parado;
    const [cx, cy, r] = HEAD[poseName] || HEAD.parado;
    const imgSize = round ? size * 0.4 / r : size;
    const left = round ? size / 2 - cx * imgSize : 0;
    const top = round ? size * 0.47 - cy * imgSize : 0;
    return <Animated.View key={reactKey} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, opacity: opacityValue }}>
      <View style={{ position: 'absolute', left, top, width: imgSize, height: imgSize }}>
        <Image source={src} style={{ width: imgSize, height: imgSize }} resizeMode="contain" fadeDuration={0} />
      </View>
    </Animated.View>;
  };

  const sleepZ = shownPose === 'dormindo' && canAnimate ? (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', top: round ? -size * 0.04 : size * 0.08, right: round ? -size * 0.04 : size * 0.1 }}>
      <Animated.View style={{
        opacity: zzz.interpolate({ inputRange: [0, 0.2, 0.75, 1], outputRange: [0, 0.7, 0.5, 0] }),
        transform: [
          { translateY: zzz.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.16] }) },
          { translateX: zzz.interpolate({ inputRange: [0, 1], outputRange: [0, size * 0.06] }) }
        ]
      }}>
        <Text style={{ color: C.muted, fontFamily: F.b, fontSize: Math.max(11, Math.round(size * 0.13)) }}>z</Text>
      </Animated.View>
      <Animated.View style={{
        position: 'absolute',
        left: size * 0.05,
        top: size * 0.04,
        opacity: zzz.interpolate({ inputRange: [0, 0.25, 0.45, 0.9, 1], outputRange: [0, 0, 0.52, 0.35, 0] }),
        transform: [
          { translateY: zzz.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0, -size * 0.13] }) },
          { translateX: zzz.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0, size * 0.09] }) }
        ]
      }}>
        <Text style={{ color: C.muted, fontFamily: F.b, fontSize: Math.max(9, Math.round(size * 0.095)) }}>z</Text>
      </Animated.View>
    </View>
  ) : null;

  const layers = look === undefined ? null : rigged || look ? <MascotRig key={bot?.character?.id || 'padrao'} color={key} look={look} small={Boolean(look) && size < BIG_MIN} pose={pose} size={size} round={round} running={canAnimate} sad={SAD.has(effectiveMood) || state === 'error'} talking={(live === 'falando' || forced === 'falando') && pose === 'parado'} /> : <>
    {prevPose ? renderPoseLayer(prevPose, prevKey, fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), `prev:${prevKey}:${prevPose}`) : null}
    {renderPoseLayer(shownPose, shownKey, prevPose ? fade : 1, `curr:${shownKey}:${shownPose}`)}
  </>;

  if (!round) {
    return <View ref={hostRef} accessible accessibilityLabel={label} dataSet={dataSet} style={{ width: size, height: size }}>
      <View style={{ width: size, height: size }}>
        {layers}
      </View>
      {sleepZ}
    </View>;
  }

  return <View ref={hostRef} accessible accessibilityLabel={label} dataSet={dataSet} style={{ width: size, height: size }}>
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: C.surface2 }}>
      {/* A look of its own may be as dark as the tile: the bot's color behind it keeps the outline. */}
      {look ? <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: botColor(bot), opacity: 0.32 }} /> : null}
      <View style={{ width: size, height: size }}>
        {layers}
      </View>
    </View>
    {sleepZ}
  </View>;
}

export default memo(Mascot);
