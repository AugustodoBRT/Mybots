import { ScreenFade } from '../components/ScreenFade';
import { PhoneTab } from '../components/PhoneTop';
import { useEffect, useLayoutEffect, useState } from 'react';
import { BackHandler, Text, View } from 'react-native';
import { useStore } from '../state/useStore';
import { selectHome } from '../state/store';
import { Avatar, offline, seenText } from '../components/shared';
import { PcUpdate } from '../components/PcUpdate';
import { TopBar, RoundButton, Heading, Group, Chip, Pill, Page, Note } from '../components/kit';
import { DocumentOpenView, FilesView, BrowserView, JobsView, PasswordsView, PairView } from '../components/ComputerViews';
import { C, F, themed } from '../theme';
import { desktop } from '../desktop';
import { nativeAvailable } from '../native';

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingVertical: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  pcName: { flex: 1, color: C.text, fontFamily: F.s, fontSize: 17 },
  pcState: { color: C.muted, fontFamily: F.m, fontSize: 13.5, flexShrink: 1, maxWidth: '55%' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }
}));

const ASKS = [
  ['Bloquear a tela', 'Bloqueie a tela do computador'],
  ['Abrir o projeto', 'Abra o meu projeto no computador'],
  ['Mandar um arquivo', 'Me mande um arquivo do computador'],
  ['O que está rodando?', 'O que está rodando no computador?']
];

/**
 * Computador: visão geral do PC pareado (ou da própria janela do PC), navegador ao vivo dos bots,
 * documentos/arquivos, trabalhos em segundo plano, senhas e pareamento.
 */
export function ComputerScreen({ onMenu, onNotifications, bellCount = 0, call, reload, remote, pcLink, pcVia, setupBusy, setupError, pairPc, forgetPc, useComputerOnly, onAsk, onOpenBot, onFileAction, fileBusy, fileNote, allowShare = false, onDetailChange }) {
  const data = useStore(selectHome);
  const [view, setView] = useState(null);
  const [openFile, setOpenFile] = useState(null);
  const [fileFrom, setFileFrom] = useState(null);
  useLayoutEffect(() => { onDetailChange?.(Boolean(view)); }, [onDetailChange, view]);
  useLayoutEffect(() => () => onDetailChange?.(false), [onDetailChange]);
  const [summary, setSummary] = useState({ files: null, jobs: null });

  const back = () => {
    if (openFile) { setOpenFile(null); setView(fileFrom); return true; }
    if (view) { setView(null); return true; }
    return false;
  };

  useEffect(() => {
    if (!view && !openFile) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  }, [view, openFile, fileFrom]);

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
  const onDesktop = Boolean(desktop || (!remote && data.deviceKind === 'computer'));
  const canVault = Boolean(nativeAvailable || desktop);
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

  const openDocument = file => { setFileFrom(view); setOpenFile(file); setView('file'); };
  const frame = detail => desktop ? detail : <ScreenFade screen={view || 'computer-home'} order={view ? view === 'file' ? 5 : 4 : 0} onBack={view ? back : undefined}>
    {view ? <PhoneTab.Provider value={null}>{detail}</PhoneTab.Provider> : detail}
  </ScreenFade>;

  if (view === 'file' && openFile) {
    return frame(<DocumentOpenView file={openFile} call={call} onBack={back} onAsk={onAsk}
      onFileAction={onFileAction} fileBusy={fileBusy} fileNote={fileNote} allowShare={allowShare} />);
  }
  if (view === 'files') {
    return frame(<FilesView computerName={computerName} chiefName={chiefName} call={call} onBack={() => setView(null)}
      onOpenFile={openDocument} onAsk={onAsk} />);
  }
  if (view === 'browser') {
    return frame(<BrowserView data={data} call={call} reload={reload} onBack={() => setView(null)} onAsk={onAsk} onOpenFile={openDocument} />);
  }
  if (view === 'jobs') {
    return frame(<JobsView data={data} chiefName={chiefName} call={call} reload={reload} onBack={() => setView(null)} />);
  }
  if (view === 'passwords' && canVault) {
    return frame(<PasswordsView bots={(data.bots || []).filter(b => !b.deletedAt)} onBack={() => setView(null)} />);
  }
  if (view === 'pair') {
    return frame(<PairView computer={computer} sync={data.sync} remote={remote} pcLink={pcLink} call={call} reload={reload}
      pairPc={pairPc} forgetPc={forgetPc} useComputerOnly={useComputerOnly} onBack={() => setView(null)} />);
  }

  const tiles = [
    ['files', 'folder', 'Arquivos', summary.files !== null ? (summary.files ? `${summary.files} recentes` : 'Nenhum ainda') : 'Buscar e enviar'],
    ['browser', 'globe', 'Navegador', browserTabs ? `${browserTabs} ${browserTabs === 1 ? 'aba do bot' : 'abas do bot'}` : 'Nenhuma aba aberta'],
    ['jobs', 'term', 'Trabalhos', runningJobs ? `${runningJobs} rodando` : 'Nenhum rodando'],
    ...(canVault ? [['passwords', 'key', 'Senhas', 'Protegidas']] : [])
  ];

  return frame(<View style={s.screen}>
    <TopBar title="Computador"
      left={<RoundButton icon="menu" label="Abrir o menu" onPress={onMenu} />}
      right={<View style={{ flexDirection: 'row', gap: 8 }}>
        {!desktop && onNotifications ? <RoundButton icon="bell" label={bellCount ? `Notificações, ${bellCount} ${bellCount === 1 ? 'pendência ou aviso' : 'pendências ou avisos'}` : 'Notificações'} count={bellCount} onPress={onNotifications} /> : null}
        {paired ? <RoundButton icon="plus" label={onDesktop ? 'Conectar celular' : 'Parear computador'} onPress={() => setView('pair')} /> : null}
      </View>} />
    <Page>
      <View style={s.statusRow}>
        <View style={[s.dot, { backgroundColor: dotColor }]} />
        <Text style={s.pcName}>{computerName}</Text>
        <Text style={s.pcState}>{stateLabel}</Text>
      </View>

      <View style={s.actions}>
        {!paired ? <Pill icon="laptop" title="Conectar computador" onPress={() => setView('pair')} style={{ flex: 1 }} />
          : <Pill icon="globe" title="Ver navegador ao vivo" onPress={() => setView('browser')} style={{ flex: 1 }} />}
      </View>

      <Group flat style={{ marginTop: 12 }} rows={tiles.map(([key, icon, title, sub]) => ({
        key, icon, title, sub, onPress: () => setView(key)
      }))} />

      {paired && online ? <>
        <Heading>Peça direto</Heading>
        <View style={s.chips}>{ASKS.map(([label, prompt]) => <Chip key={label} title={label} onPress={() => onAsk?.(prompt)} />)}</View>
      </> : !paired ? <Note style={{ marginTop: 12 }}>Conecte o computador para os bots abrirem sites, lerem arquivos e executarem comandos por lá.</Note>
        : <Note style={{ marginTop: 12 }}>Com o computador desligado, você ainda pode consultar arquivos já enviados{canVault ? ' e senhas salvas' : ''}.</Note>}

      {bots.length ? <>
        <Heading>Bots no computador</Heading>
        <Group flat rows={bots.map(bot => ({
          key: bot.id,
          title: bot.name,
          sub: offline(data, bot.id) ? 'esperando o computador' : data.active?.includes(bot.id) ? 'trabalhando' : 'pronto',
          picture: <Avatar bot={bot} size={40} animated={false} state={offline(data, bot.id) ? 'sleeping' : data.active?.includes(bot.id) ? 'working' : 'idle'} />,
          onPress: () => onOpenBot(bot.id)
        }))} />
      </> : null}

      {online && !onDesktop ? <PcUpdate call={call} /> : null}
    </Page>
  </View>);
}
