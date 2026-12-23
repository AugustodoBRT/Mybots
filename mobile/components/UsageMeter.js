import { useEffect, useRef, useState } from 'react';
import { Animated, Text, View, useWindowDimensions } from 'react-native';
import { C, F } from '../theme';
import { DURATION, EASE, useReducedMotion } from './Motion';

function useMeterValue(target, still) {
  const value = useRef(new Animated.Value(still ? target : 0)).current;
  useEffect(() => {
    if (still) { value.setValue(target); return; }
    const animation = Animated.timing(value, { toValue: target, duration: DURATION.slow, easing: EASE, useNativeDriver: true, isInteraction: false });
    animation.start();
    return () => animation.stop();
  }, [target, still, value]);
  return value;
}

function Digit({ digit, height, still }) {
  const value = useMeterValue(digit, still);
  return <View style={{ height, overflow: 'hidden' }}>
    <Animated.View style={{ transform: [{ translateY: value.interpolate({ inputRange: [0, 9], outputRange: [0, -9 * height] }) }] }}>
      {Array.from({ length: 10 }, (_, number) =>
        <Text key={number} style={{ height, color: C.text2, fontFamily: F.s, fontVariant: ['tabular-nums'], fontSize: 14, lineHeight: 21, includeFontPadding: false }}>{number}</Text>)}
    </Animated.View>
  </View>;
}

export function UsageMeter({ used }) {
  const { fontScale } = useWindowDimensions();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const target = Math.round(Math.min(100, Math.max(0, used)));
  const progress = useMeterValue(target, still);
  const color = target >= 90 ? C.red : target >= 70 ? C.amber : C.accent;
  return <View accessibilityRole="progressbar" accessibilityLabel="Consumo da assinatura" accessibilityValue={{ min: 0, max: 100, now: target, text: `${target}% usado` }}
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={target} aria-valuetext={`${target}% usado`} accessible>
    <View aria-hidden pointerEvents="none" importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
      {String(target).split('').map((digit, index) => <Digit key={index} digit={Number(digit)} height={Math.ceil(21 * fontScale)} still={still} />)}
      <Text style={{ color: C.text2, fontFamily: F.s, fontSize: 14 }}>% usado</Text>
    </View>
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ height: 7, backgroundColor: C.line2, borderRadius: 4, overflow: 'hidden', marginTop: 8 }}>
      {width > 0 ? <Animated.View style={{ height: 7, width, backgroundColor: color, borderRadius: 4,
        transform: [{ translateX: progress.interpolate({ inputRange: [0, 100], outputRange: [-width, 0] }) }] }} /> : null}
    </View>
  </View>;
}

const PLAN_LABELS = new Map([
  ['free', 'Gratuito'], ['go', 'Go'], ['plus', 'Plus'], ['pro', 'Pro'], ['max', 'Max'],
  ['team', 'Team'], ['business', 'Business'], ['enterprise', 'Enterprise'], ['edu', 'Edu']
]);

export function settingsUsage(data) {
  const providers = { claude: 'Claude', codex: 'ChatGPT', agy: 'Gemini' };
  return Object.entries(providers).flatMap(([provider, name]) => {
    const limits = data?.usage?.limits?.[provider];
    if (!limits && !data?.connections?.[provider]?.loggedIn) return [];
    const windows = limits?.windows || [];
    const limit = windows.find(window => window.key === 'week' && Number.isFinite(window.used)) ??
      windows.find(window => Number.isFinite(window.used));
    const plan = PLAN_LABELS.get(limits?.plan?.trim().toLowerCase());
    return [{ provider, name, plan, limit }];
  });
}
