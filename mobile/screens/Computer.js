import { useEffect, useState } from 'react';
import { BackHandler, Pressable, Text, View } from 'react-native';
import { useStore } from '../state/useStore';
import { selectHome } from '../state/store';
import { Avatar, offline, seenText } from '../components/shared';
import { PcUpdate } from '../components/PcUpdate';
import { TopBar, RoundButton, Heading, Group, Chip, Pill, Page, Note } from '../components/kit';
import { ScreenArtwork, ControlView, DocumentOpenView, FilesView, BrowserView, JobsView, PasswordsView, PairView } from '../components/ComputerViews';
import { C, F, Icon, themed } from '../theme';
import { desktop } from '../desktop';

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingVertical: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  pcName: { flex: 1, color: C.text, fontFamily: F.b, fontSize: 15 },
  pcState: { color: C.muted, fontFamily: F.m, fontSize: 13.5 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  tile: { flexBasis: '47%', flexGrow: 1, backgroundColor: C.surface, borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, gap: 5 },
  square: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  tileTitle: { color: C.text, fontFamily: F.b, fontSize: 14.5, marginTop: 2 },
  tileSub: { color: C.muted, fontFamily: F.m, fontSize: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }
}));

const ASKS = [
  ['Bloquear a tela', 'Bloqueie a tela do computador'],
  ['Abrir o projeto', 'Abra o meu projeto no computador'],
  ['Mandar um arquivo', 'Me mande um arquivo do computador'],
  ['O que está rodando?', 'O que está rodando no computador?']
];

/**
 * Computador (maquetes 30–36 e 57): visão geral do PC pareado (ou da própria janela do PC), prévia, controle,
 * documentos/arquivos, navegador dos bots, trabalhos em segundo plano, senhas e pareamento.
 */
export function ComputerScreen({ onMenu, onNotifications, bellCount = 0, call, reload, remote, pcLink, pcVia, setupBusy, setupError, pairPc, forgetPc, useComputerOnly, onAsk, onOpenBot, onFileAction, fileBusy, fileNote, allowShare = false }) {
  const data = useStore(selectHome);
  const [view, setView] = useState(null);
  const [openFile, setOpenFile] = useState(null);
  const [summary, setSummary] = useState({ files: null, jobs: null });

  const back = () => {
    if (openFile) { setOpenFile(null); return true; }
    if (view) { setView(null); return true; }
    return false;
  };

  useEffect(() => {
    if (!view && !openFile) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  }, [view, openFile]);

  useEffect(() => {
    if (!data || view || typeof call !== 'function') return undefined;
    let live = true;
    Promise.allSettled([
      call('library.files', { kind: 'all', limit: 30 }),
      call('jobs.list', {})
    ]).then(([filesRes, jobsRes]) => {
      if (!live) return;
      const files = filesRes.status === 'fulfilled' ? (filesRes.value?.files?.length ?? 0) : null;
      const running = jobsRes.status === 'fulfilled' ? (jobsRes.value?.jobs || []).filter(j => j.state === 'running').length : null;
      setSummary({ files, jobs: running });
    });
    return () => { live = false; };
  }, [Boolean(data), view, call]);

  if (!data) return null;

  const computer = data.computer;
  const node = (data.nodes || []).find(item => item.id === computer?.id);
  const onDesktop = Boolean(desktop || data.deviceKind === 'computer');
  const paired = onDesktop || remote || computer?.paired;
  const online = onDesktop ? true : remote ? data.supervisorConnected !== false : computer?.state === 'online';
  const connecting = !onDesktop && !remote && computer?.state === 'connecting';

  const computerName = onDesktop
    ? (computer?.name || data.device || 'Este computador')
    : remote ? (pcLink?.target?.name || 'Seu computador')
    : computer?.paired ? computer.name : 'Nenhum computador';

  const stateLabel = !paired ? 'não conectado'
    : online ? 'ligado'
    : connecting ? 'procurando…'
    : `desligado${node?.lastSeen ? ` · ${seenText(node, true)}` : ''}`;

  const dotColor = online ? C.accent : connecting ? C.amber : C.muted;
  const chief = (data.bots || []).find(bot => bot.isChief && !bot.deletedAt);
  const chiefName = chief?.name || 'Chefe';
  const bots = (data.bots || []).filter(bot => !bot.deletedAt && (bot.home === 'pc' || bot.home === 'any'));
  const browserTabs = Object.keys(data.browser?.pages || {}).length;
  const runningJobs = summary.jobs !== null ? summary.jobs : (data.tasks || []).filter(t => ['queued', 'running', 'waiting_approval'].includes(t.state)).length;

  const openDocument = file => { setOpenFile(file); setView('file'); };

  if (view === 'file' && openFile) {
    return <DocumentOpenView file={openFile} call={call} onBack={() => { setOpenFile(null); setView('files'); }} onAsk={onAsk}
      onFileAction={onFileAction} fileBusy={fileBusy} fileNote={fileNote} allowShare={allowShare} />;
  }
  if (view === 'control') {
    return <ControlView computerName={computerName} online={online} chiefName={chiefName} hasBrowser={browserTabs > 0}
      onBack={() => setView(null)} onOpenBrowser={() => setView('browser')} onAsk={onAsk} />;
  }
  if (view === 'files') {
    return <FilesView computerName={computerName} chiefName={chiefName} call={call} onBack={() => setView(null)}
      onOpenFile={openDocument} onAsk={onAsk} />;
  }
  if (view === 'browser') {
    return <BrowserView data={data} call={call} reload={reload} onBack={() => setView(null)} onAsk={onAsk} onOpenFile={openDocument} />;
  }
  if (view === 'jobs') {
    return <JobsView data={data} chiefName={chiefName} call={call} reload={reload} onBack={() => setView(null)} />;
  }
  if (view === 'passwords') {
    return <PasswordsView bots={(data.bots || []).filter(b => !b.deletedAt)} onBack={() => setView(null)} />;
  }
  if (view === 'pair') {
    return <PairView computer={computer} sync={data.sync} remote={remote} pcLink={pcLink} call={call} reload={reload}
      pairPc={pairPc} forgetPc={forgetPc} useComputerOnly={useComputerOnly} onBack={() => setView(null)} />;
  }

  const tiles = [
    ['files', 'folder', 'Arquivos', summary.files !== null ? (summary.files ? `${summary.files} recentes` : 'Nenhum ainda') : 'Buscar e enviar'],
    ['browser', 'globe', 'Navegador', browserTabs ? `${browserTabs} ${browserTabs === 1 ? 'aba do bot' : 'abas do bot'}` : 'Nenhuma aba aberta'],
    ['jobs', 'term', 'Trabalhos', runningJobs ? `${runningJobs} rodando` : 'Nenhum rodando'],
    ['passwords', 'key', 'Senhas', 'Protegidas']
  ];

  return <View style={s.screen}>
    <TopBar title="Computador"
      left={<RoundButton icon="menu" label="Abrir o menu" onPress={onMenu} />}
      right={<View style={{ flexDirection: 'row', gap: 8 }}>
        {!desktop && onNotifications ? <RoundButton icon="bell" label={bellCount ? `Notificações, ${bellCount} ${bellCount === 1 ? 'pendência ou aviso' : 'pendências ou avisos'}` : 'Notificações'} count={bellCount} onPress={onNotifications} /> : null}
        <RoundButton icon="plus" label={onDesktop ? 'Conectar celular' : 'Parear computador'} onPress={() => setView('pair')} />
      </View>} />
    <Page>
      <View style={s.statusRow}>
        <View style={[s.dot, { backgroundColor: dotColor }]} />
        <Text style={s.pcName} numberOfLines={1}>{computerName}</Text>
        <Text style={s.pcState}>{stateLabel}</Text>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel={paired ? 'Abrir controle do computador' : 'Conectar computador'} onPress={() => setView(paired ? 'control' : 'pair')}>
        <ScreenArtwork online={paired && online} badge={paired && online ? 'Agora' : paired ? 'Desligado' : 'Sem PC'} />
      </Pressable>

      <View style={s.actions}>
        {!paired ? <Pill title="Conectar computador" onPress={() => setView('pair')} style={{ flex: 1 }} />
          : <>
            <Pill title="Assumir controle" onPress={() => setView('control')} style={{ flex: 1 }} />
            <Pill title="Ver ao vivo" ghost onPress={() => setView(browserTabs ? 'browser' : 'control')} style={{ flex: 1 }} />
          </>}
      </View>

      <View style={s.grid}>
        {tiles.map(([key, icon, title, sub]) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`}
          onPress={() => setView(key)} style={({ pressed }) => [s.tile, pressed && { opacity: 0.72 }]}>
          <View style={s.square}><Icon name={icon} size={21} color={C.text} /></View>
          <Text style={s.tileTitle} numberOfLines={1}>{title}</Text>
          <Text style={s.tileSub} numberOfLines={1}>{sub}</Text>
        </Pressable>)}
      </View>

      {paired && online ? <>
        <Heading>Peça direto</Heading>
        <View style={s.chips}>{ASKS.map(([label, prompt]) => <Chip key={label} title={label} onPress={() => onAsk?.(prompt)} />)}</View>
      </> : !paired ? <Note style={{ marginTop: 12 }}>Conecte o computador para os bots abrirem sites, lerem arquivos e executarem comandos por lá.</Note>
        : <Note style={{ marginTop: 12 }}>Com o computador desligado, você ainda pode consultar arquivos já enviados e senhas salvas.</Note>}

      {bots.length ? <>
        <Heading>Bots no computador</Heading>
        <Group rows={bots.map(bot => ({
          key: bot.id,
          title: bot.name,
          sub: offline(data, bot.id) ? 'esperando o computador' : data.active?.includes(bot.id) ? 'trabalhando' : 'pronto',
          picture: <Avatar bot={bot} size={40} animated={false} state={offline(data, bot.id) ? 'sleeping' : data.active?.includes(bot.id) ? 'working' : 'idle'} />,
          onPress: () => onOpenBot(bot.id)
        }))} />
      </> : null}

      {online && !onDesktop ? <PcUpdate call={call} /> : null}
    </Page>
  </View>;
}
