import { createContext, useMemo, useRef, useState } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { TOP } from '../styles';
import { C, F, Icon } from '../theme';
import { Avatar } from './shared';
import { BottomSheet } from './BottomSheet';
import { PressScale, useReducedMotion } from './Motion';

export const PhoneTab = createContext(null);
export const TOP_SPACE = TOP + 140;

export function usePhoneScroll(listener) {
  const offset = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: offset } } }],
    { useNativeDriver: Platform.OS !== 'web', listener }), [listener, offset]);
  return { offset: reduced ? null : offset, onScroll, scrollEventThrottle: 16 };
}

export function PhoneTabFrame({ bot, state, status, actions, title, onProfile, children }) {
  const scroll = usePhoneScroll();
  const [inset, setInset] = useState(0);
  return <PhoneTab.Provider value={{ bot, state, status, actions, title, onProfile, scroll, inset, setInset }}>{children}</PhoneTab.Provider>;
}

function TopButton({ icon, label, count, onPress, disabled }) {
  return <PressScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.surface2, opacity: disabled ? 0.5 : 1, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={icon} size={23} color={C.text} />
    {count > 0 ? <View style={{ position: 'absolute', top: 0, right: 0, minWidth: 20, paddingHorizontal: 4, borderRadius: 12, backgroundColor: C.accent }}>
      <Text style={{ textAlign: 'center', color: C.accentInk, fontFamily: F.b, fontSize: 11 }}>{count > 99 ? '99+' : count}</Text>
    </View> : null}
  </PressScale>;
}

export function PhoneTop({ bot, name = bot?.name || 'MyBots', state, status, statusColor = C.text2, scroll, left, actions = [], onProfile, onInset }) {
  const [more, setMore] = useState(false);
  const selectedAction = useRef(null);
  const offset = scroll?.offset;
  const shrink = (from, to) => offset ? offset.interpolate({ inputRange: [0, 110], outputRange: [from, to], extrapolate: 'clamp' }) : from;
  const count = actions.find(action => action.count > 0)?.count;
  const close = () => setMore(false);
  const identity = <>
    <Animated.View style={{ transform: [{ translateY: shrink(0, -13) }, { scale: shrink(1, 0.68) }] }}>
      <Avatar bot={bot || { name: 'MyBots', color: 'green' }} size={88} state={state} animated />
    </Animated.View>
    <Animated.View style={{ backgroundColor: C.surface2, borderRadius: 22, marginTop: -9, paddingHorizontal: 12, paddingVertical: 6,
      maxWidth: '100%', alignItems: 'center', transform: [{ translateY: shrink(0, -27) }] }}>
      <Text numberOfLines={1} style={{ color: C.text, fontSize: 15, fontFamily: F.b }}>{name}</Text>
      {status ? <Text numberOfLines={2} style={{ color: statusColor, textAlign: 'center', fontSize: 12, fontFamily: F.m }}>{status}</Text> : null}
    </Animated.View>
  </>;
  return <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 4 }}>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { transform: [{ scaleY: shrink(1, 0.64) }, { translateY: shrink(0, -36) }] }]}>
      <Svg width="100%" height="100%">
        <Defs><LinearGradient id="phone-top-fade" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="32%" stopColor={C.bg} /><Stop offset="72%" stopColor={C.bg} stopOpacity={0.94} /><Stop offset="100%" stopColor={C.bg} stopOpacity={0} />
        </LinearGradient></Defs>
        <Rect width="100%" height="100%" fill="url(#phone-top-fade)" />
      </Svg>
    </Animated.View>
    <View pointerEvents="box-none" onLayout={event => onInset?.(event.nativeEvent.layout.height)}
      style={{ minHeight: TOP_SPACE, flexDirection: 'row', paddingTop: TOP + 8, paddingBottom: 23, paddingHorizontal: 16, alignItems: 'flex-start', gap: 8 }}>
      {left ? <TopButton {...left} /> : <View style={{ width: 56 }} pointerEvents="none" />}
      <View pointerEvents="box-none" style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
        {onProfile ? <PressScale accessibilityRole="button" accessibilityLabel={`Abrir perfil de ${name}`} onPress={onProfile}
          style={{ alignItems: 'center', maxWidth: '100%' }}>{identity}</PressScale> : <View pointerEvents="none" style={{ alignItems: 'center', maxWidth: '100%' }}>{identity}</View>}
      </View>
      {actions.length > 1 ? <TopButton icon="more" label={count ? `Mais opções, ${count} pendências ou avisos` : 'Mais opções'} count={count} onPress={() => setMore(true)} />
        : actions.length ? <TopButton {...actions[0]} /> : <View style={{ width: 56 }} pointerEvents="none" />}
    </View>
    {actions.length > 1 ? <BottomSheet visible={more} onClose={close} onDismiss={() => {
      const action = selectedAction.current;
      selectedAction.current = null;
      action?.();
    }}>
      <Text accessibilityRole="header" style={{ color: C.text, fontFamily: F.r, fontSize: 24, marginBottom: 8 }}>Mais opções</Text>
      <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
      {actions.map(action => <PressScale key={action.label} accessibilityRole="button" accessibilityLabel={action.label} disabled={action.disabled}
        style={{ flexDirection: 'row', minHeight: 56, alignItems: 'center', gap: 14, paddingVertical: 8, opacity: action.disabled ? 0.5 : 1 }}
        onPress={() => { selectedAction.current = action.onPress; close(); }}>
        <Icon name={action.icon} size={23} color={C.text} /><Text style={{ flex: 1, color: C.text, fontFamily: F.m, fontSize: 17 }}>{action.label}</Text>
      </PressScale>)}
      </ScrollView>
    </BottomSheet> : null}
  </View>;
}

export function PageTitle({ children }) {
  return <Text accessibilityRole="header" style={{ fontFamily: F.r, fontSize: 29, color: C.text, marginBottom: 14 }}>{children}</Text>;
}

