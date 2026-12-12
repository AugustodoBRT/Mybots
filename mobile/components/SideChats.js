import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { C, F, Icon, themed } from '../theme';
import { styles } from '../styles';
import { Pill, RoundButton } from './kit';

const s = themed(() => ({
  backdrop: { flex: 1, backgroundColor: '#000000A8', justifyContent: 'center', padding: 18 },
  card: { width: '100%', maxWidth: 440, alignSelf: 'center', backgroundColor: C.bg, borderRadius: 24, padding: 20, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, color: C.text, fontFamily: F.b, fontSize: 18 },
  sub: { color: C.muted, fontFamily: F.m, fontSize: 13.5, lineHeight: 19 },
  input: { minHeight: 48, borderRadius: 18, backgroundColor: C.surface, color: C.text, fontFamily: F.m, fontSize: 15, paddingHorizontal: 15, paddingVertical: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 14, borderRadius: 16, backgroundColor: C.surface },
  menuText: { color: C.text, fontFamily: F.s, fontSize: 15 },
  error: { color: C.red, fontFamily: F.m, fontSize: 13 }
}));

/** Modal para criar uma conversa lateral ("Nova conversa sobre um assunto") com um bot. */
export function SideChatCreateModal({ visible, bot, onClose, onCreate }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) { setTitle(''); setBusy(false); setError(''); }
  }, [visible, bot?.id]);

  const submit = async () => {
    if (busy || !bot) return;
    setBusy(true); setError('');
    try { await onCreate(title.trim()); }
    catch (e) { setError(e?.message || 'Não consegui criar a conversa.'); setBusy(false); }
  };

  return <Modal transparent visible={Boolean(visible && bot)} animationType="fade" onRequestClose={onClose}>
    <Pressable style={s.backdrop} onPress={busy ? undefined : onClose}>
      <Pressable style={s.card} onPress={() => {}} accessibilityViewIsModal>
        <View style={s.head}>
          <Text style={s.title}>Nova conversa sobre um assunto</Text>
          <RoundButton icon="close" label="Fechar" onPress={busy ? undefined : onClose} />
        </View>
        <Text style={s.sub}>Com {bot?.name || 'o bot'}. Assunto separado da conversa principal.</Text>
        <TextInput
          accessibilityLabel="Assunto da conversa"
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={submit}
          maxLength={80}
          autoFocus
          placeholder="Ex.: Viagem de julho (opcional)"
          placeholderTextColor={C.faint}
          selectionColor={C.accent}
          style={s.input}
        />
        {error ? <Text style={s.error}>{error}</Text> : null}
        <View style={s.actions}>
          <Pill title="Cancelar" ghost disabled={busy} onPress={onClose} style={{ flex: 1 }} />
          <Pill title={busy ? 'Criando…' : 'Criar conversa'} disabled={busy} onPress={submit} style={{ flex: 1.3 }} />
        </View>
      </Pressable>
    </Pressable>
  </Modal>;
}

/** Modal para renomear uma conversa lateral. */
export function SideChatRenameModal({ visible, room, onClose, onSave }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) { setTitle(room?.name || ''); setBusy(false); setError(''); }
  }, [visible, room?.id, room?.name]);

  const submit = async () => {
    const clean = title.trim();
    if (busy || !clean || !room) return;
    setBusy(true); setError('');
    try { await onSave(clean); }
    catch (e) { setError(e?.message || 'Não consegui renomear a conversa.'); setBusy(false); }
  };

  return <Modal transparent visible={Boolean(visible && room)} animationType="fade" onRequestClose={onClose}>
    <Pressable style={s.backdrop} onPress={busy ? undefined : onClose}>
      <Pressable style={s.card} onPress={() => {}} accessibilityViewIsModal>
        <View style={s.head}>
          <Text style={s.title}>Renomear assunto</Text>
          <RoundButton icon="close" label="Fechar" onPress={busy ? undefined : onClose} />
        </View>
        <TextInput
          accessibilityLabel="Novo assunto"
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={submit}
          maxLength={80}
          autoFocus
          placeholder="Nome do assunto"
          placeholderTextColor={C.faint}
          selectionColor={C.accent}
          style={s.input}
        />
        {error ? <Text style={s.error}>{error}</Text> : null}
        <View style={s.actions}>
          <Pill title="Cancelar" ghost disabled={busy} onPress={onClose} style={{ flex: 1 }} />
          <Pill title={busy ? 'Salvando…' : 'Salvar'} disabled={busy || !title.trim()} onPress={submit} style={{ flex: 1 }} />
        </View>
      </Pressable>
    </Pressable>
  </Modal>;
}

/** Menu de opções da conversa lateral: renomear ou apagar (mostrando o que some). */
export function SideChatMenuModal({ visible, room, bot, onClose, onRename, onDelete }) {
  return <Modal transparent visible={Boolean(visible && room)} animationType="none" onRequestClose={onClose}>
    <Pressable style={s.backdrop} onPress={onClose}>
      <Pressable style={s.card} onPress={() => {}} accessibilityViewIsModal>
        <View style={s.head}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.title} numberOfLines={1}>{room?.name || 'Conversa lateral'}</Text>
            {bot ? <Text style={s.sub} numberOfLines={1}>Com {bot.name} · assunto separado</Text> : null}
          </View>
          <RoundButton icon="close" label="Fechar opções" onPress={onClose} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Renomear assunto" onPress={() => { onClose(); onRename?.(room); }}
          style={({ pressed }) => [s.menuItem, pressed && styles.pressed]}>
          <Icon name="edit" size={18} color={C.text} />
          <Text style={s.menuText}>Renomear assunto</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Apagar conversa" onPress={() => { onClose(); onDelete?.(room); }}
          style={({ pressed }) => [s.menuItem, pressed && styles.pressed]}>
          <Icon name="trash" size={18} color={C.red} />
          <Text style={[s.menuText, { color: C.red }]}>Apagar conversa</Text>
        </Pressable>
        <Pill title="Cancelar" ghost onPress={onClose} />
      </Pressable>
    </Pressable>
  </Modal>;
}
