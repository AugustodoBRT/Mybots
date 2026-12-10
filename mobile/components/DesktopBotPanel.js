import { ActivityFeed, ApprovalHistory } from './Activity';
import { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { C, F, Icon, themed } from '../theme';
import { Avatar, ApprovalCard, IconButton, RoomFaces, findModel, offline } from './shared';
import { DecisionCard } from './Message';
import { Card, Note, Pill } from './kit';

const s = themed(() => ({
  wrap: { flex: 1, backgroundColor: C.bg2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 },
  headLabel: { flex: 1, color: C.muted, fontFamily: F.s, fontSize: 12.5, paddingLeft: 4 },
  hero: { alignItems: 'center', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 14, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap', justifyContent: 'center' },
  name: { color: C.text, fontFamily: F.b, fontSize: 19, letterSpacing: -0.3 },
  chiefTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: C.accent + '20' },
  chiefTagText: { color: C.accent, fontFamily: F.b, fontSize: 11 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontFamily: F.s, fontSize: 12.5 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 4, marginHorizontal: 14, marginBottom: 10, padding: 4, borderRadius: 22, backgroundColor: C.surface },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 18 },
  tabOn: { backgroundColor: C.surface2 },
  tabText: { color: C.muted, fontFamily: F.s, fontSize: 12.5 },
  tabTextOn: { color: C.text },
  tabBadge: { minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: C.amber, alignItems: 'center', justifyContent: 'center' },
  tabBadgeText: { color: C.amberInk, fontFamily: F.b, fontSize: 10 },
  body: { paddingHorizontal: 14, paddingBottom: 24, gap: 10 },
  dayTitle: { color: C.muted, fontFamily: F.s, fontSize: 12.5, marginTop: 6, marginLeft: 4 },
  group: { backgroundColor: C.surface, borderRadius: 20, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10 },
  rowRule: { borderTopWidth: 1, borderTopColor: C.line },
  rowDot: { width: 7, height: 7, borderRadius: 4, marginTop: 6, backgroundColor: C.muted },
  rowText: { flex: 1, color: C.text, fontFamily: F.m, fontSize: 13, lineHeight: 18 },
  rowTime: { color: C.faint, fontFamily: F.m, fontSize: 11.5, marginTop: 2 },
  sectionLabel: { color: C.muted, fontFamily: F.s, fontSize: 12.5, marginTop: 6, marginLeft: 4 },
  cardBody: { color: C.text, fontFamily: F.r, fontSize: 13.5, lineHeight: 20 },
  cardMeta: { color: C.muted, fontFamily: F.m, fontSize: 12, marginTop: 6 },
  questionCard: { paddingVertical: 14, gap: 4 },
  askBy: { color: C.muted, fontFamily: F.s, fontSize: 12 },
  askText: { color: C.text, fontFamily: F.s, fontSize: 14.5 },
  linkBtn: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 14 },
  linkText: { color: C.accent, fontFamily: F.s, fontSize: 13 },
  empty: { color: C.muted, fontFamily: F.m, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingVertical: 18, paddingHorizontal: 12 },
  otherRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  memKey: { color: C.text, fontFamily: F.s, fontSize: 13.5 },
  memText: { color: C.muted, fontFamily: F.m, fontSize: 12.5, lineHeight: 18, marginTop: 2 }
}));

const TASK_WORDS = { queued: 'na fila', running: 'trabalhando', waiting_approval: 'esperando você' };

/** Written status of a bot for the desktop right panel: trabalhando, esperando você, conectado (or dormindo). */
export function botPanelStatus(bot, data) {
  if (!bot) return { state: 'idle', label: 'conectado', tone: C.good };
  const waiting = Boolean(
    data?.approvals?.some(item => item.botId === bot.id) ||
    data?.decisions?.some(item => item.botId === bot.id || item.bot === bot.name)
  );
  const working = Boolean(data?.active?.includes(bot.id));
  const asleep = offline(data, bot.id);
  if (waiting) return { state: 'waiting', label: 'esperando você', tone: C.amber };
  if (asleep) return { state: 'sleeping', label: working ? 'esperando o computador' : 'dormindo', tone: C.muted };
  if (working) return { state: 'working', label: 'trabalhando', tone: C.accent };
  return { state: 'idle', label: 'conectado', tone: C.good };
}

function dayLabel(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recente';
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (date.toDateString() === today.toDateString()) return 'Hoje';
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}



/**
 * Right collapsible panel on desktop (Muse web style): bot mascot, name, written state,
 * and three tabs: Atividade, Aprovações and Identidade.
 */
export function DesktopBotPanel({ bot, room, data, call, onClose, onProfile, onBrowser, onPage, onRespond, approvalBusy, onOpen, onRoom }) {
  const [tab, setTab] = useState('activity');
  const [identity, setIdentity] = useState({ botId: null, memories: [], paused: false });
  const [history, setHistory] = useState([]);
  const targetId = bot?.id || room?.id || null;
  const activityRevision = data?.activity?.[0]?.id;
  const includedHistory = data?.approvalHistory;
  useEffect(() => {
    if (tab !== 'approvals' || includedHistory || typeof call !== 'function') return undefined;
    let live = true;
    call('approval.history', {}).then(items => { if (live) setHistory(items); }, () => {});
    return () => { live = false; };
  }, [tab, includedHistory, call, activityRevision, data?.instanceId, data?.reset]);

  const bots = (data?.bots || []).filter(item => !item.deletedAt);
  const botOf = id => bots.find(item => item.id === id);
  const members = room ? (room.botIds || []).map(botOf).filter(Boolean) : [];
  const targetIds = new Set(bot ? [bot.id] : members.map(item => item.id));
  const targetNames = new Set(bot ? [bot.name] : members.map(item => item.name));

  // Load the topics this bot uses when Identidade is open.
  useEffect(() => {
    if (!bot?.id || tab !== 'identity' || typeof call !== 'function') return undefined;
    let live = true;
    call('bot.profile', { botId: bot.id }).then(profile => {
      if (live) setIdentity({ botId: bot.id, memories: profile.memories || [], paused: profile.memoryPaused });
    }, () => {});
    return () => { live = false; };
  }, [bot?.id, tab, call]);

  if (!targetId) return null;

  const status = bot
    ? botPanelStatus(bot, data)
    : (() => {
        const anyWaiting = members.some(m => botPanelStatus(m, data).state === 'waiting');
        const anyWorking = Boolean(room?.active?.length);
        return anyWaiting
          ? { state: 'waiting', label: 'esperando você', tone: C.amber }
          : anyWorking
            ? { state: 'working', label: 'trabalhando', tone: C.accent }
            : { state: 'idle', label: 'conectado', tone: C.good };
      })();

  const pendingApprovals = (data?.approvals || []).filter(item => targetIds.has(item.botId));
  const pendingDecisions = (data?.decisions || []).filter(item => targetIds.has(item.botId) || targetNames.has(item.bot));
  const waitingCount = pendingApprovals.length + pendingDecisions.length;
  const otherApprovals = (data?.approvals || []).filter(item => !targetIds.has(item.botId));

  const approvalHistory = (includedHistory || history).filter(item => targetIds.has(item.botId));
  const openOrigin = item => {
    if (item.roomId) onRoom?.(item.roomId);
    else if (item.botId) onOpen?.(item.botId);
  };

  const runningTasks = (data?.tasks || []).filter(task => targetIds.has(task.bot_id) && TASK_WORDS[task.state]);
  const modelInfo = bot ? findModel(data?.models || [], bot.model ? bot : data?.defaultSelection) : null;
  const shownMemories = identity.botId === bot?.id ? identity.memories : [];

  const tabs = [
    ['activity', 'Atividade', 0],
    ['approvals', 'Aprovações', waitingCount],
    ['identity', 'Identidade', 0]
  ];

  return <View style={s.wrap}>
    <View style={s.head}>
      <Text style={s.headLabel} numberOfLines={1}>{room ? 'Sala' : 'Painel do bot'}</Text>
      {bot && onBrowser ? <IconButton icon="globe" label="Abrir navegador do bot" onPress={onBrowser} size={32} /> : null}
      {bot && onProfile ? <IconButton icon="edit" label={`Editar perfil de ${bot.name}`} onPress={() => onProfile(bot)} size={32} /> : null}
      <IconButton icon="close" label="Recolher painel do bot" onPress={onClose} size={32} />
    </View>

    <View style={s.hero}>
      {bot
        ? <Avatar bot={bot} size={84} state={status.state} animated={status.state !== 'sleeping'} />
        : <RoomFaces bots={members} size={44} />}
      <View style={s.nameRow}>
        <Text style={s.name} numberOfLines={1}>{bot ? bot.name : room.name}</Text>
        {bot?.isChief ? <View style={s.chiefTag}><Text style={s.chiefTagText}>Chefe</Text></View> : null}
      </View>
      <View style={s.statusRow}>
        <View style={[s.statusDot, { backgroundColor: status.tone }]} />
        <Text style={[s.statusText, { color: status.tone }]}>{status.label}</Text>
      </View>
    </View>

    <View style={s.tabs} accessibilityRole="tablist">
      {tabs.map(([key, label, count]) => {
        const on = tab === key;
        return <Pressable key={key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }}
          onPress={() => setTab(key)} style={({ hovered }) => [s.tab, hovered && !on && { backgroundColor: C.surface2 + '88' }, on && s.tabOn]}>
          <Text style={[s.tabText, on && s.tabTextOn]} numberOfLines={1}>{label}</Text>
          {count > 0 ? <View style={s.tabBadge}><Text style={s.tabBadgeText}>{count}</Text></View> : null}
        </Pressable>;
      })}
    </View>

    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body}>
      {tab === 'activity' ? <>
        {runningTasks.length ? <View style={s.group}>
          {runningTasks.map((task, idx) => <View key={task.id} style={[s.row, idx > 0 && s.rowRule]}>
            <View style={[s.rowDot, { backgroundColor: task.state === 'waiting_approval' ? C.amber : C.accent }]} />
            <Text style={s.rowText}>{room && botOf(task.bot_id) ? `${botOf(task.bot_id).name}: ` : ''}{TASK_WORDS[task.state]}</Text>
            <Text style={s.rowTime}>agora</Text>
          </View>)}
        </View> : null}
        <ActivityFeed call={call} revision={data?.activity?.[0]?.id} targetIds={targetIds} onOrigin={openOrigin} />
        {onPage ? <Pressable accessibilityRole="button" onPress={() => onPage('activity')} style={s.linkBtn}>
          <Text style={s.linkText}>Ver atividade completa</Text>
        </Pressable> : null}
      </> : null}

      {tab === 'approvals' ? <>
        {pendingDecisions.map(item => <Card key={item.id} style={s.questionCard}>
          <Text style={s.askBy}>{item.bot || bot?.name || 'Bot'} pergunta</Text>
          <Text style={s.askText}>{item.question}</Text>
          <DecisionCard decision={item} />
        </Card>)}
        {pendingApprovals.map(approval => <ApprovalCard key={approval.id} approval={approval} bot={botOf(approval.botId) || bot} onRespond={onRespond} busy={approvalBusy === approval.id} />)}
        {!waitingCount ? <Note>Nenhum pedido esperando sua decisão agora.</Note> : null}
        {otherApprovals.length ? <>
          <Text style={s.sectionLabel}>Em outros bots</Text>
          <View style={s.group}>
            {otherApprovals.map((approval, idx) => {
              const owner = botOf(approval.botId);
              return <Pressable key={approval.id} accessibilityRole="button" onPress={() => owner && onOpen?.(owner.id)} style={[s.otherRow, idx > 0 && s.rowRule]}>
                <Avatar bot={owner || { name: 'Bot' }} size={30} state="waiting" animated={false} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.memKey} numberOfLines={1}>{owner?.name || 'Bot'}</Text>
                  <Text style={s.memText} numberOfLines={1}>{approval.title || approval.summary || 'Precisa da sua aprovação'}</Text>
                </View>
                <Icon name="right" size={15} color={C.muted} />
              </Pressable>;
            })}
          </View>
        </> : null}
        <ApprovalHistory items={approvalHistory} bots={data?.bots} onOrigin={openOrigin} />
      </> : null}

      {tab === 'identity' ? <>
        {bot ? <>
          <Text style={s.sectionLabel}>O que ele faz</Text>
          <Card style={{ paddingVertical: 14 }}>
            <Text style={s.cardBody}>{bot.instructions?.trim() || 'Nenhuma descrição definida ainda.'}</Text>
            {modelInfo ? <Text style={s.cardMeta}>Inteligência: {modelInfo.displayName}</Text> : null}
          </Card>
          <Text style={s.sectionLabel}>Jeito e limites</Text>
          <Card style={{ paddingVertical: 12 }}>
            <Text style={s.cardBody}>{bot.soul || 'Nenhum jeito definido no perfil.'}</Text>
            {bot.isChief ? <>
              <Text style={s.sectionLabel}>O seu jeito</Text>
              {(data?.style || []).map(line => <Text key={line} style={s.cardMeta}>{line}</Text>)}
            </> : null}
          </Card>
          <Text style={s.sectionLabel}>Memória</Text>
          {shownMemories.length ? <View style={s.group}>
            {shownMemories.slice(0, 8).map((item, idx) => <View key={item.id || item.key} style={[{ paddingVertical: 10 }, idx > 0 && s.rowRule]}>
              <Text style={s.memKey}>{item.key}</Text>
              <Text style={s.memText}>{item.text}</Text>
            </View>)}
          </View> : null}
          {!shownMemories.length ? <Card style={{ paddingVertical: 12 }}><Text style={s.cardMeta}>{identity.paused ? 'A memória está pausada.' : 'Nenhuma lembrança guardada ainda.'}</Text></Card> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            {onProfile ? <Pill ghost title="Editar perfil" onPress={() => onProfile(bot)} style={{ flex: 1 }} /> : null}
            {onPage ? <Pill ghost title="Abrir Memória" onPress={() => onPage('memory')} style={{ flex: 1 }} /> : null}
          </View>
        </> : <>
          <Text style={s.sectionLabel}>Bots nesta sala</Text>
          <View style={s.group}>
            {members.map((member, idx) => <Pressable key={member.id} accessibilityRole="button" onPress={() => onOpen?.(member.id)} style={[s.otherRow, idx > 0 && s.rowRule]}>
              <Avatar bot={member} size={34} animated={false} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.memKey} numberOfLines={1}>{member.name}</Text>
                <Text style={s.memText} numberOfLines={1}>{member.instructions?.trim() || 'Sem descrição'}</Text>
              </View>
              <Icon name="right" size={15} color={C.muted} />
            </Pressable>)}
          </View>
        </>}
      </> : null}
    </ScrollView>
  </View>;
}
