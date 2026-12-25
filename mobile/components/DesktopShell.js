import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, TextInput, ScrollView, PanResponder, useWindowDimensions, Modal } from 'react-native';
import { useStore } from '../state/useStore';
import { countBell } from '../state/bell';
import { createdByLine } from '../state/chief-home';
import { selectHome } from '../state/store';
import { C, Icon, F, themed } from '../theme';
import { desktopBus, native } from '../desktop';
import { Avatar, RoomFaces, IconButton, Notice, ApprovalCard, DesktopPair, greeting, botLine, latestOf, latestInRoom, plain, shortTime, offline } from './shared';
import { NegotiationsSheet } from './Lists';
import { DesktopReveal, DesktopAreaFade } from './DesktopReveal';
import { UsageRings } from './UsageRings';
import { DesktopUpdate } from './DesktopUpdate';
import { ReportSheet } from './Report';
import { SideFrame, BrowserCards, BrowserFull } from './DesktopSide';
import { DesktopBotPanel } from './DesktopBotPanel';
import { botStateInfo } from '../mascot-state';
import BotBrowserPanel, { ReturnCard } from '../BotBrowserPanel';
import { browserMode, ownAccountBrowser } from '../local';

const s = themed(() => ({
  desk: { flex: 1, flexDirection: 'row', backgroundColor: C.chrome || C.bg2 },
  panel: { flex: 1, minWidth: 0, marginRight: 8, marginBottom: 8, borderRadius: 22, backgroundColor: C.bg, overflow: 'hidden' },
  rail: { width: 72, alignItems: 'center', paddingVertical: 10, gap: 2 },
  railRule: { width: 28, height: 1, backgroundColor: C.line, marginVertical: 5 },
  railItem: { width: 64, minHeight: 44, paddingVertical: 5, paddingHorizontal: 2, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2 },
  railText: { color: C.muted, fontFamily: F.m, fontSize: 9, letterSpacing: -0.2 },
  railOn: { backgroundColor: C.surface2 }, railHover: { backgroundColor: C.surface },
  railBadge: { position: 'absolute', top: 3, right: 8, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.chrome || C.bg },
  railBadgeText: { color: C.accentInk, fontFamily: F.x, fontSize: 9.5 },
  dot: { position: 'absolute', top: 5, right: 14, width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent, borderWidth: 2, borderColor: C.chrome || C.bg },
  kbd: { minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 7, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  kbdText: { color: C.muted, fontFamily: F.s, fontSize: 10.5 },
  paletteGroup: { color: C.faint, fontFamily: F.s, fontSize: 11, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 4 },
  paletteFoot: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.text + '05' },
  hintItem: { flexDirection: 'row', alignItems: 'center', gap: 5 }, hintText: { color: C.muted, fontFamily: F.m, fontSize: 12 },
  ringText: { color: C.muted, fontFamily: F.m, fontSize: 11, marginTop: 1 },
  list: {},
  chief: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 8, marginBottom: 6, borderRadius: 18, backgroundColor: C.surface },
  chiefMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 10, paddingLeft: 10, paddingRight: 2, minHeight: 58 },
  chiefOn: { backgroundColor: C.surface2 },
  chiefTag: { color: C.accent, fontFamily: F.s, fontSize: 10.5 },
  botWrap: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginHorizontal: 8, marginVertical: 1, borderRadius: 16 },
  botMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 8, paddingLeft: 10, paddingRight: 2 },
  sideBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  sideChatRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginLeft: 22, marginRight: 8, marginVertical: 1, borderRadius: 14 },
  sideChatBtn: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingLeft: 10, paddingRight: 4 },
  sideChatText: { flex: 1, color: C.text2, fontFamily: F.m, fontSize: 13 },
  sideAllBtn: { minHeight: 44, justifyContent: 'center', marginLeft: 32, marginRight: 8, paddingHorizontal: 10, borderRadius: 12 },
  sideAllText: { color: C.accent, fontFamily: F.s, fontSize: 12.5 },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10 },
  listTitle: { color: C.text, fontFamily: F.x, fontSize: 16, letterSpacing: -0.4 },
  find: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginBottom: 8, paddingLeft: 13, paddingRight: 8, minHeight: 44, borderRadius: 22, backgroundColor: C.surface },
  findText: { flex: 1, color: C.faint, fontFamily: F.m, fontSize: 12 }, key: { color: C.faint, fontFamily: F.m, fontSize: 10 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 6, marginTop: 8 },
  sectionToggle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  sectionBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  sectionText: { flex: 1, color: C.faint, fontFamily: F.s, fontSize: 11.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 9, paddingHorizontal: 10, marginHorizontal: 8, marginVertical: 1, borderRadius: 16 },
  rowOn: { backgroundColor: C.surface2 }, rowHover: { backgroundColor: C.surface },
  name: { color: C.text, fontFamily: F.s, fontSize: 13.5, flexShrink: 1 }, time: { marginLeft: 'auto', color: C.faint, fontFamily: F.m, fontSize: 10.5 },
  line: { color: C.muted, fontFamily: F.m, fontSize: 12 }, unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent },
  divider: { width: 6, marginLeft: -3, marginRight: -3, zIndex: 5, cursor: 'col-resize' },
  main: { flex: 1, minWidth: 0 },
  // Above the panel: the usage details open downward over it.
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 2, paddingRight: 8, minHeight: 46, zIndex: 10, position: 'relative' },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 185, paddingLeft: 10, paddingRight: 8, minHeight: 44, borderRadius: 16 },
  tabWrap: { flexDirection: 'row', alignItems: 'center', maxWidth: 185, minHeight: 44, borderRadius: 16, overflow: 'hidden' },
  tabBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingLeft: 10, paddingRight: 4, minHeight: 44, minWidth: 0, flexShrink: 1 },
  tabClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: C.surface2 }, tabHome: { paddingRight: 11 }, tabText: { color: C.muted, fontFamily: F.m, fontSize: 12, flexShrink: 1 }, tabTextOn: { color: C.text },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.surface2 },
  chipText: { color: C.text2, fontFamily: F.m, fontSize: 12.5 },
  tool: { minWidth: 44, minHeight: 44, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  toolText: { color: C.text2, fontFamily: F.m, fontSize: 13 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 16 },
  optionTitle: { color: C.text, fontFamily: F.b, fontSize: 14.5 },
  optionNote: { color: C.muted, fontFamily: F.m, fontSize: 12.5, marginTop: 2 },
  badge: { minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  badgeText: { color: C.accentInk, fontFamily: F.x, fontSize: 10.5 },
  side: { flex: 1, backgroundColor: C.bg2 },
  sideTitle: { color: C.text, fontFamily: F.x, fontSize: 16, letterSpacing: -0.4 },
  group: { color: C.text2, fontFamily: F.b, fontSize: 14, marginTop: 18, marginBottom: 6 },
  welcome: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 6 },
  hi: { color: C.text, fontFamily: F.x, fontSize: 34, letterSpacing: -1.1, marginTop: 10 },
  sum: { color: C.muted, fontFamily: F.m, fontSize: 17, marginBottom: 14 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 18, flexWrap: 'wrap', justifyContent: 'center' },
  act: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: C.surface },
  actMain: { backgroundColor: C.accent }, actHover: { backgroundColor: C.surface2 },
  actText: { color: C.text, fontFamily: F.s, fontSize: 13.5 },
  scrim: { flex: 1, backgroundColor: '#000000A0', alignItems: 'center', paddingTop: 110 },
  palette: { width: 600, maxWidth: '92%', borderRadius: 22, backgroundColor: C.elevated, overflow: 'hidden', boxShadow: '0 24px 70px rgba(0,0,0,0.45)' },
  paletteHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: C.line },
  paletteInput: { flex: 1, color: C.text, fontFamily: F.m, fontSize: 15.5, paddingVertical: 15 },
  paletteRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingVertical: 7, paddingHorizontal: 10, marginHorizontal: 8, borderRadius: 14 },
  paletteFace: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  hints: { color: C.faint, fontFamily: F.m, fontSize: 12.5, padding: 12, borderTopWidth: 1, borderTopColor: C.line },
  menu: { position: 'absolute', minWidth: 190, paddingVertical: 6, borderRadius: 18, backgroundColor: C.elevated, boxShadow: '0 16px 40px rgba(0,0,0,0.35)' },
  menuItem: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }, menuText: { color: C.text, fontFamily: F.m, fontSize: 14 }
}));

// Quiet plan meters: remaining capacity, always labeled for assistive technology.
/** What is left of an IA's subscription: the 5-hour window and the week, each with its own bar (the week is hidden when the IA does not report it). */

/** A key on the keyboard, drawn as a small cap. */
function Kbd({ children }) { return <View style={s.kbd}><Text style={s.kbdText}>{children}</Text></View>; }

// The window's own look at "who is doing what": a face, a name, a line, the time and a dot for what is unread.
function Row({ face, title, line, tone, time, selected, onPress, onMenu, label, compact, unread }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} onContextMenu={event => { event?.preventDefault?.(); onMenu?.(event.nativeEvent || event); }}
    style={({ hovered }) => [s.row, compact && { justifyContent: 'center', paddingHorizontal: 0 }, hovered && s.rowHover, selected && s.rowOn]}>
    {face}
    {compact ? null : <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><Text style={[s.name, unread && { fontFamily: F.b }]} numberOfLines={1}>{title}</Text><Text style={[s.time, unread && { color: C.accent }]}>{time}</Text></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={[s.line, { flex: 1 }, unread && { color: C.text2 }, tone && { color: tone }]} numberOfLines={1}>{line}</Text>{unread ? <View accessibilityLabel="Mensagem nova" style={s.unread} /> : null}</View></View>}
  </Pressable>;
}

function Palette({ visible, onClose, bots, rooms, onOpen, onRoom, onSearch, onCreate, onNewRoom, onPage, onHelp, onReport }) {
  const [query, setQuery] = useState(''); const [index, setIndex] = useState(0);
  const inputRef = useRef(null);
  useEffect(() => {
    if (visible) { setQuery(''); setIndex(0); }
    else inputRef.current?.blur?.();
  }, [visible]);
  const needle = query.trim().toLowerCase();
  const boxed = icon => <View style={s.paletteFace}>{icon}</View>;
  const screens = [
    ['today', 'sun', 'Hoje', 'pendências rotinas metas feed ideias'],
    ['pc', 'laptop', 'Computador', 'arquivos navegador trabalhos senhas parear'],
    ['me', 'face', 'Meu bot', 'visual jeito cérebro memória diário uso'],
    ['library', 'folder', 'Biblioteca', 'documentos notas arquivos imagens'],
    ['routines', 'bolt', 'Rotinas', 'tarefas agendadas'],
    ['notifications', 'bell', 'Notificações', 'sino avisos aprovações decisões atividade'],
    ['goals', 'calendar', 'Metas', 'acompanhamento objetivos'],
    ['feed', 'book', 'Feed', 'publicações notícias'],
    ['ideas', 'spark', 'Ideias', 'sugestões ofertas'],
    ['memory', 'memory', 'Memória', 'tópicos lembranças histórico'],
    ['activity-usage', 'activity', 'Uso das IAs', 'limites gasto tokens'],
    ['wallet', 'wallet', 'Carteira', 'cartões limites negociações'],
    ['settings', 'settings', 'Ajustes', 'senhas ajuda reportar como usar']
  ].filter(([, , label, keys]) => !needle || label.toLowerCase().includes(needle) || keys.includes(needle))
    .map(([key, icon, label]) => ({ key: 'p-' + key, group: 'Telas', label, face: boxed(<Icon name={icon} size={18} color={C.muted} />), go: () => onPage?.(key) }));
  const actions = [
    ...(needle ? [{ key: 'search', group: 'Ações', label: `Buscar “${query.trim()}” em tudo`, face: boxed(<Icon name="search" size={18} color={C.muted} />), go: () => onSearch?.(query.trim()) }]
      : [{ key: 'search-all', group: 'Ações', label: 'Pesquisar em tudo', keys: ['Ctrl', 'Shift', 'F'], face: boxed(<Icon name="search" size={18} color={C.muted} />), go: () => onSearch?.() }]),
    ...(!needle || 'novo bot criar'.includes(needle) ? [{ key: 'new', group: 'Ações', label: 'Novo bot', keys: ['Ctrl', 'N'], face: boxed(<Icon name="plus" size={18} color={C.accent} />), go: onCreate }] : []),
    ...(bots.length >= 2 && (!needle || 'nova sala'.includes(needle)) ? [{ key: 'new-room', group: 'Ações', label: 'Nova sala', face: boxed(<Icon name="bots" size={18} color={C.muted} />), go: onNewRoom }] : []),
    ...(!needle || 'como usar guia ajuda'.includes(needle) ? [{ key: 'guide', group: 'Ações', label: 'Como usar o MyBots', face: boxed(<Icon name="book" size={18} color={C.muted} />), go: () => onPage?.('guide') }] : []),
    ...(!needle || 'atalhos teclado ajuda'.includes(needle) ? [{ key: 'help', group: 'Ações', label: 'Atalhos do teclado', face: boxed(<Icon name="info" size={18} color={C.muted} />), go: onHelp }] : []),
    ...(!needle || 'reportar problema sugestão ajuda'.includes(needle) ? [{ key: 'report', group: 'Ações', label: 'Reportar um problema', face: boxed(<Icon name="alert" size={18} color={C.muted} />), go: onReport }] : [])
  ];
  const items = [
    ...bots.filter(bot => !needle || bot.name.toLowerCase().includes(needle)).map(bot => ({ key: 'b' + bot.id, group: 'Bots', label: bot.name, note: bot.isChief ? 'Chefe' : '', face: <Avatar bot={bot} size={30} animated={false} />, go: () => onOpen(bot.id) })),
    ...rooms.filter(room => !room.side && (!needle || room.name.toLowerCase().includes(needle))).map(room => ({ key: 'r' + room.id, group: 'Salas', label: room.name, note: `${room.botIds?.length || 0} bots`, face: boxed(<Icon name="bots" size={19} color={C.muted} />), go: () => onRoom(room.id) })),
    ...rooms.filter(room => room.side && (!needle || room.name.toLowerCase().includes(needle))).map(room => {
      const owner = bots.find(b => room.botIds?.includes(b.id));
      return { key: 's' + room.id, group: 'Conversas laterais', label: room.name, note: owner?.name || '', face: owner ? <Avatar bot={owner} size={26} animated={false} /> : boxed(<Icon name="chat" size={17} color={C.muted} />), go: () => onRoom(room.id) };
    }),
    ...screens,
    ...actions
  ];
  const pick = item => { inputRef.current?.blur?.(); onClose(); item?.go?.(); };
  const hint = (keys, text) => <View style={s.hintItem}>{keys.map(key => <Kbd key={key}>{key}</Kbd>)}<Text style={s.hintText}>{text}</Text></View>;
  return <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
    <Pressable style={s.scrim} onPress={onClose}><Pressable style={s.palette} onPress={() => {}}>
      <View style={s.paletteHead}><Icon name="search" size={18} color={C.muted} />
      <TextInput ref={inputRef} autoFocus accessibilityLabel="Buscar e trocar de bot" value={query} onChangeText={value => { setQuery(value); setIndex(0); }} placeholder="Buscar bot ou sala" placeholderTextColor={C.faint} style={s.paletteInput} selectionColor={C.accent}
        onKeyPress={event => { const key = event.nativeEvent.key; if (key === 'ArrowDown') { event.preventDefault?.(); setIndex(value => Math.min(items.length - 1, value + 1)); } else if (key === 'ArrowUp') { event.preventDefault?.(); setIndex(value => Math.max(0, value - 1)); } else if (key === 'Enter') pick(items[index]); else if (key === 'Escape') onClose(); }} />
        <Kbd>Esc</Kbd></View>
      <ScrollView style={{ maxHeight: 430 }} contentContainerStyle={{ paddingBottom: 8 }}>{items.map((item, position) => <View key={item.key}>
        {position === 0 || items[position - 1].group !== item.group ? <Text style={s.paletteGroup}>{item.group}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={item.label} onPress={() => pick(item)} onHoverIn={() => setIndex(position)} style={[s.paletteRow, position === index && s.rowOn]}>{item.face}<Text style={[s.name, { flex: 1 }]} numberOfLines={1}>{item.label}</Text>
          {item.note ? <Text style={s.line}>{item.note}</Text> : null}{item.keys ? <View style={{ flexDirection: 'row', gap: 4 }}>{item.keys.map(key => <Kbd key={key}>{key}</Kbd>)}</View> : null}
          {position === index && !item.keys ? <Kbd>Enter</Kbd> : null}</Pressable></View>)}
        {!items.length ? <Text style={[s.line, { padding: 18 }]}>Nada encontrado.</Text> : null}</ScrollView>
      <View style={s.paletteFoot}>{hint(['↑', '↓'], 'escolher')}{hint(['Enter'], 'abrir')}{hint(['Esc'], 'fechar')}{hint(['Ctrl', 'N'], 'novo bot')}</View>
    </Pressable></Pressable>
  </Modal>;
}

function Help({ visible, onClose, onGuide }) {
  const keys = [[['Ctrl', 'K'], 'Buscar e trocar de bot ou sala'], [['Ctrl', 'Shift', 'F'], 'Buscar em tudo'], [['Ctrl', '1'], 'Voltar para o Chefe'], [['Ctrl', 'N'], 'Criar um bot'], [['Enter'], 'Enviar a mensagem'], [['Shift', 'Enter'], 'Quebrar a linha na mensagem'], [['Esc'], 'Fechar a janela ou o painel aberto'], [['Botão direito'], 'Menu do bot ou da mensagem']];
  return <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
    <Pressable style={s.scrim} onPress={onClose}><Pressable style={[s.palette, { width: 480 }]} onPress={() => {}}>
      <View style={[s.paletteHead, { paddingVertical: 12, paddingRight: 10 }]}><Text style={[s.sideTitle, { flex: 1 }]}>Atalhos do teclado</Text><IconButton icon="close" label="Fechar os atalhos" onPress={onClose} size={30} /></View>
      <View style={{ paddingHorizontal: 18, paddingVertical: 8 }}>{keys.map(([combo, text], position) => <View key={text} style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 }, position > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
        <Text style={[s.line, { flex: 1, fontSize: 13.5, color: C.text2 }]}>{text}</Text><View style={{ flexDirection: 'row', gap: 4 }}>{combo.map(key => <Kbd key={key}>{key}</Kbd>)}</View></View>)}
        <Pressable accessibilityRole="button" accessibilityLabel="Como usar o MyBots (passo a passo)" onPress={onGuide} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={[s.line, { color: C.accent, fontSize: 13.5 }]}>Como usar o MyBots (passo a passo)</Text></Pressable></View>
    </Pressable></Pressable>
  </Modal>;
}

// Nothing open yet: the busiest bot's big face, how the day looks and the decision that waits, as a plain block.
function Welcome({ onCreateChief, data, error, onRespond, approvalBusy, onCreate, onNewRoom, onSearch, onConnection, call }) {
  const bots = (data.bots || []).filter(bot => !bot.deletedAt);
  const working = (data.active || []).filter(id => !offline(data, id));
  const star = bots.find(bot => working.includes(bot.id)) || [...bots].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const starStatus = star ? botStateInfo(star, data) : null;
  const starTone = starStatus ? ({ amber: C.amber, accent: C.accent, good: C.good, muted: C.muted }[starStatus.toneKey] || C.muted) : C.muted;
  const waiting = (data.approvals || []).length;
  const sum = bots.length ? [working.length ? `${working.length} trabalhando.` : '', waiting ? `${waiting} ${waiting > 1 ? 'esperam' : 'espera'} você.` : '', !working.length && !waiting ? 'Tudo em dia.' : ''].filter(Boolean).join(' ') : 'Seu pequeno time pessoal começa aqui.';
  return <ScrollView contentContainerStyle={s.welcome}>
    {star ? <>
      <Avatar bot={star} size={200} state={starStatus.state} animated />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 16, backgroundColor: C.surface }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: starTone }} />
        <Text style={{ color: starStatus.state === 'idle' ? C.muted : starTone, fontFamily: F.s, fontSize: 12.5 }}>{starStatus.headline}</Text>
      </View>
    </> : <Avatar bot={{ name: 'MyBots' }} size={180} />}
    <Text style={s.hi}>{greeting()}{data.person?.name ? `, ${data.person.name}` : ''}.</Text>
    <Text style={s.sum}>{sum}</Text>
    {error ? <Notice text={error} onRetry={onConnection} /> : null}
    {error && !bots.length ? <DesktopPair call={call} /> : null}
    <View style={{ width: '100%', maxWidth: 560 }}>{(data.approvals || []).map(approval => <ApprovalCard key={approval.id} approval={approval} bot={bots.find(bot => bot.id === approval.botId)} onRespond={onRespond} busy={approvalBusy === approval.id} />)}</View>
    <View style={s.acts}>
      {onCreateChief ? <Pressable accessibilityRole="button" accessibilityLabel="Crie o seu Chefe" onPress={onCreateChief} disabled={!data.models?.length} style={({ hovered }) => [s.act, s.actMain, hovered && { opacity: 0.9 }, !data.models?.length && { opacity: 0.5 }]}><Icon name="spark" size={16} color={C.accentInk} /><Text style={[s.actText, { color: C.accentInk }]}>Crie o seu Chefe</Text></Pressable> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Novo bot" onPress={onCreate} disabled={!data.models?.length} style={({ hovered }) => [s.act, !onCreateChief && !bots.length && s.actMain, hovered && (!onCreateChief && !bots.length ? { opacity: 0.9 } : s.actHover), !data.models?.length && { opacity: 0.5 }]}><Icon name="plus" size={16} color={!onCreateChief && !bots.length ? C.accentInk : C.accent} /><Text style={[s.actText, !onCreateChief && !bots.length && { color: C.accentInk }]}>Novo bot</Text></Pressable>
      {bots.length >= 2 ? <Pressable accessibilityRole="button" accessibilityLabel="Nova sala" onPress={onNewRoom} style={({ hovered }) => [s.act, hovered && s.actHover]}><Icon name="bots" size={16} color={C.muted} /><Text style={s.actText}>Nova sala</Text></Pressable> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Buscar (Ctrl+K)" onPress={onSearch} style={({ hovered }) => [s.act, { paddingRight: 10 }, hovered && s.actHover]}><Icon name="search" size={16} color={C.muted} /><Text style={s.actText}>Buscar</Text><View style={{ flexDirection: 'row', gap: 3, marginLeft: 4 }}><Kbd>Ctrl</Kbd><Kbd>K</Kbd></View></Pressable>
    </View>
  </ScrollView>;
}

/**
 * The computer's window: a narrow bar of icons, the list of conversations (one line each), the open conversation in the middle
 * with tabs on top, and a side panel that stays closed until asked. Ctrl+K searches, Ctrl+N creates a bot, Esc closes.
 */
export function DesktopShell({ team, onTeam, onCreateChief, data: fallback, starting, error, selected, roomId, onOpen, onRoom, onHome, onCreate, onNewRoom, onNewSideChat, onSideMenu, onProfile, onMaintenance, onSearch, onRespond, approvalBusy, onComplete, onConnection, call, page = null, onPage, pages = {}, filePanel, fileOpen, onFileClose, profilePanel, profileOpen, profileId, profileSection, onProfileBack, fileKey, onProfileClose, onBrowserControl, onSend, onFile, children }) {
  const data = useStore(selectHome) || fallback;
  const { width } = useWindowDimensions(); const [collapsed, setCollapsed] = useState(false); const compact = collapsed;
  const [listWidth, setListWidth] = useState(272); const [palette, setPalette] = useState(false); const [help, setHelp] = useState(false); const [report, setReport] = useState(false);
  const [menu, setMenu] = useState(null);
  // A bot whose profile was opened without its conversation (the list's menu, Rotinas): the panel stays on it until closed.
  const [guestId, setGuestId] = useState(null);
  // The right bot panel (Muse web style): collapsible, defaults open in a conversation; can switch temporarily to browser, profile or file.
  const [side, setSide] = useState({ open: true, view: 'bot' }); const [wide, setWide] = useState(false); const [full, setFull] = useState(false);
  const [rooms, setRooms] = useState(true); const [tabs, setTabs] = useState([]);
  const [sideCollapsed, setSideCollapsed] = useState({});
  const [sideAll, setSideAll] = useState({});
  const tabsScrollRef = useRef(null);
  const tabsMetrics = useRef({ viewWidth: 0, scrollX: 0, items: {} });
  const bots = useMemo(() => [...(data.bots || [])].filter(bot => !bot.deletedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [data.bots]);
  const allRooms = useMemo(() => (data.rooms || []).filter(item => !item.deletedAt), [data.rooms]);
  const roomList = useMemo(() => allRooms.filter(item => !item.side), [allRooms]);
  const sidesOf = botId => allRooms
    .filter(item => item.side && item.botIds?.includes(botId))
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  const current = selected ? { kind: 'bot', id: selected } : roomId ? { kind: 'room', id: roomId } : null;
  // One tab per conversation opened.
  useEffect(() => {
    if (!current || (current.kind === 'bot' && bots.find(item => item.id === current.id)?.isChief)) return;
    setTabs(old => (old.some(tab => tab.kind === current.kind && tab.id === current.id) ? old : [...old, current].slice(-8)));
  }, [selected, roomId]);
  const go = target => (target ? (target.kind === 'room' ? onRoom(target.id) : onOpen(target.id)) : onHome?.());
  const closeTab = tab => { const rest = tabs.filter(item => !(item.kind === tab.kind && item.id === tab.id)); setTabs(rest); if (current && current.kind === tab.kind && current.id === tab.id) go(rest[rest.length - 1] || null); };
  const chiefRef = useRef(false);
  useEffect(() => { if (profileId) setGuestId(profileId); }, [profileId]);
  useEffect(() => { setGuestId(null); }, [page, team]);
  useEffect(() => {
    if (profileOpen) setSide(old => ({ ...old, open: true, view: 'profile' }));
    else setSide(old => (old.view === 'profile' ? { ...old, view: 'bot' } : old));
  }, [profileOpen]);
  const currentKey = current ? current.kind + current.id : '';
  const lastKey = useRef(currentKey);
  useEffect(() => {
    if (lastKey.current === currentKey) return;
    lastKey.current = currentKey;
    if (profileOpen && profileId !== current?.id) onProfileClose?.();
    if (fileOpen) onFileClose?.();
    setFull(false); setGuestId(null);
    setSide(old => ({ ...old, view: 'bot' }));
  }, [currentKey]);
  useEffect(() => {
    if (fileOpen) setSide(old => ({ ...old, open: true, view: 'file' }));
    else setSide(old => (old.view === 'file' ? { ...old, view: 'bot' } : old));
  }, [fileOpen, fileKey]);
  useEffect(() => desktopBus.on('browser-open', () => setSide({ open: true, view: 'browser' })), []);
  useEffect(() => desktopBus.on('open-help', () => setHelp(true)), []);
  const browserTab = side.open && side.view === 'browser';
  useEffect(() => { if (selected) desktopBus.emit('browser-state', { botId: selected, open: browserTab }); }, [browserTab, selected]);
  useEffect(() => { if (!browserTab) setFull(false); }, [browserTab]);
  // Keyboard: Ctrl+K searches bots, Ctrl+Shift+F searches everything, Ctrl+N creates a bot, Ctrl+1 goes to Chefe (capture so TextInput stopPropagation cannot swallow them), Esc closes what is open.
  useEffect(() => {
    const shortcuts = event => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'k' && !event.shiftKey) { event.preventDefault(); setPalette(true); }
      else if (key === 'f' && event.shiftKey) { event.preventDefault(); setPalette(false); onSearch?.(); }
      else if (key === 'n' && !event.shiftKey) { event.preventDefault(); setPalette(false); onCreate(); }
      else if (event.key === '1' && !event.shiftKey && chiefRef.current) { event.preventDefault(); setPalette(false); onPage?.(null); onHome?.(); }
    };
    const escape = event => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        if (palette) setPalette(false);
        else if (menu) setMenu(null);
        else if (help) setHelp(false);
        else if (report) setReport(false);
        else if (full) setFull(false);
        else if (fileOpen) { onFileClose?.(); setSide(old => ({ ...old, view: 'bot' })); }
        else if (profileOpen) onProfileBack?.();
        else if (side.view === 'browser') setSide(old => ({ ...old, view: 'bot' }));
        else if (side.open) closePanel();
      }
    };
    globalThis.addEventListener?.('keydown', shortcuts, true);
    globalThis.addEventListener?.('keydown', escape);
    return () => {
      globalThis.removeEventListener?.('keydown', shortcuts, true);
      globalThis.removeEventListener?.('keydown', escape);
    };
  }, [onCreate, onSearch, onPage, onHome, onFileClose, onProfileClose, onProfileBack, team, full, palette, menu, help, report, fileOpen, profileOpen, side.open, side.view, page]);
  const divider = useMemo(() => { let start = 272; return PanResponder.create({ onStartShouldSetPanResponder: () => true, onPanResponderGrant: () => { start = listWidthRef.current; },
    onPanResponderMove: (_, gesture) => setListWidth(Math.max(210, Math.min(340, start + gesture.dx))) }); }, []);
  const listWidthRef = useRef(272); listWidthRef.current = listWidth;
  const bot = selected ? bots.find(item => item.id === selected) : null; const chiefHome = Boolean(bot?.isChief); const room = roomId ? allRooms.find(item => item.id === roomId) : null;
  const panelBot = bot || (room?.side ? bots.find(item => room.botIds?.includes(item.id)) : null);
  const guest = bots.find(item => item.id === (profileId || guestId)); const shownBot = guest || panelBot;
  const panelRoom = room?.side || guest ? null : room;
  const phoneOnline = data.supervisorConnected !== false; const waiting = (data.approvals || []).length + (data.decisions || []).length;
  const bellCount = countBell(data);
  const working = (data.active || []).filter(id => !offline(data, id));
  const busy = working.filter(id => !(data.approvals || []).some(item => item.botId === id)).length;   // a bot waiting for the person is not working
  const openPage = key => onPage(key);
  const closePanel = () => { setGuestId(null); if (profileOpen) onProfileClose?.(); if (current && !page && !team) setSide(old => ({ ...old, open: false })); };
  const chief = bots.find(item => item.isChief) || null; const hasChief = Boolean(chief); chiefRef.current = hasChief;
  const mainRail = [
    ['chat', 'Conversa', () => { onPage(null); if (team) onHome?.(); }, !page && !team, 0],
    ['sun', 'Hoje', () => openPage('today'), page === 'today', 0],
    ['laptop', 'Computador', () => openPage('pc'), page === 'pc', 0],
    ['face', 'Meu bot', () => openPage('me'), page === 'me', 0]
  ];
  const menuRail = [
    ['folder', 'Biblioteca', () => openPage('library'), ['library', 'library-watches', 'library-style', 'library-map'].includes(page), 0],
    ['bolt', 'Rotinas', () => openPage('routines'), page === 'routines', 0]
  ];
  const footRail = [
    ['bell', 'Notificações', () => openPage('notifications'), page === 'notifications', bellCount],
    ['settings', 'Ajustes', () => openPage('settings'), page === 'settings', 0]
  ];
  const railButton = (icon, label, shown, onPress, on, count) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: Boolean(on) }} onPress={onPress} style={({ hovered }) => [s.railItem, hovered && s.railHover, on && s.railOn]}>
    <Icon name={icon} size={18} color={on ? C.accent : C.muted} /><Text style={[s.railText, on && { color: C.text, fontFamily: F.s }]} numberOfLines={1}>{shown}</Text>
    {count > 0 ? <View style={s.railBadge}><Text style={s.railBadgeText}>{count > 99 ? '99+' : count}</Text></View> : null}</Pressable>;
  const nameOf = tab => (tab.kind === 'room' ? allRooms.find(item => item.id === tab.id)?.name : bots.find(item => item.id === tab.id)?.name) || '…';
  const faceOf = tab => {
    if (tab.kind === 'room') {
      const targetRoom = allRooms.find(item => item.id === tab.id);
      if (targetRoom?.side) {
        const owner = bots.find(item => targetRoom.botIds?.includes(item.id));
        return <Avatar bot={owner || { name: '?' }} size={20} animated={false} />;
      }
      return <Icon name="bots" size={16} color={C.muted} />;
    }
    return <Avatar bot={bots.find(item => item.id === tab.id) || { name: '?' }} size={20} animated={false} />;
  };
  const liveTabs = tabs.filter(tab => (tab.kind === 'room' ? allRooms.some(item => item.id === tab.id) : bots.some(item => item.id === tab.id)));
  const activeTabKey = chiefHome ? 'chief' : current && liveTabs.some(tab => tab.kind === current.kind && tab.id === current.id) ? current.kind + current.id : '';
  const ensureActiveTabVisible = (key = activeTabKey) => {
    if (!key || !tabsScrollRef.current?.scrollTo) return;
    if (key === 'chief') { tabsScrollRef.current.scrollTo({ x: 0, animated: false }); return; }
    const box = tabsMetrics.current.items[key];
    const { viewWidth, scrollX } = tabsMetrics.current;
    if (!box || !viewWidth) return;
    if (box.x < scrollX + 6) tabsScrollRef.current.scrollTo({ x: Math.max(0, box.x - 6), animated: false });
    else if (box.x + box.width > scrollX + viewWidth - 6) tabsScrollRef.current.scrollTo({ x: Math.max(0, box.x + box.width - viewWidth + 6), animated: false });
  };
  useEffect(() => { ensureActiveTabVisible(activeTabKey); }, [activeTabKey, liveTabs.length]);
  const effectiveListWidth = compact ? 60 : Math.min(listWidth, Math.max(200, Math.round(width * 0.24)));
  const revealOpen = side.open && (Boolean(fileOpen && filePanel) || Boolean(guest) || (Boolean(current) && !team && !page));
  const panelWidth = wide && side.view === 'browser' ? Math.min(760, Math.max(400, Math.round(width * 0.45))) : Math.min(320, Math.max(260, width - 80));
  return <View style={s.desk}>
    <View style={s.rail}>
      <View style={{ flex: 1, width: '100%', alignItems: 'center', gap: 2 }}>
        {mainRail.map(([icon, label, onPress, on, count]) => railButton(icon, label, label, onPress, on, count))}
        <View style={s.railRule} />
        {menuRail.map(([icon, label, onPress, on, count]) => railButton(icon, label, label, onPress, on, count))}
      </View>
      <View style={{ width: '100%', alignItems: 'center', paddingTop: 4, gap: 2 }}>
        {footRail.map(([icon, label, onPress, on, count]) => railButton(icon, label, label, onPress, on, count))}
      </View>
    </View>
    {page ? <View style={{ flex: 1, minWidth: 0 }}><View style={[s.tabs, { justifyContent: 'flex-end', minHeight: 46 }]}><DesktopUpdate inline /><UsageRings data={data} /></View><View style={[s.panel, { marginTop: 0 }]}><DesktopAreaFade areaKey={page}>{page === 'negotiations' ? <NegotiationsSheet inline negotiations={data.negotiations || []} bots={data.bots || []} onOpen={(target, tab) => onProfile(target, tab)} /> : pages[page] || null}</DesktopAreaFade></View></View> : <>
    <View style={[s.list, { display: fileOpen && width < 760 ? 'none' : 'flex', width: effectiveListWidth }]}>
      {compact ? <View style={{ alignItems: 'center', paddingVertical: 12 }}><IconButton icon="plus" label="Novo bot" onPress={onCreate} size={38} tint={C.accent} /></View> : <>
        <View style={s.listHead}><Text style={s.listTitle}>Conversas</Text><View style={{ flexDirection: 'row', gap: 6 }}><IconButton icon="plus" label="Novo bot (Ctrl+N)" onPress={onCreate} size={34} tint={C.accent} /></View></View>
        <Pressable accessibilityRole="search" accessibilityLabel="Buscar bot ou sala (Ctrl+K)" onPress={() => setPalette(true)} style={s.find}><Icon name="search" size={15} color={C.faint} /><Text style={s.findText} numberOfLines={1}>Buscar bot ou sala</Text><View style={{ flexDirection: 'row', gap: 3 }}><Kbd>Ctrl</Kbd><Kbd>K</Kbd></View></Pressable></>}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 12 }}>
        {(() => {
          const renderSideBlock = owner => {
            if (compact) return null;
            const list = sidesOf(owner.id);
            if (!list.length || sideCollapsed[owner.id]) return null;
            const showAll = Boolean(sideAll[owner.id]);
            const shown = showAll ? list : list.slice(0, 3);
            return <View>
              {shown.map(item => <View key={item.id} style={[s.sideChatRow, item.id === roomId && s.rowOn]}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Abrir assunto ${item.name}`} accessibilityState={{ selected: item.id === roomId }}
                  onPress={() => onRoom(item.id)}
                  onContextMenu={event => { event?.preventDefault?.(); onSideMenu?.(item); }}
                  style={({ hovered }) => [s.sideChatBtn, hovered && item.id !== roomId && s.rowHover]}>
                  <Icon name="chat" size={14} color={item.id === roomId ? C.accent : C.muted} />
                  <Text style={[s.sideChatText, item.id === roomId && { color: C.text, fontFamily: F.s }, item.unread > 0 && { fontFamily: F.b, color: C.text }]} numberOfLines={1}>{item.name}</Text>
                  {item.unread > 0 ? <View accessibilityLabel="Mensagem nova" style={s.unread} /> : null}
                </Pressable>
                {onSideMenu ? <Pressable accessibilityRole="button" accessibilityLabel={`Opções da conversa ${item.name}`}
                  onPress={() => onSideMenu(item)} style={({ hovered }) => [s.sideBtn, hovered && s.rowHover]}>
                  <Icon name="more" size={15} color={C.muted} />
                </Pressable> : null}
              </View>)}
              {list.length > 3 ? <Pressable accessibilityRole="button"
                accessibilityLabel={showAll ? `Mostrar menos conversas de ${owner.name}` : `Ver todas as conversas de ${owner.name}`}
                onPress={() => setSideAll(old => ({ ...old, [owner.id]: !old[owner.id] }))}
                style={({ hovered }) => [s.sideAllBtn, hovered && s.rowHover]}>
                <Text style={s.sideAllText}>{showAll ? 'Mostrar menos' : `Ver todas (${list.length})`}</Text>
              </Pressable> : null}
            </View>;
          };
          const botControls = (owner, list) => <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 2 }}>
            {list.length > 0 ? <Pressable accessibilityRole="button"
              accessibilityLabel={sideCollapsed[owner.id] ? `Expandir conversas laterais de ${owner.name}` : `Recolher conversas laterais de ${owner.name}`}
              accessibilityState={{ expanded: !sideCollapsed[owner.id] }}
              onPress={() => setSideCollapsed(old => ({ ...old, [owner.id]: !old[owner.id] }))}
              style={({ hovered }) => [s.sideBtn, hovered && s.rowHover]}>
              <Icon name={sideCollapsed[owner.id] ? 'right' : 'down'} size={14} color={C.muted} />
            </Pressable> : null}
            {onNewSideChat ? <Pressable accessibilityRole="button" accessibilityLabel={`Nova conversa sobre um assunto com ${owner.name}`}
              onPress={() => onNewSideChat(owner)}
              style={({ hovered }) => [s.sideBtn, hovered && s.rowHover]}>
              <Icon name="plus" size={15} color={C.muted} />
            </Pressable> : null}
          </View>;
          return <>
            {chief ? (() => {
              const line = botLine(chief, data);
              const chiefSides = sidesOf(chief.id);
              return compact
                ? <Row compact selected={chiefHome} label={`Conversar com ${chief.name}, o Chefe`} onPress={onHome} face={<Avatar bot={chief} size={34} state={line.state} animated={false} />} />
                : <View key={chief.id}>
                  <View style={[s.chief, chiefHome && s.chiefOn]}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Conversar com ${chief.name}, o Chefe`} accessibilityState={{ selected: chiefHome }}
                      onPress={onHome} style={({ hovered }) => [s.chiefMain, hovered && !chiefHome && { backgroundColor: C.surface2, borderRadius: 18 }]}>
                      <Avatar bot={chief} size={40} state={line.state} animated={false} />
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Text style={[s.name, { fontSize: 14 }]} numberOfLines={1}>{chief.name}</Text><Text style={s.chiefTag}>Chefe</Text></View>
                        <Text style={[s.line, line.tone && { color: line.tone }]} numberOfLines={1}>{busy ? `${busy} trabalhando` : 'Coordena sua equipe'}</Text>
                      </View>
                    </Pressable>
                    {botControls(chief, chiefSides)}
                  </View>
                  {renderSideBlock(chief)}
                </View>;
            })() : null}
            {roomList.length || bots.length >= 2 ? <>
              {compact ? null : <View style={s.sectionRow}>
                <Pressable accessibilityRole="button" accessibilityLabel={rooms ? 'Recolher salas' : 'Expandir salas'} accessibilityState={{ expanded: rooms }} onPress={() => setRooms(value => !value)} style={s.sectionToggle}>
                  <Icon name={rooms ? 'down' : 'right'} size={14} color={C.muted} /><Text style={s.sectionText}>Salas</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Nova sala" disabled={bots.length < 2} onPress={onNewRoom} style={({ pressed }) => [s.sectionBtn, pressed && { opacity: 0.7 }, bots.length < 2 && { opacity: 0.4 }]}>
                  <Icon name="plus" size={15} color={C.muted} />
                </Pressable>
              </View>}
              {rooms || compact ? roomList.map(item => { const members = item.botIds.map(id => bots.find(entry => entry.id === id)).filter(Boolean); const latest = latestInRoom(item); const working = members.filter(entry => item.active?.includes(entry.id));
                const who = latest?.role === 'user' ? 'Você' : members.find(entry => entry.id === latest?.botId)?.name;
                return <Row key={item.id} compact={compact} selected={item.id === roomId} label={`Abrir a sala ${item.name}`} onPress={() => onRoom(item.id)} face={<RoomFaces bots={members} size={30} />} title={item.name} time={latest ? shortTime(latest.createdAt) : ''}
                  line={working.length ? `${working.map(entry => entry.name).join(', ')} respondendo` : latest ? `${who || 'Bot'}: ${plain(latest.text)}` : members.map(entry => entry.name).join(', ')} tone={working.length ? C.accent : null} />; }) : null}
            </> : null}
            {compact ? null : <View style={s.section}><Text style={s.sectionText}>Bots</Text></View>}
            {bots.filter(item => !item.isChief).map(item => {
              const line = botLine(item, data);
              const creator = createdByLine(item, bots);
              const itemSides = sidesOf(item.id);
              if (compact) {
                return <Row key={item.id} compact selected={item.id === selected} label={`Conversar com ${item.name}`} onPress={() => onOpen(item.id)}
                  onMenu={event => setMenu({ x: event.clientX || 0, y: event.clientY || 0, bot: item })} face={<Avatar bot={item} size={32} state={line.state} animated={false} />}
                  title={item.name} time={latestOf(item) ? shortTime(item.updatedAt) : ''} line={creator || line.text} tone={line.tone} unread={item.unread > 0} />;
              }
              return <View key={item.id}>
                <View style={[s.botWrap, item.id === selected && s.rowOn]}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Conversar com ${item.name}`} accessibilityState={{ selected: item.id === selected }}
                    onPress={() => onOpen(item.id)} onContextMenu={event => { event?.preventDefault?.(); setMenu({ x: event.clientX || 0, y: event.clientY || 0, bot: item }); }}
                    style={({ hovered }) => [s.botMain, hovered && item.id !== selected && s.rowHover]}>
                    <Avatar bot={item} size={32} state={line.state} animated={false} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                        <Text style={[s.name, item.unread > 0 && { fontFamily: F.b }]} numberOfLines={1}>{item.name}</Text>
                        <Text style={[s.time, item.unread > 0 && { color: C.accent }]}>{latestOf(item) ? shortTime(item.updatedAt) : ''}</Text>
                      </View>
                      {creator ? <Text style={s.line} numberOfLines={1}>{creator}</Text> : null}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={[s.line, { flex: 1 }, item.unread > 0 && { color: C.text2 }, line.tone && { color: line.tone }]} numberOfLines={1}>{line.text}</Text>
                        {item.unread > 0 ? <View accessibilityLabel="Mensagem nova" style={s.unread} /> : null}
                      </View>
                    </View>
                  </Pressable>
                  {botControls(item, itemSides)}
                </View>
                {renderSideBlock(item)}
              </View>;
            })}
            {!bots.filter(item => !item.isChief).length && !compact ? <Text style={[s.line, { padding: 16 }]}>Nenhum bot ainda. Crie o primeiro com o + acima.</Text> : null}
          </>;
        })()}
      </ScrollView>
      {compact ? null : <Pressable accessibilityRole="button" onPress={onConnection} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line }}>
        <View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.faint }, phoneOnline && { backgroundColor: C.good }]} /><Text style={s.line}>{starting && !phoneOnline ? 'Iniciando o MyBots do computador…' : data.source === 'local' ? (!phoneOnline ? 'Iniciando o MyBots do computador…' : data.sync ? (data.sync.state === 'syncing' ? 'Sincronizando com o celular…' : data.sync.online ? 'Sincronizado com o celular' : 'Celular fora de alcance · só neste computador') : 'Só neste computador') : phoneOnline ? 'Celular conectado' : 'Celular fora de alcance'}</Text></Pressable>}
    </View>
    {compact ? null : <View accessibilityRole="adjustable" accessibilityLabel="Arrastar para mudar a largura da lista" style={s.divider} {...divider.panHandlers} />}
    <View style={[s.main, fileOpen && width < 760 && { display: 'none' }]}>
      {current ? <View style={s.tabs}>
        <IconButton icon="sidebar" label={collapsed ? "Expandir conversas" : "Recolher conversas"} onPress={() => setCollapsed(value => !value)} size={28} />
        <ScrollView ref={tabsScrollRef} horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, minWidth: 0 }} contentContainerStyle={{ gap: 2, alignItems: 'center', paddingHorizontal: 6 }}
          onLayout={event => { tabsMetrics.current.viewWidth = event.nativeEvent.layout.width; ensureActiveTabVisible(); }}
          onScroll={event => { tabsMetrics.current.scrollX = event.nativeEvent.contentOffset.x; }}
          scrollEventThrottle={16}>
          {chief ? <Pressable accessibilityRole="tab" accessibilityLabel={`${chief.name}, o Chefe`} accessibilityState={{ selected: chiefHome }} onPress={onHome} style={({ hovered }) => [s.tab, s.tabHome, hovered && s.rowHover, chiefHome && s.tabOn]}>
            <Avatar bot={chief} size={20} animated={false} /><Text style={[s.tabText, chiefHome && s.tabTextOn]} numberOfLines={1}>{chief.name}</Text><Icon name="spark" size={12} color={C.accent} /></Pressable> : null}
          {liveTabs.map(tab => { const tabKey = tab.kind + tab.id; const on = current.kind === tab.kind && current.id === tab.id; return <View key={tabKey} style={[s.tabWrap, on && s.tabOn]}
            onLayout={event => { tabsMetrics.current.items[tabKey] = event.nativeEvent.layout; if (on) ensureActiveTabVisible(tabKey); }}>
            <Pressable accessibilityRole="tab" accessibilityLabel={nameOf(tab)} accessibilityState={{ selected: on }} onPress={() => go(tab)} style={({ hovered }) => [s.tabBtn, !on && hovered && s.rowHover]}>
              {faceOf(tab)}<Text style={[s.tabText, on && s.tabTextOn]} numberOfLines={1}>{nameOf(tab)}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Fechar a aba de ${nameOf(tab)}`} onPress={() => closeTab(tab)} style={({ hovered }) => [s.tabClose, hovered && s.rowHover]}>
              <Icon name="close" size={13} color={C.faint} />
            </Pressable>
          </View>; })}
        </ScrollView>
        <DesktopUpdate inline /><UsageRings data={data} />
        <Pressable accessibilityRole="button" accessibilityLabel="Painel do bot" accessibilityState={{ expanded: side.open }} onPress={() => setSide(old => ({ ...old, open: !old.open }))} style={({ hovered }) => [s.tool, hovered && s.rowHover, side.open && s.tabOn]}>
          <Icon name="sidebar" size={18} color={C.text2} /></Pressable>
      </View> : null}
      {/* With no conversation open there are no tabs: the usage of the IAs still sits at the top right. */}
      {current ? null : <View style={[s.tabs, { justifyContent: 'flex-end', zIndex: 5 }]}><DesktopUpdate inline /><UsageRings data={data} /></View>}
      <View style={[s.panel, !current && { marginTop: 0 }]}><DesktopAreaFade areaKey={currentKey || (team ? 'bots' : 'welcome')}>{current || team ? children : <Welcome onCreateChief={onCreateChief} data={data} error={error} onRespond={onRespond} approvalBusy={approvalBusy} onCreate={onCreate} onNewRoom={onNewRoom} onSearch={() => setPalette(true)} onConnection={onConnection} call={call} />}</DesktopAreaFade></View>
    </View>
    </>}
    <DesktopReveal open={revealOpen} width={panelWidth}>
      <SideFrame>
        {fileOpen && filePanel ? filePanel
          : side.view === 'browser' ? <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingTop: 10 }}>
              <IconButton icon="back" label="Voltar ao painel do bot" onPress={() => setSide(old => ({ ...old, view: 'bot' }))} size={32} />
              <Text style={[s.name, { flex: 1 }]}>Navegador</Text>
              <IconButton icon={wide ? 'shrink' : 'expand'} label={wide ? 'Estreitar a barra' : 'Alargar a barra'} onPress={() => setWide(value => !value)} size={32} />
              <IconButton icon="close" label="Recolher painel do bot" onPress={() => setSide(old => ({ ...old, open: false, view: 'bot' }))} size={32} />
            </View>
            {native && !ownAccountBrowser(panelBot) ? <>{panelBot && data.browser?.control?.[panelBot.id] === 'person' ? <View style={{ padding: 12 }}><ReturnCard bot={panelBot} onReturn={() => onBrowserControl(panelBot.id, 'bot')} /></View> : null}
              <BrowserCards onOpen={() => setFull(true)} /></> : !panelBot ? <Text style={[s.line, { padding: 24, textAlign: 'center' }]}>Abra a conversa de um bot para ver o navegador dele.</Text>
              : browserMode(panelBot) === 'claude' ? <BotBrowserPanel bot={panelBot} browser={data.browser} pc={true} call={call} onControl={who => onBrowserControl(panelBot.id, who)} onClose={() => setSide(old => ({ ...old, view: 'bot' }))} side onFile={onFile} />
              : <>{data.browser?.control?.[panelBot.id] === 'person' ? <View style={{ padding: 12 }}><ReturnCard bot={panelBot} onReturn={() => onBrowserControl(panelBot.id, 'bot')} /></View> : null}
                <BrowserCards key={panelBot.id} bot={panelBot} call={call} onOpen={() => setFull(true)} /></>}
          </View>
          : <DesktopBotPanel key={shownBot?.id || panelRoom?.id} bot={shownBot} room={panelRoom} data={data} call={call} profile={profileOpen ? profilePanel : null} section={profileSection} onClose={closePanel} onProfile={target => onProfile?.(target)} onProfileClose={onProfileClose}
            onBrowser={!shownBot || shownBot.id !== panelBot?.id ? undefined : () => { onProfileClose?.(); setSide(old => ({ ...old, view: 'browser' })); }} onPage={openPage} onRespond={onRespond} approvalBusy={approvalBusy} onRoom={targetId => { onPage(null); onRoom?.(targetId); }} onOpen={targetId => { onPage(null); onOpen?.(targetId); }} />}
      </SideFrame>
    </DesktopReveal>
    {full && (panelBot || native) ? <BrowserFull bot={panelBot} data={data} call={call} onControl={who => onBrowserControl(panelBot?.id, who)} onFile={onFile} onClose={() => setFull(false)} onSend={onSend} /> : null}
    <Palette visible={palette} onClose={() => setPalette(false)} bots={bots} rooms={allRooms} onOpen={id => { onPage(null); onOpen(id); }} onRoom={id => { onPage(null); onRoom(id); }} onSearch={onSearch} onCreate={onCreate} onNewRoom={onNewRoom} onPage={openPage} onHelp={() => setHelp(true)} onReport={() => setReport(true)} />
    <Help visible={help} onClose={() => setHelp(false)} onGuide={() => { setHelp(false); onPage('guide'); }} />
    <ReportSheet visible={report} onClose={() => setReport(false)} />
    {menu ? <Modal transparent visible animationType="none" onRequestClose={() => setMenu(null)}><Pressable style={{ flex: 1 }} onPress={() => setMenu(null)} onContextMenu={event => { event?.preventDefault?.(); setMenu(null); }}>
      <View style={[s.menu, { left: menu.x, top: menu.y }]}>
        {[['Abrir a conversa', () => { onPage(null); onOpen(menu.bot.id); }], ['Perfil do bot', () => { onProfile(menu.bot); }]].map(([label, act]) => <Pressable key={label} accessibilityRole="menuitem" onPress={() => { setMenu(null); act(); }} style={({ hovered }) => [s.menuItem, hovered && s.rowHover]}><Text style={s.menuText}>{label}</Text></Pressable>)}
      </View></Pressable></Modal> : null}
  </View>;
}
