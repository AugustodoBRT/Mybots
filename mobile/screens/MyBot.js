import { useEffect, useState } from 'react';
import { BackHandler, Text, View } from 'react-native';
import { useStore } from '../state/useStore';
import { selectHome } from '../state/store';
import { Avatar, claudeName } from '../components/shared';
import { botStateInfo } from '../mascot-state';
import { TopBar, RoundButton, Group, Pill, Note, Page } from '../components/kit';
import { VisualView, StyleView, BrainView, BotMemoryView, DiaryView, InitiativeView, UsageView } from '../components/MyBotViews';
import { FACE_COLORS, botColor } from '../../lib/mimo.mjs';
import { desktop } from '../desktop';
import { C, F, themed } from '../theme';

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  hero: { alignItems: 'center', paddingTop: 2, paddingBottom: 16 },
  name: { color: C.text, fontFamily: F.b, fontSize: 22, letterSpacing: -0.3, marginTop: 6 },
  since: { color: C.muted, fontFamily: F.m, fontSize: 13.5, marginTop: 2 }
}));

const PROVIDERS = { codex: 'ChatGPT (Codex)', claude: 'Claude', agy: 'Gemini (Antigravity)', opencode: 'opencode' };
const modelName = bot => bot.provider === 'claude' ? claudeName(bot.model) || 'Claude' : PROVIDERS[bot.provider] ? `${PROVIDERS[bot.provider]}${bot.model ? ` · ${bot.model}` : ''}` : bot.model || 'IA padrão';

function initiativeSummary(initiative) {
  if (!initiative) return 'Manhã e rondas';
  const parts = [];
  if (initiative.morningOn) parts.push('Manhã');
  if (initiative.roundsOn && initiative.rounds?.length) parts.push(`${initiative.rounds.length} ${initiative.rounds.length > 1 ? 'rondas' : 'ronda'}`);
  if (!parts.length) return initiative.diaryOn ? 'Só diário noturno' : 'Desligado';
  return parts.join(' e ');
}

/**
 * Meu bot (maquetes 37, 38, 41–43 e 58): o Chefe no centro com o bichinho animado e estado escrito,
 * seguido de Visual, Jeito de ser, Cérebro, Memória (tópicos + atalho), Diário, Iniciativa, Conectores e Uso.
 */
export function MyBotScreen({ onStyleSave, loadDiary, onMenu, menuDot, onNotifications, bellCount = 0, onProfile, onMemory, onOpenMap, onCanvas, onTeam, onUsage, onSettings, onCreateChief, call, reload, onAsk, onRefreshLimits, initialView = null }) {
  const data = useStore(selectHome);
  const [view, setView] = useState(initialView);
  const [meta, setMeta] = useState({ memoryCount: null, memoryPaused: false, diaryDay: undefined });

  useEffect(() => { if (initialView) setView(initialView); }, [initialView]);

  useEffect(() => {
    if (!view) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setView(null); return true; });
    return () => sub.remove();
  }, [view]);

  useEffect(() => {
    if (!data || view) return undefined;
    let live = true;
    const tasks = [
      typeof call === 'function' ? call('memory.get', {}).catch(() => null) : Promise.resolve(null),
      typeof loadDiary === 'function' ? Promise.resolve(loadDiary()).catch(() => null) : Promise.resolve(null)
    ];
    Promise.all(tasks).then(([mem, diary]) => {
      if (!live) return;
      const count = mem?.topics ? mem.topics.reduce((sum, t) => sum + (t.lines?.length || 0), 0) : null;
      setMeta({ memoryCount: count, memoryPaused: Boolean(mem?.paused), diaryDay: diary?.day || null });
    });
    return () => { live = false; };
  }, [Boolean(data), view, call, loadDiary]);

  if (!data) return null;
  const bots = (data.bots || []).filter(bot => !bot.deletedAt);
  const chief = bots.find(bot => bot.isChief);
  const bell = !desktop && onNotifications ? <RoundButton icon="bell" label={bellCount ? `Notificações, ${bellCount} ${bellCount === 1 ? 'pendência ou aviso' : 'pendências ou avisos'}` : 'Notificações'} count={bellCount} onPress={onNotifications} /> : null;
  const top = <TopBar title="Meu bot" left={<RoundButton icon="menu" label="Abrir o menu" onPress={onMenu} />} right={bell} />;

  if (!chief) {
    return <View style={s.screen}>{top}<Page>
      <View style={s.hero}>
        <Avatar bot={{ name: 'Chefe', color: 'green' }} size={160} mood="acenando" animated />
        <Text style={s.name}>Seu bot principal</Text>
      </View>
      <Note>O Chefe conversa com você, organiza os outros bots e te avisa do que importa.</Note>
      {onCreateChief ? <Pill icon="plus" title="Criar o meu bot" onPress={onCreateChief} disabled={!data.models?.length} style={{ marginTop: 12 }} /> : null}
    </Page></View>;
  }

  const active = Boolean(data.active?.includes(chief.id));
  if (view === 'visual') {
    return <VisualView chief={chief} active={active} call={call} reload={reload} onBack={() => setView(null)} />;
  }
  if (view === 'style') {
    return <StyleView chief={chief} styleLines={data.style || []} active={active} call={call} reload={reload} onStyleSave={onStyleSave} onBack={() => setView(null)} />;
  }
  if (view === 'brain') {
    return <BrainView chief={chief} data={data} active={active} call={call} reload={reload} onBack={() => setView(null)} />;
  }
  if (view === 'memory') {
    return <BotMemoryView chief={chief} call={call} onBack={() => setView(null)}
      onOpenMemory={onMemory ? () => { setView(null); onMemory(); } : null}
      onOpenMap={onOpenMap ? () => { setView(null); onOpenMap(); } : null} />;
  }
  if (view === 'diary') {
    return <DiaryView chief={chief} loadDiary={loadDiary} call={call} onBack={() => setView(null)} onAsk={onAsk} />;
  }
  if (view === 'initiative') {
    return <InitiativeView initiative={data.initiative} call={call} reload={reload} onBack={() => setView(null)} />;
  }
  if (view === 'usage') {
    return <UsageView data={data} onRefreshLimits={onRefreshLimits} onUsage={onUsage ? () => { setView(null); onUsage(); } : null} onBack={() => setView(null)} />;
  }

  const days = Math.max(1, Math.round((Date.now() - Date.parse(chief.createdAt || Date.now())) / 86400000));
  const status = botStateInfo(chief, data);
  const routines = (data.routines || []).filter(item => item.botId === chief.id && item.enabled).length;
  const others = bots.filter(bot => !bot.isChief).length;
  const hex = botColor(chief).toLowerCase();
  const colorName = FACE_COLORS.find(([c]) => c.toLowerCase() === hex)?.[1] || 'Personalizado';
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  const memorySub = meta.memoryPaused ? 'Pausada'
    : meta.memoryCount === null ? 'O que ele lembra de você'
    : meta.memoryCount === 1 ? '1 coisa lembrada'
    : meta.memoryCount > 1 ? `${meta.memoryCount} coisas lembradas`
    : 'Nenhuma lembrança ainda';

  const diarySub = meta.diaryDay === undefined ? 'O que aprendeu e o que prepara'
    : meta.diaryDay === yesterday ? 'Escrito ontem à noite'
    : meta.diaryDay ? `Escrito em ${new Date(meta.diaryDay + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
    : 'Ainda não escrito';

  const connectorsCount = (data.googleAccounts?.length || 0) + (data.accountServers?.length || 0);

  return <View style={s.screen}>{top}<Page>
    <View style={s.hero}>
      <Avatar bot={chief} size={156} state={status.state} animated />
      <Text style={s.name}>{chief.name}</Text>
      <Text style={s.since}>com você há {days} {days > 1 ? 'dias' : 'dia'} · {status.label}</Text>
    </View>

    <Group rows={[
      { icon: 'spark', title: 'Visual', sub: `Cor ${colorName} · nome e função`, onPress: () => setView('visual') },
      { icon: 'face', title: 'Jeito de ser', sub: chief.soul?.trim() || (data.style?.length ? data.style[0] : 'Personalidade e limites'), onPress: () => setView('style') },
      { icon: 'memory', title: 'Cérebro', sub: modelName(chief), onPress: () => setView('brain') },
      { icon: 'book', title: 'Memória', sub: memorySub, onPress: () => setView('memory') },
      loadDiary ? { icon: 'moon', title: 'Diário', sub: diarySub, onPress: () => setView('diary') } : null,
      { icon: 'bell', title: 'Quando ele fala primeiro', sub: initiativeSummary(data.initiative), onPress: () => setView('initiative') },
      { icon: 'globe', title: 'Conectores', sub: connectorsCount ? 'E-mail, agenda e acessos' : 'Contas Google e permissões', onPress: () => onProfile(chief, 'tools') }
    ]} />

    <Group style={{ marginTop: 12 }} rows={[
      { icon: 'activity', title: 'Uso e limites', sub: 'Quanto as IAs gastaram e limites da conta', onPress: () => setView('usage') },
      { icon: 'bolt', title: 'Rotinas', sub: routines ? `${routines} ${routines > 1 ? 'ligadas' : 'ligada'}` : 'Nenhuma ainda', onPress: () => onProfile(chief, 'routines') },
      { icon: 'users', title: 'Seus bots', sub: others ? `${others} além do ${chief.name}` : 'Crie especialistas para cada assunto', onPress: onTeam },
      onCanvas ? { icon: 'canvas', title: 'Canvas', sub: 'Cartões e arquivos que os bots montam', onPress: onCanvas } : null,
      { icon: 'settings', title: 'Ajustes', onPress: onSettings }
    ]} />
  </Page></View>;
}
