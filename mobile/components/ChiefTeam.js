import { useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useStore } from '../state/useStore';
import { teamStatus, delegationCards, directDelegations } from '../state/chief-home';
import { C, F, Icon, themed } from '../theme';
import { Avatar } from './shared';
import { desktop } from '../desktop';

const s = themed(() => ({
  bar: { paddingHorizontal: 16, paddingVertical: 7, borderBottomWidth: 1, borderColor: C.line, gap: 4 },
  link: { paddingVertical: 5, flexDirection: 'row', gap: 8, alignItems: 'center' },
  status: { color: C.text2, fontFamily: F.m, fontSize: 13, flexShrink: 1 },
  approval: { color: C.amber, fontFamily: F.b, fontSize: 13 },
  card: { backgroundColor: desktop ? C.surface2 : C.surface, borderWidth: desktop ? 1 : 0, borderColor: C.line, borderRadius: desktop ? 12 : 20, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  room: { color: C.muted, fontSize: 12, fontFamily: F.m }
}));

const selectStatus = ({ data }) => data && ({ bots: data.bots.map(({ id }) => ({ id })), approvals: data.approvals, active: data.active, presence: data.presence, pendingItems: data.pendingItems, timeZone: data.timeZone });
export function ChiefStatus({ excludeBotId = null, onTeam, onApprovals }) {
  const data = useStore(selectStatus);
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer); }, []);
  if (!data) return null;
  const { working, soon } = teamStatus({ ...data, active: data.active?.filter(id => id !== excludeBotId) }, now);
  const otherApprovals = (data.approvals || []).filter(item => !excludeBotId || item.botId !== excludeBotId);
  if (otherApprovals.length) {
    return <View style={s.bar}>
      <Pressable accessibilityRole="button" onPress={onApprovals || onTeam} style={s.link}>
        <Icon name="shield" size={15} color={C.amber} />
        <Text style={s.approval}>Revisar {otherApprovals.length} {otherApprovals.length === 1 ? 'aprovação' : 'aprovações'}</Text>
      </Pressable>
    </View>;
  }
  const status = [working && working + ' trabalhando', soon && soon + (soon === 1 ? ' pendência' : ' pendências') + ' com prazo próximo'].filter(Boolean).join(' · ');
  return status ? <View style={s.bar}>
    <Pressable accessibilityRole="button" onPress={onTeam} style={s.link}><Text style={s.status}>{status}</Text><Icon name="right" size={14} color={C.muted} /></Pressable>
  </View> : null;
}

// Only what happened after the last message of the conversation: once the person writes or the Chefe answers, the cards go away.
export function DelegationCards({ onRoom, since = '' }) {
  const all = useStore(delegationCards);
  const cards = all.filter(card => card.at > since);
  return cards.length ? <View style={{ gap: 6 }}>{cards.map(card => <Pressable key={card.id} accessibilityRole="button" onPress={() => onRoom(card.roomId)} style={s.card}>
    <Icon name="bots" size={18} color={C.accent} /><View style={{ flex: 1 }}><Text style={s.status}>{card.label}</Text><Text style={s.room}>{card.room}</Text></View><Icon name="right" size={15} color={C.muted} />
  </Pressable>)}</View> : null;
}

export function DirectDelegationCards({ onBot }) {
  const groups = useStore(directDelegations);
  // Only who is still working stays at the end; who finished is a row of the conversation (finishedTeam) and goes up with it.
  const pending = groups.filter(group => !group.finished);
  if (!pending.length) return null;
  return <View style={{ gap: 6 }}>{pending.map(group =>
    <DirectDelegationCard key={group.id} group={group} onBot={onBot} />)}</View>;
}

export function DirectDelegationCard({ group, onBot }) {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { if (group.finished) setExpanded(false); }, [group.finished]);
  if (group.finished && !expanded) return <Pressable accessibilityRole="button" accessibilityState={{ expanded: false }}
    onPress={() => group.tasks.length === 1 ? onBot(group.tasks[0].botId) : setExpanded(true)} style={s.card}>
    <Icon name="bots" size={16} color={C.accent} />
    <Text numberOfLines={1} style={[s.status, { flex: 1 }]}>{group.summary}</Text>
    <Icon name={group.tasks.length === 1 ? 'right' : 'down'} size={14} color={C.muted} />
  </Pressable>;
  return <View style={[s.card, { flexDirection: 'column', alignItems: 'stretch' }]}>
    {group.finished ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: true }} onPress={() => setExpanded(false)}>
      <Text numberOfLines={1} style={s.status}>{group.summary}</Text>
    </Pressable> : null}
    {group.tasks.map(task => <Pressable key={task.id} accessibilityRole="button" accessibilityLabel={`Conversar com ${task.bot.name}. ${task.status}`}
      onPress={() => onBot(task.botId)} style={s.link}>
      <Avatar bot={task.bot} animated={false} size={32} state={task.state === 'running' ? 'working' : 'idle'} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={s.status}>{task.bot.name} · {task.status}</Text>
        <Text numberOfLines={1} style={s.room}>{task.text}</Text>
      </View>
      <Icon name="right" size={14} color={C.muted} />
    </Pressable>)}
  </View>;
}
