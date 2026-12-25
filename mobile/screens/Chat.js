import { memoryMenu, useConversationMemory } from '../state/conversation-memory';
import { ChiefStatus, DelegationCards, DirectDelegationCard, DirectDelegationCards } from '../components/ChiefTeam';
import { finishedTeam, withTeam } from '../state/chief-home';
import { ChiefHero } from '../components/ChiefHero';
import { botStateInfo } from '../mascot-state';
import { inTime, openedLine, internalTeamPrompt } from '../state/sessions';
import { KeyboardArea } from '../keyboard';
import { useMemo } from 'react';
import { useStore } from '../state/useStore';
import { selectConversation } from '../state/store';
import { useLiveCallback, useStickyScroll, offline, HUE_OF, IconButton, Avatar, Dots, seenText, findModel, EFFORT_NAMES, Notice, ModelSettings, EarlierButton, PasswordOfferCard, ToEndButton, Composer, PROVIDER_NAMES } from '../components/shared';
import { mergeNextStepDraft, nextStepDraft } from '../next-step';
import { useState, useEffect, useRef } from 'react';
import { nativeAvailable, pickFile } from '../native';
import { reportOpen } from '../components/Report';
import { desktop, native, pwa, desktopBus, readingColumn } from '../desktop';
import { Animated, FlatList, View, Pressable, Text, ScrollView } from 'react-native';
import { styles, BOTTOM } from '../styles';
import { C, F, Icon } from '../theme';
import PhoneBrowserLive from '../components/PhoneBrowserLive';
import BotBrowserPanel, { BrowserHelpCard, BrowserTimeline, PhoneLiveCard, ReturnCard } from '../BotBrowserPanel';
import { LiveMessage } from '../components/Message';
import { FileChip } from '../RichMessage';
import { QueuePanel } from '../components/QueuePanel';
import { PhoneTop, TOP_SPACE, usePhoneScroll } from '../components/PhoneTop';
import { WorkCard, ApprovalPrompt, AttachSheet, LimitCard, useStepTrail, limitReset, otherModel } from '../components/Conversation';
import { Actionable, MessageActionSheet, quoteOf } from '../components/MessageActions';
import { Appear, FadePresence, haptic, withDays, useNewWhileAway, useFreshRows, useUnreadLine, useVisibleMessages } from '../components/Motion';
// Files in one message (the supervisor's attachments LIMITS.files says the same).
const MAX_FILES = 20;
// The first unread message goes to the top of what can be seen (the phone's header covers a part): when everything new fits, the list stays at its end.
const FIRST_UNREAD = desktop ? 1 : 0.78;

// The computer's window attaches files from the browser (button or drop), up to 5 per message and of any size: the file
// stays a Blob here and goes to the phone in parts when the message is sent (uploadWebFiles in App.js).
const readWebFile = file => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: file.name, mime: file.type || 'application/octet-stream', size: file.size, blob: file });

// When this visit began: the team's replies from before it are not news on the empty start.
const visitStart = new Date().toISOString();
export function ChatView({ tourTip, onNewRoutine, onDeliveryStep, memoryVersion, nav, bell, onApprovals, connectionBusy, onMemory, onTeam, onTeamRoom, onTeamBot, interactive = true, savedFiles, drafts, draftKeys, onQueuePause, onSteer, onCancelTask, onPin, onReact, onDeleteMessage, focusMessage, onVisibleMessages, voiceTrigger = 0, bot, data, error, onLogs, draft, setDraft, sending, saving, mode, onBack, onSend, onRetry, onSettings, onConnection, onDelete, onCancel, onProfile, onRespond, approvalBusy, onActivity, onReserve, onBrowserControl, browserCall, onPhoneStop, onPhoneControl, onFile, fileBusy, incoming, onIncoming, passwordAsk, onPasswordAnswer, more, onEarlier }) {
  const retryMessage = useLiveCallback(onRetry);
  const [draftTime] = useState(() => new Date().toISOString());
  const [held, setHeld] = useState(null);
  const hold = useLiveCallback(message => setHeld(message));
  const openFile = useLiveCallback(onFile);
  const input = useRef(null);
  const [highlightedId, setHighlightedId] = useState(null);
  const [listReset, setListReset] = useState(0);
  const [initialNum, setInitialNum] = useState(10);
  const lastFocus = useRef(null);
  const focusTries = useRef(0);
  const nextStep = useLiveCallback((step, message) => {
    if (step.kind === 'expand' || step.kind === 'share' || (step.kind === 'routine' && bot.isChief)) {
      setDraft(old => mergeNextStepDraft(old, nextStepDraft(step, message)));
      input.current?.focus();
      return;
    }
    return onDeliveryStep(step, message);
  });
  // Continuous conversation: all messages stay in chronological order (newest at the bottom), hiding legacy session-open markers.
  const messages = useMemo(() => inTime(bot.messages.filter(item => !item.feedOnly && !openedLine(item) && !internalTeamPrompt(item))).reverse(), [bot.messages]);
  const liveText = drafts?.[bot.id];
  const liveId = draftKeys?.[bot.id] || (liveText ? 'draft:' + bot.id : null);
  const team = useStore(finishedTeam);
  const timeline = useMemo(() => bot.isChief && onTeamBot ? withTeam(messages, team) : messages, [messages, team, bot.isChief, Boolean(onTeamBot)]);
  const rows = useMemo(() => liveId ? [{ id: liveId, role: 'assistant', status: 'complete', streaming: true, createdAt: draftTime }, ...timeline] : timeline, [timeline, liveId, draftTime]);
  const dated = useMemo(() => withDays(rows), [rows]);
  const shown = useUnreadLine(dated, bot.firstUnreadId);
  const visibility = useVisibleMessages(onVisibleMessages, bot.firstUnreadId);
  // What arrives while the screen is open slides in; what was already there just shows.
  const fresh = useFreshRows(shown, bot.messageCount, messageKey);
  const loadingMessages = Boolean(bot.messageCount) && !bot.messages.length;
  const phoneStatus = data.phone;
  const phoneCard = phoneStatus?.controller?.botId === bot.id || phoneStatus?.help?.[bot.id] || (!phoneStatus?.own && phoneStatus?.control === 'person');
  // The greeting covers the whole chat: never over the card of the phone in use.
  const showHero = Boolean(bot.isChief) && !phoneCard && !loadingMessages && !more && !messages.length && !liveId && !sending && !saving && !data.active?.includes(bot.id) && !(data.approvals || []).some(item => item.botId === bot.id);
  const { scroll, toEnd, away, props: scrollProps } = useStickyScroll();
  const topScroll = usePhoneScroll(scrollProps.onScroll);
  const [topInset, setTopInset] = useState(TOP_SPACE);
  const MessageList = desktop ? FlatList : Animated.FlatList;
  const newBelow = useNewWhileAway(rows, away);
  useEffect(() => {
    if (!focusMessage?.id || lastFocus.current === focusMessage.seq) return undefined;
    const index = shown.findIndex(item => item.id === focusMessage.id);
    if (index < 0) return undefined;
    lastFocus.current = focusMessage.seq;
    focusTries.current = 0;
    // Opening at the first unread only places the list: the divider says the rest. A message that was looked for glows.
    if (!focusMessage.quiet) setHighlightedId(focusMessage.id);
    if (index >= initialNum) {
      setInitialNum(Math.min(shown.length, index + 8));
      setListReset(n => n + 1);
    }
    const timer = setTimeout(() => {
      scroll.current?.scrollToIndex?.({ index, animated: false, viewPosition: focusMessage?.quiet ? FIRST_UNREAD : 0.5 });
    }, index >= initialNum ? 180 : 100);
    return () => clearTimeout(timer);
  }, [focusMessage?.id, focusMessage?.seq, shown.length, initialNum]);
  useEffect(() => { if (!highlightedId) return undefined; const clear = setTimeout(() => setHighlightedId(null), 3200); return () => clearTimeout(clear); }, [highlightedId]);
  const [showModels, setShowModels] = useState(false);
  const busy = sending || saving || data.active?.includes(bot.id);
  const selection = bot.model ? bot : data.defaultSelection;
  // A bot answering from the computer needs its IA logged in there, not on the phone; while the computer is off it just waits.
  const presence = data.presence?.[bot.id]; const computer = data.nodes?.find(node => node.online);
  const remote = presence?.where === 'pc' || (bot.home === 'pc' && !presence?.online);
  const own = remote ? (presence?.online ? computer?.connections?.[selection?.provider || 'codex'] || { loggedIn: false, message: 'Esta IA não está conectada no computador.' } : null) : data.connections?.[selection?.provider || 'codex'];
  // The bot's IA is not on offer at all: said for as long as it lasts, not only in the moment a message fails.
  const absent = data.models?.length && selection?.provider && !data.models.some(item => (item.provider || 'codex') === selection.provider)
    ? `O ${PROVIDER_NAMES[selection.provider] || selection.provider} não está conectado. ${desktop ? 'Toque em "Escolha o modelo"' : 'Abra “Alterar modelo e raciocínio” no topo'} para usar outra IA, ou conecte-o.` : null;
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
  useEffect(() => { if (!savedFiles) setFiles([]); setComposerError(''); setBrowserOpen(false); }, [bot.id]);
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
  const canSend = !typing && (draft.trim() || files.length) && (selection?.model || (bot.isChief && mode === 'phone' && !files.length));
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
  const ownTasks = data.tasks?.filter(task => task.bot_id === bot.id) || [];
  const running = ownTasks.find(task => ['running', 'waiting_approval'].includes(task.state)) || ownTasks.find(task => task.state === 'queued');
  const step = running && data.activity?.find(item => item.task_id === running.id && /^tool_|^approval_/.test(item.kind));
  const waiting = Boolean(data.approvals?.some(item => item.botId === bot.id) || data.decisions?.some(item => item.botId === bot.id || item.bot === bot.name));
  const asleep = offline(data, bot.id);
  const working = data.active?.includes(bot.id) && !asleep;
  const mascotStatus = botStateInfo(bot, data, { stepDetail: running?.step || step?.detail });
  const mascotTone = { amber: C.amber, accent: C.accent, good: C.good, muted: C.muted }[mascotStatus.toneKey] || C.muted;
  const trail = useStepTrail(running?.id, running?.step || step?.detail);
  // "Editar" on a question, or a message written while one waits ("Ou diga o que mudar"): the action is refused and the words go to the bot.
  const pendingHere = (data.approvals || []).filter(item => item.botId === bot.id && !item.roomId);
  const editApproval = (approval, note) => onRespond(approval, false, false, note);
  // The IA's limit ran out on the newest message: what to do now, until the person picks or writes again.
  const [waitedLimit, setWaitedLimit] = useState(null); const [limitBusy, setLimitBusy] = useState(false);
  const lastUser = messages.find(item => item.role === 'user');
  const limit = !desktop && !working && lastUser?.status === 'error' && lastUser.limit && waitedLimit !== lastUser.id ? lastUser : null;
  const limitOther = limit && onReserve ? otherModel(data.models, remote && computer?.connections ? computer.connections : data.connections, limit.limit) : null;
  const useOther = async other => { setLimitBusy(true); try { await onReserve(other); await onSend(limit.text); } catch (e) { setComposerError(e.message); } finally { setLimitBusy(false); } };
  // The + on the phone opens "Adicionar": a file from here or from the computer, and shortcuts that start a request.
  const [attachOpen, setAttachOpen] = useState(false);
  const memory = useConversationMemory(browserCall, mode === 'phone' ? bot.id : null, false, memoryVersion, lastUser?.id, setComposerError);
  const memoryItems = memoryMenu(memory);
  const prefill = text => setDraft(old => old.trim() ? old : text);
  const attachGrid = [{ key: 'file', label: 'Arquivo', icon: 'file', onPress: desktop || pwa ? pickWebFile : attach, disabled: typing || files.length >= MAX_FILES },
    ...(computer ? [{ key: 'pc', label: 'Do PC', icon: 'laptop', onPress: () => prefill('Me mande do computador o arquivo ') }] : [])];
  const attachList = [...memoryItems, { key: 'routine', label: 'Criar rotina', sub: 'Agendar uma tarefa ou um lembrete', icon: 'bolt', onPress: () => { if (!bot.isChief && onNewRoutine) onNewRoutine(); else { prefill('Crie uma rotina: '); input.current?.focus?.(); } } },
    { key: 'commands', label: 'Comandos', sub: 'Atalhos com /, como /nova', icon: 'term', onPress: () => prefill('/') },
    ...(bot.isChief ? [{ key: 'team', label: 'Chamar outro bot', sub: 'Para ajudar nesta conversa', icon: 'users', onPress: () => prefill('Chame outro bot da equipe para ') }] : [])];
  const hue = HUE_OF(bot);
  const panel = desktop ? null : phoneView ? <PhoneBrowserLive bot={bot} assumed={assumed} call={browserCall} onControl={onBrowserControl} onClose={() => setBrowserOpen(false)} />
    : showBrowser ? <BotBrowserPanel key={browserKey} bot={bot} browser={data.browser} pc={pcBrowser} call={browserCall} onControl={onBrowserControl} onClose={() => setBrowserOpen(false)} side={side} onFile={onFile} color={hue} /> : null;
  const toggleBrowser = () => assumed ? setBrowserKey(key => key + 1) : setBrowserOpen(value => !value);
  const teamStatusBar = bot.isChief ? <ChiefStatus excludeBotId={bot.id} onTeam={onTeam} onApprovals={onApprovals} /> : null;
  const connectionNotice = status ? <View style={desktop ? null : { paddingHorizontal: 12 }}><Notice text={status} loading={connectionBusy} onRetry={onConnection} onConnect={native?.ai && (!(data.models || []).length || /não está conectad|Entre n|Instale o|Nenhuma IA/.test(status)) ? () => desktopBus.emit('open-guide') : null} onLogs={error ? onLogs : null} /></View> : null;
  return <View style={styles.chatScreen} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {desktop ? <View style={styles.chatHeader}>
      {onBack ? <IconButton icon="back" label="Voltar ao início" onPress={onBack} size={40} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`Abrir perfil de ${bot.name}`} onPress={onProfile} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Avatar bot={bot} size={desktop ? 32 : 44} state={mascotStatus.state} animated={false} /></Pressable>
      <View style={styles.chatTitleCopy}>
        <Text style={styles.chatTitle} numberOfLines={1}>{bot.name}</Text>
        {waiting ? <Text style={[styles.chatSubtitle, { color: C.amber }]}>Esperando sua decisão</Text>
          : working ? <View style={styles.botWorking}><Text style={[styles.chatSubtitle, { color: hue }]} numberOfLines={1}>{mascotStatus.headline}</Text><Dots color={hue} /></View>
          : mascotStatus.state === 'sleeping' && !asleep ? <Text style={styles.chatSubtitle} numberOfLines={1}>{mascotStatus.headline}</Text>
          : <Pressable accessibilityRole="button" accessibilityLabel="Alterar modelo e raciocínio" onPress={() => setShowModels(value => !value)} style={styles.modelToggle}>
            <Text style={styles.chatSubtitle} numberOfLines={1}>{asleep ? `Offline · ${seenText(data.presence[bot.id], true)}` : `${bot.home === 'any' && data.presence?.[bot.id]?.where === 'pc' ? 'No computador · ' : ''}${findModel(data.models || [], selection)?.displayName || 'Escolha o modelo'} · ${EFFORT_NAMES[selection?.reasoningEffort] || 'Padrão'}`}</Text><Icon name="down" size={13} color={C.muted} /></Pressable>}
      </View>
    </View> : null}
    {!desktop && ((showModels && !working) || (!side && panel) || showHero) ? <View style={{ height: topInset }} /> : null}
    {desktop || showHero ? <>{teamStatusBar}{tourTip}{connectionNotice}</> : null}
    {showModels && !working ? <View style={styles.modelPanel}><ModelSettings models={data.models || []} connections={remote && computer?.connections ? computer.connections : data.connections} selection={selection} disabled={busy} onChange={onSettings} aiAccounts={data.aiAccounts} home={bot.home || 'phone'} account={bot.aiAccount} /></View> : null}
    {/* While the person drives, the browser cannot be lost: the globe brings the full screen back. */}
    {side ? null : panel}
    <View style={side ? styles.chatSplit : { flex: 1 }}>
    <View style={side ? { width: Math.max(360, Math.round(width * 0.42)) } : { flex: 1 }}>
    <KeyboardArea>
    <View style={styles.messagesWrap}>
    <MessageList key={listReset} showsVerticalScrollIndicator={!desktop} ref={scroll} style={[styles.messages, readingColumn]} contentContainerStyle={[styles.messagesContent, !desktop && !showHero && !(showModels && !working) && (side || !panel) && { paddingBottom: topInset }]} keyboardShouldPersistTaps="handled"
      inverted data={shown} keyExtractor={messageKey} initialNumToRender={initialNum} windowSize={highlightedId ? 40 : 5} maxToRenderPerBatch={highlightedId ? 80 : 4}
      {...scrollProps} onScroll={desktop ? scrollProps.onScroll : topScroll.onScroll} scrollEventThrottle={desktop ? scrollProps.scrollEventThrottle : 16} {...visibility} removeClippedSubviews={false} maintainVisibleContentPosition={away ? { minIndexForVisible: 0 } : undefined}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        scroll.current?.scrollToOffset?.({ offset: Math.max(0, index * (averageItemLength || 100)), animated: false });
        if (focusTries.current++ < 8) setTimeout(() => scroll.current?.scrollToIndex?.({ index, animated: false, viewPosition: focusMessage?.quiet ? FIRST_UNREAD : 0.5 }), 120);
      }}
      onEndReached={more ? () => onEarlier().catch(() => {}) : undefined} onEndReachedThreshold={0.25}
      ListFooterComponent={more ? <EarlierButton onPress={onEarlier} /> : null}
      ListEmptyComponent={<View>
      {!bot.messageCount && !bot.isChief && <View style={styles.chatEmpty}>
        {desktop ? <><Avatar bot={bot} size={96} state={mascotStatus.state} animated />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14, backgroundColor: C.surface }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: mascotTone }} />
          <Text style={{ color: mascotStatus.state === 'idle' ? C.muted : mascotTone, fontFamily: F.s, fontSize: 12.5 }}>{mascotStatus.headline}</Text>
        </View></> : null}
        <Text style={styles.chatEmptyTitle}>Diga oi para {bot.name}.</Text>
        <Text style={styles.chatEmptyText}>Conte o que você precisa. Em Perfil você vê e muda o que este bot pode fazer.</Text>
        {['Oi! Vamos nos conhecer?', 'O que você consegue fazer por mim?'].map(text => <Pressable key={text} accessibilityRole="button" accessibilityLabel={text} disabled={busy} onPress={() => onSend(text)} style={({ pressed }) => [styles.greetingButton, pressed && styles.pressed]}><Text style={styles.greetingText}>{text}</Text><Icon name="send" size={15} color={C.accent} /></Pressable>)}
      </View>}
      </View>}
      renderItem={({ item }) => {
        if (item.role === 'day') return <DayLine text={item.text} unread={item.id.startsWith('unread:')} />;
        if (item.role === 'team') return <DirectDelegationCard group={item} onBot={onTeamBot} />;
        if (item.role === 'system') return <Text style={[styles.roomGone, highlightedId === item.id && { color: C.accent }]}>{item.text}</Text>;
        // Being written, just sent or saved: always the same elements, or the row would be rebuilt (and blink) when it settles.
        const settling = item.streaming || item.optimistic, message = item.streaming && liveText ? { ...item, text: liveText } : item;
        return <Appear skip={desktop || !fresh.has(messageKey(item))} inverted><Actionable message={message} onHold={settling ? nothing : hold}><LiveMessage stream={item.streaming && !liveText ? bot.id : undefined} message={message} bot={bot} models={data.models || []} busy={busy} onRetry={retryMessage} onFile={openFile} fileBusy={fileBusy} onHold={settling ? undefined : hold} focused={highlightedId === item.id} onNextStep={!settling && onDeliveryStep ? nextStep : undefined} hasChief={Boolean(onNewRoutine)} /></Actionable></Appear>;
      }}
      ListHeaderComponent={<View style={{ gap: 16 }}>
      {!desktop && !showHero ? <>{teamStatusBar}{tourTip}{connectionNotice}</> : null}
      {bot.isChief && onTeamBot ? <DirectDelegationCards onBot={onTeamBot} /> : null}
      {bot.isChief && !showHero ? <DelegationCards onRoom={onTeamRoom} since={messages[0]?.createdAt || visitStart} /> : null}
      {phone && passwordAsk?.botId === bot.id ? <PasswordOfferCard offer={passwordAsk} bot={bot} onAnswer={onPasswordAnswer} /> : null}
      {desktop && assumed ? <ReturnCard bot={bot} onReturn={() => onBrowserControl('bot')} /> : null}
      {browsing && help && !assumed ? <BrowserHelpCard bot={bot} help={help} onPc={pcBrowser} onOpen={() => { openBrowser(); onBrowserControl('person').catch(e => setComposerError(e?.message || 'Não consegui assumir o navegador.')); }} /> : null}
      {browserCall && phoneCard ? <PhoneLiveCard bot={bot} phone={phoneStatus} call={browserCall} onStop={onPhoneStop} onControl={onPhoneControl} /> : null}
      {/* the steps of the bot's browser belong to the browser: they show only while it is open */}
      {browserCall && showBrowser ? <BrowserTimeline bot={bot} call={browserCall} working={Boolean(working)} /> : null}
      {pendingHere.map(approval => <Appear key={approval.id} skip={desktop} inverted><ApprovalPrompt approval={approval}
        onRespond={(...args) => { if (!desktop) haptic('confirm'); return onRespond(...args); }} onEdit={editApproval} busy={approvalBusy === approval.id} /></Appear>)}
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
      {!desktop && working && !waiting && !liveId ? <Appear inverted><WorkCard steps={trail} queued={running?.state === 'queued'} color={hue} onDetails={onActivity} onStop={mode === 'phone' ? onCancel : null} /></Appear> : null}
      {desktop && working && !waiting && !liveId && <View style={styles.thinking}><Avatar bot={bot} size={34} state="working" tile={false} />
        <View style={styles.thinkingCard}>
          <View style={styles.botWorking}><Text style={styles.thinkingText}>{running?.state === 'queued' ? 'Na fila' : 'Pensando'}</Text><Dots color={hue} /></View>
          {running?.step || step ? <Text style={styles.thinkingStep} numberOfLines={1}>{running?.step || step.detail}</Text> : null}
          {mode === 'phone' ? <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8} style={styles.stopButton}><Icon name="stop" size={13} color={C.muted} /><Text style={styles.stopText}>Parar</Text></Pressable> : null}
        </View>
      </View>}
      </View>} />
    {/* The start screen fades away under the first message instead of being cut. */}
    {bot.isChief ? <FadePresence show={showHero} style={FILL}><ChiefHero hideIdentity={!desktop} bot={bot} state={mascotStatus.state} active={showHero} onPick={draft.trim() ? undefined : prompt => { setDraft(prompt); input.current?.focus?.(); }} /></FadePresence> : null}
    {desktop ? (away ? <ToEndButton onPress={toEnd} /> : null) : <FadePresence show={away} style={FILL}><ToEndButton onPress={toEnd} count={newBelow} /></FadePresence>}
    </View>
    {dragging ? <View pointerEvents="none" style={styles.dropOverlay}><View style={styles.dropBox}><Icon name="plus" size={28} color={C.accent} /><Text style={styles.dropText}>Solte para anexar à mensagem</Text></View></View> : null}
    <View style={[styles.composerArea, readingColumn, !desktop && !bot.isChief && BOTTOM ? { paddingBottom: BOTTOM + 8 } : null]}>
      {error && draft.trim() ? <Text style={styles.composerError}>A mensagem não foi enviada. Veja o aviso no topo.</Text> : null}
      {memory.memoryless ? <Text style={styles.thinkingStep}>Conversa sem memória</Text> : null}
      {composerError ? <Text style={styles.composerError}>{composerError}</Text> : null}
      {files.length ? <ScrollView horizontal style={styles.fileTray} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">{files.map((file, index) =>
        <View key={index} style={styles.fileChip}><FileChip file={file} onRemove={() => setFiles(old => old.filter((_, i) => i !== index))} /></View>)}</ScrollView> : null}
      <Composer inputRef={input} bot={bot} value={draft} setValue={setDraft} editable={mode === 'phone' || !typing} canSend={Boolean(canSend) && !memory.busy} phone={phone} call={browserCall} onError={setComposerError} voiceTrigger={voiceTrigger}
        onSend={async textOverride => { const body = typeof textOverride === 'string' ? textOverride : draft; haptic(); if (!desktop && pendingHere.length && body.trim()) for (const approval of pendingHere) await onRespond(approval, false, false, body.trim().slice(0, 300)); const sent = onSend(body, files); toEnd(); if (await sent) setFiles([]); }} accessibilityLabel="Sua mensagem"
        onStop={working ? onCancel : null}
        placeholder={mode !== 'phone' && typing ? 'Aguarde a resposta…' : !desktop && pendingHere.length ? 'Ou diga o que mudar' : busy ? 'Mande outra coisa…' : !desktop ? (bot.isChief ? 'Peça qualquer coisa' : 'Mensagem') : `Converse com ${bot.name}…`}
        onAttach={phone || memoryItems.length ? () => setAttachOpen(true) : pwa || desktop ? pickWebFile : null} attachDisabled={memory.busy || (!memoryItems.length && (pwa || desktop) && (typing || files.length >= MAX_FILES))} />
      {phone || memoryItems.length || attachOpen ? <AttachSheet visible={attachOpen} onClose={() => setAttachOpen(false)} grid={attachGrid} list={attachList} /> : null}
    </View>
    </KeyboardArea>
    <MessageActionSheet message={held} onClose={() => setHeld(null)} onQuote={message => { setDraft(old => quoteOf(message) + old); setTimeout(() => input.current?.focus?.(), 60); }} onReact={onReact} onPin={onPin} onDelete={onDeleteMessage} onResend={message => onSend(message.text)} canResend={!typing} />
    </View>
    {side ? <View style={styles.chatSide}>{panel}</View> : null}
    </View>
    {!desktop ? <PhoneTop bot={bot} scroll={topScroll} onInset={setTopInset} onProfile={onProfile} state={mascotStatus.state}
      status={mascotStatus.chatLabel || (limit ? 'Pausado' : (pcBrowser || remote) ? 'No computador' : '')} statusColor={mascotTone}
      left={onBack ? { icon: 'back', label: 'Voltar', onPress: onBack } : nav?.menu ? { icon: 'menu', label: 'Abrir o menu', onPress: nav.menu } : null}
      actions={[
        bell && { icon: 'bell', label: bell.count ? `Notificações (${bell.count})` : 'Notificações', ...bell },
        { icon: 'spark', label: 'Alterar modelo e raciocínio', disabled: working, onPress: () => setShowModels(value => !value) },
        browsing && { icon: 'globe', label: browserOpen || assumed ? 'Esconder navegador do bot' : 'Ver navegador do bot', onPress: toggleBrowser }
      ].filter(Boolean)} /> : null}
  </View>;
}

export function ChatScreen(props) {
  const selector = useMemo(() => selectConversation(props.bot.id), [props.bot.id]);
  const slice = useStore(selector);
  return slice?.bot ? <ChatView key={props.bot.id} {...props} {...slice} /> : null;
}

const nothing = () => {};
const messageKey = message => message.renderKey || message.id;
const FILL = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 };

/** "Hoje", "Ontem" or the date, between the messages of two days. */
function DayLine({ text, unread }) {
  return <View accessibilityRole="header" style={{ alignItems: 'center', paddingVertical: 6 }}>
    <Text style={{ color: unread ? C.accent : C.muted, fontFamily: F.s, fontSize: 12, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: C.surface, overflow: 'hidden' }}>{text}</Text>

  </View>;
}
