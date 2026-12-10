import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, Platform, Text, View, AccessibilityInfo } from 'react-native';
import { botColor, moodFor } from '../lib/mimo.mjs';
import { useBotMood } from './mood-director';
import { MASCOT, HEAD } from './assets/mascot';
import { POSE, poseOf } from './mascot-state';
import { C, F } from './theme';

export { POSE, poseOf };

const NAMES = { trabalhando: 'trabalhando', acenando: 'esperando você', dormindo: 'dormindo', pensando: 'pensando', comemorando: 'feliz' };
// Sampled fur tone near the eyes for each mascot palette color so eyelid blinks blend into the plush face.
const FUR_EYE = {
  '34c9a8': '#6cb993', '8fa6ff': '#7b8edc', 'b58cff': '#9d78dc', 'ffb27a': '#dc9968',
  'ff8fb1': '#db7c98', 'b7c86a': '#9eae5c', 'f2c14e': '#d1a742', 'ff7b67': '#db6a57'
};
const PARADO_EYES = [[0.395, 0.364], [0.609, 0.365]];
const CROSSFADE_MS = 220;
const BIG_MIN = 64;
const EASE_SIN = Easing.inOut ? Easing.inOut(Easing.sin || (x => x)) : x => x;
const EASE_OUT = Easing.out ? Easing.out(Easing.cubic || (x => x)) : x => x;
const EASE_IN = Easing.in ? Easing.in(Easing.cubic || (x => x)) : EASE_OUT;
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

const motionTransform = (pose, motion, size) => {
  if (pose === 'parado') {
    return [
      { translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.012] }) },
      { scaleY: motion.interpolate({ inputRange: [0, 1], outputRange: [1, 1.016] }) },
      { scaleX: motion.interpolate({ inputRange: [0, 1], outputRange: [1, 0.994] }) }
    ];
  }
  if (pose === 'trabalhando') {
    return [
      { translateY: motion.interpolate({ inputRange: [-1, 0, 1], outputRange: [-size * 0.018, 0, -size * 0.018] }) },
      { rotate: motion.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-1.8deg', '0deg', '1.8deg'] }) }
    ];
  }
  if (pose === 'pensando') {
    return [
      { translateY: motion.interpolate({ inputRange: [-1, 0, 1], outputRange: [-size * 0.01, 0, -size * 0.01] }) },
      { rotate: motion.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-2.2deg', '0deg', '2.2deg'] }) }
    ];
  }
  if (pose === 'acenando') {
    return [
      { translateY: motion.interpolate({ inputRange: [-1, 0, 1], outputRange: [-size * 0.018, 0, -size * 0.022] }) },
      { rotate: motion.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-3.5deg', '0deg', '3.5deg'] }) },
      { scale: motion.interpolate({ inputRange: [-1, 0, 1], outputRange: [1.015, 1, 1.02] }) }
    ];
  }
  if (pose === 'comemorando') {
    return [
      { translateY: motion.interpolate({ inputRange: [-0.35, 0, 1], outputRange: [size * 0.022, 0, -size * 0.1] }) },
      { scaleY: motion.interpolate({ inputRange: [-0.35, 0, 1], outputRange: [0.94, 1, 1.07] }) },
      { scaleX: motion.interpolate({ inputRange: [-0.35, 0, 1], outputRange: [1.05, 1, 0.95] }) }
    ];
  }
  if (pose === 'dormindo') {
    return [
      { translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.008] }) },
      { scaleY: motion.interpolate({ inputRange: [0, 1], outputRange: [1, 1.022] }) },
      { scaleX: motion.interpolate({ inputRange: [0, 1], outputRange: [1, 0.992] }) }
    ];
  }
  return [];
};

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
  const pose = poseOf(state, effectiveMood);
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
  const noTransition = reduceMotion || !big || !appActive || !visible;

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

  const motion = useRef(new Animated.Value(0)).current;
  const blink = useRef(new Animated.Value(0)).current;
  const zzz = useRef(new Animated.Value(0)).current;
  const [running, setRunning] = useState(false);

  useEffect(() => {
    motion.setValue(0);
    blink.setValue(0);
    zzz.setValue(0);
    if (!canAnimate) {
      setRunning(false);
      return undefined;
    }
    setRunning(true);
    const activeAnims = [];
    const startLoop = seq => { const loop = Animated.loop(seq); activeAnims.push(loop); loop.start(); };

    if (shownPose === 'parado') {
      startLoop(Animated.sequence([
        Animated.timing(motion, { toValue: 1, duration: 2100, easing: EASE_SIN, useNativeDriver: true, isInteraction: false }),
        Animated.timing(motion, { toValue: 0, duration: 2100, easing: EASE_SIN, useNativeDriver: true, isInteraction: false })
      ]));
      startLoop(Animated.sequence([
        Animated.timing(blink, { toValue: 0, duration: 3600, easing: EASE_LINEAR, useNativeDriver: true, isInteraction: false }),
        Animated.timing(blink, { toValue: 1, duration: 75, easing: EASE_OUT, useNativeDriver: true, isInteraction: false }),
        Animated.timing(blink, { toValue: 0, duration: 110, easing: EASE_IN, useNativeDriver: true, isInteraction: false }),
        Animated.timing(blink, { toValue: 0, duration: 900, easing: EASE_LINEAR, useNativeDriver: true, isInteraction: false })
      ]));
    } else if (shownPose === 'trabalhando' || shownPose === 'pensando') {
      const step = shownPose === 'trabalhando' ? 320 : 650;
      startLoop(Animated.sequence([
        Animated.timing(motion, { toValue: 1, duration: step, easing: EASE_SIN, useNativeDriver: true, isInteraction: false }),
        Animated.timing(motion, { toValue: 0, duration: step, easing: EASE_SIN, useNativeDriver: true, isInteraction: false }),
        Animated.timing(motion, { toValue: -1, duration: step, easing: EASE_SIN, useNativeDriver: true, isInteraction: false }),
        Animated.timing(motion, { toValue: 0, duration: step, easing: EASE_SIN, useNativeDriver: true, isInteraction: false })
      ]));
    } else if (shownPose === 'acenando') {
      const waveCycle = () => [
        Animated.timing(motion, { toValue: 1, duration: 180, easing: EASE_SIN, useNativeDriver: true, isInteraction: false }),
        Animated.timing(motion, { toValue: -1, duration: 300, easing: EASE_SIN, useNativeDriver: true, isInteraction: false }),
        Animated.timing(motion, { toValue: 0, duration: 180, easing: EASE_SIN, useNativeDriver: true, isInteraction: false })
      ];
      const seq = Animated.sequence([...waveCycle(), ...waveCycle(), ...waveCycle()]);
      activeAnims.push(seq);
      seq.start(({ finished }) => { if (finished) setRunning(false); });
    } else if (shownPose === 'comemorando') {
      const seq = Animated.sequence([
        Animated.timing(motion, { toValue: -0.35, duration: 90, easing: EASE_OUT, useNativeDriver: true, isInteraction: false }),
        Animated.timing(motion, { toValue: 1, duration: 210, easing: EASE_OUT, useNativeDriver: true, isInteraction: false }),
        Animated.timing(motion, { toValue: -0.15, duration: 160, easing: EASE_IN, useNativeDriver: true, isInteraction: false }),
        Animated.timing(motion, { toValue: 0, duration: 130, easing: EASE_SIN, useNativeDriver: true, isInteraction: false })
      ]);
      activeAnims.push(seq);
      seq.start(({ finished }) => { if (finished) setRunning(false); });
    } else if (shownPose === 'dormindo') {
      startLoop(Animated.sequence([
        Animated.timing(motion, { toValue: 1, duration: 2600, easing: EASE_SIN, useNativeDriver: true, isInteraction: false }),
        Animated.timing(motion, { toValue: 0, duration: 2600, easing: EASE_SIN, useNativeDriver: true, isInteraction: false })
      ]));
      startLoop(Animated.sequence([
        Animated.timing(zzz, { toValue: 1, duration: 2400, easing: EASE_LINEAR, useNativeDriver: true, isInteraction: false }),
        Animated.timing(zzz, { toValue: 0, duration: 1, easing: EASE_LINEAR, useNativeDriver: true, isInteraction: false }),
        Animated.timing(zzz, { toValue: 0, duration: 600, easing: EASE_LINEAR, useNativeDriver: true, isInteraction: false })
      ]));
    }

    return () => {
      for (const anim of activeAnims) anim.stop();
      setRunning(false);
    };
  }, [shownPose, canAnimate]);

  const label = `${bot?.name || 'Bot'}${NAMES[shownPose] ? `, ${NAMES[shownPose]}` : ''}`;
  const transforms = canAnimate ? motionTransform(shownPose, motion, size) : [];
  const dataSet = {
    mascotPose: shownPose,
    mascotAnimating: String(Boolean(canAnimate && running)),
    mascotAnimated: String(Boolean(canAnimate)),
    mascotRound: String(Boolean(round))
  };

  const renderPoseLayer = (poseName, keyName, opacityValue, reactKey) => {
    const src = MASCOT[keyName]?.[poseName] || MASCOT[keyName]?.parado;
    const [cx, cy, r] = HEAD[poseName] || HEAD.parado;
    const imgSize = round ? size * 0.4 / r : size;
    const left = round ? size / 2 - cx * imgSize : 0;
    const top = round ? size * 0.47 - cy * imgSize : 0;
    const eyeW = Math.max(3, imgSize * 0.044);
    const eyeH = Math.max(3, imgSize * 0.042);
    const fur = FUR_EYE[keyName] || FUR_EYE['34c9a8'];

    return <Animated.View key={reactKey} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, opacity: opacityValue }}>
      <View style={{ position: 'absolute', left, top, width: imgSize, height: imgSize }}>
        <Image source={src} style={{ width: imgSize, height: imgSize }} resizeMode="contain" fadeDuration={0} />
        {poseName === 'parado' && canAnimate ? PARADO_EYES.map(([ex, ey], idx) => (
          <Animated.View key={idx} style={{
            position: 'absolute',
            left: ex * imgSize - eyeW / 2,
            top: ey * imgSize - eyeH / 2,
            width: eyeW,
            height: eyeH,
            borderRadius: eyeH / 2,
            backgroundColor: fur,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: blink,
            transform: [{ scaleY: blink.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }) }]
          }}>
            <View style={{ width: eyeW * 0.72, height: Math.max(1.5, imgSize * 0.009), borderRadius: 2, backgroundColor: '#1E2224' }} />
          </Animated.View>
        )) : null}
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

  const layers = <>
    {prevPose ? renderPoseLayer(prevPose, prevKey, fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), `prev:${prevKey}:${prevPose}`) : null}
    {renderPoseLayer(shownPose, shownKey, prevPose ? fade : 1, `curr:${shownKey}:${shownPose}`)}
  </>;

  if (!round) {
    return <View ref={hostRef} accessible accessibilityLabel={label} dataSet={dataSet} style={{ width: size, height: size }}>
      <Animated.View style={{ width: size, height: size, transform: transforms }}>
        {layers}
      </Animated.View>
      {sleepZ}
    </View>;
  }

  return <View ref={hostRef} accessible accessibilityLabel={label} dataSet={dataSet} style={{ width: size, height: size }}>
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: C.surface2 }}>
      <Animated.View style={{ width: size, height: size, transform: transforms }}>
        {layers}
      </Animated.View>
    </View>
    {sleepZ}
  </View>;
}

export default memo(Mascot);
