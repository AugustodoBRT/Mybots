import { View, Text, Pressable } from 'react-native';
import { Avatar, IconButton } from './shared';
import { RoundButton } from './kit';
import { Collapse } from './Motion';
import { C, F, themed } from '../theme';
import { TOP } from '../styles';

const s = themed(() => ({
  top: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: TOP + 8, paddingBottom: 8, paddingHorizontal: 14, backgroundColor: C.bg },
  side: { width: 100, flexDirection: 'row', gap: 6 },
  right: { justifyContent: 'flex-end' },
  who: { flex: 1, alignItems: 'center' },
  pill: { marginTop: -8, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14, backgroundColor: C.surface2 },
  pillAlone: { marginTop: 8 },
  name: { color: C.text, fontFamily: F.b, fontSize: 13.5, flexShrink: 1 },
  state: { fontFamily: F.m, fontSize: 12.5, flexShrink: 1 },
  ai: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  aiOn: { backgroundColor: C.accent },
  aiText: { color: C.text, fontFamily: F.b, fontSize: 13.5 },
  aiTextOn: { color: C.accentInk }
}));

/**
 * The phone's conversation header: the bot in the middle, with what it is doing under it only when there is something to say.
 * With the Chefe, the left button is the menu (Início, Memória, Ajustes and the bots); with any other bot it is back.
 */
export function ChatTop({ bot, avatarState, state, stateColor, onProfile, onBack, nav, bell, modelsOpen, onModels, browser, faceless }) {
  return <View style={s.top}>
    <View style={s.side}>
      {nav ? <IconButton icon="menu" label="Abrir o menu" onPress={nav.menu} size={46} tint={C.text} />
        : onBack ? <IconButton icon="back" label="Voltar" onPress={onBack} size={46} tint={C.text} /> : null}
      {bell ? <RoundButton icon="bell" label={bell.count ? `Notificações, ${bell.count} ${bell.count === 1 ? 'pendência ou aviso' : 'pendências ou avisos'}` : 'Notificações'} count={bell.count} onPress={bell.onPress} /> : null}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir perfil de ${bot.name}`} onPress={onProfile} style={({ pressed }) => [s.who, pressed && { opacity: 0.7 }]}>
      {/* the face grows into the top once the conversation starts, instead of popping in */}
      <Collapse open={!faceless} size={70}><Avatar bot={bot} size={70} state={avatarState} animated={!faceless} visible={!faceless} /></Collapse>
      <View style={[s.pill, faceless && s.pillAlone]}>
        <Text style={s.name} numberOfLines={1}>{bot.name}</Text>
        {state ? <Text style={[s.state, { color: stateColor || C.muted, marginLeft: 4 }]} numberOfLines={1}>· {state}</Text> : null}
      </View>
    </Pressable>
    <View style={[s.side, s.right]}>
      {browser ? <IconButton icon="globe" label={browser.open ? 'Esconder navegador do bot' : 'Ver navegador do bot'} active={browser.open} onPress={browser.onPress} size={46} tint={C.text} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Alterar modelo e raciocínio" accessibilityState={{ expanded: modelsOpen }} onPress={onModels} style={({ pressed }) => [s.ai, modelsOpen && s.aiOn, pressed && { opacity: 0.7 }]}>
        <Text style={[s.aiText, modelsOpen && s.aiTextOn]}>IA</Text>
      </Pressable>
    </View>
  </View>;
}
