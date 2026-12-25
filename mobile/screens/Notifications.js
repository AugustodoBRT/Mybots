import { PressScale } from '../components/Motion';
import { MotionRows } from '../components/MotionRows';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { desktop } from '../desktop';
import { C, F, Icon, themed } from '../theme';
import { ApprovalCard, Avatar } from '../components/shared';
import { DecisionCard } from '../components/Message';
import { ActivityFeed, ApprovalHistory } from '../components/Activity';
import { Card, Heading, LoadingCard, Note, Page, Pill, RoundButton, TopBar } from '../components/kit';

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  filters: { flexDirection: 'row', gap: 8, paddingBottom: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 56, paddingHorizontal: 14, borderRadius: 22, backgroundColor: C.surface2 },
  chipOn: { backgroundColor: C.accent },
  chipText: { color: C.text, fontFamily: F.s, fontSize: 13.5 },
  chipTextOn: { color: C.accentInk },
  chipCount: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent + '26' },
  chipCountOn: { backgroundColor: C.accentInk + '22' },
  chipCountText: { color: C.accent, fontFamily: F.b, fontSize: 11 },
  chipCountTextOn: { color: C.accentInk },
  card: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 11, minHeight: 56 },
  moreBtn: { width: 56, height: 56, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginTop: -6, marginRight: -6 },
  menuBox: { marginTop: 8, borderRadius: 16, backgroundColor: C.surface2, overflow: 'hidden' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 14 },
  menuRule: { borderTopWidth: 1, borderTopColor: C.line },
  menuText: { color: C.text, fontFamily: F.s, fontSize: 13.5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { flex: 1, color: C.text, fontFamily: F.s, fontSize: 17, lineHeight: 23 },
  ask: { color: C.muted, fontFamily: F.s, fontSize: 12.5 },
  question: { color: C.text, fontFamily: F.s, fontSize: 15.5, marginTop: 3 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent },
  body: { color: C.text2, fontFamily: F.m, fontSize: 13.5, lineHeight: 19, marginTop: 2 },
  status: { color: C.muted, fontFamily: F.m, fontSize: 12, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 10 },
  pill: { minHeight: 56, borderRadius: 22, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  pillPrimary: { backgroundColor: C.accent },
  pillText: { color: C.text, fontFamily: F.s, fontSize: 13 },
  pillPrimaryText: { color: C.accentInk },
  replyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10 },
  replyInput: { flex: 1, minHeight: 56, borderRadius: 22, paddingHorizontal: 14, backgroundColor: C.surface2, color: C.text, fontFamily: F.m, fontSize: 13.5 },
  empty: { paddingVertical: 28, alignItems: 'center', gap: 8 }
}));

export function noticeTimeLabel(iso, now = Date.now()) {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diff = Math.max(0, now - ts);
  if (diff < 60_000) return 'agora';
  if (diff < 3_600_000) return `há ${Math.floor(diff / 60_000)} min`;
  const nowDate = new Date(now);
  const date = new Date(ts);
  if (date.toDateString() === nowDate.toDateString()) return `há ${Math.floor(diff / 3_600_000)} h`;
  const yesterday = new Date(now - 86_400_000);
  if (date.toDateString() === yesterday.toDateString()) return 'ontem';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function filterNotices(items = [], botId = null) {
  if (!botId) return items;
  return items.filter(item => item.botId === botId);
}

// Older notices wait behind a button, so "O que foi feito" is never at the end of a long list.
const NOTICES_SHOWN = 8;

/**
 * Sino único (maquete 25 + Aprovações + Atividade):
 * "Precisa de você" (aprovações e decisões) primeiro, depois "Avisos" e "O que foi feito".
 */
export function NotificationsScreen({ data = {}, call, version = 0, onBack, onOpenBot, onOpenNotice, onRespond, approvalBusy = null, onOrigin, phoneCard, initialItems = null, initialFilter = null }) {
  const [items, setItems] = useState(() => initialItems || []);
  const [loading, setLoading] = useState(!initialItems && Boolean(call));
  const [filter, setFilter] = useState(initialFilter);
  const [busyId, setBusyId] = useState(null);
  const [replyOpen, setReplyOpen] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [menuOpen, setMenuOpen] = useState(null);
  const [error, setError] = useState('');
  const [allNotices, setAllNotices] = useState(false);

  useEffect(() => {
    if (!call || initialItems) return undefined;
    let alive = true;
    call('notices.list', { limit: 150 })
      .then(result => { if (alive && Array.isArray(result?.items)) setItems(result.items); })
      .catch(failure => { if (alive) setError(failure?.message || 'Não consegui carregar as notificações.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [call, version, Boolean(initialItems)]);

  const bots = (data?.bots || []).filter(bot => !bot.deletedAt);
  const botOf = item => bots.find(bot => bot.id === item.botId) || {
    id: item.botId,
    name: item.botName || 'MyBots',
    face: item.mascot?.color ? { color: '#' + item.mascot.color } : undefined
  };

  const botFilters = useMemo(() => {
    const map = new Map();
    const ensure = (id, name) => {
      if (!id) return null;
      if (!map.has(id)) map.set(id, { id, name: name || 'Bot', unread: 0, total: 0 });
      return map.get(id);
    };
    for (const item of items) {
      const entry = ensure(item.botId, botOf(item).name);
      if (!entry) continue;
      entry.total++;
      if (!item.readAt) entry.unread++;
    }
    for (const approval of data?.approvals || []) {
      const owner = bots.find(b => b.id === approval.botId);
      const entry = ensure(approval.botId, owner?.name);
      if (entry) entry.total++;
    }
    return [...map.values()];
  }, [items, bots, data?.approvals]);

  const filterName = filter ? bots.find(b => b.id === filter)?.name : null;
  const decisions = useMemo(() => (data?.decisions || []).filter(item => !filter || item.botId === filter || (filterName && item.bot === filterName)), [data?.decisions, filter, filterName]);
  const approvals = useMemo(() => (data?.approvals || []).filter(item => !filter || item.botId === filter), [data?.approvals, filter]);
  const approvalIds = useMemo(() => new Set(approvals.map(a => a.id)), [approvals]);

  const shown = useMemo(() => filterNotices(items, filter), [items, filter]);
  const pendingApprovalNotices = useMemo(() => shown.filter(item => item.approvalId && item.actionHash && item.approvalState === 'pending' && !approvalIds.has(item.approvalId)), [shown, approvalIds]);
  const noticeList = useMemo(() => shown.filter(item => !(item.approvalId && item.actionHash && item.approvalState === 'pending')), [shown]);

  const unreadTotal = useMemo(() => items.filter(item => !item.readAt).length, [items]);
  const unreadShown = useMemo(() => shown.filter(item => !item.readAt).length, [shown]);

  const markReadLocal = ids => {
    const stamp = new Date().toISOString();
    const set = new Set(ids);
    setItems(old => old.map(item => (set.has(item.id) && !item.readAt ? { ...item, readAt: stamp } : item)));
  };

  const markOne = async id => {
    setError('');
    if (call) {
      try { await call('notices.read', { id }); }
      catch (failure) { setError(failure?.message || 'Não consegui marcar como lida.'); return; }
    }
    markReadLocal([id]);
  };

  const markAll = async () => {
    setError('');
    const targetIds = shown.filter(item => !item.readAt).map(item => item.id);
    if (!targetIds.length) return;
    if (call) {
      try { await call('notices.read', filter ? { botId: filter } : { all: true }); }
      catch (failure) { setError(failure?.message || 'Não consegui marcar tudo como lido.'); return; }
    }
    markReadLocal(targetIds);
  };

  const openNotice = async item => {
    if (!item.readAt) await markOne(item.id);
    if (onOpenNotice) onOpenNotice(item); else if (item.botId && onOpenBot) onOpenBot(item.botId);
  };

  const answerApproval = async (item, approved) => {
    setBusyId(item.id);
    setError('');
    try {
      if (onRespond) {
        await onRespond({ id: item.approvalId, actionHash: item.actionHash, botId: item.botId }, approved);
      } else if (call) {
        await call('approval.respond', { approvalId: item.approvalId, actionHash: item.actionHash, approved, always: false });
      }
      setItems(old => old.map(entry => entry.id === item.id ? { ...entry, approvalState: approved ? 'consumed' : 'denied', readAt: entry.readAt || new Date().toISOString() } : entry));
    } catch (failure) {
      setError(failure?.message || 'Não consegui responder agora.');
    } finally {
      setBusyId(null);
    }
  };

  const sendReply = async item => {
    const clean = replyText.trim();
    if (!clean || !item.botId) return;
    setBusyId(item.id);
    setError('');
    try {
      if (call) {
        const requestId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
        await call('notices.reply', { id: item.id, requestId, text: clean });
      }
      setReplyOpen(null);
      setReplyText('');
      await markOne(item.id);
    } catch (failure) {
      setError(failure?.message || 'Não consegui enviar a resposta.');
    } finally {
      setBusyId(null);
    }
  };

  const answered = (data?.approvalHistory || []).filter(item => !filter || item.botId === filter).slice(0, 10);
  const activeFilterName = botFilters.find(entry => entry.id === filter)?.name;
  const hasWaiting = decisions.length > 0 || approvals.length > 0 || pendingApprovalNotices.length > 0;
  const waitingTotal = decisions.length + approvals.length + pendingApprovalNotices.length;
  const subParts = [
    waitingTotal ? `${waitingTotal} esperando você` : '',
    unreadTotal ? `${unreadTotal} ${unreadTotal === 1 ? 'não lida' : 'não lidas'}` : ''
  ].filter(Boolean);

  const renderNoticeCard = item => {
    const bot = botOf(item);
    const pendingApproval = Boolean(item.approvalId && item.actionHash && item.approvalState === 'pending');
    const unread = !item.readAt;
    const when = noticeTimeLabel(item.createdAt);
    const header = when ? `${item.title || bot.name} · ${when}` : (item.title || bot.name);
    const approvalInfo = item.actionHash ? (
      pendingApproval ? (item.expiresLabel || 'Aguardando sua aprovação')
        : item.approvalState === 'consumed' ? 'Aprovada'
          : item.approvalState === 'denied' ? 'Recusada'
            : 'Expirada'
    ) : null;
    const canOpen = Boolean((item.botId || item.roomId) && (onOpenNotice || onOpenBot));
    const hasMenu = unread || canOpen;
    return <View key={item.id} style={s.card}>
      <View style={s.row}>
        <PressScale
          accessibilityRole={canOpen ? 'button' : undefined}
          accessibilityLabel={canOpen ? `Abrir ${bot.name}` : undefined}
          disabled={!canOpen}
          onPress={canOpen ? () => { setMenuOpen(null); return openNotice(item); } : undefined}
          style={({ pressed }) => [s.rowMain, pressed && canOpen && { opacity: 0.72 }]}>
          <Avatar bot={bot} size={38} animated={false} state={pendingApproval ? 'waiting' : 'idle'} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={s.metaRow}>
              <Text style={s.title} numberOfLines={2}>{header}</Text>
              {unread ? <View accessibilityLabel="Não lida" style={s.dot} /> : null}
            </View>
            {item.text ? <Text style={s.body} numberOfLines={3}>{item.text}</Text> : null}
            {approvalInfo ? <Text style={[s.status, pendingApproval && { color: C.amber }]}>{approvalInfo}</Text> : null}
            {item.silent && !approvalInfo ? <Text style={s.status}>Chegou no silêncio</Text> : null}
          </View>
        </PressScale>
        {hasMenu ? <PressScale
          accessibilityRole="button"
          accessibilityLabel={`Mais opções de ${bot.name}`}
          accessibilityState={{ expanded: menuOpen === item.id }}
          onPress={() => setMenuOpen(old => old === item.id ? null : item.id)}
          style={({ pressed }) => [s.moreBtn, pressed && { opacity: 0.7 }]}>
          <Icon name="more" size={18} color={C.muted} />
        </PressScale> : null}
      </View>

      {menuOpen === item.id ? <View style={s.menuBox}>
        {canOpen ? <PressScale accessibilityRole="menuitem" accessibilityLabel={`Abrir conversa com ${bot.name}`}
          onPress={() => { setMenuOpen(null); return openNotice(item); }} style={s.menuItem}>
          <Icon name="chat" size={16} color={C.text} />
          <Text style={s.menuText}>Abrir conversa</Text>
        </PressScale> : null}
        {unread ? <PressScale accessibilityRole="menuitem" accessibilityLabel={`Marcar aviso de ${bot.name} como lido`}
          onPress={() => { setMenuOpen(null); return markOne(item.id); }} style={[s.menuItem, canOpen && s.menuRule]}>
          <Icon name="check" size={16} color={C.accent} />
          <Text style={s.menuText}>Marcar como lida</Text>
        </PressScale> : null}
      </View> : null}

      {replyOpen === item.id ? <View style={s.replyRow}>
        <TextInput
          accessibilityLabel={`Responder para ${bot.name}`}
          value={replyText}
          onChangeText={setReplyText}
          placeholder={`Responder para ${bot.name}…`}
          placeholderTextColor={C.faint}
          editable={busyId !== item.id}
          onSubmitEditing={() => sendReply(item)}
          style={s.replyInput}
        />
        <PressScale accessibilityRole="button" accessibilityLabel="Enviar resposta" disabled={busyId === item.id || !replyText.trim()}
          onPress={() => sendReply(item)} style={[s.pill, s.pillPrimary, (!replyText.trim() || busyId === item.id) && { opacity: 0.45 }]}>
          <Text style={[s.pillText, s.pillPrimaryText]}>Enviar</Text>
        </PressScale>
        <PressScale accessibilityRole="button" accessibilityLabel="Cancelar resposta" onPress={() => { setReplyOpen(null); setReplyText(''); }} style={s.pill}>
          <Text style={s.pillText}>Cancelar</Text>
        </PressScale>
      </View> : (pendingApproval || (item.canReply && item.botId)) ? <View style={s.actions}>
        {pendingApproval ? <>
          <PressScale accessibilityRole="button" accessibilityLabel={`Aprovar ${item.title || bot.name}`} disabled={busyId === item.id}
            onPress={() => answerApproval(item, true)} style={[s.pill, s.pillPrimary, busyId === item.id && { opacity: 0.5 }]}>
            <Text style={[s.pillText, s.pillPrimaryText]}>Aprovar</Text>
          </PressScale>
          <PressScale accessibilityRole="button" accessibilityLabel={`Recusar ${item.title || bot.name}`} disabled={busyId === item.id}
            onPress={() => answerApproval(item, false)} style={[s.pill, busyId === item.id && { opacity: 0.5 }]}>
            <Text style={s.pillText}>Recusar</Text>
          </PressScale>
        </> : null}
        {!pendingApproval && item.canReply && item.botId ? <PressScale accessibilityRole="button" accessibilityLabel={`Responder ${bot.name}`}
          onPress={() => { setMenuOpen(null); setReplyOpen(item.id); setReplyText(''); }} style={s.pill}>
          <Text style={s.pillText}>Responder</Text>
        </PressScale> : null}
      </View> : null}
    </View>;
  };

  const emptyCard = <Card style={s.empty}>
    <Icon name="bell" size={28} color={C.muted} />
    <Text style={[s.title, { textAlign: 'center', flex: 0 }]}>
      {activeFilterName ? `Nenhum aviso de ${activeFilterName}` : 'Tudo em dia por aqui'}
    </Text>
    <Note style={{ paddingVertical: 0 }}>
      Quando um bot pedir sua aprovação, mandar um aviso ou concluir uma tarefa, aparece aqui.
    </Note>
  </Card>;

  return <View style={s.screen}>
    <TopBar prominent
      title="Notificações"
      sub={subParts.length ? subParts.join(' · ') : 'Tudo lido'}
      left={desktop && !onBack ? null : onBack ? <RoundButton icon="back" label="Voltar" onPress={onBack} /> : null}
      right={unreadShown ? <RoundButton icon="check" label="Marcar tudo como lido" onPress={markAll} /> : null}
    />
    <Page tabs={false}>
      {botFilters.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
        <PressScale accessibilityRole="button" accessibilityLabel="Filtrar por todos os bots" accessibilityState={{ selected: !filter }}
          onPress={() => setFilter(null)} style={[s.chip, !filter && s.chipOn]}>
          <Text style={[s.chipText, !filter && s.chipTextOn]}>Todos</Text>
          {unreadTotal ? <View style={[s.chipCount, !filter && s.chipCountOn]}>
            <Text style={[s.chipCountText, !filter && s.chipCountTextOn]}>{unreadTotal}</Text>
          </View> : null}
        </PressScale>
        {botFilters.map(entry => {
          const on = filter === entry.id;
          return <PressScale key={entry.id} accessibilityRole="button" accessibilityLabel={`Filtrar por ${entry.name}`} accessibilityState={{ selected: on }}
            onPress={() => setFilter(on ? null : entry.id)} style={[s.chip, on && s.chipOn]}>
            <Text style={[s.chipText, on && s.chipTextOn]}>{entry.name}</Text>
            {entry.unread ? <View style={[s.chipCount, on && s.chipCountOn]}>
              <Text style={[s.chipCountText, on && s.chipCountTextOn]}>{entry.unread}</Text>
            </View> : null}
          </PressScale>;
        })}
      </ScrollView> : null}

      {error ? <Note style={{ color: C.red, textAlign: 'left', paddingHorizontal: 4 }}>{error}</Note> : null}

      {loading ? <LoadingCard label="Carregando notificações…" /> : null}

      {hasWaiting ? <>
        <Heading>Precisa de você</Heading>
        {decisions.map(item => <Card key={item.id} style={{ paddingVertical: 14, marginBottom: 10 }}>
          <Text style={s.ask}>{item.bot || 'Bot'} pergunta</Text>
          <Text style={s.question}>{item.question}</Text>
          <DecisionCard decision={item} />
        </Card>)}
        {approvals.map(approval => <ApprovalCard key={approval.id} approval={approval} bot={bots.find(b => b.id === approval.botId)} onRespond={onRespond} busy={approvalBusy === approval.id} />)}
        <MotionRows rows={pendingApprovalNotices.map(item => ({ ...item, key: item.id }))} render={renderNoticeCard} />
      </> : null}

      {!loading && noticeList.length ? <>
        <Heading>Avisos</Heading>
        <MotionRows rows={(allNotices ? noticeList : noticeList.slice(0, NOTICES_SHOWN)).map(item => ({ ...item, key: item.id }))} render={renderNoticeCard} />
        {!allNotices && noticeList.length > NOTICES_SHOWN ? <Pill ghost title={`Ver os ${noticeList.length} avisos`} onPress={() => setAllNotices(true)} /> : null}
      </> : null}

      {phoneCard}
      {!initialItems && call ? <ActivityFeed call={call} revision={data?.activity?.[0]?.id} onOrigin={onOrigin}
        filterBotId={filter || ''} emptyNote={false} heading="O que foi feito"
        empty={!loading && !hasWaiting && !noticeList.length && !phoneCard ? emptyCard : null} />
        : (!loading && !hasWaiting && !noticeList.length && !phoneCard ? emptyCard : null)}
      {answered.length ? <ApprovalHistory heading="Aprovações respondidas" items={answered} bots={bots} onOrigin={onOrigin} /> : null}
    </Page>
  </View>;
}
