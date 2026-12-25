import { ActivityFeed, ApprovalHistory } from './Activity';
import { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { C, F, Icon, themed } from '../theme';
import { Avatar, ApprovalCard, IconButton, RoomFaces } from './shared';
import { desktop } from '../desktop';
import { botStateInfo } from '../mascot-state';
import { DecisionCard } from './Message';
import { Card, Note } from './kit';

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
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 2, marginHorizontal: 12, marginBottom: 10, padding: 4, borderRadius: 22, backgroundColor: C.surface },
  tab: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, borderRadius: 18 },
  tabOn: { backgroundColor: C.surface2 },
  tabText: { color: C.muted, fontFamily: F.s, fontSize: 12.5 },
  tabTextOn: { color: C.text },
  tabBadge: { minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: C.amber, alignItems: 'center', justifyContent: 'center' },
  tabBadgeText: { color: C.amberInk, fontFamily: F.b, fontSize: 10 },
  body: { paddingHorizontal: 14, paddingBottom: 24, gap: 10 },
  group: { backgroundColor: C.surface, borderRadius: 20, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10 },
  rowRule: { borderTopWidth: 1, borderTopColor: C.line },
  rowDot: { width: 7, height: 7, borderRadius: 4, marginTop: 6, backgroundColor: C.muted },
  rowText: { flex: 1, color: C.text, fontFamily: F.m, fontSize: 13, lineHeight: 18 },
  rowTime: { color: C.faint, fontFamily: F.m, fontSize: 11.5, marginTop: 2 },
  sectionLabel: { color: C.muted, fontFamily: F.s, fontSize: 12.5, marginTop: 6, marginLeft: 4 },
  questionCard: { paddingVertical: 14, gap: 4 },
  askBy: { color: C.muted, fontFamily: F.s, fontSize: 12 },
  askText: { color: C.text, fontFamily: F.s, fontSize: 14.5 },
  linkBtn: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 14 },
  linkText: { color: C.accent, fontFamily: F.s, fontSize: 13 },
  otherRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 10 },
  memKey: { color: C.text, fontFamily: F.s, fontSize: 13.5 },
  memText: { color: C.muted, fontFamily: F.m, fontSize: 12.5, lineHeight: 18, marginTop: 2 }
}));

const button = desktop ? 32 : 44;
const TASK_WORDS = { queued: 'na fila', running: 'trabalhando', waiting_approval: 'esperando você' };

/** Written status of a bot for the desktop right panel: trabalhando, esperando você, conectado (or dormindo). */
export function botPanelStatus(bot, data) {
  const info = botStateInfo(bot, data);
  const tones = { amber: C.amber, accent: C.accent, good: C.good, muted: C.muted };
  return { state: info.state, label: info.label, tone: tones[info.toneKey] || C.muted };
}

/**
 * Everything about a bot in one place: its mascot, name, written state and three tabs (Atividade, Aprovações, Perfil). On the
 * computer it is the window's right bar, where App.js opens and closes the profile (onProfile, onProfileClose); on the phone, the
 * sheet opened by tapping the bot. `profile` is what the Perfil tab shows (BotProfile) and `section` its open page, which takes the whole panel.
 */
export function DesktopBotPanel({ bot, room, data, call, profile, section, initialTab = 'activity', onClose, onProfile, onProfileClose, onBrowser, onPage, onRespond, approvalBusy, onOpen, onRoom }) {
  const [tab, setTab] = useState(initialTab);
  const current = !onProfile || room ? tab : profile ? 'profile' : tab === 'profile' ? 'activity' : tab;
  const pick = key => {
    if (key === 'profile' && onProfile && bot) { onProfile(bot); return; }
    setTab(key); if (profile) onProfileClose?.();
  };
  const [history, setHistory] = useState([]);
  const targetId = bot?.id || room?.id || null;
  const activityRevision = data?.activity?.[0]?.id;
  const includedHistory = data?.approvalHistory;
  useEffect(() => {
    if (current !== 'approvals' || includedHistory || typeof call !== 'function') return undefined;
    let live = true;
    call('approval.history', {}).then(items => { if (live) setHistory(items); }, () => {});
    return () => { live = false; };
  }, [current, includedHistory, call, activityRevision, data?.instanceId, data?.reset]);

  const bots = (data?.bots || []).filter(item => !item.deletedAt);
  const botOf = id => bots.find(item => item.id === id);
  const members = room ? (room.botIds || []).map(botOf).filter(Boolean) : [];
  const targetIds = new Set(bot ? [bot.id] : members.map(item => item.id));
  const targetNames = new Set(bot ? [bot.name] : members.map(item => item.name));

  if (!targetId) return null;
  if (section && profile && current === 'profile') return <View style={s.wrap}>{profile}</View>;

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

  const tabs = [
    ['activity', 'Atividade', 0],
    ['approvals', 'Aprovações', 0],
    ['profile', room ? 'Bots' : 'Perfil', 0]
  ];

  return <View style={s.wrap}>
    <View style={s.head}>
      <Text style={s.headLabel} numberOfLines={1}>{room ? 'Sala' : ''}</Text>
      {bot && onBrowser ? <IconButton icon="globe" label="Abrir navegador do bot" onPress={onBrowser} size={button} /> : null}
      <IconButton icon="close" label="Recolher painel do bot" onPress={onClose} size={button} />
    </View>

    <View style={s.hero}>
      {bot
        ? <Avatar bot={bot} size={100} state={status.state} animated />
        : <RoomFaces bots={members} size={44} />}
      <View style={s.nameRow}>
        <Text style={s.name} numberOfLines={1}>{bot ? bot.name : room.name}</Text>
        {bot?.isChief ? <View style={s.chiefTag}><Text style={s.chiefTagText}>Chefe</Text></View> : null}
      </View>
      <View style={s.statusRow}>
        <View style={[s.statusDot, { backgroundColor: status.tone }]} />
        <Text style={[s.statusText, { color: status.tone }]} numberOfLines={1}>{status.label}</Text>
      </View>
    </View>

    <View style={s.tabs} accessibilityRole="tablist">
      {tabs.map(([key, label, count]) => {
        const on = current === key;
        return <Pressable key={key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }}
          onPress={() => pick(key)} style={({ hovered }) => [s.tab, hovered && !on && { backgroundColor: C.surface2 + '88' }, on && s.tabOn]}>
          <Text style={[s.tabText, on && s.tabTextOn]} numberOfLines={1}>{label}</Text>
          {count > 0 ? <View style={s.tabBadge}><Text style={s.tabBadgeText}>{count}</Text></View> : null}
        </Pressable>;
      })}
    </View>

    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body}>
      {current === 'activity' ? <>
        {runningTasks.length ? <View style={s.group}>
          {runningTasks.map((task, idx) => <View key={task.id} style={[s.row, idx > 0 && s.rowRule]}>
            <View style={[s.rowDot, { backgroundColor: task.state === 'waiting_approval' ? C.amber : C.accent }]} />
            <Text style={s.rowText}>{room && botOf(task.bot_id) ? `${botOf(task.bot_id).name}: ` : ''}{TASK_WORDS[task.state]}</Text>
            <Text style={s.rowTime}>agora</Text>
          </View>)}
        </View> : null}
        <ActivityFeed call={call} waiting={data?.supervisorConnected === false} revision={`${data?.supervisorConnected}:${data?.activity?.[0]?.id}`} targetIds={targetIds} onOrigin={openOrigin} />
        {onPage ? <Pressable accessibilityRole="button" onPress={() => onPage('notifications')} style={s.linkBtn}>
          <Text style={s.linkText}>Ver atividade completa</Text>
        </Pressable> : null}
      </> : null}

      {current === 'approvals' ? <>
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

      {current === 'profile' && bot ? profile : null}

      {current === 'profile' && room ? <>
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
      </> : null}
    </ScrollView>
  </View>;
}
