import { useRef, useState } from 'react';
import { View, Text, Pressable, TextInput, Modal, ActivityIndicator } from 'react-native';
import { C, F, Icon, themed } from '../theme';

// 05/12/2026 (redesign, stage 4): the phone's conversation while the bot works, asks, delivers or runs out of its IA.
const NAMES = { codex: 'Codex', claude: 'Claude', agy: 'Antigravity', opencode: 'opencode' };

const s = themed(() => ({
  card: { backgroundColor: C.surface, borderRadius: 22, padding: 16, gap: 12 },
  title: { color: C.text, fontFamily: F.b, fontSize: 16 },
  body: { color: C.text2, fontFamily: F.m, fontSize: 14.5, lineHeight: 21 },
  hint: { color: C.faint, fontFamily: F.m, fontSize: 12.5 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 26 },
  stepText: { flex: 1, color: C.muted, fontFamily: F.m, fontSize: 14 },
  stepNow: { color: C.text, fontFamily: F.s },
  doneMark: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  pill: { flex: 1, minHeight: 48, borderRadius: 26, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 14 },
  primary: { backgroundColor: C.accent }, primaryText: { color: C.accentInk, fontFamily: F.b, fontSize: 15 },
  quiet: { backgroundColor: C.surface2 }, quietText: { color: C.text, fontFamily: F.s, fontSize: 15 },
  dangerText: { color: C.red, fontFamily: F.s, fontSize: 15 },
  shield: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.amber + '24', alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, maxHeight: 120, borderRadius: 18, borderWidth: 1.5, borderColor: C.line2, paddingHorizontal: 14, paddingVertical: 10, color: C.text, fontFamily: F.m, fontSize: 15 },
  always: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 36 },
  alwaysText: { color: C.amber, fontFamily: F.s, fontSize: 13.5 },
  backdrop: { flex: 1, backgroundColor: '#000000A8', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 28, gap: 14 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.line2 },
  sheetTitle: { color: C.text, fontFamily: F.x, fontSize: 19, paddingHorizontal: 4 },
  grid: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, minHeight: 84, borderRadius: 20, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', gap: 8 },
  tileText: { color: C.text, fontFamily: F.s, fontSize: 13.5 },
  list: { backgroundColor: C.surface, borderRadius: 22, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 16 },
  itemLine: { borderTopWidth: 1, borderTopColor: C.line },
  itemIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  itemText: { color: C.text, fontFamily: F.s, fontSize: 15 },
  itemSub: { color: C.muted, fontFamily: F.m, fontSize: 12.5 },
  pressed: { opacity: 0.7 }
}));

/** What the bot did in this turn, oldest first: each new step it reports is kept (four at most), so the card reads as a checklist. */
export function useStepTrail(taskId, step) {
  const trail = useRef({ id: null, steps: [] });
  if (trail.current.id !== taskId) trail.current = { id: taskId, steps: [] };
  if (step && trail.current.steps.at(-1) !== step) trail.current.steps = [...trail.current.steps.filter(item => item !== step), step].slice(-4);
  return taskId ? trail.current.steps : [];
}

const Button = ({ label, kind = 'quiet', onPress, disabled, icon, wide }) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
  style={({ pressed }) => [s.pill, kind === 'primary' ? s.primary : kind === 'quiet' ? s.quiet : s.quiet, wide && { flex: 0, alignSelf: 'stretch' }, (pressed || disabled) && s.pressed]}>
  {icon ? <Icon name={icon} size={16} color={kind === 'primary' ? C.accentInk : kind === 'danger' ? C.red : C.text} /> : null}
  <Text style={kind === 'primary' ? s.primaryText : kind === 'danger' ? s.dangerText : s.quietText}>{label}</Text>
</Pressable>;

/** "Trabalhando": the steps done (checked), the one under way (spinning), and what the person can do meanwhile. */
export function WorkCard({ steps = [], queued = false, color, onDetails, onStop }) {
  const done = steps.slice(0, -1), now = steps.at(-1);
  return <View style={s.card} accessibilityLabel={queued ? 'Na fila' : 'Trabalhando'}>
    {done.map(text => <View key={text} style={s.step}><View style={s.doneMark}><Icon name="check" size={13} color={C.accentInk} /></View><Text style={s.stepText} numberOfLines={1}>{text}</Text></View>)}
    <View style={s.step}>
      {queued ? <View style={s.ring}><Icon name="clock" size={18} color={C.muted} /></View> : <View style={s.ring}><ActivityIndicator size="small" color={color || C.accent} /></View>}
      <Text style={[s.stepText, s.stepNow]} numberOfLines={2}>{queued ? 'Na fila, começa em seguida' : now ? `${now}…`.replace(/……$/, '…') : 'Pensando…'}</Text>
    </View>
    {onDetails || onStop ? <View style={s.row}>
      {onDetails ? <Button label="Ver detalhes" onPress={onDetails} /> : null}
      {onStop ? <Button label="Parar" kind="danger" onPress={onStop} /> : null}
    </View> : null}
  </View>;
}

const TITLES = { 'memory.write': 'Guardar uma lembrança', 'task.create_item': 'Criar uma pendência', 'notify.user': 'Enviar uma notificação', 'sms.send': 'Enviar um SMS' };
/** An approval that sends something (an e-mail, a message, a post): its buttons say Enviar / Não enviar. */
export const sends = title => /^(enviar|mandar|responder|publicar|postar|encaminhar)\b/i.test(String(title || '').trim());

/**
 * "Posso enviar este e-mail?": the bot's question with what it will do. Editar asks what to change; the action is refused and the
 * change goes to the bot as the person's message, so it rewrites and asks again.
 */
export function ApprovalPrompt({ approval, onRespond, onEdit, busy }) {
  const [editing, setEditing] = useState(false); const [note, setNote] = useState('');
  const negotiation = approval.kind === 'negotiation';
  const title = approval.title || TITLES[approval.tool] || 'Executar uma ação';
  const send = sends(title);
  const summary = approval.summary ?? Object.values(approval.args || {}).filter(value => typeof value === 'string' && value).join('\n');
  const expires = approval.expiresAt ? new Date(approval.expiresAt) : null;
  return <View style={s.card}>
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <View style={s.shield}><Icon name="shield" size={20} color={C.amber} /></View>
      <Text style={[s.title, { flex: 1 }]}>{negotiation ? 'Posso aceitar esta proposta?' : `Posso ${title.replace(/^./, letter => letter.toLocaleLowerCase()).replace(/[.?!]+$/, '')}?`}</Text>
    </View>
    {summary ? <Text selectable style={s.body}>{summary}</Text> : null}
    {expires && !Number.isNaN(expires.getTime()) ? <Text style={s.hint}>{negotiation ? 'Vale até ' + expires.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Expira às ' + expires.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Nada acontece sem você.</Text> : null}
    {editing ? <View style={{ gap: 10 }}>
      <TextInput accessibilityLabel="O que mudar?" placeholder="O que mudar?" placeholderTextColor={C.faint} value={note} onChangeText={setNote} multiline autoFocus style={s.input} />
      <View style={s.row}>
        <Button label="Cancelar" onPress={() => { setEditing(false); setNote(''); }} disabled={busy} />
        <Button label="Pedir a mudança" kind="primary" disabled={busy || !note.trim()} onPress={() => onEdit(approval, note.trim())} />
      </View>
    </View> : <>
      <View style={s.row}>
        <Button label={busy ? 'Aguarde…' : negotiation ? 'Aceitar' : send ? 'Enviar' : 'Aprovar'} kind="primary" disabled={busy} onPress={() => onRespond(approval, true)} />
        {onEdit && !negotiation ? <Button label="Editar" disabled={busy} onPress={() => setEditing(true)} /> : null}
      </View>
      <Button label={send ? 'Não enviar' : 'Recusar'} kind="danger" wide disabled={busy} onPress={() => onRespond(approval, false)} />
      {approval.canAlways ? <Pressable accessibilityRole="button" accessibilityLabel="Sempre permitir" disabled={busy} onPress={() => onRespond(approval, true, true)} style={s.always}>
        <Icon name="shield" size={14} color={C.amber} /><Text style={s.alwaysText}>Sempre permitir</Text></Pressable> : null}
    </>}
  </View>;
}

/** "Adicionar", from the + of the composer: a grid of where a file comes from, then shortcuts that start a request. */
export function AttachSheet({ visible, onClose, grid = [], list = [] }) {
  const pick = item => { onClose(); item.onPress(); };
  return <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={s.backdrop}>
      <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={onClose} style={{ flex: 1 }} />
      <View style={s.sheet} accessibilityViewIsModal>
        <View style={s.grab} />
        <Text style={s.sheetTitle}>Adicionar</Text>
        {grid.length ? <View style={s.grid}>{grid.map(item => <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label} disabled={item.disabled} onPress={() => pick(item)}
          style={({ pressed }) => [s.tile, (pressed || item.disabled) && s.pressed]}><Icon name={item.icon} size={24} color={C.text} /><Text style={s.tileText}>{item.label}</Text></Pressable>)}</View> : null}
        {list.length ? <View style={s.list}>{list.map((item, index) => <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => pick(item)}
          style={({ pressed }) => [s.item, index && s.itemLine, pressed && s.pressed]}>
          <View style={s.itemIcon}><Icon name={item.icon} size={19} color={C.text} /></View>
          <View style={{ flex: 1 }}><Text style={s.itemText}>{item.label}</Text>{item.sub ? <Text style={s.itemSub}>{item.sub}</Text> : null}</View>
          <Icon name="right" size={16} color={C.faint} />
        </Pressable>)}</View> : null}
      </View>
    </View>
  </Modal>;
}

/** When the IA's plan comes back: the exhausted window's reset (the latest of them if more than one ran out), or the soonest one. */
export function limitReset(limits, provider, now = Date.now()) {
  const windows = (limits?.[provider]?.windows || []).filter(item => item.resetsAt && Date.parse(item.resetsAt) > now);
  if (!windows.length) return null;
  const out = windows.filter(item => item.used >= 99);
  const times = (out.length ? out : windows).map(item => Date.parse(item.resetsAt));
  return new Date(out.length ? Math.max(...times) : Math.min(...times)).toISOString();
}

export function resetText(iso, now = new Date()) {
  if (!iso) return '';
  const date = new Date(iso); const hour = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === now.toDateString() ? `Volta às ${hour}.` : `Volta em ${date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, às ${hour}.`;
}

/** Another connected IA's model to carry on with: the default model of the first other provider on offer. */
export function otherModel(models = [], connections = {}, provider) {
  const others = models.filter(item => (item.provider || 'codex') !== provider && connections?.[item.provider || 'codex']?.loggedIn !== false);
  const first = others[0]; if (!first) return null;
  const own = others.filter(item => (item.provider || 'codex') === (first.provider || 'codex'));
  const chosen = own.find(item => item.isDefault) || own[0];
  return { provider: chosen.provider || 'codex', model: chosen.model, reasoningEffort: chosen.defaultEffort ?? null };
}

/** "O limite do Claude acabou": when it comes back, and carrying on with another IA (as the bot's reserve) or waiting. */
export function LimitCard({ provider, resetsAt, other, onUse, onWait, busy }) {
  const back = resetText(resetsAt);
  return <View style={s.card}>
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <View style={[s.shield, { backgroundColor: C.red + '22' }]}><Icon name="clock" size={20} color={C.red} /></View>
      <Text style={[s.title, { flex: 1 }]}>O limite do {NAMES[provider] || 'IA'} acabou</Text>
    </View>
    <Text style={s.body}>{back ? back + ' ' : ''}{other ? 'Posso continuar de onde parei com outra IA.' : 'Conecte outra IA para continuar antes disso.'}</Text>
    <View style={s.row}>
      {other ? <Button label={busy ? 'Aguarde…' : `Usar ${NAMES[other.provider] || other.provider}`} kind="primary" disabled={busy} onPress={() => onUse(other)} /> : null}
      <Button label="Esperar" disabled={busy} onPress={onWait} />
    </View>
  </View>;
}
