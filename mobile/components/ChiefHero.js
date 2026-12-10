import { View, Text, Pressable, ScrollView } from 'react-native';
import { Avatar, greeting } from './shared';
import { botStateInfo } from '../mascot-state';
import { desktop } from '../desktop';
import { useStore } from '../state/useStore';
import { C, F, Icon, themed } from '../theme';

export const CHIEF_SUGGESTIONS = [
  { key: 'today', icon: 'sun', label: 'O que temos para hoje?', prompt: 'Veja o que está pendente e me diga por onde vale começar hoje.' },
  { key: 'routine', icon: 'bolt', label: 'Criar uma rotina', prompt: 'Ajude-me a criar uma rotina automática. Me pergunte o que fazer e em qual horário.' },
  { key: 'bot', icon: 'users', label: 'Montar um bot', prompt: 'Quero criar um novo bot para cuidar de uma tarefa. Me ajude a definir o que ele vai fazer.' },
  { key: 'summary', icon: 'file', label: 'Resumir ou organizar algo', prompt: 'Preciso organizar ou resumir um assunto. Me pergunte do que se trata.' }
];

const s = themed(() => ({
  scroll: { flex: 1 },
  wrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 20, gap: desktop ? 10 : 8 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 16, backgroundColor: C.surface },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontFamily: F.s, fontSize: 12.5 },
  hi: { color: C.text, fontFamily: F.x, fontSize: desktop ? 28 : 23, letterSpacing: -0.7, textAlign: 'center', marginTop: 4 },
  sum: { color: C.muted, fontFamily: F.m, fontSize: desktop ? 15 : 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 420 },
  picks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 12, maxWidth: 480, width: '100%' },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 22, backgroundColor: C.surface },
  pickHover: { backgroundColor: C.surface2 },
  pressed: { opacity: 0.72 },
  pickText: { color: C.text, fontFamily: F.s, fontSize: 13.5 }
}));

/**
 * Lightweight start screen when the Chefe has no messages yet (first use or after a reset):
 * still mascot, greeting, short status line and touchable suggestions that prefill the message box.
 */
export function ChiefHero({ bot, state = 'idle', active = true, onPick }) {
  const home = useStore(({ data }) => data);
  const computed = botStateInfo(bot, home);
  const effectiveState = state && state !== 'idle' && computed.state === 'idle' ? state : computed.state;
  const status = effectiveState === computed.state ? computed : botStateInfo(bot, {
    ...home,
    approvals: effectiveState === 'waiting' ? [{ botId: bot.id }] : home?.approvals,
    active: effectiveState === 'working' ? [bot.id] : home?.active,
    presence: effectiveState === 'sleeping' ? { ...(home?.presence || {}), [bot.id]: { online: false } } : home?.presence
  });
  const tone = { amber: C.amber, accent: C.accent, good: C.good, muted: C.muted }[status.toneKey] || C.muted;
  const waiting = (home?.approvals || []).length;
  const working = (home?.active || []).filter(id => id !== bot.id).length;
  const sum = [
    working ? `${working} ${working > 1 ? 'bots trabalhando' : 'bot trabalhando'}` : '',
    waiting ? `${waiting} ${waiting > 1 ? 'decisões esperam' : 'decisão espera'} você` : ''
  ].filter(Boolean).join(' · ') || `Diga o que precisa: ${bot.name} cuida ou chama quem sabe.`;

  return <ScrollView style={s.scroll} contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <Avatar bot={bot} size={desktop ? 156 : 132} state={status.state} animated={active} visible={active} />
    <View style={s.statusPill}>
      <View style={[s.statusDot, { backgroundColor: tone }]} />
      <Text style={[s.statusText, { color: status.state === 'idle' ? C.muted : tone }]} numberOfLines={1}>{status.headline}</Text>
    </View>
    <Text style={s.hi}>{greeting()}{home?.person?.name ? `, ${home.person.name}` : ''}.</Text>
    <Text style={s.sum} numberOfLines={2}>{sum}</Text>
    <View style={s.picks}>
      {CHIEF_SUGGESTIONS.map(item => <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={`Sugestão: ${item.label}`}
        onPress={() => onPick?.(item.prompt)} style={({ pressed, hovered }) => [s.pick, hovered && s.pickHover, pressed && s.pressed]}>
        <Icon name={item.icon} size={16} color={C.accent} />
        <Text style={s.pickText}>{item.label}</Text>
      </Pressable>)}
    </View>
  </ScrollView>;
}
