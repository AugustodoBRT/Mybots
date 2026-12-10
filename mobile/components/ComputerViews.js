import { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, TextInput, ActivityIndicator, Modal, ScrollView } from 'react-native';
import { TopBar, RoundButton, Heading, Card, Group, Pill, Chip, Note, Page } from './kit';
import { C, F, Icon, themed } from '../theme';
import { desktop } from '../desktop';
import { nativeAvailable } from '../native';
import { QrScanner } from './Setup';
import { DesktopPair, Avatar } from './shared';
import { FilePreview } from './FilePreview';
import BotBrowserPanel from '../BotBrowserPanel';
import { PasswordsScreen } from './Passwords';
import { formatSize } from '../RichMessage';

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  preview: { height: 190, borderRadius: 16, backgroundColor: '#1D2F47', overflow: 'hidden', position: 'relative' },
  previewBig: { height: 240, borderRadius: 16, backgroundColor: '#1D2F47', overflow: 'hidden', position: 'relative' },
  winInner: { position: 'absolute', left: 26, right: 26, top: 18, bottom: 18, backgroundColor: '#E9EBEE', borderRadius: 8, overflow: 'hidden' },
  winBar: { height: 16, backgroundColor: '#CFD3D9' },
  winTiles: { flexDirection: 'row', gap: 10, padding: 14 },
  winTile: { flex: 1, height: 48, borderRadius: 5, backgroundColor: '#AAB4C3' },
  badge: { position: 'absolute', right: 8, top: 8, backgroundColor: '#C4262E', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  badgeMuted: { backgroundColor: '#0C0D0EAA' },
  badgeText: { color: '#FFFFFF', fontFamily: F.b, fontSize: 11 },
  touchpad: { flex: 1, minHeight: 160, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, alignItems: 'center', justifyContent: 'center', padding: 20, marginTop: 12 },
  touchpadText: { color: C.muted, fontFamily: F.m, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  toolRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 10, ...(desktop ? { width: '100%', maxWidth: 720, alignSelf: 'center' } : {}) },
  searchPill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surface, borderRadius: 24, paddingHorizontal: 14, minHeight: 46, marginBottom: 10 },
  searchInput: { flex: 1, minWidth: 0, color: C.text, fontFamily: F.m, fontSize: 14.5, paddingVertical: 8 },
  docWrap: { flex: 1, borderRadius: 18, overflow: 'hidden', backgroundColor: C.surface, marginBottom: 10 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.surface, borderRadius: 32, padding: 6, paddingLeft: 14 },
  composerInput: { flex: 1, minWidth: 0, color: C.text, fontFamily: F.m, fontSize: 15, paddingVertical: 8 },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  browserWrap: { minHeight: 340, borderRadius: 18, overflow: 'hidden', backgroundColor: C.surface },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  stepText: { flex: 1, fontFamily: F.m, fontSize: 14, lineHeight: 19 },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
  jobCard: { paddingVertical: 12, marginBottom: 10 },
  jobHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  square: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  jobTitle: { color: C.text, fontFamily: F.s, fontSize: 15 },
  jobSub: { color: C.muted, fontFamily: F.m, fontSize: 13, marginTop: 1 },
  barTrack: { height: 5, borderRadius: 3, backgroundColor: C.surface2, overflow: 'hidden', marginTop: 7 },
  barFill: { height: 5, borderRadius: 3, backgroundColor: C.accent },
  qrCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 20, gap: 14 },
  qrBox: { width: 196, height: 196, padding: 14, borderRadius: 22, backgroundColor: '#FFFFFF', justifyContent: 'space-between' },
  qrRow: { flexDirection: 'row', flex: 1, gap: 2 },
  qrCell: { flex: 1, borderRadius: 1 },
  qrTitle: { color: C.text, fontFamily: F.b, fontSize: 18, textAlign: 'center', marginTop: 4 },
  qrHint: { color: C.muted, fontFamily: F.m, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  inputBox: { backgroundColor: C.surface, borderRadius: 18, color: C.text, fontFamily: F.m, fontSize: 14.5, paddingHorizontal: 14, paddingVertical: 12, minHeight: 48 },
  emptyCard: { paddingVertical: 20, alignItems: 'center', gap: 8 },
  emptyTitle: { color: C.text, fontFamily: F.b, fontSize: 15.5, textAlign: 'center' },
  emptySub: { color: C.muted, fontFamily: F.m, fontSize: 13.5, lineHeight: 20, textAlign: 'center' },
  logBox: { backgroundColor: C.bg, borderRadius: 18, padding: 16, maxHeight: '78%', width: '100%', maxWidth: 680, alignSelf: 'center' },
  logText: { color: C.text2, fontFamily: 'monospace', fontSize: 12.5, lineHeight: 19 },
  backdrop: { flex: 1, backgroundColor: '#000000B3', justifyContent: 'center', padding: 18 }
}));

const IMAGE_FILE = /\.(png|jpe?g|webp|gif|svg)$/i;
const relativeTime = iso => {
  const ms = Date.now() - Date.parse(iso || '');
  if (!Number.isFinite(ms) || ms < 0) return 'agora';
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
};

const dayText = iso => {
  const d = new Date(iso || '');
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date(), yest = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return 'hoje';
  if (d.toDateString() === yest.toDateString()) return 'ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

/** Decorative preview of the computer screen (31 / 32), showing live badge when online. */
export function ScreenArtwork({ online, badge = 'Agora', tall = false }) {
  return <View style={tall ? s.previewBig : s.preview}>
    <View style={[s.winInner, !online && { opacity: 0.45 }]}>
      <View style={s.winBar} />
      <View style={s.winTiles}>
        <View style={s.winTile} />
        <View style={[s.winTile, online && { backgroundColor: '#4A8DF6' }]} />
        <View style={s.winTile} />
        <View style={s.winTile} />
      </View>
      {tall ? <View style={[s.winTiles, { paddingTop: 0 }]}>
        <View style={s.winTile} />
        <View style={s.winTile} />
        <View style={s.winTile} />
        <View style={s.winTile} />
      </View> : null}
    </View>
    <View style={[s.badge, !online && s.badgeMuted]}><Text style={s.badgeText}>{online ? badge : 'Desligado'}</Text></View>
  </View>;
}

/** Maquete 32: Controle remoto do computador. */
export function ControlView({ computerName, online, chiefName, hasBrowser, onBack, onOpenBrowser, onAsk }) {
  const [assuming, setAssuming] = useState(online);
  const [notice, setNotice] = useState('');
  const [askOpen, setAskOpen] = useState(false);
  const [text, setText] = useState('');

  const inform = what => setNotice(!online
    ? 'O computador está desligado. Ligue e conecte para controlar.'
    : `${what}: o controle direto da tela inteira do PC ainda não está disponível por aqui. Peça ao ${chiefName} na conversa ou abra o Navegador do bot.`);

  const sendText = () => {
    const clean = text.trim();
    if (!clean || !onAsk) return;
    setText('');
    setAskOpen(false);
    onAsk(`No computador: ${clean}`);
  };

  return <View style={s.screen}>
    <TopBar title={computerName} sub={!online ? 'computador desligado' : assuming ? 'você está no controle' : 'visualização'} left={<RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    <Page tabs={false} style={{ flexGrow: 1 }}>
      <ScreenArtwork online={online} badge={assuming ? 'Ao vivo' : 'Pronto'} tall />
      <Pressable accessibilityRole="button" accessibilityLabel="Área do mouse no computador" onPress={() => inform('Toque')} style={s.touchpad}>
        <Text style={s.touchpadText}>{'Arraste para mover o mouse\nToque para clicar · dois dedos para rolar'}</Text>
      </Pressable>
      {notice ? <Card style={{ marginTop: 12, paddingVertical: 12, gap: 10 }}>
        <Note style={{ textAlign: 'left', paddingHorizontal: 0, paddingVertical: 0 }}>{notice}</Note>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {hasBrowser ? <Chip title="Abrir Navegador" icon="globe" onPress={onOpenBrowser} /> : null}
          {onAsk ? <Chip title={`Pedir ao ${chiefName}`} icon="chat" onPress={() => onAsk('Controle a tela do computador para mim: ')} /> : null}
        </View>
      </Card> : null}
      {askOpen ? <Card style={{ marginTop: 12, paddingVertical: 12, gap: 10 }}>
        <TextInput accessibilityLabel="O que pedir no computador" value={text} onChangeText={setText} placeholder="Ex.: abra o relatório de física" placeholderTextColor={C.faint} style={s.inputBox} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill title="Cancelar" ghost onPress={() => setAskOpen(false)} style={{ flex: 1 }} />
          <Pill title="Pedir na conversa" disabled={!text.trim() || !onAsk} onPress={sendText} style={{ flex: 1.3 }} />
        </View>
      </Card> : null}
      <View style={s.toolRow}>
        <RoundButton icon="edit" label="Teclado" onPress={() => { setAskOpen(v => !v); setNotice(''); }} />
        <RoundButton icon="copy" label="Copiar" onPress={() => inform('Copiar')} />
        <RoundButton icon="search" label="Zoom" onPress={() => inform('Zoom')} />
        <RoundButton icon="apps" label="Janelas" onPress={() => inform('Janelas')} />
        <RoundButton icon="close" label="Sair" onPress={onBack} />
      </View>
    </Page>
    <View style={s.footer}>
      <Pill title={assuming ? `Devolver para o ${chiefName}` : 'Assumir controle'} onPress={() => { if (!online) { inform('Controle'); return; } setAssuming(v => !v); }} />
    </View>
  </View>;
}

/** Maquete 30: Documento aberto com FilePreview e compositor "Peça uma mudança". */
export function DocumentOpenView({ file, call, onBack, onAsk, onFileAction, fileBusy, fileNote, allowShare }) {
  const [prompt, setPrompt] = useState('');
  const send = () => {
    const clean = prompt.trim();
    if (!clean || !onAsk) return;
    setPrompt('');
    onAsk(`Sobre o arquivo “${file.name}”: ${clean}`);
  };
  return <View style={s.screen}>
    <TopBar title={file.name} sub={file.size != null ? formatSize(file.size) : file.botName || ''}
      left={<RoundButton icon="back" label="Voltar" onPress={onBack} />}
      right={onFileAction ? <RoundButton icon="share" label="Salvar ou compartilhar" onPress={() => onFileAction(file, allowShare ? 'share' : 'save')} /> : null} />
    <View style={{ flex: 1, paddingHorizontal: 16, paddingBottom: 14, ...(desktop ? { width: '100%', maxWidth: 720, alignSelf: 'center' } : {}) }}>
      <View style={s.docWrap}>
        <FilePreview file={file} call={call} onClose={onBack} onAction={onFileAction || (() => {})} busy={fileBusy} note={fileNote} allowShare={allowShare} />
      </View>
      {onAsk ? <View style={s.composer}>
        <TextInput accessibilityLabel="Peça uma mudança" value={prompt} onChangeText={setPrompt} onSubmitEditing={send} placeholder="Peça uma mudança" placeholderTextColor={C.muted} style={s.composerInput} />
        <Pressable accessibilityRole="button" accessibilityLabel="Enviar pedido sobre o arquivo" disabled={!prompt.trim()} onPress={send} style={[s.sendBtn, !prompt.trim() && { backgroundColor: C.surface2 }]}>
          <Icon name="send" size={18} color={prompt.trim() ? C.accentInk : C.muted} stroke={2.2} />
        </Pressable>
      </View> : null}
    </View>
  </View>;
}

/** Maquete 33: Documentos / Arquivos do PC (lista com busca e atalho para pedir ao Chefe). */
export function FilesView({ computerName, chiefName, call, onBack, onOpenFile, onAsk }) {
  const [files, setFiles] = useState(null);
  const [error, setError] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    setError('');
    call('library.files', { kind: 'all', limit: 40 }).then(result => {
      if (live) setFiles(result?.files || []);
    }).catch(e => {
      if (live) { setFiles([]); setError(e?.message || 'Não consegui carregar os arquivos.'); }
    });
    return () => { live = false; };
  }, [call, retry]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (files || []).filter(item => !q || item.name.toLowerCase().includes(q) || (item.botName || '').toLowerCase().includes(q));
  }, [files, query]);

  return <View style={s.screen}>
    <TopBar title="Documentos" sub={computerName} left={<RoundButton icon="back" label="Voltar" onPress={onBack} />}
      right={<RoundButton icon="search" label="Buscar arquivos" on={searchOpen} onPress={() => setSearchOpen(v => !v)} />} />
    <Page tabs={false}>
      {searchOpen ? <View style={s.searchPill}>
        <Icon name="search" size={18} color={C.muted} />
        <TextInput accessibilityLabel="Buscar nos arquivos" value={query} onChangeText={setQuery} placeholder="Buscar arquivo ou bot" placeholderTextColor={C.faint} style={s.searchInput} autoFocus />
        {query ? <Pressable accessibilityRole="button" accessibilityLabel="Limpar busca" onPress={() => setQuery('')}><Icon name="close" size={16} color={C.muted} /></Pressable> : null}
      </View> : null}
      {error ? <Card style={s.emptyCard}>
        <Note style={{ color: C.red }}>{error}</Note>
        <Pill ghost title="Tentar novamente" onPress={() => setRetry(n => n + 1)} />
      </Card> : files === null ? <Card style={s.emptyCard}>
        <ActivityIndicator color={C.accent} />
        <Text style={s.emptySub}>Carregando arquivos…</Text>
      </Card> : shown.length ? <Group rows={shown.map(item => ({
        key: item.id,
        icon: IMAGE_FILE.test(item.name) ? 'sun' : 'file',
        title: item.name,
        sub: `${item.size != null ? formatSize(item.size) + ' · ' : ''}${dayText(item.createdAt)}${item.botName ? ' · ' + item.botName : ''}${item.available === false ? ' · no aparelho de origem' : ''}`,
        onPress: item.available === false ? undefined : () => onOpenFile(item)
      }))} /> : <Card style={s.emptyCard}>
        <Icon name="folder" size={26} color={C.accent} />
        <Text style={s.emptyTitle}>{query.trim() ? 'Nenhum arquivo encontrado' : 'Nenhum arquivo ainda'}</Text>
        <Text style={s.emptySub}>{query.trim() ? 'Tente outro termo na busca.' : 'Os arquivos criados, baixados ou enviados pelos bots aparecem aqui.'}</Text>
      </Card>}
    </Page>
    {onAsk ? <View style={s.footer}>
      <Pill title={`Pedir ao ${chiefName} para achar algo`} onPress={() => onAsk('Procure um arquivo no computador para mim. Pergunte qual arquivo ou pasta eu quero.')} />
    </View> : null}
  </View>;
}

/** Maquete 34: Navegador do bot. */
export function BrowserView({ data, call, reload, onBack, onAsk, onOpenFile }) {
  const bots = (data.bots || []).filter(bot => !bot.deletedAt);
  const pages = data.browser?.pages || {};
  const defaultBot = bots.find(b => pages[b.id]) || bots.find(b => b.isChief) || bots[0] || null;
  const [botId, setBotId] = useState(defaultBot?.id || null);
  const [steps, setSteps] = useState([]);
  const [busy, setBusy] = useState(false);

  const bot = bots.find(b => b.id === botId) || defaultBot;
  const activeTask = bot ? (data.tasks || []).find(t => t.bot_id === bot.id && ['queued', 'running', 'waiting_approval'].includes(t.state)) : null;
  const assumed = bot ? data.browser?.control?.[bot.id] === 'person' : false;
  const hasPage = bot ? Boolean(pages[bot.id]) : false;

  useEffect(() => {
    if (!bot?.id) { setSteps([]); return; }
    let live = true;
    call('browser.steps', { botId: bot.id, limit: 4 }).then(res => {
      if (live) setSteps((res?.steps || []).slice(-3));
    }).catch(() => { if (live) setSteps([]); });
    return () => { live = false; };
  }, [bot?.id, call, activeTask?.id]);

  const toggleControl = async () => {
    if (!bot || busy) return;
    setBusy(true);
    try { await call('browser.control', { botId: bot.id, who: assumed ? 'bot' : 'person' }); await reload(); }
    catch {} finally { setBusy(false); }
  };

  const stopTask = async () => {
    if (!activeTask || busy) return;
    setBusy(true);
    try { await call('task.cancel', { taskId: activeTask.id }); await reload(); }
    catch {} finally { setBusy(false); }
  };

  return <View style={s.screen}>
    <TopBar title="Navegador" sub={bot ? (hasPage || activeTask ? `o ${bot.name} está usando` : `navegador de ${bot.name}`) : 'nenhum bot ativo'}
      left={<RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    <Page tabs={false}>
      {bots.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10, flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        {bots.map(item => <Chip key={item.id} title={`${item.name}${pages[item.id] ? ' · aberto' : ''}`} icon={item.id === bot?.id ? 'check' : undefined} onPress={() => setBotId(item.id)} />)}
      </ScrollView> : null}
      {bot && (hasPage || activeTask) ? <View style={s.browserWrap}>
        <BotBrowserPanel bot={bot} browser={data.browser} pc={Boolean(desktop)} call={call} onControl={who => call('browser.control', { botId: bot.id, who }).then(reload)} onClose={onBack} side onFile={onOpenFile} />
      </View> : <Card style={s.emptyCard}>
        <Icon name="globe" size={26} color={C.accent} />
        <Text style={s.emptyTitle}>Nenhuma página aberta agora</Text>
        <Text style={s.emptySub}>{bot ? `Quando ${bot.name} abrir um site, a página ao vivo aparece aqui para você acompanhar ou fazer login.` : 'Crie um bot para usar o navegador.'}</Text>
        {onAsk && bot ? <Pill title={`Pedir ao ${bot.name} para abrir um site`} onPress={() => onAsk('Abra um site no navegador do computador. Pergunte qual site eu quero.')} style={{ marginTop: 6 }} /> : null}
      </Card>}
      <Card style={{ marginTop: 10, paddingVertical: 10 }}>
        {steps.length ? steps.map((step, idx) => {
          const current = Boolean(activeTask) && idx === steps.length - 1;
          return <View key={step.id} style={s.stepRow}>
            {current ? <ActivityIndicator size="small" color={C.accent} /> : <Icon name="check" size={16} color={C.accent} stroke={2.4} />}
            <Text style={[s.stepText, { color: current ? C.text : C.muted }]} numberOfLines={2}>{step.caption}</Text>
          </View>;
        }) : <View style={s.stepRow}><Icon name="info" size={16} color={C.muted} /><Text style={[s.stepText, { color: C.muted }]}>Os passos que o bot fizer no navegador aparecem aqui.</Text></View>}
      </Card>
      <Card style={{ marginTop: 10 }}><View style={s.lockRow}>
        <Icon name="lock" size={20} color={C.accent} />
        <Text style={[s.stepText, { color: C.muted }]}>Você digita a senha. O {bot?.name || 'bot'} não vê.</Text>
      </View></Card>
    </Page>
    {bot ? <View style={s.footer}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pill title={assumed ? `Devolver para o ${bot.name}` : 'Eu faço o login'} disabled={busy} onPress={toggleControl} style={{ flex: 1 }} />
        <Pill title="Parar" ghost color={C.red} disabled={busy || !activeTask} onPress={stopTask} style={{ flex: 1 }} />
      </View>
    </View> : null}
  </View>;
}

/** Maquete 35: Trabalhos em andamento e terminados. */
export function JobsView({ data, chiefName, call, reload, onBack }) {
  const [jobs, setJobs] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [logModal, setLogModal] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    setError('');
    call('jobs.list', {}).then(res => {
      if (live) setJobs(res?.jobs || []);
    }).catch(e => {
      if (live) { setJobs([]); setError(e?.message || 'Não consegui carregar os trabalhos.'); }
    });
    return () => { live = false; };
  }, [call, tick]);

  const activeTasks = (data.tasks || []).filter(t => ['queued', 'running', 'waiting_approval'].includes(t.state));
  const runningJobs = (jobs || []).filter(j => j.state === 'running');
  const finishedJobs = (jobs || []).filter(j => j.state !== 'running');
  const botNameOf = id => (data.bots || []).find(b => b.id === id)?.name || 'Bot';
  const STATE_LABEL = { done: 'deu certo', failed: 'deu erro', stopped: 'parado', lost: 'interrompido' };

  const stopJob = async job => {
    setBusyId(job.id);
    try { await call('jobs.stop', { botId: job.botId, id: job.id }); setTick(n => n + 1); await reload?.(); }
    catch (e) { setError(e?.message || 'Não consegui parar.'); }
    finally { setBusyId(''); }
  };

  const stopTask = async task => {
    setBusyId(task.id);
    try { await call('task.cancel', { taskId: task.id }); await reload?.(); }
    catch (e) { setError(e?.message || 'Não consegui parar.'); }
    finally { setBusyId(''); }
  };

  const openLog = async job => {
    setLogModal({ title: job.label, loading: true, text: '' });
    try { const res = await call('jobs.log', { botId: job.botId, id: job.id, bytes: 12000 }); setLogModal({ title: job.label, loading: false, text: res?.log || '(sem saída)' }); }
    catch (e) { setLogModal({ title: job.label, loading: false, text: e?.message || 'Não consegui ler o registro.' }); }
  };

  return <View style={s.screen}>
    <TopBar title="Trabalhos" left={<RoundButton icon="back" label="Voltar" onPress={onBack} />}
      right={<RoundButton icon="refresh" label="Atualizar trabalhos" onPress={() => setTick(n => n + 1)} />} />
    <Page tabs={false}>
      {error ? <Note style={{ color: C.red }}>{error}</Note> : null}
      {jobs === null && !activeTasks.length ? <Card style={s.emptyCard}><ActivityIndicator color={C.accent} /><Text style={s.emptySub}>Carregando trabalhos…</Text></Card> : null}
      {(runningJobs.length || activeTasks.length) ? <>
        <Heading>Rodando</Heading>
        {runningJobs.map(job => <Card key={job.id} style={s.jobCard}><View style={s.jobHead}>
          <View style={s.square}><Icon name="term" size={20} color={C.text} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.jobTitle} numberOfLines={1}>{job.label}</Text>
            <Text style={s.jobSub}>{relativeTime(job.startedAt)} · {job.botName || botNameOf(job.botId)}{job.where ? ` · ${job.where}` : ''}</Text>
            {Number.isFinite(job.progress) ? <View style={s.barTrack}><View style={[s.barFill, { width: `${Math.max(4, Math.min(100, job.progress))}%` }]} /></View> : null}
          </View>
          <Pill title={busyId === job.id ? '…' : 'Parar'} ghost disabled={busyId === job.id} onPress={() => stopJob(job)} style={{ minHeight: 42, paddingHorizontal: 14 }} />
        </View></Card>)}
        {activeTasks.map(task => <Card key={task.id} style={s.jobCard}><View style={s.jobHead}>
          <View style={s.square}><Icon name="spark" size={20} color={C.accent} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.jobTitle} numberOfLines={1}>{botNameOf(task.bot_id)}</Text>
            <Text style={s.jobSub} numberOfLines={1}>{task.step || ({ queued: 'Na fila', running: 'Respondendo', waiting_approval: 'Esperando sua aprovação' })[task.state]}</Text>
          </View>
          <Pill title={busyId === task.id ? '…' : 'Parar'} ghost disabled={busyId === task.id} onPress={() => stopTask(task)} style={{ minHeight: 42, paddingHorizontal: 14 }} />
        </View></Card>)}
      </> : null}

      {finishedJobs.length ? <>
        <Heading>Terminados</Heading>
        {finishedJobs.map(job => <Card key={job.id} style={s.jobCard}><View style={s.jobHead}>
          <View style={s.square}><Icon name="term" size={20} color={C.text} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.jobTitle} numberOfLines={1}>{job.label}</Text>
            <Text style={s.jobSub}>{dayText(job.endedAt || job.startedAt)} · {STATE_LABEL[job.state] || job.state}</Text>
          </View>
          <Pill title="Ver" ghost onPress={() => openLog(job)} style={{ minHeight: 42, paddingHorizontal: 14 }} />
        </View></Card>)}
      </> : null}

      {jobs !== null && !runningJobs.length && !activeTasks.length && !finishedJobs.length ? <Card style={s.emptyCard}>
        <Icon name="term" size={26} color={C.accent} />
        <Text style={s.emptyTitle}>Nenhum trabalho rodando</Text>
        <Text style={s.emptySub}>Quando um bot iniciar uma tarefa longa em segundo plano no celular ou no computador, ela aparece aqui para acompanhar ou parar.</Text>
      </Card> : null}

      <Note>Quando um trabalho termina, o {chiefName} volta na conversa para te contar.</Note>
    </Page>
    <Modal transparent visible={Boolean(logModal)} animationType="fade" onRequestClose={() => setLogModal(null)}>
      <View style={s.backdrop}>
        <View style={s.logBox}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <Text style={[s.jobTitle, { flex: 1 }]} numberOfLines={1}>{logModal?.title}</Text>
            <RoundButton icon="close" label="Fechar registro" onPress={() => setLogModal(null)} />
          </View>
          {logModal?.loading ? <ActivityIndicator color={C.accent} style={{ marginVertical: 20 }} /> : <ScrollView style={{ maxHeight: 380 }}>
            <Text selectable style={s.logText}>{logModal?.text}</Text>
          </ScrollView>}
        </View>
      </View>
    </Modal>
  </View>;
}

/** Senhas guardadas no cofre (reaproveita PasswordsScreen no visual das maquetes). */
export function PasswordsView({ bots, onBack }) {
  const canVault = Boolean(nativeAvailable || desktop);
  return <View style={s.screen}>
    <TopBar title="Senhas" sub="Protegidas" left={<RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    {canVault ? <View style={{ flex: 1, paddingHorizontal: 16, ...(desktop ? { width: '100%', maxWidth: 720, alignSelf: 'center' } : {}) }}>
      <PasswordsScreen bots={bots} />
    </View> : <Page tabs={false}><Card style={s.emptyCard}>
      <Icon name="key" size={26} color={C.accent} />
      <Text style={s.emptyTitle}>Senhas protegidas no aparelho</Text>
      <Text style={s.emptySub}>O cofre de senhas funciona dentro do app no celular ou na janela do computador.</Text>
    </Card></Page>}
  </View>;
}

const QR_PATTERN = [
  1,1,1,1,1,1,1,0,1,0,1,
  1,0,0,0,0,0,1,0,0,1,0,
  1,0,1,1,1,0,1,0,1,1,1,
  1,0,1,1,1,0,1,0,1,0,0,
  1,0,0,0,0,0,1,0,0,1,1,
  1,1,1,1,1,1,1,0,1,0,1,
  0,0,0,0,0,0,0,0,1,1,0,
  1,0,1,1,0,1,1,0,0,1,1,
  1,1,1,1,1,1,1,0,1,0,1,
  1,0,1,1,1,0,1,0,0,1,0,
  1,1,1,1,1,1,1,0,1,1,1
];

/** Maquete 36: Conectar computador (no celular) ou parear celular (na janela do PC). */
export function PairView({ computer, sync, remote, pcLink, call, reload, pairPc, forgetPc, useComputerOnly, onBack }) {
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  if (desktop) {
    return <View style={s.screen}>
      <TopBar title="Conectar celular" left={<RoundButton icon="back" label="Voltar" onPress={onBack} />} />
      <Page tabs={false}><DesktopPair call={call} /></Page>
    </View>;
  }

  const pair = async linkText => {
    setBusy(true); setNote('Conectando ao computador…');
    try {
      if (remote) await pairPc(linkText);
      else { const res = await call('computer.pair', { link: linkText }); await reload(); setNote(`${res?.name || 'Computador'} conectado.`); }
      setManual(false); setCode('');
    } catch (e) { setNote(e?.message || 'Não consegui conectar ao computador.'); }
    finally { setBusy(false); }
  };

  const forget = async () => {
    setBusy(true); setNote('');
    try {
      if (remote) await forgetPc();
      else { await call('computer.forget', {}); await reload(); }
    } catch (e) { setNote(e?.message || 'Não consegui esquecer.'); }
    finally { setBusy(false); }
  };

  const paired = remote || computer?.paired;
  return <View style={s.screen}>
    <TopBar title="Conectar computador" left={<RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    <Page tabs={false} style={{ flexGrow: 1 }}>
      <View style={s.qrCenter}>
        <View style={s.qrBox} accessible accessibilityLabel="Código QR de exemplo para parear">
          {Array.from({ length: 11 }).map((_, r) => <View key={r} style={s.qrRow}>
            {Array.from({ length: 11 }).map((__, c) => <View key={c} style={[s.qrCell, { backgroundColor: QR_PATTERN[r * 11 + c] ? '#0C0D0E' : '#FFFFFF' }]} />)}
          </View>)}
        </View>
        <Text style={s.qrTitle}>Aponte para o código no PC</Text>
        <Text style={s.qrHint}>Instale o MyBots no computador e abra “Conectar celular”. Funciona no Linux, Windows e Mac.</Text>
      </View>

      {paired ? <Card style={{ marginBottom: 12, paddingVertical: 12, gap: 8 }}>
        <Text style={s.jobTitle}>{remote ? pcLink?.target?.name || 'Seu computador' : computer?.name}</Text>
        <Text style={s.jobSub}>{computer?.state === 'online' ? 'Conectado' : sync?.online ? 'Sincronizado' : 'Desligado ou fora de alcance'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          {!remote && computer?.state !== 'online' ? <Chip title="Tentar agora" icon="refresh" onPress={() => call('computer.retry', {}).then(reload).catch(() => {})} /> : null}
          <Chip title="Esquecer computador" icon="trash" onPress={forget} />
          {pcLink && !remote ? <Chip title="Usar só o computador" icon="laptop" onPress={useComputerOnly} /> : null}
        </View>
      </Card> : null}

      {manual ? <Card style={{ marginBottom: 12, paddingVertical: 12, gap: 10 }}>
        <TextInput accessibilityLabel="Código do computador" value={code} onChangeText={setCode} placeholder="mybots://computador?…" placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} style={s.inputBox} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill title="Cancelar" ghost disabled={busy} onPress={() => setManual(false)} style={{ flex: 1 }} />
          <Pill title={busy ? 'Conectando…' : 'Conectar'} disabled={busy || !code.trim()} onPress={() => pair(code.trim())} style={{ flex: 1.3 }} />
        </View>
      </Card> : null}

      {note ? <Note>{note}</Note> : null}
    </Page>
    <View style={s.footer}>
      <Pill title={busy ? 'Conectando…' : 'Ler o código'} disabled={busy} onPress={() => setScanning(true)} />
      <Pill title="Digitar o código" ghost disabled={busy} onPress={() => setManual(v => !v)} />
    </View>
    <QrScanner visible={scanning} onClose={() => setScanning(false)} onRead={data => { setScanning(false); pair(data); }} />
  </View>;
}
