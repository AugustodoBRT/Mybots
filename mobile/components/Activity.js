import { useEffect, useRef, useState } from 'react';
import { View, ScrollView, Text, Pressable } from 'react-native';
import { C, F, themed } from '../theme';
import { ApprovalDetails } from './shared';
import { Card, Heading, LoadingCard, Note, Pill, Row } from './kit';
import { dayLabel } from './Motion';
import { ACTIVITY_TYPES, groupActivity } from '../activity-text';

const s = themed(() => ({
  tabText: { fontFamily: F.s, fontSize: 13, color: C.text, textAlign: 'center' },
  filter: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  filterBtn: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14, borderRadius: 22 },
  detail: { gap: 8, paddingVertical: 12 },
  body: { color: C.text, fontFamily: F.m, fontSize: 14, lineHeight: 21 },
  muted: { color: C.muted, fontFamily: F.m, fontSize: 13 }
}));

const time = iso => iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
const date = iso => iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '';
const status = item => ({ consumed: item.always ? 'Permitido sempre' : 'Aprovado uma vez', denied: 'Recusado', expired: 'Expirou', cancelled: 'Cancelado' })[item.state];

export function ApprovalHistory({ items = [], bots = [], onOrigin, heading = 'Histórico' }) {
  const [expanded, setExpanded] = useState(null);
  return <>
    <Heading>{heading}</Heading>
    {items.length ? <Card>{items.map((item, index) => {
      const bot = bots.find(entry => entry.id === item.botId)?.name;
      const sub = [status(item), bot, date(item.resolvedAt || item.createdAt), time(item.resolvedAt || item.createdAt)].filter(Boolean).join(' · ');
      return <View key={item.id}>
        <Row first={index === 0} icon="shield" title={item.title || 'Pedido de aprovação'} sub={sub} onPress={() => setExpanded(expanded === item.id ? null : item.id)} />
        {expanded === item.id ? <View style={s.detail}>
          <ApprovalDetails approval={item} />
          {onOrigin && (item.roomId || item.botId) ? <Pill ghost icon="chat" title="Abrir conversa" onPress={() => onOrigin(item)} /> : null}
        </View> : null}
      </View>;
    })}</Card> : <Note>Os pedidos respondidos e expirados aparecem aqui.</Note>}
  </>;
}

export function ActivityFeed({ call, revision, onOrigin, bots = [], targetIds, filterBotId = '', emptyNote = true, heading = null, empty = null, waiting = false }) {
  const [state, setState] = useState({ entries: null, error: false });
  const [retry, setRetry] = useState(0);
  const [botId, setBot] = useState('');
  const [type, setType] = useState('');
  const [expanded, setExpanded] = useState(null);
  const fetchTimeline = useRef(call);
  fetchTimeline.current = call;
  useEffect(() => {
    if (!fetchTimeline.current) return undefined;
    let current = true;
    fetchTimeline.current('activity.timeline').then(entries => {
      if (current) setState({ entries: Array.isArray(entries) ? entries : [], error: false });
    }).catch(() => {
      if (current) setState(previous => ({ ...previous, error: true }));
    });
    return () => { current = false; };
  }, [revision, retry]);

  const entries = (Array.isArray(state.entries) ? state.entries : []).filter(item => !targetIds || targetIds.has(item.botId));
  const types = Object.entries(ACTIVITY_TYPES).filter(([key]) => entries.some(item => item.type === key));
  const groups = groupActivity(entries, filterBotId || botId, type);
  return <>
    {state.error && !waiting ? <><Note>Não consegui atualizar a atividade.</Note><Pill ghost title="Tentar de novo" onPress={() => setRetry(value => value + 1)} /></> : null}
    {heading && groups.length ? <Heading>{heading}</Heading> : null}
    {!targetIds && !filterBotId && (bots.length > 1 || types.length > 1) ? <>
      {bots.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filter} keyboardShouldPersistTaps="handled">
        <Filter label="Todos os bots" selected={!botId} onPress={() => setBot('')} />
        {bots.map(bot => <Filter key={bot.id} label={bot.name} selected={botId === bot.id} onPress={() => setBot(bot.id)} />)}
      </ScrollView> : null}
      {types.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filter} keyboardShouldPersistTaps="handled">
        <Filter label="Todos os tipos" selected={!type} onPress={() => setType('')} />
        {types.map(([key, label]) => <Filter key={key} label={label} selected={type === key} onPress={() => setType(key)} />)}
      </ScrollView> : null}
    </> : null}
    {groups.map(group => <View key={group.day}>
      <Heading>{dayLabel(group.at)}</Heading>
      <Card>{group.rows.map((item, index) => {
        const last = item.entries.at(-1);
        return <View key={item.id}>
          <Row first={index === 0} icon={item.icon} title={item.title}
            sub={last === item || time(last.at) === time(item.at) ? time(item.at) : `${time(last.at)}–${time(item.at)}`}
            onPress={() => setExpanded(expanded === item.id ? null : item.id)} />
          {expanded === item.id ? <View style={s.detail}>
            {item.entries.map(event => <Text key={event.id} selectable style={s.body}>{time(event.at)} · {event.detail || event.action}</Text>)}
            {onOrigin && (item.taskId || item.roomId) ? <Pill ghost icon="chat" title="Abrir conversa de origem" onPress={() => onOrigin(item)} /> : null}
          </View> : null}
        </View>;
      })}</Card>
    </View>)}
    {!state.error && !groups.length ? (state.entries === null ? (emptyNote ? <LoadingCard label="Carregando atividade…" /> : empty) : (empty || (emptyNote ? <Note>{botId || filterBotId || type ? 'Nenhuma ação com esses filtros.' : 'As ações dos seus bots aparecem aqui.'}</Note> : null))) : null}
  </>;
}

function Filter({ label, selected, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress}
    style={({ pressed }) => [s.filterBtn, { backgroundColor: selected ? C.accent : C.surface }, pressed && { opacity: 0.75 }]}>
    <Text numberOfLines={1} style={[s.tabText, selected && { color: C.accentInk }]}>{label}</Text>
  </Pressable>;
}
