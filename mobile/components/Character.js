import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { C, F, themed } from '../theme';
import { useDrawing } from '../characters';
import { reducedMotion } from './Motion';
import { Note, Pill } from './kit';

const s = themed(() => ({
  speech: { color: C.text, fontFamily: F.s, fontSize: 21, lineHeight: 29, letterSpacing: -0.3, textAlign: 'center' },
  input: { minHeight: 104, borderRadius: 24, backgroundColor: C.surface, color: C.text, fontFamily: F.m, fontSize: 16, lineHeight: 23, paddingHorizontal: 18, paddingVertical: 15, textAlignVertical: 'top' },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  idea: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 22, backgroundColor: C.surface },
  ideaText: { color: C.text2, fontFamily: F.m, fontSize: 14 },
  error: { color: C.red, fontFamily: F.m, fontSize: 13.5, textAlign: 'center', marginTop: 10 }
}));

export const LOOK_IDEAS = ['Branco, de blusa de frio e gorro', 'Astronauta', 'De terno e óculos', 'Cabelo cacheado e moletom preto', 'Uniforme de futebol', 'Panda de cachecol'];

/** What the bot says, written as it speaks. The whole text is there from the start for screen readers and for the layout not to jump. */
export function Speech({ text, onTalking, style }) {
  const [shown, setShown] = useState(() => reducedMotion() ? text.length : 0);
  const report = useRef(onTalking); report.current = onTalking;
  useEffect(() => {
    if (reducedMotion()) { setShown(text.length); return undefined; }
    let at = 0; setShown(0); report.current?.(true);
    const timer = setInterval(() => { at += 1; setShown(at); if (at >= text.length) { clearInterval(timer); report.current?.(false); } }, 24);
    return () => { clearInterval(timer); report.current?.(false); };
  }, [text]);
  return <Text accessibilityLabel={text} accessibilityLiveRegion="polite" style={[s.speech, style]}>{text.slice(0, shown)}<Text style={{ opacity: 0 }}>{text.slice(shown)}</Text></Text>;
}

/** Saying how the character looks, with a few ideas to start from. */
export function LookField({ value, onChange, disabled }) {
  return <View>
    <TextInput accessibilityLabel="Como é o seu personagem" value={value} onChangeText={onChange} editable={!disabled} multiline maxLength={400} placeholder="Ex.: branco, de blusa de frio vermelha e gorro cinza"
      placeholderTextColor={C.faint} selectionColor={C.accent} style={[s.input, disabled && { opacity: 0.6 }]} />
    <View style={s.ideas}>{LOOK_IDEAS.map(idea => <Pressable key={idea} accessibilityRole="button" accessibilityLabel={`Ideia: ${idea}`} disabled={disabled} onPress={() => onChange(idea)}
      style={({ pressed }) => [s.idea, value === idea && { backgroundColor: C.surface2 }, pressed && { opacity: 0.65 }]}><Text style={[s.ideaText, value === idea && { color: C.text }]}>{idea}</Text></Pressable>)}</View>
  </View>;
}

/** Meu bot, Visual: asks for a look and follows the drawing. The mascot above twirls meanwhile and changes by itself. */
export function CharacterTab({ bot, call, reload }) {
  const drawing = useDrawing(bot.id), busy = Boolean(drawing && !drawing.error);
  const [text, setText] = useState(bot.character?.text || drawing?.text || '');
  const [error, setError] = useState(''), [sending, setSending] = useState(false);
  const run = async (method, params) => {
    if (sending) return; setSending(true); setError('');
    try { await call(method, { botId: bot.id, ...params }); await reload(); } catch (failure) { setError(failure?.message || 'Não consegui agora.'); } finally { setSending(false); }
  };
  return <View style={{ gap: 14 }}>
    <LookField value={text} onChange={setText} disabled={busy} />
    <Pill title={busy ? 'Desenhando, leva cerca de 1 minuto…' : bot.character ? 'Redesenhar' : 'Desenhar'} disabled={busy || sending || text.trim().length < 3 || text.trim() === bot.character?.text} onPress={() => run('character.draw', { text: text.trim() })} />
    {bot.character && !busy ? <Pill ghost title="Voltar ao bichinho padrão" disabled={sending} onPress={() => { setText(''); run('character.clear', {}); }} /> : null}
    {error || drawing?.error ? <Text style={s.error}>{error || drawing.error}</Text> : <Note>Você também pode pedir na conversa: “muda seu visual para…”.</Note>}
  </View>;
}
