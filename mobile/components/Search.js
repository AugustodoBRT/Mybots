import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { C, F, Icon, themed } from '../theme';
import { TOP } from '../styles';
import { column, desktop } from '../desktop';
import { prefGet, prefSet } from '../native';
import { Card, Heading, Note, RoundButton } from './kit';

const RECENT_KEY = 'mybots.recentSearches';
const MAX_RECENT = 6;
const TABS = [
  ['all', 'Tudo'],
  ['chats', 'Conversas'],
  ['library', 'Arquivos'],
  ['memory', 'Memória']
];
const fold = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  inner: { flex: 1, ...(desktop ? { ...column, width: '100%' } : {}) },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: desktop ? 18 : TOP + 10, paddingBottom: 10, paddingHorizontal: 16 },
  title: { flex: 1, color: C.text, fontFamily: F.b, fontSize: 18, textAlign: 'center' },
  pinBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  pinBtnOn: { backgroundColor: C.accent },
  body: { flex: 1, paddingHorizontal: 16 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: 22, paddingHorizontal: 16, minHeight: 48, marginBottom: 10 },
  input: { flex: 1, minHeight: 44, color: C.text, fontFamily: F.m, fontSize: 15.5, paddingVertical: 10 },
  clearBtn: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  clearDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.surface, borderRadius: 22, padding: 4, marginBottom: 4 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 4, borderRadius: 18 },
  tabOn: { backgroundColor: C.surface2 },
  tabText: { fontFamily: F.s, fontSize: 13.5, color: C.muted },
  tabTextOn: { color: C.text },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 6, paddingHorizontal: 4 },
  groupTitle: { color: C.muted, fontFamily: F.s, fontSize: 13 },
  groupAction: { color: C.accent, fontFamily: F.s, fontSize: 12.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, minHeight: 58 },
  rule: { borderTopWidth: 1, borderTopColor: C.line },
  square: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  rowTitle: { color: C.text, fontFamily: F.s, fontSize: 15, lineHeight: 21 },
  rowSub: { color: C.muted, fontFamily: F.m, fontSize: 13, lineHeight: 18, marginTop: 1 },
  mark: { color: C.accent, fontFamily: F.b, backgroundColor: C.accent + '22', borderRadius: 4 },
  error: { color: C.red, fontFamily: F.m, fontSize: 13, marginTop: 10, textAlign: 'center' }
}));

const readPreference = key => Platform.OS === 'web' ? globalThis.localStorage?.getItem(key) : prefGet(key);
const writePreference = (key, value) => {
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(key, value);
  else prefSet(key, value);
};

function readRecent(key, migrate) {
  try {
    let raw = readPreference(key);
    if (migrate) {
      const legacy = readPreference(RECENT_KEY);
      if (legacy) {
        if (!raw) {
          writePreference(key, legacy);
          raw = legacy;
        }
        writePreference(RECENT_KEY, '');
      }
    }
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(item => typeof item === 'string' && item.trim()).slice(0, MAX_RECENT) : [];
  } catch { return []; }
}

function writeRecent(key, list) {
  try { writePreference(key, JSON.stringify(list.slice(0, MAX_RECENT))); } catch {}
}

function formatBytes(size) {
  if (!Number.isFinite(size) || size <= 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function relativeDay(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((dayStart(now) - dayStart(date)) / 86400000);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'ontem';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

/** Accent- and case-insensitive highlight of matched query words inside a text snippet. */
export function HighlightText({ text, query, style, numberOfLines = 2 }) {
  const value = String(text || '');
  const words = useMemo(() => [...new Set(fold(query).match(/[\p{L}\p{N}]+/gu) || [])].filter(w => w.length >= 1), [query]);
  const parts = useMemo(() => {
    if (!value || !words.length) return [{ text: value, hit: false }];
    const folded = fold(value);
    // Map each character index in `folded` back to character offset in `value`.
    const map = [];
    let pos = 0;
    for (const ch of value) {
      const len = fold(ch).length;
      for (let i = 0; i < len; i++) map.push(pos);
      pos += ch.length;
    }
    map.push(pos);
    const spans = [];
    for (const word of words) {
      let from = 0;
      while (from < folded.length) {
        const at = folded.indexOf(word, from);
        if (at < 0) break;
        const start = map[at] ?? 0;
        const end = map[at + word.length] ?? pos;
        if (end > start) spans.push([start, end]);
        from = at + word.length;
      }
    }
    if (!spans.length) return [{ text: value, hit: false }];
    spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const merged = [];
    for (const [start, end] of spans) {
      const prev = merged.at(-1);
      if (prev && start <= prev[1]) prev[1] = Math.max(prev[1], end);
      else merged.push([start, end]);
    }
    const out = [];
    let cursor = 0;
    for (const [start, end] of merged) {
      if (start > cursor) out.push({ text: value.slice(cursor, start), hit: false });
      out.push({ text: value.slice(start, end), hit: true });
      cursor = end;
    }
    if (cursor < value.length) out.push({ text: value.slice(cursor), hit: false });
    return out;
  }, [value, words]);
  return <Text style={style} numberOfLines={numberOfLines}>
    {parts.map((part, idx) => part.hit ? <Text key={idx} style={s.mark}>{part.text}</Text> : part.text)}
  </Text>;
}

/**
 * Search across everything (all bot & room chats, Library notes & files, routines, goals and memory),
 * with grouped results, highlighted snippets, recents and suggestions when empty.
 */
export function SearchSheet({ visible, initialQuery = '', call, bots = [], rooms = [], historyScope = '', migrateHistory = false, onClose, onOpen, onOpenLibrary, onOpenRoutine, onOpenGoal, onOpenMemory, onTask }) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all');
  const [pinned, setPinned] = useState(false);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [recents, setRecents] = useState([]);
  const [empty, setEmpty] = useState(null);
  const recentKey = `${RECENT_KEY}.${historyScope}`;
  const inputRef = useRef(null);

  useEffect(() => {
    if (!visible) return;
    setRecents(readRecent(recentKey, migrateHistory));
    setScope('all');
    setPinned(false);
    setError('');
    setQuery(typeof initialQuery === 'string' ? initialQuery : '');
    setResults(null);
    setEmpty(null);
    setTimeout(() => inputRef.current?.focus?.(), 60);
  }, [visible, initialQuery, recentKey, migrateHistory]);

  const remember = text => {
    const clean = String(text || '').trim();
    if (!clean || fold(clean) === fold(recents[0])) return;
    const next = [clean, ...recents.filter(item => fold(item) !== fold(clean))].slice(0, MAX_RECENT);
    setRecents(next);
    writeRecent(recentKey, next);
  };

  useEffect(() => {
    if (!visible) return;
    const clean = query.trim();
    if (!pinned && !clean) { setResults(null); setLoading(false); setError(''); return; }
    let alive = true;
    setLoading(true);
    const timer = setTimeout(() => {
      call('search.all', { query: clean, scope, pinned, limit: 20 })
        .then(found => { if (alive) { setResults(found); setError(''); setLoading(false); } })
        .catch(failure => { if (alive) { setError(failure.message || 'Não consegui buscar.'); setLoading(false); } });
    }, 150);
    return () => { alive = false; clearTimeout(timer); };
  }, [visible, query, scope, pinned, call]);

  // "@Atlas confira o prazo" hands that bot a task: its chat opens with the text ready to send.
  const task = useMemo(() => {
    const match = query.match(/^@(\S+)\s+(\S[\s\S]*)$/u);
    const bot = match && bots.find(item => !item.deletedAt && item.name.toLowerCase() === match[1].toLowerCase());
    return bot ? { bot, text: match[2].trim() } : null;
  }, [query, bots]);

  const hasQuery = Boolean(query.trim() || pinned);
  useEffect(() => {
    if (!visible || hasQuery) return;
    let alive = true;
    call('search.all', { scope, suggestions: true }).then(data => {
      if (alive) setEmpty({ ...data, scope });
    }).catch(() => {});
    return () => { alive = false; };
  }, [visible, hasQuery, scope, call]);

  const suggestions = empty?.scope === scope ? (empty.suggestions || [])
    .filter(word => !recents.some(item => fold(item) === fold(word))).slice(0, 4) : [];
  const suggestPinned = empty?.scope === scope && empty.hasPinned && (scope === 'all' || scope === 'chats');

  const nameOfChat = item => item.ownerName || (item.kind === 'room' ? rooms.find(room => room.id === item.ownerId)?.name || 'Sala' : bots.find(bot => bot.id === item.ownerId)?.name || 'Bot');

  const chats = results?.chats || [];
  const library = results?.library || [];
  const matchedRoutines = results?.routines || [];
  const matchedGoals = results?.goals || [];
  const matchedMemory = results?.memory || [];
  const totalCount = chats.length + library.length + matchedRoutines.length + matchedGoals.length + matchedMemory.length;

  const renderGroup = (title, items, renderItem) => {
    if (!items.length) return null;
    return <View key={title}>
      <Heading style={{ marginTop: 12, marginBottom: 6 }}>{title}</Heading>
      <Card>{items.map((item, idx) => renderItem(item, idx))}</Card>
    </View>;
  };

  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={s.screen}>
      <View style={s.inner}>
        <View style={s.top}>
          <RoundButton icon="back" label="Fechar busca" onPress={onClose} />
          <Text style={s.title}>Buscar</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Só fixadas" accessibilityState={{ selected: pinned }}
            onPress={() => setPinned(value => !value)} style={({ pressed }) => [s.pinBtn, pinned && s.pinBtnOn, pressed && { opacity: 0.7 }]}>
            <Icon name="pin" size={20} color={pinned ? C.accentInk : C.text} />
          </Pressable>
        </View>
        <View style={s.body}>
          <View style={s.bar}>
            <Icon name="search" size={20} color={C.muted} />
            <TextInput ref={inputRef} accessibilityLabel="Buscar em tudo" value={query} onChangeText={setQuery}
              placeholder="Buscar em conversas, arquivos, memória…" placeholderTextColor={C.faint}
              style={s.input} selectionColor={C.accent} autoFocus returnKeyType="search" onSubmitEditing={() => remember(query)} />
            {query ? <Pressable accessibilityRole="button" accessibilityLabel="Limpar busca" onPress={() => setQuery('')} style={s.clearBtn}>
              <View style={s.clearDot}><Icon name="close" size={14} color={C.muted} /></View>
            </Pressable> : null}
          </View>
          <View style={s.tabs} accessibilityRole="tablist">
            {TABS.map(([key, label]) => {
              const on = scope === key;
              return <Pressable key={key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => setScope(key)}
                style={[s.tab, on && s.tabOn]}>
                <Text style={[s.tabText, on && s.tabTextOn]} numberOfLines={1}>{label}</Text>
              </Pressable>;
            })}
          </View>

          <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 28 }}>
            {task && onTask ? <Card style={{ marginTop: 10 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Dar a tarefa a ${task.bot.name}: ${task.text}`} onPress={() => { onTask(task.bot, task.text); onClose(); }} style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}>
                <View style={s.square}><Icon name="send" size={19} color={C.accent} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.rowTitle}>Dar a tarefa a {task.bot.name}</Text>
                  <Text style={s.rowSub} numberOfLines={2}>{task.text}</Text>
                </View>
                <Icon name="right" size={18} color={C.muted} />
              </Pressable>
            </Card> : null}

            {error ? <Text style={s.error}>{error}</Text> : null}

            {!hasQuery ? <>
              {recents.length ? <>
                <View style={s.groupHead}>
                  <Text style={s.groupTitle}>Recentes</Text>
                  <Pressable accessibilityRole="button" onPress={() => { setRecents([]); writeRecent(recentKey, []); }}>
                    <Text style={s.groupAction}>Limpar</Text>
                  </Pressable>
                </View>
                <Card>
                  {recents.map((item, idx) => <Pressable key={item} accessibilityRole="button" accessibilityLabel={`Buscar ${item}`}
                    onPress={() => setQuery(item)} style={({ pressed }) => [s.row, idx > 0 && s.rule, pressed && { opacity: 0.7 }]}>
                    <View style={s.square}><Icon name="clock" size={19} color={C.text2} /></View>
                    <View style={{ flex: 1, minWidth: 0 }}><Text style={s.rowTitle} numberOfLines={1}>{item}</Text></View>
                    <Icon name="right" size={18} color={C.muted} />
                  </Pressable>)}
                </Card>
              </> : null}

              {suggestPinned || suggestions.length ? <>
                <Heading style={{ marginTop: 14, marginBottom: 6 }}>Sugestões</Heading>
                <Card>
                  {suggestPinned ? <Pressable accessibilityRole="button" accessibilityLabel="Ver mensagens fixadas"
                    onPress={() => setPinned(true)} style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}>
                    <View style={s.square}><Icon name="pin" size={19} color={C.amber} /></View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.rowTitle}>Mensagens fixadas</Text>
                      <Text style={s.rowSub}>Recados guardados nas conversas</Text>
                    </View>
                    <Icon name="right" size={18} color={C.muted} />
                  </Pressable> : null}
                  {suggestions.map((word, index) => <Pressable key={word} accessibilityRole="button" accessibilityLabel={`Sugestão: ${word}`}
                    onPress={() => { remember(word); setQuery(word); }} style={({ pressed }) => [s.row, (suggestPinned || index > 0) && s.rule, pressed && { opacity: 0.7 }]}>
                    <View style={s.square}><Icon name="search" size={19} color={C.text2} /></View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.rowTitle}>{word}</Text>
                    </View>
                    <Icon name="right" size={18} color={C.muted} />
                  </Pressable>)}
                </Card>
              </> : null}
            </> : null}

            {hasQuery && results ? <>
              {renderGroup('Conversas', chats, (item, idx) => {
                const who = nameOfChat(item);
                const chatRoom = item.kind === 'room' ? rooms.find(r => r.id === item.ownerId) : null;
                const snippet = item.snippet || item.message.text || '';
                const sub = `${who}${item.kind === 'room' ? (chatRoom?.side ? ' · assunto' : ' · sala') : ''} · ${relativeDay(item.message.createdAt)}`;
                return <Pressable key={item.message.id} accessibilityRole="button"
                  accessibilityLabel={`Abrir mensagem de ${who}: ${snippet}`}
                  onPress={() => { remember(query); onOpen?.(item); onClose(); }}
                  style={({ pressed }) => [s.row, idx > 0 && s.rule, pressed && { opacity: 0.7 }]}>
                  <View style={s.square}><Icon name="chat" size={19} color={C.text} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <HighlightText text={`“${snippet}”`} query={query} style={s.rowTitle} numberOfLines={2} />
                    <Text style={s.rowSub} numberOfLines={1}>{sub}</Text>
                  </View>
                  <Icon name="right" size={18} color={C.muted} />
                </Pressable>;
              })}

              {renderGroup('Arquivos', library, (item, idx) => {
                const isNote = item.type === 'note';
                const title = isNote ? item.title : item.name;
                const sub = isNote
                  ? [item.botName, relativeDay(item.updatedAt)].filter(Boolean).join(' · ')
                  : [formatBytes(item.size), item.botName].filter(Boolean).join(' · ');
                return <Pressable key={item.path || item.id} accessibilityRole="button"
                  accessibilityLabel={`Abrir ${title}`}
                  onPress={() => { remember(query); onOpenLibrary?.(item); onClose(); }}
                  style={({ pressed }) => [s.row, idx > 0 && s.rule, pressed && { opacity: 0.7 }]}>
                  <View style={s.square}><Icon name="file" size={19} color={C.text} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <HighlightText text={title} query={query} style={s.rowTitle} numberOfLines={1} />
                    {isNote && item.snippet
                      ? <HighlightText text={item.snippet} query={query} style={s.rowSub} numberOfLines={1} />
                      : sub ? <Text style={s.rowSub} numberOfLines={1}>{sub}</Text> : null}
                  </View>
                  <Icon name="right" size={18} color={C.muted} />
                </Pressable>;
              })}

              {renderGroup('Rotinas', matchedRoutines, (item, idx) => <Pressable key={item.id} accessibilityRole="button"
                accessibilityLabel={`Abrir rotina ${item.title}`}
                onPress={() => { remember(query); onOpenRoutine?.(item); onClose(); }}
                style={({ pressed }) => [s.row, idx > 0 && s.rule, pressed && { opacity: 0.7 }]}>
                <View style={s.square}><Icon name="bolt" size={19} color={C.text} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <HighlightText text={item.title} query={query} style={s.rowTitle} numberOfLines={1} />
                  <Text style={s.rowSub} numberOfLines={1}>{item.botName} · {item.enabled ? item.label : 'desligada'}</Text>
                </View>
                <Icon name="right" size={18} color={C.muted} />
              </Pressable>)}

              {renderGroup('Metas', matchedGoals, (item, idx) => <Pressable key={item.id} accessibilityRole="button"
                accessibilityLabel={`Abrir meta ${item.title}`}
                onPress={() => { remember(query); onOpenGoal?.(item); onClose(); }}
                style={({ pressed }) => [s.row, idx > 0 && s.rule, pressed && { opacity: 0.7 }]}>
                <View style={s.square}><Icon name="calendar" size={19} color={C.text} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <HighlightText text={item.title} query={query} style={s.rowTitle} numberOfLines={1} />
                  {item.snippet ? <HighlightText text={item.snippet} query={query} style={s.rowSub} numberOfLines={1} /> : null}
                </View>
                <Icon name="right" size={18} color={C.muted} />
              </Pressable>)}

              {renderGroup('Memória', matchedMemory, (item, idx) => <Pressable key={item.id} accessibilityRole="button"
                accessibilityLabel={`Abrir memória ${item.text}`}
                onPress={() => { remember(query); onOpenMemory?.(item); onClose(); }}
                style={({ pressed }) => [s.row, idx > 0 && s.rule, pressed && { opacity: 0.7 }]}>
                <View style={s.square}><Icon name="memory" size={19} color={C.text} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <HighlightText text={item.text} query={query} style={s.rowTitle} numberOfLines={2} />
                  <Text style={s.rowSub} numberOfLines={1}>{item.topicTitle} · {relativeDay(item.at)}</Text>
                </View>
                <Icon name="right" size={18} color={C.muted} />
              </Pressable>)}

              {!totalCount && !loading && !error ? <Note style={{ marginTop: 18 }}>
                {pinned ? 'Nenhuma mensagem fixada ainda.' : 'Nada encontrado em conversas, arquivos, rotinas, metas ou memória.'}
              </Note> : null}
            </> : hasQuery && loading ? <Note style={{ marginTop: 18 }}>Buscando…</Note> : null}
          </ScrollView>
        </View>
      </View>
    </View>
  </Modal>;
}
