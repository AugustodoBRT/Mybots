import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Card, Group, Heading, Note, Page, Pill, RoundButton, Row, TopBar } from '../components/kit';
import { C, F, Icon, themed } from '../theme';
import { BOTTOM } from '../styles';

export const NEW_ROUTINE = 'Crie uma rotina: ';
export const editRoutine = title => `Muda a rotina “${title}” para `;

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingBottom: 34 },
  footer: { gap: 8, width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: Math.max(16, BOTTOM + 6), backgroundColor: C.bg },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexGrow: 1 },
  comment: { color: C.text, fontFamily: F.m, fontSize: 15, lineHeight: 23, paddingVertical: 14 },
  body: { color: C.muted, fontFamily: F.m, fontSize: 13, lineHeight: 20, paddingBottom: 12 },
  switch: { minWidth: 48, height: 44, justifyContent: 'center', alignItems: 'center' },
  rail: { width: 46, height: 28, borderRadius: 14, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.line, paddingHorizontal: 2, justifyContent: 'center' },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.text },
  error: { color: C.red },
  empty: { paddingVertical: 18, alignItems: 'center', gap: 10 },
  emptyTitle: { color: C.text, fontFamily: F.b, fontSize: 16, textAlign: 'center' },
  emptyNote: { textAlign: 'center', paddingHorizontal: 4 }
}));

function stamp(at, timeZone, near = true) {
  const value = new Date(at);
  const date = new Intl.DateTimeFormat('pt-BR', { timeZone, day: 'numeric', month: 'short' });
  const clock = new Intl.DateTimeFormat('pt-BR', { timeZone, hour: '2-digit', minute: '2-digit' }).format(value);
  if (near) {
    const localDay = new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' });
    if (localDay.format(value) === localDay.format(Date.now())) return `Hoje, ${clock}`;
    if (localDay.format(value) === localDay.format(Date.now() + 86400000)) return `Amanhã, ${clock}`;
  }
  return `${date.format(value)}, ${clock}`;
}

export function RoutineSwitch({ value, label, disabled, onPress }) {
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.switch, (pressed || disabled) && { opacity: 0.65 }]}>
    <View style={[s.rail, value && { backgroundColor: C.accent, borderColor: C.accent, alignItems: 'flex-end' }]}><View style={[s.knob, value && { backgroundColor: C.accentInk }]} /></View>
  </Pressable>;
}

function groupOf({ trigger }) {
  if (trigger.type === 'daily') return (trigger.days?.length ?? 7) === 7 ? 'Todo dia' : 'Toda semana';
  return { once: 'Uma vez', monthly: 'Todo mês', interval: 'Por intervalo', after: 'Em sequência', notification: 'Por notificação' }[trigger.type];
}

function Head({ title, onBack, onNew }) {
  return <TopBar title={title} left={onBack && <RoundButton icon="back" label="Voltar" onPress={onBack} />}
    right={onNew && <RoundButton icon="plus" label="Nova rotina" onPress={onNew} />} />;
}

function RoutineRun({ run, first, timeZone }) {
  const [open, setOpen] = useState(false);
  const state = { ok: ['check', C.good, 'Concluída'], error: ['alert', C.red, 'Falhou'], running: ['clock', C.muted, 'Em andamento'] }[run.state];
  return <View>
    <Row first={first} title={stamp(run.at, timeZone, false)} onPress={() => setOpen(value => !value)}
      sub={`${state[2]}${run.delayed ? ' com atraso' : ''}${!open && run.summary ? ` · ${run.summary}` : ''}`}
      end={<Icon name={state[0]} size={18} color={state[1]} />} />
    {open && <Text selectable style={s.body}>{run.summary}</Text>}
  </View>;
}

function RoutineDetail({ item, bot, timeZone, onBack, onDraft, call, mutate, busy, error, notice }) {
  const [runs, setRuns] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [remove, setRemove] = useState(false);
  useEffect(() => {
    let current = true;
    call('routine.runs', { id: item.id }).then(value => { if (current) { setRuns(value); setLoadError(''); } }, e => { if (current) setLoadError(e.message); });
    return () => { current = false; };
  }, [item.id, item.lastRunAt, item.lastResult, call]);
  const reminder = item.kind === 'reminder';
  const finished = item.trigger.type === 'once' && !item.nextRunAt && Boolean(item.lastRunAt);
  return <View style={s.screen}>
    <Head title={item.title} onBack={onBack} />
    <Page tabs={false} style={s.content}>
      <Note>{item.label}</Note>
      <Group rows={[
        { icon: 'check', title: finished ? 'Encerrada' : item.enabled ? 'Ligada' : 'Pausada', end: finished ? null : <RoutineSwitch label={`Ativar ${item.title}`} value={item.enabled} disabled={busy} onPress={() => mutate('routine.update', item.id, { enabled: !item.enabled })} /> },
        { icon: reminder ? 'bell' : 'bolt', title: bot?.name || 'Bot', sub: [reminder ? 'Lembrete sem IA' : item.skill ? 'Habilidade sem IA' : 'Tarefa do bot',
          item.executor === 'phone' ? 'Celular' : item.executor === 'computer' ? 'Computador' : null].filter(Boolean).join(' · ') },
        { icon: 'shield', title: 'Aprovações', sub: reminder ? 'Só entrega o lembrete' : 'O bot segue as permissões de cada ação' },
        { icon: 'bell', title: 'Notificar', end: <RoutineSwitch label="Notificar" value={item.notify !== false} disabled={busy} onPress={() => mutate('routine.preferences', item.id, { notify: item.notify === false })} /> },
        { icon: 'moon', title: 'Mesmo no silêncio', sub: reminder ? 'Entrega o lembrete no horário' : 'Permite avisos no horário de silêncio', end: <RoutineSwitch label="Mesmo no silêncio" value={Boolean(item.evenQuiet)} disabled={busy} onPress={() => mutate('routine.preferences', item.id, { evenQuiet: !item.evenQuiet })} /> }
      ]} />
      <Heading>{reminder ? 'O que lembrar' : 'O que ele faz'}</Heading>
      <Card><Text selectable style={s.comment}>{item.instructions}</Text></Card>
      <Heading>Últimas execuções</Heading>
      {runs?.length ? <Card>{runs.map((run, index) => <RoutineRun key={run.id} run={run} first={index === 0} timeZone={timeZone} />)}</Card>
        : <Note style={loadError ? s.error : null}>{loadError || (runs ? 'Ainda não foi executada.' : 'Carregando histórico…')}</Note>}
    </Page>
    <View style={s.footer}>
      {(error || notice) ? <Note style={error ? s.error : null}>{error || notice}</Note> : null}
      {remove ? <>
        <Note>Apagar “{item.title}” e suas próximas execuções?</Note>
        <View style={s.pair}><Pill ghost title="Cancelar" onPress={() => setRemove(false)} style={s.action} />
          <Pill ghost color={C.red} title="Apagar rotina" disabled={busy} onPress={async () => { if (await mutate('routine.delete', item.id)) onBack(); }} style={s.action} /></View>
      </> : <>
        <Pill title="Executar agora" icon="play" disabled={busy} onPress={() => mutate('routine.run', item.id)} />
        <View style={s.pair}><Pill ghost title="Editar na conversa" disabled={!onDraft} onPress={() => onDraft(editRoutine(item.title))} style={s.action} />
          <Pill ghost title="Apagar" color={C.red} onPress={() => setRemove(true)} style={s.action} /></View>
      </>}
    </View>
  </View>;
}

export function RoutinesScreen({ routines = [], bots = [], timeZone, selected, onSelect, onClose, onDraft, call, reload }) {
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const rows = routines.filter(item => bots.some(bot => bot.id === item.botId && !bot.deletedAt));
  const upcoming = rows.filter(item => item.enabled && item.nextRunAt).sort((a, b) => (a.effectiveRunAt || a.nextRunAt).localeCompare(b.effectiveRunAt || b.nextRunAt)).slice(0, 4);
  const groups = ['Todo dia', 'Toda semana', 'Todo mês', 'Uma vez', 'Por intervalo', 'Em sequência', 'Por notificação'];
  const botOf = item => bots.find(bot => bot.id === item.botId);
  const open = id => { setError(''); setNotice(''); onSelect(id); };
  const mutate = async (method, id, params = {}) => {
    if (pending) return false;
    setPending(id); setError(''); setNotice('');
    try {
      const answer = await call(method, { id, ...params });
      if (method === 'routine.run') setNotice(answer.requested ? 'O pedido vai rodar no aparelho responsável quando ele sincronizar.' : 'Execução iniciada. Veja o resultado na conversa.');
      await reload?.();
      return true;
    } catch (e) { setError(e.message); return false; }
    finally { setPending(null); }
  };
  const item = rows.find(entry => entry.id === selected);
  if (item) return <RoutineDetail key={item.id} item={item} bot={botOf(item)} timeZone={timeZone} call={call} onBack={() => open(null)}
    onDraft={onDraft} mutate={mutate} busy={Boolean(pending)} error={error} notice={notice} />;

  return <View style={s.screen}>
    <Head title="Rotinas" onBack={onClose} onNew={onDraft && (() => onDraft(NEW_ROUTINE))} />
    <Page tabs={false} style={s.content}>
      {error ? <Note style={s.error}>{error}</Note> : null}
      {upcoming.length ? <>
        <Heading>Próximas execuções</Heading>
        <Group rows={upcoming.map(item => ({ key: item.id, icon: 'clock', title: item.title, sub: stamp(item.effectiveRunAt || item.nextRunAt, timeZone), onPress: () => open(item.id) }))} />
      </> : null}
      {groups.map(group => {
        const entries = rows.filter(item => groupOf(item) === group);
        if (!entries.length) return null;
        return <View key={group}><Heading>{group}</Heading><Card>{entries.map((item, index) => {
          const finished = item.trigger.type === 'once' && !item.nextRunAt && Boolean(item.lastRunAt);
          const summary = `${item.label} · ${botOf(item).name}${item.lastRunAt ? `\nÚltima: ${stamp(item.lastRunAt, timeZone, false)}` : ''}${item.lastResult ? ` · ${item.lastResult}` : ''}`;
          return <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: index ? 1 : 0, borderTopColor: C.line }}>
            <View style={{ flex: 1 }}><Row first icon={item.kind === 'reminder' ? 'bell' : 'bolt'} title={item.title} sub={summary} subLines={3} onPress={() => open(item.id)} end={null} /></View>
            {finished ? <Icon name="check" size={18} color={C.good} /> : <RoutineSwitch value={item.enabled} label={`Ativar ${item.title}`} disabled={Boolean(pending)} onPress={() => mutate('routine.update', item.id, { enabled: !item.enabled })} />}
          </View>;
        })}</Card></View>;
      })}
      {!rows.length ? <Card style={s.empty}>
        <Icon name="bolt" size={26} color={C.accent} />
        <Text style={s.emptyTitle}>Nenhuma rotina ainda</Text>
        <Note style={s.emptyNote}>Crie conversando. Experimente “todo dia útil às 7h me diga o tempo”.</Note>
        {onDraft ? <Pill title="Criar rotina" onPress={() => onDraft(NEW_ROUTINE)} /> : null}
      </Card> : <Note>Crie conversando. Experimente “todo dia útil às 7h me diga o tempo”.</Note>}
    </Page>
  </View>;
}

export function RoutinesSheet({ visible, onClose, selected, onSelect, ...props }) {
  return <Modal visible={visible} animationType="slide" onRequestClose={selected ? () => onSelect(null) : onClose}>
    {visible && <RoutinesScreen {...props} selected={selected} onSelect={onSelect} onClose={onClose} />}
  </Modal>;
}
