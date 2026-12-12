import { useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { desktop } from '../desktop';
import { useStore } from '../state/useStore';
import { selectHome } from '../state/store';
import { canDraftWithChief, canOfferWeekly, ideaCatalog, offersFor } from '../state/ideas';
import { WEEK_MS, endOfLocalDay, isDismissed, readDismissals, saveDismissal } from '../state/dismissals';
import { Avatar, ApprovalCard, Notice, UpdateCard, ItemsByDeadline, greeting, offline } from '../components/shared';
import { DecisionCard } from '../components/Message';
import { TopBar, RoundButton, Heading, Card, Group, Pill, Note, Page } from '../components/kit';
import { C, F, Icon, themed } from '../theme';

const s = themed(() => ({
  hello: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 4, paddingTop: 4, paddingBottom: 6 },
  helloText: { color: C.text, fontFamily: F.b, fontSize: 23, letterSpacing: -0.2 },
  helloSub: { color: C.muted, fontFamily: F.m, fontSize: 14.5, marginTop: 1 },
  ask: { color: C.muted, fontFamily: F.s, fontSize: 12.5 },
  question: { color: C.text, fontFamily: F.s, fontSize: 15.5, marginTop: 3 },
  stop: { paddingHorizontal: 14, minHeight: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: C.surface2 },
  stopText: { color: C.red, fontFamily: F.b, fontSize: 13 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  allBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 44, paddingLeft: 10, paddingRight: 4, marginTop: 6 },
  allText: { color: C.accent, fontFamily: F.s, fontSize: 13.5 },
  switchBtn: { minWidth: 48, height: 44, justifyContent: 'center', alignItems: 'center' },
  switchRail: { width: 46, height: 28, borderRadius: 14, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.line, paddingHorizontal: 2, justifyContent: 'center' },
  switchKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.text }
}));

const MODE_WORDS = { now: 'Avisa na hora', round: 'Fica para a ronda', ignore: 'Nunca avisa' };
const hours = list => list.length > 1 ? `${list.slice(0, -1).join(', ')} e ${list.at(-1)}` : list[0];

/**
 * How the Chefe takes the initiative (stage 2): the morning summary, the rounds, the quiet hours and what it watches. The switches
 * change it here; times and new watches are asked in the conversation ("me avise quando a Marina escrever").
 */
function Initiative({ chief, value, onSet, onUnwatch, canAskChief }) {
  const [busy, setBusy] = useState(null), [error, setError] = useState('');
  const run = async (key, work) => { setBusy(key); setError(''); try { await work(); } catch (e) { setError(e?.message || 'Não consegui mudar agora.'); } finally { setBusy(null); } };
  const toggle = (key, label) => {
    const on = Boolean(value[key]), disabled = !onSet || busy === key;
    return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on, disabled }} disabled={disabled}
      onPress={() => run(key, () => onSet({ [key]: !on }))} style={({ pressed }) => [s.switchBtn, (pressed || disabled) && { opacity: 0.65 }]}>
      <View style={[s.switchRail, on && { backgroundColor: C.accent, borderColor: C.accent, alignItems: 'flex-end' }]}><View style={[s.switchKnob, on && { backgroundColor: C.accentInk }]} /></View>
    </Pressable>;
  };
  const watches = value.watch || [];
  return <>
    <Heading>{chief.name} de olho para você</Heading>
    <Group rows={[
      { key: 'm', icon: 'sun', title: 'Resumo da manhã', sub: `Às ${value.morning} · só fala se houver algo importante`, end: toggle('morningOn', 'Resumo da manhã') },
      { key: 'r', icon: 'refresh', title: 'Rondas', sub: `${hours(value.rounds)} · só fala se valer a pena`, end: toggle('roundsOn', 'Rondas') },
      { key: 'q', icon: 'moon', title: 'Silêncio', sub: `Das ${value.quiet[0]} às ${value.quiet[1]}: guarda para o resumo`, end: toggle('quietOn', 'Horário de silêncio') },
      ...watches.map(item => ({ key: item.id, icon: item.mode === 'ignore' ? 'close' : 'bell', title: item.what, sub: MODE_WORDS[item.mode],
        end: onUnwatch ? <Pressable accessibilityRole="button" accessibilityLabel={`Parar de vigiar ${item.what}`} hitSlop={8} disabled={busy === item.id} onPress={() => run(item.id, () => onUnwatch(item.id))} style={({ pressed }) => [s.stop, pressed && { opacity: 0.7 }]}><Text style={[s.stopText, { color: C.muted }]}>Tirar</Text></Pressable> : null }))
    ]} />
    {error ? <Text style={[s.helloSub, { color: C.red, fontSize: 13, marginTop: 6, marginLeft: 6 }]}>{error}</Text> : null}
    {canAskChief ? <Note style={{ marginTop: 4 }}>Para mudar horários ou vigiar algo, peça na conversa.</Note> : null}
  </>;
}

const TASK_WORDS = { queued: 'na fila', running: 'trabalhando', waiting_approval: 'esperando você' };
const GOAL_AREAS = { saude: 'Saúde', relacionamentos: 'Relacionamentos', financas: 'Finanças', carreira: 'Carreira', interesses: 'Interesses', produtividade: 'Produtividade', outra: 'Outra' };
const time = iso => new Date(iso).toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }).replace('.', '');

function SectionHead({ title, onAll, label }) {
  return <View style={s.sectionHead}>
    <Heading style={{ marginTop: 14, marginBottom: 8 }}>{title}</Heading>
    {onAll ? <Pressable accessibilityRole="button" accessibilityLabel={label || `Ver tudo: ${title}`} onPress={onAll}
      style={({ pressed }) => [s.allBtn, pressed && { opacity: 0.7 }]}>
      <Text style={s.allText}>Ver tudo</Text>
      <Icon name="right" size={14} color={C.accent} />
    </Pressable> : null}
  </View>;
}

/**
 * Hoje (redesign, stage 1 + menu enxuto): the day in one place, with what waits, tasks, deadlines, routines,
 * Metas, Feed and Ideias (at most 3 items per section, empty sections hidden).
 */
export function TodayScreen({ onInitiative, onUnwatch, onMenu, onNotifications, bellCount = 0, unreadNotices = 0, onRespond, approvalBusy, onCancelTask, onComplete, onRoutines, onGoals, onFeed, onIdeas, onDraft, onWeekly, onOpenChat, call, feedVersion = 0, initialFeed = null, error, onRetry, onLogs, onConnection, update, onUpdate, onUpdateDismiss }) {
  const data = useStore(selectHome);
  const [weekly, setWeekly] = useState(''); const [hidden, setHidden] = useState(() => readDismissals());
  const dismiss = (key, until) => setHidden(() => saveDismissal(key, until));
  const [feed, setFeed] = useState(initialFeed);
  useEffect(() => {
    if (initialFeed) { setFeed(initialFeed); return undefined; }
    if (typeof call !== 'function') return undefined;
    let live = true;
    call('feed.get', {}).then(value => { if (live && value) setFeed(value); }).catch(() => {});
    return () => { live = false; };
  }, [call, feedVersion, initialFeed]);
  if (!data) return null;
  const bots = (data.bots || []).filter(bot => !bot.deletedAt);
  const chief = bots.find(bot => bot.isChief);
  const botOf = id => bots.find(bot => bot.id === id);
  const decisions = data.decisions || [], approvals = data.approvals || [];
  const waiting = decisions.length + approvals.length;
  const tasks = (data.tasks || []).filter(task => TASK_WORDS[task.state]);
  const items = (data.pendingItems || []).filter(item => item.state === 'open');
  const routines = (data.routines || []).filter(item => item.enabled && item.nextRunAt && botOf(item.botId)).sort((a, b) => a.nextRunAt.localeCompare(b.nextRunAt));
  const activeGoals = (data.goals || []).filter(goal => !goal.completedAt);
  const feedPosts = (initialFeed || feed)?.posts || [];
  const ideaItems = onDraft ? [...offersFor(data), ...ideaCatalog(data).flatMap(cat => cat.ideas.map(idea => ({ ...idea, sub: idea.sub || cat.title })))] : [];
  const name = data.person?.name;
  const line = waiting ? `${waiting} ${waiting > 1 ? 'coisas esperam' : 'coisa espera'} você.` : tasks.length ? `${tasks.length} ${tasks.length > 1 ? 'trabalhos' : 'trabalho'} em andamento.` : items.length ? `${items.length} ${items.length > 1 ? 'pendências' : 'pendência'} na lista.` : 'Tudo em dia por aqui.';
  const activateWeekly = async () => { setWeekly('busy'); try { await onWeekly(); setWeekly('done'); } catch (e) { setWeekly(e?.message || 'Não consegui ativar.'); } };
  const showWeekly = onWeekly && chief && !isDismissed(hidden, 'weekly') && canOfferWeekly(data);
  const bellTotal = bellCount || unreadNotices;
  const hasAnything = waiting || tasks.length || items.length || routines.length || activeGoals.length || feedPosts.length || ideaItems.length;
  return <View style={{ flex: 1, backgroundColor: C.bg }}>
    <TopBar title="Hoje" left={<RoundButton icon="menu" label="Abrir o menu" onPress={onMenu} />}
      right={!desktop && onNotifications ? <RoundButton icon="bell" label={bellTotal ? `Notificações, ${bellTotal} ${bellTotal === 1 ? 'pendência ou aviso' : 'pendências ou avisos'}` : 'Notificações'} count={bellTotal} onPress={onNotifications} /> : null} />
    <Page>
      <Pressable accessibilityRole="button" accessibilityLabel={chief ? `Conversar com ${chief.name}` : 'Conversa'} onPress={onOpenChat} style={s.hello}>
        {chief ? <Avatar bot={chief} size={58} state={waiting ? 'waiting' : 'idle'} mood={waiting ? 'acenando' : undefined} animated={false} /> : null}
        <View style={{ flex: 1 }}><Text style={s.helloText}>{greeting()}{name ? `, ${name}` : ''}!</Text><Text style={s.helloSub}>{line}</Text></View>
      </Pressable>
      {error ? <Notice text={error} onRetry={onRetry} onLogs={onLogs} /> : null}
      {!data.connection?.loggedIn && !error && !isDismissed(hidden, 'login') ? <Notice text={data.connection?.message || 'Verificando as IAs…'} onRetry={onConnection} onDismiss={() => dismiss('login', endOfLocalDay())} /> : null}
      {update?.info?.available && !update.dismissed ? <UpdateCard update={update} onInstall={onUpdate} onDismiss={onUpdateDismiss} /> : null}

      {waiting ? <Heading>Esperando você</Heading> : null}
      {decisions.map(item => <Card key={item.id} style={{ paddingVertical: 14, marginBottom: 10 }}>
        <Text style={s.ask}>{item.bot || 'Bot'} pergunta</Text>
        <Text style={s.question}>{item.question}</Text>
        <DecisionCard decision={item} />
      </Card>)}
      {approvals.map(approval => <ApprovalCard key={approval.id} approval={approval} bot={botOf(approval.botId)} onRespond={onRespond} busy={approvalBusy === approval.id} />)}

      {tasks.length ? <>
        <SectionHead title="Fazendo agora" onAll={tasks.length > 3 ? onNotifications : null} label="Ver tudo: Fazendo agora" />
        <Group rows={tasks.slice(0, 3).map(task => { const bot = botOf(task.bot_id) || { name: 'Bot' }; return {
          key: task.id, title: bot.name, sub: offline(data, task.bot_id) ? 'esperando o computador' : TASK_WORDS[task.state],
          picture: <Avatar bot={bot} size={40} state={task.state === 'waiting_approval' ? 'waiting' : 'working'} animated={false} />,
          end: <Pressable accessibilityRole="button" accessibilityLabel={`Parar ${bot.name}`} onPress={() => onCancelTask(task.id)} style={({ pressed }) => [s.stop, pressed && { opacity: 0.7 }]}><Text style={s.stopText}>Parar</Text></Pressable> }; })} />
      </> : null}

      {items.length ? <><Heading>Prazos e pendências</Heading><ItemsByDeadline items={items} bots={bots} onComplete={onComplete} /></> : null}

      {routines.length ? <>
        <SectionHead title="Rotinas que vêm aí" onAll={routines.length > 3 ? onRoutines : null} label="Ver todas as rotinas" />
        <Group rows={routines.slice(0, 3).map(item => ({ key: item.id, icon: 'bolt', title: item.title, sub: `${time(item.nextRunAt)} · ${botOf(item.botId)?.name}`, onPress: onRoutines }))} />
      </> : null}

      {activeGoals.length ? <>
        <SectionHead title="Metas" onAll={onGoals} />
        <Group rows={activeGoals.slice(0, 3).map(goal => ({
          key: goal.id, icon: 'calendar', tint: C.accent, title: goal.title,
          sub: [GOAL_AREAS[goal.area], goal.progress, goal.nextStep && `Próximo passo: ${goal.nextStep}`].filter(Boolean).join(' · ') || 'Em andamento',
          subLines: 2, onPress: onGoals
        }))} />
      </> : null}

      {feedPosts.length ? <>
        <SectionHead title="Feed" onAll={onFeed} />
        <Group rows={feedPosts.slice(0, 3).map(post => ({
          key: post.id, icon: 'book', tint: C.accent, title: post.title,
          sub: `${post.topic} · ${post.text}`, subLines: 2, onPress: onFeed
        }))} />
      </> : null}

      {ideaItems.length ? <>
        <SectionHead title="Ideias" onAll={onIdeas} />
        <Group rows={ideaItems.slice(0, 3).map(item => ({
          key: item.title, icon: item.icon || 'spark', tint: C.accent, title: item.title,
          sub: item.sub, subLines: 1, onPress: () => onDraft(item.prompt)
        }))} />
      </> : null}

      {showWeekly ? <><Heading>Para começar</Heading>
        <Card style={{ paddingVertical: 14 }}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Icon name="calendar" size={22} color={C.accent} />
            <Text style={[s.question, { flex: 1, marginTop: 0 }]}>{weekly === 'done' ? 'Resumo semanal ativado' : 'Resumo da semana, todo domingo às 18h'}</Text></View>
          <Text style={[s.helloSub, { fontSize: 13.5, marginTop: 6 }]}>{weekly && !['busy', 'done'].includes(weekly) ? weekly : `${chief.name} conta o que cada bot fez, o que está pendente e o que precisa de você.`}</Text>
          {weekly === 'done' ? null : <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Pill title={weekly === 'busy' ? 'Ativando…' : 'Ativar'} disabled={weekly === 'busy'} onPress={activateWeekly} style={{ flex: 1 }} />
            <Pill ghost title="Agora não" onPress={() => dismiss('weekly', Date.now() + WEEK_MS)} style={{ flex: 1 }} /></View>}
        </Card></> : null}

      {chief && data.initiative ? <Initiative chief={chief} value={data.initiative} onSet={onInitiative} onUnwatch={onUnwatch} canAskChief={canDraftWithChief(data)} /> : null}

      {!hasAnything ? <Note style={{ marginTop: 18 }}>Quando um bot pedir sua decisão, começar um trabalho ou tiver um prazo, aparece aqui.</Note> : null}
    </Page>
  </View>;
}
