import { View, Text, Pressable } from 'react-native';
import { C, Icon, F, themed } from '../theme';
import BotAvatar, { FACE_SWATCHES } from '../BotAvatar';
import { botColor } from '../../lib/mimo.mjs';

const s = themed(() => ({
  stage: { alignItems: 'center', justifyContent: 'center', height: 260, marginTop: 6 },
  part: { color: C.text2, fontFamily: F.b, fontSize: 14, marginTop: 16, marginBottom: 8 },
  swatches: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 2, marginTop: 8 },
  swatchHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ring: { padding: 3, borderRadius: 24, borderWidth: 2, borderColor: 'transparent' },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }
}));

/**
 * Choosing a bot's color: the mascot shows up in the chosen hue.
 * `face` is { seed, color, mimo } or null (then the name is the seed); `onChange` gets the next one.
 */
export function FacePicker({ name, face, onChange, state = 'idle', showStage = true }) {
  const seed = face?.seed || (name || '').trim() || 'bot';
  const bot = { name: name || 'Seu bot', face: { seed, ...(face?.color ? { color: face.color } : {}), ...(face?.mimo ? { mimo: face.mimo } : {}) } };
  const color = botColor(bot);
  const set = patch => onChange({ seed, color: face?.color || color, ...(face?.mimo ? { mimo: face.mimo } : {}), ...patch });
  return <View>
    {showStage ? <View style={s.stage}><BotAvatar bot={bot} size={230} state={state} animated /></View> : null}
    <Text style={s.part}>Cor</Text>
    <View style={s.swatches}>{FACE_SWATCHES.map(([hex, label]) => { const on = color.toLowerCase() === hex.toLowerCase();
      return <Pressable key={hex} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => set({ color: hex })} style={s.swatchHit}>
        <View style={[s.ring, on && { borderColor: hex }]}><View style={[s.dot, { backgroundColor: hex }]}>{on ? <Icon name="check" size={14} color="#000" stroke={2.6} /> : null}</View></View></Pressable>; })}</View>
  </View>;
}
