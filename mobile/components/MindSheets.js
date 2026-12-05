import { useEffect, useState } from 'react';
import { Modal, View, ScrollView, Text, Pressable, ActivityIndicator } from 'react-native';
import { styles } from '../styles';
import { C, F, themed } from '../theme';
import { SheetHeader, Avatar } from './shared';
import { RichText } from '../RichMessage';

const s = themed(() => ({
  card: { backgroundColor: C.surface, borderRadius: 22, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  rule: { borderTopWidth: 1, borderTopColor: C.line },
  line: { flex: 1, color: C.text, fontFamily: F.m, fontSize: 15, lineHeight: 21 },
  remove: { paddingHorizontal: 12, minHeight: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: C.surface2 },
  removeText: { color: C.muted, fontFamily: F.b, fontSize: 13 },
  note: { color: C.muted, fontFamily: F.m, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: 12, paddingVertical: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  title: { color: C.text, fontFamily: F.b, fontSize: 17 },
  sub: { color: C.muted, fontFamily: F.m, fontSize: 13.5 },
  error: { color: C.red, fontFamily: F.m, fontSize: 13, marginTop: 8, textAlign: 'center' }
}));

function Sheet({ visible, title, hint, onClose, children }) {
  return <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={styles.sheetBackdrop}><View style={[styles.sheet, styles.sheetTall]}>
      <View style={styles.sheetHandle} />
      <SheetHeader title={title} subtitle={hint} onClose={onClose} />
      <ScrollView style={styles.sheetOptions} contentContainerStyle={{ paddingBottom: 24 }}>{children}</ScrollView>
    </View></View>
  </Modal>;
}

/** "O seu jeito" (stage 3): what the Chefe learned about how the person talks; any line can go. */
export function StyleSheetView({ visible, chief, lines = [], onClose, onSave }) {
  const [busy, setBusy] = useState(null), [error, setError] = useState('');
  const remove = async index => { setBusy(index); setError(''); try { await onSave(lines.filter((_, at) => at !== index)); } catch (e) { setError(e?.message || 'Não consegui apagar agora.'); } finally { setBusy(null); } };
  return <Sheet visible={visible} title="O seu jeito" hint={`O que ${chief?.name || 'o Chefe'} aprendeu sobre como você fala. Todos os bots seguem.`} onClose={onClose}>
    {lines.length ? <View style={s.card}>{lines.map((line, index) => <View key={line} style={[s.row, index > 0 && s.rule]}>
      <Text style={s.line}>{line}</Text>
      {onSave ? <Pressable accessibilityRole="button" accessibilityLabel={`Apagar: ${line}`} disabled={busy !== null} onPress={() => remove(index)} style={({ pressed }) => [s.remove, pressed && { opacity: 0.7 }]}>
        {busy === index ? <ActivityIndicator size="small" color={C.muted} /> : <Text style={s.removeText}>Apagar</Text>}</Pressable> : null}
    </View>)}</View> : null}
    {error ? <Text style={s.error}>{error}</Text> : null}
    <Text style={s.note}>{lines.length ? 'Para corrigir algo, diga na conversa, por exemplo: “prefiro respostas mais curtas”.' : `Ainda não há nada aqui. ${chief?.name || 'O Chefe'} começa igual para todo mundo e vai aprendendo conversando com você: o tamanho das suas mensagens, se você é mais formal, as gírias e os emojis.`}</Text>
  </Sheet>;
}

/** The Chefe's latest diary (written at night): what helped, what went wrong, what is going on and what it prepares. */
export function DiarySheet({ visible, chief, load, onClose }) {
  const [entry, setEntry] = useState(undefined), [error, setError] = useState('');
  useEffect(() => { if (!visible) return; setEntry(undefined); setError(''); load().then(value => setEntry(value || null)).catch(e => { setEntry(null); setError(e?.message || 'Não consegui abrir o diário.'); }); }, [visible]);
  const day = entry?.day ? new Date(entry.day + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  return <Sheet visible={visible} title="Diário" hint="O que ele aprendeu e o que prepara para o dia seguinte." onClose={onClose}>
    {entry === undefined ? <ActivityIndicator color={C.accent} style={{ marginTop: 30 }} /> : entry ? <>
      <View style={s.head}>{chief ? <Avatar bot={chief} size={52} state="sleeping" animated={false} /> : null}
        <View style={{ flex: 1 }}><Text style={s.title}>{day.charAt(0).toUpperCase() + day.slice(1)}</Text><Text style={s.sub}>escrito no fim do dia</Text></View></View>
      <View style={[s.card, { paddingVertical: 12 }]}><RichText id={'diary-' + entry.day} text={entry.body} textStyle={s.line} /></View>
    </> : <Text style={s.note}>{error || `${chief?.name || 'O Chefe'} escreve o diário todo dia às 21h30, quando vocês conversaram no dia. Amanhã cedo ele usa o que anotou no resumo da manhã.`}</Text>}
  </Sheet>;
}
