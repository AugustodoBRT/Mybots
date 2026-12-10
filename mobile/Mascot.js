import React, { memo, useEffect, useRef } from 'react';
import { Animated, Easing, Image, View, AccessibilityInfo } from 'react-native';
import { botColor, moodFor } from '../lib/mimo.mjs';
import { useBotMood } from './mood-director';
import { MASCOT, HEAD } from './assets/mascot';
import { C } from './theme';

// The phone's bot is the mascot (redesign, stage 1): one plush creature in the bot's color, a still pose per state.
// The moving version (short looping videos per state) comes later; the computer's window still draws the 3D face.
const POSE = {
  normal: 'parado', idle: 'parado', trabalhando: 'trabalhando', working: 'trabalhando', esperando: 'acenando', waiting: 'acenando',
  dormindo: 'dormindo', sleeping: 'dormindo', sleep: 'dormindo', erro: 'pensando', error: 'pensando', concluido: 'comemorando', done: 'comemorando',
  falando: 'parado', pensando: 'pensando', thinking: 'pensando', acenando: 'acenando', comemorando: 'comemorando', domal: 'pensando'
};
const NAMES = { trabalhando: 'trabalhando', acenando: 'esperando você', dormindo: 'dormindo', pensando: 'pensando', comemorando: 'feliz' };
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.().then(value => { reduceMotion = value; }).catch(() => {});

export const mascotKey = bot => { const key = String(botColor(bot) || '').slice(1).toLowerCase(); return MASCOT[key] ? key : '34c9a8'; };
export const poseOf = (state, mood) => POSE[mood] || POSE[state] || 'parado';
export const mascotSource = (bot, pose = 'parado') => MASCOT[mascotKey(bot)][pose] || MASCOT[mascotKey(bot)].parado;

/**
 * A bot as the mascot in a size×size box. Small sizes (under 96, or `head`) show the head in a round tile, like a contact photo;
 * larger ones the whole body. `animated` makes the whole body breathe softly (not when the phone asks for less motion).
 */
function Mascot({ bot, size = 54, state = 'idle', mood: forced, animated = false, head }) {
  const live = useBotMood(animated ? bot?.id : null);
  const pose = poseOf(state, forced || live || moodFor(state));
  const source = mascotSource(bot, pose);
  const round = head ?? size < 96;
  const breath = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!animated || round || reduceMotion) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
      Animated.timing(breath, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false })]));
    loop.start(); return () => loop.stop();
  }, [animated, round]);
  const label = `${bot?.name || 'Bot'}${NAMES[pose] ? `, ${NAMES[pose]}` : ''}`;
  if (!round) return <Animated.View accessible accessibilityLabel={label} style={{ width: size, height: size, transform: [{ translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.012] }) }, { scaleY: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.012] }) }] }}>
    <Image source={source} style={{ width: size, height: size }} resizeMode="contain" fadeDuration={0} />
  </Animated.View>;
  // The head fills about 80% of the circle, its center a little above the middle so the shoulders show.
  const [cx, cy, r] = HEAD[pose] || HEAD.parado;
  const side = size * 0.4 / r;
  return <View accessible accessibilityLabel={label} style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: C.surface2 }}>
    <Image source={source} fadeDuration={0} style={{ position: 'absolute', width: side, height: side, left: size / 2 - cx * side, top: size * 0.47 - cy * side }} />
  </View>;
}
export default memo(Mascot);
