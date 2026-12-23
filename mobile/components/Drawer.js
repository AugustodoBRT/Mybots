import { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Keyboard, PanResponder, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { C, Icon, F, themed } from '../theme';
import { BOTTOM, TOP } from '../styles';
import { PressScale, haptic, useReducedMotion } from './Motion';
import { Avatar } from './shared';

const s = themed(() => ({
  root: { flex: 1, backgroundColor: C.bg, overflow: 'hidden', ...(Platform.OS === 'web' ? { touchAction: 'pan-y' } : {}) },
  panel: { position: 'absolute', left: 0, top: 0, bottom: 0, paddingTop: TOP + 14, paddingBottom: Math.max(14, BOTTOM + 6), paddingHorizontal: 12 },
  // The app itself, sliding to the right over the menu. Rounded and a little lighter while it is out of its place.
  page: { flex: 1, backgroundColor: C.bg },
  pageOut: { borderRadius: 38, overflow: 'hidden', borderWidth: 1, borderColor: C.line },
  veil: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: C.surface2 },
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  title: { color: C.text, fontFamily: F.x, fontSize: 26, letterSpacing: -0.6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, marginBottom: 16, minHeight: 44 },
  headSub: { color: C.muted, fontFamily: F.m, fontSize: 13 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, paddingTop: 12 },
  tool: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  find: { flex: 1, height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, backgroundColor: C.surface },
  findText: { color: C.muted, fontFamily: F.m, fontSize: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingHorizontal: 12, borderRadius: 18 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  itemEnd: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  sideItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingLeft: 24, paddingRight: 10, borderRadius: 14 },
  sideText: { color: C.text2, fontFamily: F.m, fontSize: 14, lineHeight: 19 },
  sideAll: { minHeight: 56, justifyContent: 'center', paddingLeft: 56, paddingRight: 10, borderRadius: 14 },
  sideAllText: { color: C.accent, fontFamily: F.s, fontSize: 13 },
  itemOn: { backgroundColor: C.surface },
  itemIcon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  itemText: { color: C.text, fontFamily: F.s, fontSize: 17, lineHeight: 22 },
  itemTextOn: { color: C.text },
  sub: { color: C.muted, fontFamily: F.m, fontSize: 12.5 },
  count: { color: C.muted, fontFamily: F.m, fontSize: 13.5 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.accent },
  rule: { height: 1, backgroundColor: C.line, marginVertical: 10, marginHorizontal: 10 },
  section: { color: C.muted, fontFamily: F.s, fontSize: 13, marginTop: 14, marginBottom: 4, marginHorizontal: 10 }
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

const SPRING = { stiffness: 440, damping: 33, mass: 0.75, overshootClamping: true, restDisplacementThreshold: 0.005, restSpeedThreshold: 0.035, useNativeDriver: true };

/**
 * The side menu, under the app: opening it slides the whole screen to the right with the finger, like a sheet of paper over the menu,
 * and letting go finishes the movement at the speed of the hand. `children` is the app. A drag to the right anywhere opens it when
 * `canDrag` (a list that scrolls sideways keeps its own gesture). `items` is [{ key, label, icon, count, dot, onPress, on, sub, bot,
 * rule, section, end }]; `head` is the bot of the title. While closed the menu is not drawn at all.
 */
export function Drawer({ visible, onOpen, onClose, canDrag = true, items, head, onSearch, onSettings, onCompose, children }) {
  const { width } = useWindowDimensions(); const reach = Math.min(340, Math.round(width * 0.82));
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [out, setOut] = useState(visible);
  const now = useRef({}); now.current = { visible, reach, canDrag, reduced, onOpen, onClose };
  const deadline = useRef(null);
  const stopSettling = () => { clearTimeout(deadline.current); progress.stopAnimation(); };
  const settle = (open, velocity = 0) => {
    stopSettling();
    if (now.current.reduced) { progress.setValue(open ? 1 : 0); setOut(open); return; }
    Animated.spring(progress, { ...SPRING, toValue: open ? 1 : 0, velocity }).start(({ finished }) => {
      if (finished) { clearTimeout(deadline.current); if (!open) setOut(false); }
    });
    deadline.current = setTimeout(() => {
      progress.stopAnimation(); progress.setValue(open ? 1 : 0); setOut(open);
    }, 330);
  };
  const dragging = useRef(false);
  useEffect(() => {
    if (visible) { Keyboard.dismiss?.(); setOut(true); }
    if (!dragging.current) settle(visible);
    dragging.current = false;
  }, [visible, reduced]);
  useEffect(() => stopSettling, []);
  useEffect(() => {
    if (!visible) return undefined;
    const back = BackHandler?.addEventListener?.('hardwareBackPress', () => { now.current.onClose(); return true; });
    return () => back?.remove?.();
  }, [visible]);
  // In the browser a drag to the right would also go back a page.
  useEffect(() => { const page = Platform.OS === 'web' && globalThis.document?.documentElement; if (page) page.style.overscrollBehaviorX = 'none'; }, []);
  const hand = useRef(null);
  if (!hand.current) {
    const wants = ({ dx, dy, numberActiveTouches }) => {
      const { visible: open, canDrag: can } = now.current;
      if (numberActiveTouches > 1 || Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.8) return false;
      return open ? dx < 0 : can && dx > 0;
    };
    const finish = (_, { dx, vx }) => {
      const { visible: open, reach: far, onOpen: opened, onClose: closed } = now.current;
      const at = Math.min(1, Math.max(0, (open ? 1 : 0) + dx / far));
      const target = Math.abs(vx) > 0.35 ? vx > 0 : at > 0.5;
      settle(target, vx * 1000 / far);
      if (target !== open) { dragging.current = true; if (target) { haptic(); opened?.(); } else closed(); }
    };
    hand.current = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) => wants(gesture),
      onPanResponderGrant: () => { Keyboard.dismiss?.(); if (!now.current.reduced) setOut(true); stopSettling(); },
      onPanResponderMove: (_, { dx }) => { const { visible: open, reach: far, reduced: still } = now.current; if (!still) progress.setValue(Math.min(1, Math.max(0, (open ? 1 : 0) + dx / far))); },
      onPanResponderRelease: finish, onPanResponderTerminate: () => settle(now.current.visible), onPanResponderTerminationRequest: () => false
    });
  }
  const leave = item => { if (!item.keepOpen) onClose(); item.onPress?.(); };
  const go = action => () => { onClose(); action(); };
  const between = (from, to) => progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  return <View style={s.root} {...hand.current.panHandlers}>
    {out ? <Animated.View style={[s.panel, { width: reach, opacity: between(0.35, 1), transform: [{ translateX: between(-reach * 0.22, 0) }] }]} accessibilityViewIsModal={visible}>
      <View style={s.head}><View style={{ flex: 1, minWidth: 0 }}><Text style={s.title} numberOfLines={1}>{head?.bot.name || 'mybots'}</Text>{head?.sub ? <Text style={s.headSub} numberOfLines={1}>{head.sub}</Text> : null}</View></View>
      <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
        {items.map(item => {
            if (item.rule) return <View key={item.key} style={s.rule} />;
            if (item.section) return <Text key={item.key} style={s.section}>{item.section}</Text>;
            if (item.sideAll) {
              return <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.accessibilityLabel || item.label} onPress={item.onPress}
                style={({ pressed }) => [s.sideAll, pressed && { opacity: 0.7 }]}>
                <Text style={s.sideAllText}>{item.label}</Text>
              </Pressable>;
            }
            const rowStyle = item.sideChat ? [s.sideItem, item.on && s.itemOn] : [s.item, item.on && s.itemOn, item.bot && { minHeight: 56 }];
            const mainPress = <Pressable key={item.end ? undefined : item.key} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: Boolean(item.on) }}
              onPress={() => leave(item)} style={({ pressed }) => [...rowStyle, item.end && { flex: 1, minWidth: 0 }, pressed && { opacity: 0.7 }]}>
              {item.bot ? <Avatar bot={item.bot} size={38} animated={false} />
                : <View style={s.itemIcon}><Icon name={item.icon || 'chat'} size={item.sideChat ? 17 : 22} color={item.sideChat ? C.muted : C.text} /></View>}
              <View style={{ flex: 1, minWidth: 0, justifyContent: 'center' }}>
                <Text style={[item.sideChat ? s.sideText : s.itemText, item.on && s.itemTextOn]} numberOfLines={1}>{item.label}</Text>
                {item.sub ? <Text style={[s.sub, item.subColor && { color: item.subColor }]} numberOfLines={1}>{item.sub}</Text> : null}
              </View>
              {item.dot ? <View style={s.dot} accessibilityLabel="precisa de você" /> : item.count ? <Text style={s.count}>{item.count}</Text> : null}
            </Pressable>;
            if (!item.end) return mainPress;
            return <View key={item.key} style={s.itemRow}>
              {mainPress}
              <Pressable accessibilityRole="button" accessibilityLabel={item.end.label}
                onPress={() => leave(item.end)}
                style={({ pressed }) => [s.itemEnd, pressed && { opacity: 0.7 }]}>
                <Icon name={item.end.icon} size={18} color={C.muted} />
              </Pressable>
            </View>;
          })}
      </ScrollView>
      <View style={s.tools}>
        {onSettings ? <PressScale accessibilityRole="button" accessibilityLabel="Ajustes" onPress={go(onSettings)} style={s.tool}><Icon name="settings" size={23} color={C.text} /></PressScale> : null}
        {onSearch ? <PressScale accessibilityRole="button" accessibilityLabel="Buscar" onPress={go(onSearch)} style={s.find}><Icon name="search" size={21} color={C.muted} /><Text style={s.findText}>Buscar</Text></PressScale> : null}
        {onCompose ? <PressScale accessibilityRole="button" accessibilityLabel="Novo bot" onPress={go(onCompose)} style={s.tool}><Icon name="plus" size={23} color={C.text} /></PressScale> : null}
      </View>
    </Animated.View> : null}
    <Animated.View style={[s.page, out && s.pageOut, { transform: [{ translateX: between(0, reach) }] }]}>
      <View style={{ flex: 1 }} importantForAccessibility={visible ? 'no-hide-descendants' : 'auto'} aria-hidden={visible}>{children}</View>
      {out ? <Animated.View pointerEvents="none" style={[s.veil, { opacity: between(0, 0.45) }]} /> : null}
      {visible ? <Pressable accessibilityRole="button" accessibilityLabel="Fechar o menu" onPress={onClose} style={s.cover} /> : null}
    </Animated.View>
  </View>;
}
