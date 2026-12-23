import { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, Text, View } from 'react-native';
import { PressScale, DURATION, EASE, haptic, useReducedMotion } from './Motion';
import { C, Icon, F, themed } from '../theme';
import { BOTTOM } from '../styles';

const s = themed(() => ({
  bar: { flexDirection: 'row', marginHorizontal: 14, marginTop: 6, marginBottom: Math.max(12, BOTTOM), padding: 5, borderRadius: 34, backgroundColor: C.surface },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 56, paddingVertical: 7, borderRadius: 28 },
  on: { backgroundColor: C.surface2 },
  // The selected tab's pill slides from one tab to the next instead of jumping.
  pill: { position: 'absolute', top: 5, bottom: 5, left: 5, borderRadius: 28, backgroundColor: C.surface2 },
  label: { fontFamily: F.s, fontSize: 11, color: C.muted },
  labelOn: { color: C.text },
  dot: { position: 'absolute', top: 5, right: '30%', width: 9, height: 9, borderRadius: 5, backgroundColor: C.accent, borderWidth: 2, borderColor: C.surface }
}));

export const PHONE_TABS = [['chat', 'chat', 'Conversa'], ['today', 'sun', 'Hoje'], ['pc', 'laptop', 'Computador'], ['me', 'face', 'Meu bot']];

/** The phone's four places, at the bottom (redesign): the Chefe's conversation, the day, the computer and the bot itself. Hidden while typing. */
export function PhoneTabs({ current, onPick, dots = {} }) {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true)), hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const index = Math.max(0, PHONE_TABS.findIndex(([key]) => key === current));
  const [width, setWidth] = useState(0);
  const slide = useRef(new Animated.Value(index)).current;
  const still = useReducedMotion();
  useEffect(() => {
    if (still) { slide.setValue(index); return; }
    const motion = Animated.timing(slide, { toValue: index, duration: DURATION.base, easing: EASE, useNativeDriver: true });
    motion.start();
    return () => motion.stop();
  }, [index, still]);
  if (typing) return null;
  const tabWidth = width ? (width - 10) / PHONE_TABS.length : 0;
  const pick = key => { if (key !== current) haptic(); onPick(key); };
  return <View style={s.bar} accessibilityRole="tablist" onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {tabWidth ? <Animated.View pointerEvents="none" style={[s.pill, { width: tabWidth, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, tabWidth] }) }] }]} /> : null}
    {PHONE_TABS.map(([key, icon, label]) => {
      const on = current === key;
      return <PressScale key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => pick(key)} style={[s.tab, on && !tabWidth && s.on]}>
        <Icon name={icon} size={22} color={on ? C.text : C.muted} />
        {dots[key] ? <View style={s.dot} /> : null}
        <Text style={[s.label, on && s.labelOn]}>{label}</Text>
      </PressScale>;
    })}
  </View>;
}
