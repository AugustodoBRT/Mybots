import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Avatar, IconButton } from './shared';
import { Drawer } from './Drawer';
import { useStore } from '../state/useStore';
import { C, F, themed } from '../theme';
import { TOP } from '../styles';

const s = themed(() => ({
  top: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: TOP + 8, paddingBottom: 8, paddingHorizontal: 14, backgroundColor: C.bg },
  side: { width: 92, flexDirection: 'row', gap: 6 },
  right: { justifyContent: 'flex-end' },
  who: { flex: 1, alignItems: 'center' },
  pill: { marginTop: -6, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14, backgroundColor: C.surface2 },
  pillAlone: { marginTop: 8 },
  name: { color: C.text, fontFamily: F.b, fontSize: 13.5, flexShrink: 1 },
  state: { fontFamily: F.m, fontSize: 12.5, flexShrink: 1 },
  ai: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  aiOn: { backgroundColor: C.accent },
  aiText: { color: C.text, fontFamily: F.b, fontSize: 13.5 },
  aiTextOn: { color: C.accentInk }
}));

/**
 * The phone's conversation header: the bot in the middle, with what it is doing under it only when there is something to say.
 * With the Chefe, the left button is the menu (Início, Canvas, Memória, Ajustes and the bots); with any other bot it is back.
 */
export function ChatTop({ bot, avatarState, state, stateColor, onProfile, onBack, nav, modelsOpen, onModels, browser, faceless }) {
  const [menu, setMenu] = useState(false);
  const bots = useStore(({ data }) => data?.bots);
  const waiting = useStore(({ data }) => Boolean(data?.approvals?.length || data?.decisions?.length));
  const items = !nav ? [] : [
    { key: 'home', label: 'Início', icon: 'home', onPress: nav.home, dot: waiting },
    ...(nav.canvas ? [{ key: 'canvas', label: 'Canvas', icon: 'canvas', onPress: nav.canvas }] : []),
    ...(nav.memory ? [{ key: 'memory', label: 'Memória', icon: 'memory', onPress: nav.memory }] : []),
    { key: 'settings', label: 'Ajustes', icon: 'settings', onPress: nav.settings },
    { key: 'rule', rule: true },
    ...(bots || []).filter(item => !item.deletedAt && item.id !== bot.id).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      .map(item => ({ key: item.id, label: item.name, bot: item, count: item.unread || null, onPress: () => nav.bot(item.id) }))
  ];
  return <View style={s.top}>
    <View style={s.side}>
      {nav ? <IconButton icon="menu" label={waiting ? 'Abrir o menu, algo espera você' : 'Abrir o menu'} onPress={() => setMenu(true)} size={40} />
        : onBack ? <IconButton icon="back" label="Voltar ao início" onPress={onBack} size={40} /> : null}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir perfil de ${bot.name}`} onPress={onProfile} style={({ pressed }) => [s.who, pressed && { opacity: 0.7 }]}>
      {faceless ? null : <Avatar bot={bot} size={62} state={avatarState} />}
      <View style={[s.pill, faceless && s.pillAlone]}>
        <Text style={s.name} numberOfLines={1}>{bot.name}</Text>
        {state ? <Text style={[s.state, { color: stateColor || C.muted }]} numberOfLines={1}> · {state}</Text> : null}
      </View>
    </Pressable>
    <View style={[s.side, s.right]}>
      {browser ? <IconButton icon="globe" label={browser.open ? 'Esconder navegador do bot' : 'Ver navegador do bot'} active={browser.open} onPress={browser.onPress} size={40} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Alterar modelo e raciocínio" accessibilityState={{ expanded: modelsOpen }} onPress={onModels} style={({ pressed }) => [s.ai, modelsOpen && s.aiOn, pressed && { opacity: 0.7 }]}>
        <Text style={[s.aiText, modelsOpen && s.aiTextOn]}>IA</Text>
      </Pressable>
    </View>
    {nav ? <Drawer visible={menu} onClose={() => setMenu(false)} items={items} /> : null}
  </View>;
}
