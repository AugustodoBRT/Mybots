import { PhoneTop, TOP_SPACE, usePhoneScroll } from '../components/PhoneTop';
import { ApprovalPrompt, AttachSheet } from '../components/Conversation';
import { mergeNextStepDraft, nextStepDraft } from '../next-step';
import { memoryMenu, useConversationMemory } from '../state/conversation-memory';
import { KeyboardArea } from '../keyboard';
import { useMemo } from 'react';
import { useStore } from '../state/useStore';
import { selectConversation } from '../state/store';
import { useLiveCallback, useStickyScroll, nativeMessage, IconButton, RoomFaces, Dots, EarlierButton, Avatar, offline, HUE_OF, ToEndButton, Composer } from '../components/shared';
import { useEffect, useRef, useState } from 'react';
import { pickFile } from '../native';
import { reportOpen } from '../components/Report';
import { Appear, useFreshRows, useUnreadLine, useVisibleMessages } from '../components/Motion';
import { Animated, FlatList, View, Text, ScrollView, Pressable } from 'react-native';
import { styles, BOTTOM } from '../styles';
import { C, F, Icon } from '../theme';
import { LiveMessage } from '../components/Message';
import { FileChip } from '../RichMessage';
import { Actionable, MessageActionSheet, quoteOf } from '../components/MessageActions';
import { desktop, pwa, readingColumn } from '../desktop';
// Files in one message (the supervisor's attachments LIMITS.files says the same).
const MAX_FILES = 20;
// The first unread message goes to the top of what can be seen (the phone's header covers a part): when everything new fits, the list stays at its end.
const FIRST_UNREAD = desktop ? 1 : 0.78;

function RoomView({ memoryVersion, savedDraft, savedFiles, draftKeys, onPin, onReact, onDeleteMessage, focusMessage, onVisibleMessages, room, data, onBack, onSend, onEdit, onCancel, onRespond, approvalBusy, onFile, fileBusy, phone, call, more, onEarlier, onDeliveryStep, hasChief }) {
  const openFile = useLiveCallback(onFile);
  const [draftTime] = useState(() => new Date().toISOString());
  const [held, setHeld] = useState(null); const hold = useLiveCallback(message => setHeld(message));
  const [highlightedId, setHighlightedId] = useState(null);
  const [listReset, setListReset] = useState(0);
  const [initialNum, setInitialNum] = useState(10);
  const lastFocus = useRef(null);
  const focusTries = useRef(0);
  const rows = useMemo(() => [
    ...Object.entries(draftKeys || {}).map(([stream, id]) => ({ id, stream, botId: stream.slice(room.id.length + 1), role: 'assistant', status: 'complete', streaming: true, createdAt: draftTime })),
    ...[...room.messages].reverse()
  ], [room.messages, room.id, draftKeys, draftTime]);
  const messages = useUnreadLine(rows, room.firstUnreadId);
  const fresh = useFreshRows(messages, room.messageCount, messageKey);
  const visibility = useVisibleMessages(onVisibleMessages, room.firstUnreadId);
  const { scroll, toEnd, away, props: scrollProps } = useStickyScroll(); const input = useRef(null);
  const topScroll = usePhoneScroll(scrollProps.onScroll);
  const [topInset, setTopInset] = useState(TOP_SPACE);
  const MessageList = desktop ? FlatList : Animated.FlatList;
  useEffect(() => {
    if (!focusMessage?.id || lastFocus.current === focusMessage.seq) return undefined;
    const index = messages.findIndex(item => item.id === focusMessage.id);
    if (index < 0) return undefined;
    lastFocus.current = focusMessage.seq;
    focusTries.current = 0;
    // Opening at the first unread only places the list: the divider says the rest. A message that was looked for glows.
    if (!focusMessage.quiet) setHighlightedId(focusMessage.id);
    if (index >= initialNum) {
      setInitialNum(Math.min(messages.length, index + 8));
      setListReset(n => n + 1);
    }
    const timer = setTimeout(() => { scroll.current?.scrollToIndex?.({ index, animated: false, viewPosition: focusMessage?.quiet ? FIRST_UNREAD : 0.5 }); }, index >= initialNum ? 180 : 100);
    return () => clearTimeout(timer);
  }, [focusMessage?.id, focusMessage?.seq, messages.length, initialNum]);
  useEffect(() => { if (!highlightedId) return undefined; const clear = setTimeout(() => setHighlightedId(null), 3200); return () => clearTimeout(clear); }, [highlightedId]);
  const [localDraft, setLocalDraft] = useState(''); const [localFiles, setLocalFiles] = useState([]);
  const draft = savedDraft ? savedDraft.value : localDraft, setDraft = savedDraft ? savedDraft.set : setLocalDraft;
  const files = savedFiles ? savedFiles.value : localFiles, setFiles = savedFiles ? savedFiles.set : setLocalFiles;
  const [sending, setSending] = useState(false); const [error, setError] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const memory = useConversationMemory(call, room.id, true, memoryVersion, room.messageCount ?? messages.length, setError);
  const memoryItems = memoryMenu(memory);
  const members = room.botIds.map(id => data.bots.find(bot => bot.id === id)).filter(Boolean);
  const byId = Object.fromEntries(members.map(bot => [bot.id, bot]));
  const nextStep = useLiveCallback((step, message) => {
    if (step.kind === 'expand' || step.kind === 'share') {
      const author = byId[message.botId];
      const text = (author ? `@${author.name} ` : '') + nextStepDraft(step, message);
      setDraft(old => mergeNextStepDraft(old, text));
      input.current?.focus();
      return;
    }
    return onDeliveryStep(step, message);
  });
  // The room's loaded pages; older ones come on demand, a page at a time.
  const shown = room.messages;
  const working = members.filter(bot => room.active?.includes(bot.id));
  const approvals = (data.approvals || []).filter(item => item.roomId === room.id || !item.roomId && room.activeTasks?.includes(item.taskId));
  const named = members.filter(bot => new RegExp(`@${bot.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'iu').test(draft));
  const send = async text => {
    if ((!text.trim() && !files.length) || sending) return; setSending(true); setError('');
    setDraft('');
    try { const sent = onSend(text, files); toEnd(); await sent; setFiles([]); } catch (e) { setDraft(old => old.trim() ? old : text); setError(nativeMessage(e)); } finally { setSending(false); }
  };
  // Files go to the room like to a private chat (phone mode): every bot in it can read them.
  const attach = async () => {
    setError('');
    try {
      const file = await pickFile(); if (!file) return;
      if (files.length >= MAX_FILES) throw new Error(`Uma mensagem leva até ${MAX_FILES} arquivos.`);
      setFiles(old => [...old, file]);
    } catch (e) { setError(nativeMessage(e)); }
  };
  const addWebFiles = list => {
    const picked = Array.from(list || []); if (!picked.length) return;
    if (files.length + picked.length > MAX_FILES) { setError(`Uma mensagem leva até ${MAX_FILES} arquivos.`); return; }
    if (picked.some(file => !file.size)) { setError('O arquivo está vazio.'); return; }
    setError(''); setFiles(old => [...old, ...picked.map(file => ({ name: file.name, mime: file.type || 'application/octet-stream', size: file.size, blob: file }))]);
  };
  const attachWeb = () => { const picker = globalThis.document.createElement('input'); picker.type = 'file'; picker.multiple = true; picker.onchange = () => addWebFiles(picker.files); picker.click(); };
  // Like the private chat on the computer: files dropped anywhere in the window, or pasted with Ctrl+V (a screenshot, a copied picture or file), attach to the room.
  const dropRef = useRef(addWebFiles); dropRef.current = addWebFiles; const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!desktop) return undefined;
    let depth = 0; const has = event => Boolean(event.dataTransfer?.types?.includes('Files')) && !reportOpen();
    const enter = event => { if (has(event)) { depth++; setDragging(true); } };
    const over = event => { if (has(event)) event.preventDefault(); };
    const leave = event => { if (has(event) && --depth <= 0) { depth = 0; setDragging(false); } };
    const drop = event => { depth = 0; setDragging(false); if (event.dataTransfer?.files?.length && !reportOpen()) { event.preventDefault(); dropRef.current(event.dataTransfer.files); } };
    const paste = event => {
      const list = Array.from(event.clipboardData?.files || []); if (!list.length || reportOpen()) return;
      if (event.clipboardData.getData('text/plain').trim()) return;   // copied text that also carries a picture stays text
      event.preventDefault(); dropRef.current(list);
    };
    const events = [['dragenter', enter], ['dragover', over], ['dragleave', leave], ['drop', drop], ['paste', paste]];
    for (const [name, handler] of events) globalThis.addEventListener(name, handler);
    return () => { for (const [name, handler] of events) globalThis.removeEventListener(name, handler); setDragging(false); };
  }, []);
  const mention = bot => { setDraft(old => (old.trim() ? old.replace(/\s*$/, ' ') : '') + `@${bot.name} `); input.current?.focus(); };
  const isSide = Boolean(room.side);
  const owner = members[0];
  const retry = useLiveCallback((text, message) => { const asked = shown.find(item => item.id === message.replyTo); const bot = byId[message.botId]; if (asked && bot) send(isSide ? (asked.text || '') : `@${bot.name} ${asked.text.replace(/@\S+\s?/g, '').trim() || asked.text}`); });
  return <View style={styles.chatScreen}>
    {desktop ? <View style={styles.chatHeader}>
      {onBack ? (isSide
        ? <Pressable accessibilityRole="button" accessibilityLabel={`Voltar à principal${owner ? ` (${owner.name})` : ''}`} onPress={onBack}
            style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 10, borderRadius: 22, backgroundColor: C.surface }, pressed && styles.pressed]}>
            <Icon name="back" size={18} color={C.text} />
            <Text style={{ color: C.text, fontFamily: F.s, fontSize: 13 }}>Principal</Text>
          </Pressable>
        : <IconButton icon="back" label="Voltar" onPress={onBack} size={40} />) : null}
      {isSide && owner ? <Avatar bot={owner} size={desktop ? 32 : 40} animated={false} /> : <RoomFaces bots={members} size={desktop ? 30 : 40} />}
      <View style={styles.chatTitleCopy}>
        <Text style={styles.chatTitle} numberOfLines={1}>{room.name}</Text>
        {working.length ? <View style={styles.botWorking}><Text style={[styles.chatSubtitle, { color: C.accent }]} numberOfLines={1}>{working.filter(bot => !draftKeys?.[room.id + ':' + bot.id] || approvals.some(item => item.botId === bot.id)).map(bot => bot.name).join(', ')} respondendo</Text><Dots /></View>
          : <Text style={styles.chatSubtitle} numberOfLines={1}>{isSide ? `${owner?.name || 'Bot'} · assunto separado` : members.map(bot => bot.name).join(', ')}</Text>}
      </View>
      <IconButton icon="more" label={isSide ? 'Opções da conversa' : 'Editar sala'} onPress={onEdit} size={isSide ? 44 : 40} />
    </View> : null}
    <KeyboardArea>
    <View style={styles.messagesWrap}>
    <MessageList key={listReset} showsVerticalScrollIndicator={!desktop} ref={scroll} style={[styles.messages, readingColumn]} contentContainerStyle={[styles.messagesContent, !desktop && { paddingBottom: topInset }]} keyboardShouldPersistTaps="handled"
      inverted data={messages} keyExtractor={messageKey} initialNumToRender={initialNum} windowSize={highlightedId ? 40 : 5} maxToRenderPerBatch={highlightedId ? 80 : 4}
      {...scrollProps} onScroll={desktop ? scrollProps.onScroll : topScroll.onScroll} scrollEventThrottle={desktop ? scrollProps.scrollEventThrottle : 16} {...visibility} removeClippedSubviews={false} maintainVisibleContentPosition={away ? { minIndexForVisible: 0 } : undefined}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        scroll.current?.scrollToOffset?.({ offset: Math.max(0, index * (averageItemLength || 100)), animated: false });
        if (focusTries.current++ < 8) setTimeout(() => scroll.current?.scrollToIndex?.({ index, animated: false, viewPosition: focusMessage?.quiet ? FIRST_UNREAD : 0.5 }), 120);
      }}
      onEndReached={more ? () => onEarlier().catch(() => {}) : undefined} onEndReachedThreshold={0.25}
      ListFooterComponent={more ? <EarlierButton onPress={onEarlier} /> : null}
      ListEmptyComponent={room.messageCount ? null : <View>
      {isSide ? <View style={styles.chatEmpty}>{desktop && owner ? <Avatar bot={owner} size={72} animated={false} /> : null}
        <Text style={styles.chatEmptyTitle}>{room.name}</Text>
        <Text style={styles.chatEmptyText}>Assunto separado com {owner?.name || 'o bot'}. O que você conversar aqui não mistura com a conversa principal.</Text></View>
        : <View style={styles.chatEmpty}>{desktop ? <RoomFaces bots={members} size={72} /> : null}
        <Text style={styles.chatEmptyTitle}>{room.name}</Text>
        <Text style={styles.chatEmptyText}>Escreva para todos ou chame alguém com @. Os bots também podem se chamar entre si.</Text></View>}
      </View>}
      renderItem={({ item }) => <Appear skip={desktop || !fresh.has(messageKey(item))} inverted>{item.role === 'day' ? <Text accessibilityRole="header" style={[styles.roomGone, { color: C.accent }]}>{item.text}</Text> : item.role === 'system' ? <Text style={[styles.roomGone, highlightedId === item.id && { color: C.accent }]}>{item.text}</Text> : item.role === 'user' || byId[item.botId] ?
        // The same elements from the first word to the saved message, so the row never blinks (see Chat.js).
        <Actionable message={item} onHold={item.streaming || item.optimistic ? nothing : hold}><LiveMessage stream={item.streaming ? item.stream : undefined} group={!isSide} message={item} bot={byId[item.botId] || members[0]} models={data.models || []} busy={sending} onRetry={retry} onFile={openFile} fileBusy={fileBusy} onHold={item.streaming || item.optimistic ? undefined : hold} focused={highlightedId === item.id} onNextStep={onDeliveryStep && !item.streaming && !item.optimistic ? nextStep : undefined} hasChief={hasChief} /></Actionable> : <Text style={styles.roomGone}>Um bot que saiu da sala respondeu aqui.</Text>}</Appear>}
      ListHeaderComponent={<View style={{ gap: 16 }}>
      {approvals.map(approval => <ApprovalPrompt key={approval.id} approval={approval} botName={byId[approval.botId]?.name} onRespond={onRespond}
        onEdit={(item, note) => onRespond(item, false, false, note)} busy={approvalBusy === approval.id} />)}
      {working.length > 1 ? working.filter(bot => draftKeys?.[room.id + ':' + bot.id]).map(bot => <View key={'stop:' + bot.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={styles.thinkingStep}>{bot.name} escrevendo</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Parar resposta de ${bot.name}`} onPress={() => onCancel(bot.id)} hitSlop={8} style={styles.stopButton}><Icon name="stop" size={13} color={C.muted} /><Text style={styles.stopText}>Parar</Text></Pressable>
      </View>) : null}
      {working.filter(bot => !draftKeys?.[room.id + ':' + bot.id] || approvals.some(item => item.botId === bot.id)).map(bot => <View key={bot.id} style={styles.thinking}><Avatar bot={bot} size={34} state={approvals.some(item => item.botId === bot.id) ? 'waiting' : offline(data, bot.id) ? 'sleeping' : 'working'} tile={false} />
        <View style={styles.thinkingCard}><View style={styles.botWorking}><Text style={styles.thinkingText}>{bot.name} {offline(data, bot.id) ? 'responde quando o computador ligar' : data.tasks?.find(task => room.activeTasks?.includes(task.id) && task.bot_id === bot.id)?.state === 'queued' ? 'na fila' : 'pensando'}</Text>{offline(data, bot.id) ? null : <Dots color={HUE_OF(bot)} />}</View>
          {(() => { const step = data.tasks?.find(task => room.activeTasks?.includes(task.id) && task.bot_id === bot.id)?.step; return step ? <Text style={styles.thinkingStep} numberOfLines={1}>{step}</Text> : null; })()}
          <Pressable accessibilityRole="button" onPress={() => onCancel(bot.id)} hitSlop={8} style={styles.stopButton}><Icon name="stop" size={13} color={C.muted} /><Text style={styles.stopText}>Parar</Text></Pressable></View>
      </View>)}
      </View>} />
    {away ? <ToEndButton onPress={toEnd} /> : null}
    </View>
    <View style={[styles.composerArea, readingColumn, !desktop && true && BOTTOM ? { paddingBottom: BOTTOM + 8 } : null]}>
      {memory.memoryless ? <Text style={styles.thinkingStep}>Conversa sem memória</Text> : null}
      {error ? <Text style={styles.composerError}>{error}</Text> : null}
      {!isSide ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.mentionBar} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
        {members.map(bot => <Pressable key={bot.id} accessibilityRole="button" accessibilityLabel={`Chamar ${bot.name}`} onPress={() => mention(bot)} style={({ pressed }) => [styles.mentionChip, named.includes(bot) && styles.mentionChipOn, pressed && styles.pressed]}>
          <Avatar bot={bot} size={22} animated={false} tile={false} /><Text style={[styles.mentionText, named.includes(bot) && { color: C.accent }]}>@{bot.name}</Text></Pressable>)}
      </ScrollView> : null}
      {files.length ? <ScrollView horizontal style={styles.fileTray} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">{files.map((file, index) =>
        <View key={index} style={styles.fileChip}><FileChip file={file} onRemove={() => setFiles(old => old.filter((_, i) => i !== index))} /></View>)}</ScrollView> : null}
      <Composer inputRef={input} bot={members[0]} value={draft} setValue={setDraft} onStop={working.length === 1 ? () => onCancel(working[0].id) : null} canSend={(Boolean(draft.trim()) || files.length > 0) && !sending && !memory.busy} phone={phone} call={call} onError={setError}
        onAttach={memoryItems.length ? () => setAttachOpen(true) : pwa || desktop ? attachWeb : phone ? attach : null} attachDisabled={memory.busy || sending || (!memoryItems.length && files.length >= MAX_FILES)}
        onSend={textOverride => send(typeof textOverride === 'string' ? textOverride : draft)} accessibilityLabel={isSide ? 'Sua mensagem' : 'Mensagem para a sala'}
        placeholder={isSide ? 'Escreva sobre este assunto…' : named.length ? `Só ${named.map(bot => bot.name).join(' e ')} ${named.length > 1 ? 'respondem' : 'responde'}…` : 'Sem @, todos os bots respondem…'} />
      {attachOpen ? <AttachSheet visible onClose={() => setAttachOpen(false)} list={memoryItems}
        grid={[{ key: 'file', label: 'Arquivo', icon: 'file', onPress: pwa || desktop ? attachWeb : attach, disabled: files.length >= MAX_FILES }]} /> : null}
    </View>
    </KeyboardArea>
    {dragging ? <View pointerEvents="none" style={styles.dropOverlay}><View style={styles.dropBox}><Icon name="plus" size={28} color={C.accent} /><Text style={styles.dropText}>Solte para anexar à mensagem da sala</Text></View></View> : null}
    <MessageActionSheet message={held} onClose={() => setHeld(null)} onQuote={message => { setDraft(old => quoteOf(message) + old); setTimeout(() => input.current?.focus?.(), 60); }} onReact={onReact} onPin={onPin} onDelete={onDeleteMessage} onResend={message => send(message.text)} canResend={!sending} />
    {!desktop ? <PhoneTop bot={owner} name={room.name} scroll={topScroll} onInset={setTopInset}
      state={working.length ? 'working' : 'idle'} status={working.length ? 'Respondendo…' : isSide ? `${owner?.name || 'Bot'} · assunto separado` : members.map(bot => bot.name).join(', ')}
      left={onBack ? { icon: 'back', label: isSide ? `Voltar à principal${owner ? ` (${owner.name})` : ''}` : 'Voltar', onPress: onBack } : null}
      actions={[{ icon: 'more', label: isSide ? 'Opções da conversa' : 'Editar sala', onPress: onEdit }]} /> : null}
  </View>;
}

export function RoomScreen(props) {
  const selector = useMemo(() => selectConversation(props.room.id, true), [props.room.id]);
  const slice = useStore(selector);
  return slice?.room ? <RoomView key={props.room.id} {...props} {...slice} /> : null;
}

const nothing = () => {};
const messageKey = message => message.renderKey || message.id;
