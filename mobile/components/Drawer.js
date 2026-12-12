import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Modal, View, Text, Pressable, Animated, Easing, useWindowDimensions, ScrollView } from 'react-native';
import { C, Icon, F, themed } from '../theme';
import { TOP } from '../styles';
import { desktop } from '../desktop';
import { Avatar } from './shared';

const s = themed(() => ({
  backdrop: { flex: 1, backgroundColor: '#000000A8', flexDirection: 'row' },
  panel: { backgroundColor: C.bg, borderRightWidth: desktop ? 1 : 0, borderRightColor: C.line, paddingTop: TOP + 16, paddingBottom: 18, paddingHorizontal: 14, borderTopRightRadius: desktop ? 0 : 28, borderBottomRightRadius: desktop ? 0 : 28 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, marginBottom: 18 },
  brandText: { color: C.text, fontFamily: F.x, fontSize: 22, letterSpacing: -0.8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4, marginBottom: 14 },
  headName: { color: C.text, fontFamily: F.b, fontSize: 17 },
  headSub: { color: C.muted, fontFamily: F.m, fontSize: 12.5 },
  searchBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingHorizontal: 10, borderRadius: 16 },
  itemOn: { backgroundColor: C.surface },
  itemIcon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  itemText: { color: C.text, fontFamily: F.s, fontSize: 15.5, lineHeight: 20 },
  itemTextOn: { color: C.text },
  sub: { color: C.muted, fontFamily: F.m, fontSize: 12.5 },
  count: { color: C.muted, fontFamily: F.m, fontSize: 13.5 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.accent },
  rule: { height: 1, backgroundColor: C.line, marginVertical: 10, marginHorizontal: 10 },
  section: { color: C.muted, fontFamily: F.s, fontSize: 13, marginTop: 14, marginBottom: 4, marginHorizontal: 10 },
  foot: { color: C.faint, fontFamily: F.m, fontSize: 12.5, lineHeight: 18, paddingHorizontal: 12, paddingTop: 10, marginTop: 6, borderTopWidth: 1, borderTopColor: C.line }
}));

/** A bot's line under its name in "Seus bots": waiting for the person, working, stopped by an error, or done with something new. */
export function botStatus(bot, data) {
  const last = bot.lastMessage !== undefined ? bot.lastMessage : bot.messages?.at(-1);
  if (data?.approvals?.some(item => item.botId === bot.id)) return { sub: 'esperando você', subColor: C.amber };
  if (data?.active?.includes(bot.id)) return { sub: 'trabalhando', subColor: C.accent };
  if (last?.status === 'error') return { sub: last.limit ? 'pausado, o limite acabou' : 'parado' };
  if (bot.unread && last?.role === 'assistant') return { sub: 'terminou', subColor: C.text2 };
  return {};
}

/**
 * The side menu: where the app goes and the other bots. A dot or a count says something waits; the decision itself stays where it
 * happens. `items` is [{ key, label, icon, count, dot, onPress, on, sub, bot, rule, section }]; `head` (optional) is the bot at the top.
 */
export function Drawer({ visible, onClose, items, footer, head, onSearch }) {
  const { width } = useWindowDimensions(); const panelWidth = Math.min(320, Math.round(width * 0.84));
  const slide = useRef(new Animated.Value(-panelWidth)).current;
  const reduceRef = useRef(Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
  useEffect(() => { AccessibilityInfo?.isReduceMotionEnabled?.().then(v => { reduceRef.current = Boolean(v); }).catch(() => {}); }, []);
  useEffect(() => {
    if (!visible) return;
    const reduced = reduceRef.current || Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (reduced) { slide.setValue(0); return; }
    slide.setValue(-panelWidth);
    Animated.timing(slide, { toValue: 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [visible, panelWidth]);
  const searchButton = onSearch ? <Pressable accessibilityRole="button" accessibilityLabel="Buscar" onPress={() => { onClose(); onSearch(); }}
    style={({ pressed }) => [s.searchBtn, pressed && { opacity: 0.7 }]}><Icon name="search" size={20} color={C.text} /></Pressable> : null;
  return <Modal transparent visible={visible} animationType={reduceRef.current ? 'none' : 'fade'} onRequestClose={onClose}>
    <View style={s.backdrop}>
      <Animated.View style={[s.panel, { width: panelWidth, transform: [{ translateX: slide }] }]} accessibilityViewIsModal>
        {head ? <View style={s.head}><Avatar bot={head.bot} size={46} animated={false} /><View style={{ flex: 1, minWidth: 0 }}><Text style={s.headName} numberOfLines={1}>{head.bot.name}</Text><Text style={s.headSub} numberOfLines={1}>{head.sub}</Text></View>{searchButton}</View>
          : <View style={s.brand}><Text style={s.brandText}>mybots</Text><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent, marginTop: 8 }} /><View style={{ flex: 1 }} />{searchButton}</View>}
        <ScrollView>
          {items.map(item => item.rule ? <View key={item.key} style={s.rule} /> : item.section ? <Text key={item.key} style={s.section}>{item.section}</Text> : <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: Boolean(item.on) }}
            onPress={() => { onClose(); item.onPress?.(); }} style={({ pressed }) => [s.item, item.on && s.itemOn, item.bot && { minHeight: 56 }, pressed && { opacity: 0.7 }]}>
            {item.bot ? <Avatar bot={item.bot} size={38} animated={false} /> : <View style={s.itemIcon}><Icon name={item.icon} size={22} color={item.on ? C.accent : C.text} /></View>}
            <View style={{ flex: 1, justifyContent: 'center' }}><Text style={[s.itemText, item.on && s.itemTextOn]} numberOfLines={1}>{item.label}</Text>{item.sub ? <Text style={[s.sub, item.subColor && { color: item.subColor }]} numberOfLines={1}>{item.sub}</Text> : null}</View>
            {item.dot ? <View style={s.dot} accessibilityLabel="precisa de você" /> : item.count ? <Text style={s.count}>{item.count}</Text> : null}
          </Pressable>)}
        </ScrollView>
        {footer ? <Text style={s.foot}>{footer}</Text> : null}
      </Animated.View>
      <Pressable accessibilityRole="button" accessibilityLabel="Fechar o menu" onPress={onClose} style={{ flex: 1 }} />
    </View>
  </Modal>;
}
