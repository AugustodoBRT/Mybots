import { useEffect, useState } from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';
import { C, Icon, F, themed } from '../theme';
import { BOTTOM } from '../styles';

const s = themed(() => ({
  bar: { flexDirection: 'row', marginHorizontal: 14, marginTop: 6, marginBottom: Math.max(12, BOTTOM), padding: 5, borderRadius: 34, backgroundColor: C.surface },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 7, borderRadius: 28 },
  on: { backgroundColor: C.surface2 },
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
  if (typing) return null;
  return <View style={s.bar} accessibilityRole="tablist">
    {PHONE_TABS.map(([key, icon, label]) => {
      const on = current === key;
      return <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => onPick(key)} style={({ pressed }) => [s.tab, on && s.on, pressed && !on && { opacity: 0.7 }]}>
        <Icon name={icon} size={22} color={on ? C.text : C.muted} />
        {dots[key] ? <View style={s.dot} /> : null}
        <Text style={[s.label, on && s.labelOn]}>{label}</Text>
      </Pressable>;
    })}
  </View>;
}
