import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { styles } from '../styles';
import { C, F, Icon, themed } from '../theme';
import { copyText } from '../native';
import { useLiveCallback, claudeName, tokensLabel, EFFORT_NAMES } from './shared';

export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '🙏', '✅'];

const s = themed(() => ({
  sheet: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 22, gap: 12 },
  preview: { maxWidth: '88%', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 22, backgroundColor: C.surface },
  previewText: { color: C.text, fontFamily: F.r, fontSize: 15.5, lineHeight: 22 },
  emojis: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.surface, borderRadius: 22, paddingHorizontal: 10, paddingVertical: 8 },
  emojiBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  emojiOn: { backgroundColor: C.surface2, borderWidth: 1.5, borderColor: C.accent },
  emojiText: { fontSize: 21 },
  card: { backgroundColor: C.surface, borderRadius: 22, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 54 },
  rule: { borderTopWidth: 1, borderTopColor: C.line },
  square: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  label: { flex: 1, color: C.text, fontFamily: F.s, fontSize: 15 },
  about: { color: C.muted, fontFamily: F.m, fontSize: 12, textAlign: 'center', marginTop: 2 },
  confirmCard: { backgroundColor: C.surface, borderRadius: 22, padding: 16, gap: 10 },
  confirmTitle: { color: C.text, fontFamily: F.b, fontSize: 17 },
  confirmDetail: { color: C.muted, fontFamily: F.m, fontSize: 13.5, lineHeight: 20 },
  confirmActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  confirmBtn: { flex: 1, minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  confirmDelete: { backgroundColor: C.red + '24' },
  confirmText: { color: C.text, fontFamily: F.b, fontSize: 14.5 }
}));

/** A row of the conversation that opens the message actions when held or right-clicked; pinned messages carry a small mark. */
export function Actionable({ message, onHold, children }) {
  return <Pressable accessible={false} delayLongPress={350} onLongPress={() => onHold(message)} onContextMenu={event => { event?.preventDefault?.(); onHold(message); }}>
    {message.pinned ? <View style={styles.pinnedMark}><Icon name="pin" size={12} color={C.amber} /><Text style={styles.pinnedMarkText}>Fixada</Text></View> : null}
    {children}
  </Pressable>;
}

/** What can be done with one message: react, reply quoting, copy, pin, resend (own), and delete (app-only). */
export function MessageActionSheet({ message, onClose, onQuote, onReact, onPin, onDelete, onResend, canResend }) {
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setNotice('');
    setConfirmDelete(false);
    setBusy(false);
  }, [message?.id]);

  const run = useLiveCallback(async (action, close = true) => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try { await action(); if (close) onClose(); } catch (error) { setNotice(error.message || 'Não deu certo.'); } finally { setBusy(false); }
  });

  const text = String(message?.text || '').trim();
  const mine = message?.role === 'user' && !message?.origin;
  const options = !message ? [] : [
    { key: 'quote', icon: 'reply', label: 'Responder', show: Boolean(text), run: () => run(() => onQuote(message)) },
    { key: 'copy', icon: 'copy', label: 'Copiar', show: Boolean(text), run: () => run(() => copyText(text)) },
    { key: 'pin', icon: 'pin', label: message.pinned ? 'Desafixar' : 'Fixar', show: Boolean(onPin), run: () => run(() => onPin(message, !message.pinned)) },
    { key: 'resend', icon: 'refresh', label: 'Reenviar', show: mine && Boolean(text) && canResend && Boolean(onResend), run: () => run(() => onResend(message)) },
    { key: 'delete', icon: 'trash', label: 'Apagar', show: Boolean(onDelete), tint: C.red, run: () => setConfirmDelete(true) }
  ].filter(option => option.show);

  const about = !message ? '' : [new Date(message.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
    message.model && (claudeName(message.modelId) || message.model), message.reasoningEffort && (EFFORT_NAMES[message.reasoningEffort] || message.reasoningEffort),
    message.usage && `${tokensLabel(message.usage.input + message.usage.output)} tokens`].filter(Boolean).join(' · ');

  return <Modal transparent visible={Boolean(message)} animationType="fade" onRequestClose={onClose}>
    <Pressable style={styles.sheetBackdrop} onPress={onClose}>
      <Pressable style={[styles.sheet, s.sheet]} onPress={event => event.stopPropagation()}>
        <View style={styles.sheetHandle} />
        <View style={[s.preview, { alignSelf: mine ? 'flex-end' : 'flex-start' }]}>
          <Text style={s.previewText} numberOfLines={3}>{text || 'Mensagem'}</Text>
        </View>
        {confirmDelete ? <View style={s.confirmCard}>
          <Text style={s.confirmTitle}>Apagar esta mensagem?</Text>
          <Text style={s.confirmDetail}>Ela sai só desta conversa no app. O que a IA já aprendeu ou guardou na memória continua salvo.</Text>
          <View style={s.confirmActions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Cancelar exclusão" disabled={busy} onPress={() => setConfirmDelete(false)} style={({ pressed }) => [s.confirmBtn, pressed && styles.pressed]}>
              <Text style={s.confirmText}>Cancelar</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Confirmar apagar mensagem" disabled={busy} onPress={() => run(() => onDelete(message))} style={({ pressed }) => [s.confirmBtn, s.confirmDelete, pressed && styles.pressed]}>
              <Text style={[s.confirmText, { color: C.red }]}>{busy ? 'Apagando…' : 'Apagar mensagem'}</Text>
            </Pressable>
          </View>
        </View> : <>
          {onReact ? <View style={s.emojis}>
            {REACTION_EMOJIS.map(emoji => {
              const active = message?.reaction === emoji;
              return <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`Reagir com ${emoji}`} accessibilityState={{ selected: active }}
                disabled={busy} onPress={() => run(() => onReact(message, active ? null : emoji))}
                style={({ pressed }) => [s.emojiBtn, active && s.emojiOn, pressed && styles.pressed]}>
                <Text style={s.emojiText}>{emoji}</Text>
              </Pressable>;
            })}
          </View> : null}
          <View style={s.card}>
            {options.map((option, idx) => <Pressable key={option.key} accessibilityRole="button" accessibilityLabel={option.label}
              disabled={busy} onPress={option.run} style={({ pressed }) => [s.row, idx > 0 && s.rule, pressed && styles.pressed]}>
              <View style={s.square}><Icon name={option.icon} size={20} color={option.tint || C.text} /></View>
              <Text style={[s.label, option.tint && { color: option.tint }]}>{option.label}</Text>
              <Icon name="right" size={18} color={C.muted} />
            </Pressable>)}
          </View>
        </>}
        {notice ? <Text style={styles.composerError}>{notice}</Text> : null}
        {about ? <Text style={s.about}>{about}</Text> : null}
      </Pressable>
    </Pressable>
  </Modal>;
}

/** The citation that starts an answer to a message. */
export const quoteOf = message => `> ${String(message.text || '').trim().split('\n')[0].slice(0, 160)}\n\n`;
