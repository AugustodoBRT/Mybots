import { ChiefStatus, DelegationCards } from '../components/ChiefTeam';
import { ChiefHero } from '../components/ChiefHero';
import { sessionsOf, openedLine } from '../state/sessions';
import { KeyboardArea } from '../keyboard';
import { useMemo } from 'react';
import { useStore } from '../state/useStore';
import { selectConversation } from '../state/store';
import { useLiveCallback, useStickyScroll, offline, HUE_OF, IconButton, Avatar, Dots, seenText, findModel, EFFORT_NAMES, Notice, ModelSettings, EarlierButton, PasswordOfferCard, ApprovalCard, ToEndButton, Composer, PROVIDER_NAMES } from '../components/shared';
import { useState, useEffect, useRef } from 'react';
import { nativeAvailable, pickFile } from '../native';
import { reportOpen } from '../components/Report';
import { desktop, native, pwa, desktopBus, readingColumn, pendingBrowser } from '../desktop';
import { FlatList, View, Pressable, Text, ScrollView } from 'react-native';
import { styles, BOTTOM } from '../styles';
import { C, F, Icon } from '../theme';
import PhoneBrowserLive from '../components/PhoneBrowserLive';
import BotBrowserPanel, { BrowserHelpCard, BrowserTimeline, PhoneLiveCard, ReturnCard } from '../BotBrowserPanel';
import { Message } from '../components/Message';
import { FileChip } from '../RichMessage';
import { QueuePanel } from '../components/QueuePanel';
import { ChatTop } from '../components/ChatTop';
import { WorkCard, ApprovalPrompt, AttachSheet, LimitCard, useStepTrail, limitReset, otherModel } from '../components/Conversation';
import { Actionable, MessageActionSheet, quoteOf } from '../components/MessageActions';
import { Appear, FadePresence, haptic, withDays, useNewWhileAway } from '../components/Motion';
// Files in one message (the supervisor's attachments LIMITS.files says the same).
const MAX_FILES = 20;

// The computer's window attaches files from the browser (button or drop), up to 5 per message and of any size: the file
// stays a Blob here and goes to the phone in parts when the message is sent (uploadWebFiles in App.js).
const readWebFile = file => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: file.name, mime: file.type || 'application/octet-stream', size: file.size, blob: file });

const launchPast = new Map();
// When this visit began: the team's replies from before it are not news on the empty start.
const visitStart = new Date().toISOString();
function ChatView({ nav, connectionBusy, onResume, onMemory, onTeam, onTeamRoom, interactive = true, savedFiles, drafts, draftKeys, onQueuePause, onSteer, onCancelTask, onPin, bot, data, error, onLogs, draft, setDraft, sending, saving, mode, onBack, onSend, onRetry, onSettings, onConnection, onDelete, onCancel, onProfile, onRespond, approvalBusy, onActivity, onReserve, onBrowserControl, browserCall, onPhoneStop, onPhoneControl, onFile, fileBusy, incoming, onIncoming, passwordAsk, onPasswordAnswer, more, onEarlier }) {
  const retryMessage = useLiveCallback(onRetry);
  const [draftTime] = useState(() => new Date().toISOString());
  const [held, setHeld] = useState(null);
  const hold = useLiveCallback(message => setHeld(message));
  const openFile = useLiveCallback(onFile);
  // Opening the app lands on an empty conversation with the Chefe: every visit is a new session, like a new chat. What was said
  // before stays in the sessions list ("Ver sessões"), and the first message sent now starts the new one.
  // What existed when this visit began is remembered for the whole visit (not per screen), so leaving the Chefe's screen and coming back
  // does not hide the conversation started since, nor bring the old one back.
  const [sessionsOpen, setSessionsOpen] = useState(false); const [, refreshPast] = useState(0);
  const past = launchPast.get(bot.id);
  useEffect(() => {
    if (!bot.isChief || launchPast.has(bot.id)) return;
    if (bot.messages.length) launchPast.set(bot.id, { ids: new Set(bot.messages.map(item => item.id)) });
    else if (!bot.messageCount) launchPast.set(bot.id, { ids: new Set() });
    else return;
    refreshPast(n => n + 1);
  }, [bot.id, bot.isChief, bot.messages, bot.messageCount]);
  const sessions = useMemo(() => bot.isChief ? sessionsOf(bot.messages) : [], [bot.isChief, bot.messages]);
  // The newest session (the one being used on the other device too), offered on the empty start when it was used in the last day.
  const latestSession = useMemo(() => { const item = sessions[0]; return item && Date.now() - Date.parse(item.last) < 24 * 3600 * 1000 ? item : null; }, [sessions]);
  // The open session is the one of the newest message written or picked in this visit; until then the screen is the empty start.
  const current = useMemo(() => {
    if (!bot.isChief || !past) return null;
    const fresh = [...bot.messages].reverse().find(item => !past.ids.has(item.id));
    return fresh ? sessions.find(item => item.id === (fresh.session || 'base')) || null : null;
  }, [bot.isChief, bot.messages, past, sessions]);
  const messages = useMemo(() => (bot.isChief ? [...(current?.messages || [])].filter(item => !openedLine(item)) : [...bot.messages]).reverse(), [bot.isChief, bot.messages, current]);
  const liveText = drafts?.[bot.id];
  const rows = useMemo(() => liveText ? [{ id: draftKeys?.[bot.id] || 'draft:' + bot.id, role: 'assistant', text: liveText, status: 'complete', streaming: true, createdAt: draftTime }, ...messages] : messages, [messages, liveText, draftKeys, bot.id, draftTime]);
  // On the phone the conversation is split by day, like one long chat (Muse); the computer's window keeps its plain list.
  const shown = useMemo(() => desktop ? rows : withDays(rows), [rows]);
  // What arrives while the screen is open slides in; what was already there (or a whole session opened at once) just shows.
  const played = useRef(null);
  const fresh = useMemo(() => {
    if (!played.current) { played.current = new Set(shown.map(messageKey)); return new Set(); }
    const added = shown.filter(row => !played.current.has(messageKey(row)));
    for (const row of added) played.current.add(messageKey(row));
    return added.length <= 3 ? new Set(added.map(messageKey)) : new Set();
  }, [shown]);
  const heroAllowed = bot.isChief && !sessionsOpen && !messages.length && !sending && !saving && !data.active?.includes(bot.id) && !(data.approvals || []).some(item => item.botId === bot.id);
  // The start screen is for a conversation that is really empty: a list empty for an instant (it is being renewed) must not bring it back over the messages.
  const hadMessages = useRef(0); if (!heroAllowed) hadMessages.current = Date.now();
  const [, settleHero] = useState(0); const heroWait = hadMessages.current ? hadMessages.current + 2000 - Date.now() : 0;
  useEffect(() => { if (!heroAllowed || heroWait <= 0) return undefined; const timer = setTimeout(() => settleHero(n => n + 1), heroWait + 20); return () => clearTimeout(timer); }, [heroAllowed, heroWait > 0]);
  const showHero = heroAllowed && heroWait <= 0;
  const { scroll, toEnd, away, props: scrollProps } = useStickyScroll();
  const newBelow = useNewWhileAway(rows, away);
  const [showModels, setShowModels] = useState(false);
  const busy = sending || saving || data.active?.includes(bot.id);
  const selection = bot.model ? bot : data.defaultSelection;
  // A bot answering from the computer needs its IA logged in there, not on the phone; while the computer is off it just waits.
  const presence = data.presence?.[bot.id]; const computer = data.nodes?.find(node => node.online);
  const remote = presence?.where === 'pc' || (bot.home === 'pc' && !presence?.online);
  const own = remote ? (presence?.online ? computer?.connections?.[selection?.provider || 'codex'] || { loggedIn: false, message: 'Esta IA não está conectada no computador.' } : null) : data.connections?.[selection?.provider || 'codex'];
  // The bot's IA is not on offer at all: said for as long as it lasts, not only in the moment a message fails.
  const absent = data.models?.length && selection?.provider && !data.models.some(item => (item.provider || 'codex') === selection.provider)
    ? `O ${PROVIDER_NAMES[selection.provider] || selection.provider} não está conectado. ${desktop ? 'Toque em "Escolha o modelo"' : 'Toque em "IA", no topo,'} para usar outra IA, ou conecte-o.` : null;
  const status = error || absent || (own && !own.loggedIn ? own.message : !remote && !data.connection?.loggedIn ? data.connection?.message : data.modelsError);
  const phone = mode === 'phone' && nativeAvailable;
  // A bot answering from the computer browses in its own Chrome there, shown live here and in the computer's window.
  const pcBrowser = Boolean(desktop) || remote || data.browser?.pages?.[bot.id]?.where === 'pc';
  const browsing = phone || (desktop && pcBrowser);
  const [localFiles, setLocalFiles] = useState([]); const files = savedFiles ? savedFiles.value : localFiles, setFiles = savedFiles ? savedFiles.set : setLocalFiles;
  const [composerError, setComposerError] = useState('');
  // The bot's own browser panel; it stays open while the person has taken over.
  const [browserOpen, setBrowserOpen] = useState(false); const [browserKey, setBrowserKey] = useState(0);
  const help = data.browser?.help?.[bot.id];
  const assumed = data.browser?.control?.[bot.id] === 'person';
  useEffect(() => { if (!savedFiles) setFiles([]); setComposerError(''); const asked = !desktop && pendingBrowser.botId === bot.id; pendingBrowser.botId = null; setBrowserOpen(asked); }, [bot.id]);
  // Files shared from another app land in the tray, ready to send with a message.
  useEffect(() => {
    if (!incoming) return;
    const room = MAX_FILES - files.length; const added = phone ? (incoming.files || []).slice(0, room) : [];
    if (added.length) setFiles(old => [...old, ...added]);
    const problems = [...(incoming.problems || []), ...(phone && (incoming.files || []).length > room ? [`Uma mensagem leva até ${MAX_FILES} arquivos.`] : []), ...(!phone && incoming.files?.length ? ['Arquivos só chegam aos bots no modo Só no celular.'] : [])];
    setComposerError(problems.join(' '));
    onIncoming();
  }, [incoming]);
  // The computer's window keeps the bot's browser in its right bar: it asks for it there and tells here whether it is open.
  const openBrowser = () => (desktop ? desktopBus.emit('browser-open', { botId: bot.id }) : setBrowserOpen(true));
  useEffect(() => { if (assumed && interactive) openBrowser(); }, [assumed, interactive]);
  useEffect(() => desktopBus.on('browser-state', state => { if (desktop && state.botId === bot.id) setBrowserOpen(Boolean(state.open)); }), [bot.id]);
  // Tablets and the computer's window: the browser sits beside the conversation instead of above it.
  const [width, setWidth] = useState(0);
  // On the computer, a bot whose browser is not on this computer lives on the phone: its page is shown live here (PhoneBrowserLive).
  const phoneView = Boolean(desktop) && !browsing && (browserOpen || assumed);
  const showBrowser = browsing && (browserOpen || assumed), side = !desktop && (showBrowser || phoneView) && width >= 820;
  // While the bot works, new messages still go out and wait their turn (phone mode).
  // The supervisor queues what is written while the bot works (phone, computer window and iPhone web app alike); only the old
  // token-based computer mode answers one message at a time.
  const typing = mode === 'phone' ? sending || saving : busy;
  const canSend = !typing && (draft.trim() || files.length) && selection?.model;
  const addWebFiles = async list => {
    setComposerError('');
    try {
      const picked = Array.from(list || []); if (!picked.length) return;
      if (files.length + picked.length > MAX_FILES) throw new Error(`Uma mensagem leva até ${MAX_FILES} arquivos.`);
      if (picked.some(item => !item.size)) throw new Error('O arquivo está vazio.');
      const read = picked.map(readWebFile); setFiles(old => [...old, ...read].slice(0, MAX_FILES));
    } catch (e) { setComposerError(e.message); }
  };
  const pickWebFile = () => { const input = globalThis.document.createElement('input'); input.type = 'file'; input.multiple = true; input.onchange = () => addWebFiles(input.files); input.click(); };
  // Files dropped anywhere in the window, or pasted with Ctrl+V (a screenshot, a copied picture or file), attach to the open conversation.
  const dropRef = useRef(addWebFiles); dropRef.current = addWebFiles; const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!desktop || !interactive) return undefined;
    let depth = 0; const has = event => Boolean(event.dataTransfer?.types?.includes('Files')) && !reportOpen();
    const enter = event => { if (has(event)) { depth++; setDragging(true); } };
    const over = event => { if (has(event)) event.preventDefault(); };
    const leave = event => { if (has(event) && --depth <= 0) { depth = 0; setDragging(false); } };
    const drop = event => { depth = 0; setDragging(false); if (event.dataTransfer?.files?.length && !reportOpen()) { event.preventDefault(); dropRef.current(event.dataTransfer.files); } };
    const paste = event => {
      const list = Array.from(event.clipboardData?.files || []); if (!list.length || reportOpen()) return;
      // Copied text that also carries a picture (cells of a sheet) stays text; a screenshot or a copied picture or file becomes an attachment.
      if (event.clipboardData.getData('text/plain').trim()) return;
      event.preventDefault(); dropRef.current(list);
    };
    const events = [['dragenter', enter], ['dragover', over], ['dragleave', leave], ['drop', drop], ['paste', paste]];
    for (const [name, handler] of events) globalThis.addEventListener(name, handler);
    return () => { for (const [name, handler] of events) globalThis.removeEventListener(name, handler); setDragging(false); };
  }, [interactive]);
  const attach = async () => {
    setComposerError('');
    try {
      const file = await pickFile(); if (!file) return;
      if (files.length >= MAX_FILES) throw new Error(`Uma mensagem leva até ${MAX_FILES} arquivos.`);
      setFiles(old => [...old, file]);
    } catch (e) { setComposerError(e.message); }
  };
  // The latest tool step of the running task, so the person sees what the bot is doing right now.
  const running = data.tasks?.find(task => task.bot_id === bot.id && ['queued', 'running', 'waiting_approval'].includes(task.state));
  const step = running && data.activity?.find(item => item.task_id === running.id && /^tool_|^approval_/.test(item.kind));
  const waiting = data.approvals?.some(item => item.botId === bot.id);
  const asleep = offline(data, bot.id);
  const working = data.active?.includes(bot.id) && !asleep;
  const trail = useStepTrail(running?.id, running?.step || step?.detail);
  // "Editar" on a question, or a message written while one waits ("Ou diga o que mudar"): the action is refused and the words go to the bot.
  const pendingHere = (data.approvals || []).filter(item => item.botId === bot.id);
  const editApproval = async (approval, note) => { await onRespond(approval, false); return onSend(note); };
  // The IA's limit ran out on the newest message: what to do now, until the person picks or writes again.
  const [waitedLimit, setWaitedLimit] = useState(null); const [limitBusy, setLimitBusy] = useState(false);
  const lastUser = messages.find(item => item.role === 'user');
  const limit = !desktop && !working && lastUser?.status === 'error' && lastUser.limit && waitedLimit !== lastUser.id ? lastUser : null;
  const limitOther = limit && onReserve ? otherModel(data.models, remote && computer?.connections ? computer.connections : data.connections, limit.limit) : null;
  const useOther = async other => { setLimitBusy(true); try { await onReserve(other); await onSend(limit.text); } catch (e) { setComposerError(e.message); } finally { setLimitBusy(false); } };
  // The + on the phone opens "Adicionar": a file from here or from the computer, and shortcuts that start a request.
  const [attachOpen, setAttachOpen] = useState(false);
  const prefill = text => setDraft(old => old.trim() ? old : text);
  const attachGrid = [{ key: 'file', label: 'Arquivo', icon: 'file', onPress: attach, disabled: typing || files.length >= MAX_FILES },
    ...(computer ? [{ key: 'pc', label: 'Do PC', icon: 'laptop', onPress: () => prefill('Me mande do computador o arquivo ') }] : [])];
  const attachList = [{ key: 'routine', label: 'Criar rotina', sub: 'Repetir um pedido', icon: 'bolt', onPress: () => prefill('Crie uma rotina: ') },
    { key: 'commands', label: 'Comandos', sub: 'Atalhos com /, como /nova', icon: 'term', onPress: () => prefill('/') },
    ...(bot.isChief ? [{ key: 'team', label: 'Chamar outro bot', sub: 'Para ajudar nesta conversa', icon: 'users', onPress: () => prefill('Chame outro bot da equipe para ') }] : [])];
  const hue = HUE_OF(bot);
  const panel = desktop ? null : phoneView ? <PhoneBrowserLive bot={bot} assumed={assumed} call={browserCall} onControl={onBrowserControl} onClose={() => setBrowserOpen(false)} />
    : showBrowser ? <BotBrowserPanel key={browserKey} bot={bot} browser={data.browser} pc={pcBrowser} call={browserCall} onControl={onBrowserControl} onClose={() => setBrowserOpen(false)} side={side} onFile={onFile} color={hue} /> : null;
  const toggleBrowser = () => assumed ? setBrowserKey(key => key + 1) : setBrowserOpen(value => !value);
  return <View style={styles.chatScreen} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {!desktop ? <ChatTop bot={bot} faceless={showHero || (!bot.isChief && !bot.messageCount && !rows.length)} onProfile={onProfile} onBack={onBack} nav={bot.isChief ? nav : null}
      avatarState={waiting ? 'waiting' : asleep ? 'sleeping' : working ? 'working' : 'idle'}
      state={waiting ? 'esperando você' : working ? 'trabalhando' : asleep ? 'offline' : limit ? 'pausado' : remote ? 'no computador' : ''} stateColor={waiting ? C.amber : working ? C.accent : C.muted}
      modelsOpen={showModels && !working} onModels={() => setShowModels(value => !value)}
      browser={browsing ? { open: browserOpen || assumed, onPress: toggleBrowser } : null} />
    : <View style={styles.chatHeader}>
      {onBack ? <IconButton icon="back" label="Voltar ao início" onPress={onBack} size={40} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`Abrir perfil de ${bot.name}`} onPress={onProfile}><Avatar bot={bot} size={desktop ? 32 : 44} state={waiting ? 'waiting' : asleep ? 'sleeping' : working ? 'working' : 'idle'} /></Pressable>
      <View style={styles.chatTitleCopy}>
        <Text style={styles.chatTitle} numberOfLines={1}>{bot.name}</Text>
        {waiting ? <Text style={[styles.chatSubtitle, { color: C.amber }]}>Esperando sua decisão</Text>
          : working ? <View style={styles.botWorking}><Text style={[styles.chatSubtitle, { color: hue }]}>Trabalhando</Text><Dots color={hue} /></View>
          : <Pressable accessibilityRole="button" accessibilityLabel="Alterar modelo e raciocínio" onPress={() => setShowModels(value => !value)} style={styles.modelToggle}>
            <Text style={styles.chatSubtitle} numberOfLines={1}>{asleep ? `Offline · ${seenText(data.presence[bot.id], true)}` : `${bot.home === 'any' && data.presence?.[bot.id]?.where === 'pc' ? 'No computador · ' : ''}${findModel(data.models || [], selection)?.displayName || 'Escolha o modelo'} · ${EFFORT_NAMES[selection?.reasoningEffort] || 'Padrão'}`}</Text><Icon name="down" size={13} color={C.muted} /></Pressable>}
      </View>
    </View>}
    {bot.isChief ? <ChiefStatus onTeam={onTeam} /> : null}
    {status ? <View style={desktop ? null : { paddingHorizontal: 12 }}><Notice text={status} loading={connectionBusy} onRetry={onConnection} onConnect={native?.ai && (!(data.models || []).length || /não está conectad|Entre n|Instale o|Nenhuma IA/.test(status)) ? () => desktopBus.emit('open-guide') : null} onLogs={error ? onLogs : null} /></View> : null}
    {showModels && !working ? <View style={styles.modelPanel}><ModelSettings models={data.models || []} connections={remote && computer?.connections ? computer.connections : data.connections} selection={selection} disabled={busy} onChange={onSettings} aiAccounts={data.aiAccounts} home={bot.home || 'phone'} account={bot.aiAccount} /></View> : null}
    {/* While the person drives, the browser cannot be lost: the globe brings the full screen back. */}
    {side ? null : panel}
    <View style={side ? styles.chatSplit : { flex: 1 }}>
    <View style={side ? { width: Math.max(360, Math.round(width * 0.42)) } : { flex: 1 }}>
    <KeyboardArea>
    <View style={styles.messagesWrap}>
    {sessionsOpen ? <SessionList sessions={sessions} current={current?.id} more={more} onEarlier={onEarlier} onPick={id => { setSessionsOpen(false); if (id !== current?.id) onResume?.(id); }} onClose={() => setSessionsOpen(false)} /> : null}
    <FlatList showsVerticalScrollIndicator={!desktop} ref={scroll} style={[styles.messages, readingColumn]} contentContainerStyle={styles.messagesContent} keyboardShouldPersistTaps="handled"
      inverted data={shown} keyExtractor={messageKey} initialNumToRender={15} windowSize={7} maxToRenderPerBatch={4}
      {...scrollProps} removeClippedSubviews={false} maintainVisibleContentPosition={away ? { minIndexForVisible: 0 } : undefined}
      onEndReached={more && !bot.isChief ? () => onEarlier().catch(() => {}) : undefined} onEndReachedThreshold={0.25}
      ListFooterComponent={more && !bot.isChief ? <EarlierButton onPress={onEarlier} /> : null}
      ListEmptyComponent={<View>
      {!bot.messageCount && !bot.isChief && <View style={styles.chatEmpty}><Avatar bot={bot} size={96} state={asleep ? 'sleeping' : 'idle'} /><Text style={styles.chatEmptyTitle}>Diga oi para {bot.name}.</Text>
        <Text style={styles.chatEmptyText}>Conte o que você precisa. Em Perfil você vê e muda o que este bot pode fazer.</Text>
        {['Oi! Vamos nos conhecer?', 'O que você consegue fazer por mim?'].map(text => <Pressable key={text} accessibilityRole="button" disabled={busy} onPress={() => onSend(text)} style={({ pressed }) => [styles.greetingButton, pressed && styles.pressed]}><Text style={styles.greetingText}>{text}</Text><Icon name="send" size={15} color={C.accent} /></Pressable>)}
      </View>}
      </View>}
      renderItem={({ item }) => item.role === 'day' ? <DayLine text={item.text} /> : item.role === 'system' ? <Text style={styles.roomGone}>{item.text}</Text>
        : <Appear skip={desktop || !fresh.has(messageKey(item))} inverted><Actionable message={item} onHold={hold}><Message message={item} bot={bot} models={data.models || []} busy={busy} onRetry={retryMessage} onFile={openFile} fileBusy={fileBusy} /></Actionable></Appear>}
      ListHeaderComponent={<View style={{ gap: 16 }}>
      {bot.isChief && !showHero ? <DelegationCards onRoom={onTeamRoom} since={messages[0]?.createdAt || visitStart} /> : null}
      {phone && passwordAsk?.botId === bot.id ? <PasswordOfferCard offer={passwordAsk} bot={bot} onAnswer={onPasswordAnswer} /> : null}
      {desktop && assumed ? <ReturnCard bot={bot} onReturn={() => onBrowserControl('bot')} /> : null}
      {browsing && help && !assumed ? <BrowserHelpCard bot={bot} help={help} onPc={pcBrowser} onOpen={() => { openBrowser(); onBrowserControl('person').catch(() => {}); }} /> : null}
      {browserCall && (data.phone?.controller?.botId === bot.id || data.phone?.help?.[bot.id] || data.phone?.control === 'person') ? <PhoneLiveCard bot={bot} phone={data.phone} call={browserCall} onStop={onPhoneStop} onControl={onPhoneControl} /> : null}
      {/* the steps of the bot's browser belong to the browser: they show only while it is open */}
      {browserCall && showBrowser ? <BrowserTimeline bot={bot} call={browserCall} working={Boolean(working)} /> : null}
      {pendingHere.map(approval => desktop ? <ApprovalCard key={approval.id} approval={approval} bot={bot} onRespond={onRespond} busy={approvalBusy === approval.id} />
        : <Appear key={approval.id} inverted><ApprovalPrompt approval={approval} onRespond={(...args) => { haptic('confirm'); return onRespond(...args); }} onEdit={editApproval} busy={approvalBusy === approval.id} /></Appear>)}
      {limit ? <Appear inverted><LimitCard provider={limit.limit} resetsAt={limitReset(data.usage?.limits, limit.limit)} other={limitOther} busy={limitBusy} onUse={useOther} onWait={() => setWaitedLimit(limit.id)} /></Appear> : null}
      {asleep && running ? <View style={styles.thinking}><Avatar bot={bot} size={34} state="sleeping" tile={false} />
        <View style={styles.thinkingCard}>
          <Text style={styles.thinkingText}>Esperando o computador ligar</Text>
          <Text style={styles.thinkingStep}>{bot.name} vive no computador. A mensagem segue assim que ele conectar.</Text>
          <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8} style={styles.stopButton}><Icon name="stop" size={13} color={C.muted} /><Text style={styles.stopText}>Cancelar</Text></Pressable>
        </View>
      </View> : null}
      {mode === 'phone' ? <QueuePanel queued={(data.tasks || []).filter(task => task.bot_id === bot.id && task.state === 'queued')} running={(data.tasks || []).some(task => task.bot_id === bot.id && ['running', 'waiting_approval'].includes(task.state))} paused={Boolean(data.pausedQueues?.includes(bot.id))}
        onPause={paused => onQueuePause(bot.id, paused)} onCancel={onCancelTask} onSteer={text => onSteer(bot.id, text)} /> : null}
      {!desktop && working && !waiting && !liveText ? <Appear inverted><WorkCard steps={trail} queued={running?.state === 'queued'} color={hue} onDetails={onActivity} onStop={mode === 'phone' ? onCancel : null} /></Appear> : null}
      {desktop && working && (!liveText || waiting) && <View style={styles.thinking}><Avatar bot={bot} size={34} state={waiting ? 'waiting' : 'working'} tile={false} />
        <View style={styles.thinkingCard}>
          <View style={styles.botWorking}><Text style={styles.thinkingText}>{waiting ? 'Esperando sua aprovação' : running?.state === 'queued' ? 'Na fila' : 'Pensando'}</Text>{waiting ? null : <Dots color={hue} />}</View>
          {running?.step || step ? <Text style={styles.thinkingStep} numberOfLines={1}>{running?.step || step.detail}</Text> : null}
          {mode === 'phone' ? <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8} style={styles.stopButton}><Icon name="stop" size={13} color={C.muted} /><Text style={styles.stopText}>Parar</Text></Pressable> : null}
        </View>
      </View>}
      </View>} />
    {/* The start screen fades away under the first message instead of being cut. */}
    {bot.isChief ? <FadePresence show={showHero} style={FILL}><ChiefHero bot={bot} call={browserCall} state={waiting ? 'waiting' : asleep ? 'sleeping' : working ? 'working' : 'idle'} onSessions={bot.messageCount ? () => setSessionsOpen(true) : null} resume={latestSession?.title} onResume={latestSession ? () => onResume?.(latestSession.id) : null} /></FadePresence> : null}
    {desktop ? (away ? <ToEndButton onPress={toEnd} /> : null) : <FadePresence show={away} style={FILL}><ToEndButton onPress={toEnd} count={newBelow} /></FadePresence>}
    </View>
    {dragging ? <View pointerEvents="none" style={styles.dropOverlay}><View style={styles.dropBox}><Icon name="plus" size={28} color={C.accent} /><Text style={styles.dropText}>Solte para anexar à mensagem</Text></View></View> : null}
    <View style={[styles.composerArea, readingColumn, !desktop && !bot.isChief && BOTTOM ? { paddingBottom: BOTTOM + 8 } : null]}>
      {error ? <Text style={styles.composerError}>A mensagem não foi enviada. Veja o aviso no topo.</Text> : null}
      {composerError ? <Text style={styles.composerError}>{composerError}</Text> : null}
      {files.length ? <ScrollView horizontal style={styles.fileTray} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">{files.map((file, index) =>
        <View key={index} style={styles.fileChip}><FileChip file={file} onRemove={() => setFiles(old => old.filter((_, i) => i !== index))} /></View>)}</ScrollView> : null}
      <Composer value={draft} setValue={setDraft} editable={mode === 'phone' || !typing} canSend={Boolean(canSend)} phone={phone} call={browserCall} onError={setComposerError}
        onSend={async () => { haptic(); if (!desktop && pendingHere.length && draft.trim()) for (const approval of pendingHere) await onRespond(approval, false); if (await onSend(draft, files)) { setFiles([]); toEnd(); } }} accessibilityLabel="Sua mensagem"
        onStop={working ? onCancel : null}
        placeholder={mode !== 'phone' && typing ? 'Aguarde a resposta…' : !desktop && pendingHere.length ? 'Ou diga o que mudar' : busy ? (desktop ? 'Mande mais, ele lê na sequência…' : 'Mande outra coisa') : !desktop ? (bot.isChief ? 'Peça qualquer coisa' : 'Mensagem') : `Converse com ${bot.name}…`}
        onAttach={pwa ? pickWebFile : phone ? () => setAttachOpen(true) : desktop ? pickWebFile : null} attachDisabled={pwa || desktop ? typing || files.length >= MAX_FILES : false} />
      {phone ? <AttachSheet visible={attachOpen} onClose={() => setAttachOpen(false)} grid={attachGrid} list={attachList} /> : null}
    </View>
    </KeyboardArea>
    <MessageActionSheet message={held} onClose={() => setHeld(null)} onQuote={message => setDraft(old => quoteOf(message) + old)} onPin={onPin} onResend={message => onSend(message.text)} canResend={!typing} />
    </View>
    {side ? <View style={styles.chatSide}>{panel}</View> : null}
    </View>
  </View>;
}

export function ChatScreen(props) {
  const selector = useMemo(() => selectConversation(props.bot.id), [props.bot.id]);
  const slice = useStore(selector);
  return slice?.bot ? <ChatView key={props.bot.id} {...props} {...slice} /> : null;
}

const messageKey = message => message.renderKey || message.id;
const FILL = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 };

/** "Hoje", "Ontem" or the date, between the messages of two days. */
function DayLine({ text }) {
  return <View accessibilityRole="header" style={{ alignItems: 'center', paddingVertical: 6 }}>
    <Text style={{ color: C.muted, fontFamily: F.s, fontSize: 12, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: C.surface, overflow: 'hidden' }}>{text}</Text>
  </View>;
}

// "Ver sessões": every visit with the Chefe, newest first, each named by what the person said first.
function SessionList({ sessions, current, more, onEarlier, onPick, onClose }) {
  return <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: C.bg, zIndex: 5 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
      <IconButton icon="back" label="Voltar" onPress={onClose} size={38} /><Text style={{ color: C.text, fontFamily: F.x, fontSize: 18, flex: 1 }}>Sessões</Text></View>
    <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
      {sessions.length ? sessions.map(item => <Pressable key={item.id} accessibilityRole="button" onPress={() => onPick(item.id)} style={({ pressed }) => [{ paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line, gap: 2 }, pressed && { opacity: 0.7 }]}>
        <Text style={{ color: C.text, fontFamily: F.s, fontSize: 15 }} numberOfLines={2}>{item.title}</Text>
        <Text style={{ color: item.id === current || item.id === sessions[0]?.id ? C.accent : C.muted, fontFamily: F.m, fontSize: 12.5 }}>{item.id === current ? 'Aberta · ' : item.id === sessions[0]?.id ? 'Atual · ' : ''}{new Date(item.last).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} · {item.count} {item.count === 1 ? 'mensagem' : 'mensagens'}</Text></Pressable>)
        : <Text style={{ color: C.muted, fontFamily: F.m, fontSize: 14, paddingTop: 12 }}>Nenhuma sessão carregada ainda.</Text>}
      {more ? <EarlierButton onPress={onEarlier} /> : null}
    </ScrollView>
  </View>;
}
