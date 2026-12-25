import { CharacterTab } from './Character';
import { UsageMeter } from './UsageMeter';
import { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, TextInput, ActivityIndicator, ScrollView } from 'react-native';
import { TopBar, RoundButton, Heading, Card, Group, LoadingCard, Pill, Chip, Note, Page, Toggle } from './kit';
import { Avatar, EFFORT_NAMES, PROVIDER_NAMES, findModel, providerOf, resetLabel, tokensLabel } from './shared';
import { UsageChartCard, BotSpendCard, usd } from './Usage';
import { RichText } from '../RichMessage';
import { FACE_COLORS, botColor } from '../../lib/mimo.mjs';
import { C, F, Icon, themed } from '../theme';
import { desktop } from '../desktop';
import { accountChoices, DEFAULT_ACCOUNT } from '../ai-accounts';

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  preview: { alignItems: 'center', paddingTop: 4, paddingBottom: 14 },
  tabs: { flexDirection: 'row', gap: 4, backgroundColor: C.surface, borderRadius: 22, padding: 4, marginBottom: 14 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 4, borderRadius: 18 },
  tabOn: { backgroundColor: C.surface2 },
  tabText: { color: C.muted, fontFamily: F.s, fontSize: desktop ? 12.5 : 13.5 },
  tabTextOn: { color: C.text },
  swatchGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, paddingVertical: 4 },
  swatchItem: { alignItems: 'center', gap: 4, width: 72 },
  swatchBox: { width: 66, height: 66, borderRadius: 20, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent', overflow: 'hidden' },
  swatchBoxOn: { borderColor: C.accent },
  swatchLabel: { color: C.muted, fontFamily: F.m, fontSize: 11.5, textAlign: 'center' },
  input: { backgroundColor: C.surface, borderRadius: 18, color: C.text, fontFamily: F.m, fontSize: 15, paddingHorizontal: 15, paddingVertical: 13, minHeight: 50, marginBottom: 10 },
  multiline: { minHeight: 110, textAlignVertical: 'top', lineHeight: 21 },
  badgeBox: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  badgeChar: { color: '#08110D', fontFamily: F.b, fontSize: 14 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: C.line2 },
  radioOn: { borderWidth: 6.5, borderColor: C.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  diaryHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  diaryTitle: { color: C.text, fontFamily: F.b, fontSize: 17 },
  diarySub: { color: C.muted, fontFamily: F.m, fontSize: 13.5 },
  diaryBody: { color: C.text, fontFamily: F.m, fontSize: 14.5, lineHeight: 21 },
  diaryCard: { paddingVertical: 13 },
  square: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  limitCard: { paddingVertical: 13, marginBottom: 10, gap: 4 },
  limitHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  limitName: { flex: 1, color: C.text, fontFamily: F.b, fontSize: 15.5 },
  limitPct: { color: C.muted, fontFamily: F.m, fontSize: 13.5 },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 10, ...(desktop ? { width: '100%', maxWidth: 720, alignSelf: 'center' } : {}) },
  emptyCard: { paddingVertical: 20, alignItems: 'center', gap: 8 },
  emptyTitle: { color: C.text, fontFamily: F.b, fontSize: 15.5, textAlign: 'center' },
  emptySub: { color: C.muted, fontFamily: F.m, fontSize: 13.5, lineHeight: 20, textAlign: 'center' },
  styleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rule: { borderTopWidth: 1, borderTopColor: C.line },
  removeBtn: { paddingHorizontal: 14, minHeight: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: C.surface2 },
  removeText: { color: C.muted, fontFamily: F.b, fontSize: 13 },
  error: { color: C.red, fontFamily: F.m, fontSize: 13, textAlign: 'center', marginTop: 8 }
}));

const AI_CARDS = [
  ['claude', 'C', '#E8A27C', 'Claude', 'Sua assinatura'],
  ['codex', 'G', '#9FE3C4', 'ChatGPT', 'Pelo Codex'],
  ['agy', 'A', '#9CC2FF', 'Gemini', 'Pelo Antigravity'],
  ['opencode', 'o', '#C9B3FF', 'Outros modelos', 'opencode']
];

/** Maquete 38: Visual (cores e nome do bot). */
export function VisualView({ chief, active, call, reload, onBack, initialTab = 'look' }) {
  const [tab, setTab] = useState(initialTab);
  const [name, setName] = useState(chief.name || '');
  const [instructions, setInstructions] = useState(chief.instructions || '');
  const [colorHex, setColorHex] = useState(botColor(chief));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const previewBot = { ...chief, name: name.trim() || chief.name || 'Chefe', face: { ...(chief.face || {}), seed: name.trim() || chief.name || 'Chefe', color: colorHex } };

  const save = async () => {
    const cleanName = name.trim();
    if (!cleanName || saving || active) return;
    setSaving(true); setError('');
    try {
      await call('bot.update', {
        botId: chief.id,
        name: cleanName,
        instructions: instructions.trim(),
        face: { ...(chief.face || {}), seed: cleanName, color: colorHex }
      });
      await reload();
      onBack();
    } catch (e) { setError(e?.message || 'Não consegui salvar agora.'); }
    finally { setSaving(false); }
  };

  return <View style={s.screen}>
    <TopBar title={tab === 'name' ? 'Nome e função' : 'Visual'} left={<RoundButton icon="back" label="Voltar" onPress={onBack} />}
      right={<Pill title={saving ? 'Salvando…' : 'Salvar'} disabled={saving || active || !name.trim()} onPress={save} style={{ minHeight: 44, paddingHorizontal: 16 }} />} />
    <Page tabs={false}>
      <View style={s.preview}>
        <Avatar bot={previewBot} size={186} state="idle" animated />
      </View>

      <View style={s.tabs} accessibilityRole="tablist">
        {[['look', 'Personagem'], ['colors', 'Cores'], ['name', 'Nome']].map(([key, label]) => {
          const on = tab === key;
          return <Pressable key={key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => setTab(key)}
            style={[s.tab, on && s.tabOn]}>
            <Text style={[s.tabText, on && s.tabTextOn]}>{label}</Text>
          </Pressable>;
        })}
      </View>

      {tab === 'look' ? <CharacterTab bot={chief} call={call} reload={reload} /> : null}

      {tab === 'colors' ? <View style={s.swatchGrid}>
        {FACE_COLORS.map(([hex, label]) => {
          const selected = colorHex.toLowerCase() === hex.toLowerCase();
          return <Pressable key={hex} accessibilityRole="radio" accessibilityLabel={`Cor ${label}`} accessibilityState={{ selected }}
            onPress={() => setColorHex(hex)} style={s.swatchItem}>
            <View style={[s.swatchBox, selected && s.swatchBoxOn]}>
              <Avatar bot={{ name: previewBot.name, face: { seed: previewBot.name, color: hex } }} size={56} animated={false} />
            </View>
            <Text style={[s.swatchLabel, selected && { color: C.text, fontFamily: F.s }]} numberOfLines={1}>{label}</Text>
          </Pressable>;
        })}
      </View> : null}

      {tab === 'name' ? <>
        <Heading>Nome</Heading>
        <TextInput accessibilityLabel="Nome do bot" value={name} onChangeText={setName} maxLength={40} placeholder="Como ele se chama" placeholderTextColor={C.faint} style={s.input} />
        <Heading>O que ele faz</Heading>
        <TextInput accessibilityLabel="O que ele faz" value={instructions} onChangeText={setInstructions} maxLength={2000} multiline placeholder="Ex.: Coordena os bots e me avisa do que importa." placeholderTextColor={C.faint} style={[s.input, s.multiline]} />
      </> : null}

      {active ? <Note>Aguarde esta resposta terminar para salvar alterações.</Note> : null}
      {error ? <Text style={s.error}>{error}</Text> : null}
    </Page>
  </View>;
}

/** Jeito de ser (personalidade e limites do bot + O seu jeito aprendido na conversa). */
export function StyleView({ chief, styleLines = [], active, call, reload, onStyleSave, onBack }) {
  const [soul, setSoul] = useState(chief.soul || '');
  const [saving, setSaving] = useState(false);
  const [busyIdx, setBusyIdx] = useState(null);
  const [error, setError] = useState('');

  const saveSoul = async () => {
    if (saving || active) return;
    setSaving(true); setError('');
    try {
      await call('bot.update', { botId: chief.id, soul: soul.trim() });
      await reload();
      onBack();
    } catch (e) { setError(e?.message || 'Não consegui salvar agora.'); }
    finally { setSaving(false); }
  };

  const removeLine = async index => {
    setBusyIdx(index); setError('');
    try { await onStyleSave(styleLines.filter((_, at) => at !== index)); }
    catch (e) { setError(e?.message || 'Não consegui apagar agora.'); }
    finally { setBusyIdx(null); }
  };

  return <View style={s.screen}>
    <TopBar title="Jeito de ser" left={<RoundButton icon="back" label="Voltar" onPress={onBack} />}
      right={<Pill title={saving ? 'Salvando…' : 'Salvar'} disabled={saving || active} onPress={saveSoul} style={{ minHeight: 44, paddingHorizontal: 16 }} />} />
    <Page tabs={false}>
      <Heading>Jeito e limites de {chief.name}</Heading>
      <TextInput accessibilityLabel="Jeito e limites do bot" value={soul} onChangeText={setSoul} maxLength={2000} multiline
        placeholder="Ex.: Fale direto, sem rodeios, e sempre confirme antes de assumir um compromisso." placeholderTextColor={C.faint} style={[s.input, s.multiline]} />
      {styleLines ? <Heading>O seu jeito</Heading> : null}
      {!styleLines ? null : styleLines.length ? <Card>
        {styleLines.map((line, idx) => <View key={line} style={[s.styleRow, idx > 0 && s.rule]}>
          <Text style={[s.diaryBody, { flex: 1 }]}>{line}</Text>
          {onStyleSave ? <Pressable accessibilityRole="button" accessibilityLabel={`Apagar: ${line}`} disabled={busyIdx !== null} onPress={() => removeLine(idx)} style={s.removeBtn}>
            {busyIdx === idx ? <ActivityIndicator size="small" color={C.muted} /> : <Text style={s.removeText}>Apagar</Text>}
          </Pressable> : null}
        </View>)}
      </Card> : <Card style={s.emptyCard}>
        <Text style={s.emptySub}>{chief.name} aprende o seu jeito conversando com você: tamanho das respostas, formalidade, gírias e emojis.</Text>
      </Card>}
      {active ? <Note>Aguarde esta resposta terminar para salvar o jeito do bot.</Note> : null}
      {error ? <Text style={s.error}>{error}</Text> : null}
    </Page>
  </View>;
}

/** Maquete 42: Cérebro (IA, modelo, esforço, reserva e onde o bot roda). */
export function BrainView({ chief, data, active, call, reload, onBack }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const models = data.models || [];
  const currentModel = findModel(models, chief);
  const currentProvider = providerOf(currentModel || chief);
  const providerModels = models.filter(m => providerOf(m) === currentProvider);
  const efforts = currentModel?.efforts || [];
  const otherModels = models.filter(m => providerOf(m) !== currentProvider);
  const fallbackOn = Boolean(chief.fallback?.model);
  const accounts = accountChoices(data.aiAccounts, currentProvider, chief.home);

  const pcName = data.computer?.name || (data.nodes || []).find(n => n.id === data.computer?.id)?.name || 'Computador';
  const hasPc = Boolean(data.computer?.paired || (data.nodes || []).length || desktop || data.deviceKind === 'computer');

  const update = async patch => {
    if (busy || active) return;
    setBusy(true); setError('');
    try { await call('bot.update', { botId: chief.id, ...patch }); await reload(); }
    catch (e) { setError(e?.message || 'Não consegui alterar agora.'); }
    finally { setBusy(false); }
  };

  const pickProvider = key => {
    const first = models.find(m => providerOf(m) === key && m.isDefault) || models.find(m => providerOf(m) === key);
    if (!first || key === currentProvider) return;
    // Accounts belong to one IA: another IA starts on its own default account.
    update({ provider: key, aiAccount: '', model: first.model, reasoningEffort: first.defaultEffort ?? null });
  };

  const toggleFallback = on => {
    if (!on) { update({ fallback: null }); return; }
    const first = otherModels.find(m => m.isDefault) || otherModels[0];
    if (!first) return;
    update({ fallback: { provider: providerOf(first), model: first.model, reasoningEffort: first.defaultEffort ?? null } });
  };

  return <View style={s.screen}>
    <TopBar title="Cérebro" left={<RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    <Page tabs={false}>
      {active ? <Note>Aguarde esta resposta terminar para trocar o cérebro.</Note> : null}
      {error ? <Text style={s.error}>{error}</Text> : null}

      <Heading>Qual IA usar</Heading>
      <Card>
        {AI_CARDS.map(([key, letter, bg, title, sub], idx) => {
          const available = models.some(m => providerOf(m) === key);
          const selected = currentProvider === key;
          return <Pressable key={key} accessibilityRole="radio" accessibilityLabel={`${title}. ${available ? sub : 'Não conectado'}`}
            accessibilityState={{ selected }} disabled={!available || busy || active} onPress={() => pickProvider(key)}
            style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }, idx > 0 && s.rule, !available && { opacity: 0.45 }]}>
            <View style={[s.badgeBox, { backgroundColor: bg }]}><Text style={s.badgeChar}>{letter}</Text></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.text, fontFamily: F.s, fontSize: 15 }}>{title}</Text>
              <Text style={{ color: C.muted, fontFamily: F.m, fontSize: 13 }}>{available ? sub : 'Não conectado'}</Text>
            </View>
            <View style={[s.radio, selected && s.radioOn]} />
          </Pressable>;
        })}
      </Card>

      {accounts.length > 1 ? <>
        <Heading>Conta</Heading>
        <View style={s.chips}>
          {accounts.map(item => { const value = item.id === DEFAULT_ACCOUNT ? '' : item.id, on = value === (chief.aiAccount || '');
            return <Chip key={item.id} title={item.loggedIn ? item.label : `${item.label} (sem login)`} icon={on ? 'check' : undefined} onPress={() => { if (!on) update({ aiAccount: value }); }} />; })}
        </View>
      </> : null}

      {providerModels.length ? <>
        <Heading>Modelo</Heading>
        <View style={s.chips}>
          {providerModels.map(m => <Chip key={m.model} title={m.displayName} icon={m.model === chief.model ? 'check' : undefined}
            onPress={() => { if (!busy && !active && m.model !== chief.model) update({ provider: currentProvider, model: m.model, reasoningEffort: m.defaultEffort ?? null }); }} />)}
        </View>
      </> : null}

      {efforts.length ? <>
        <Heading>Raciocínio</Heading>
        <View style={s.chips}>
          {efforts.map(val => <Chip key={val} title={EFFORT_NAMES[val] || val} icon={val === chief.reasoningEffort ? 'check' : undefined}
            onPress={() => { if (!busy && !active && val !== chief.reasoningEffort) update({ reasoningEffort: val }); }} />)}
        </View>
      </> : null}

      <Heading>Se o limite acabar</Heading>
      <Group rows={[{
        key: 'fallback',
        icon: 'spark',
        title: fallbackOn ? `Continuar com ${PROVIDER_NAMES[chief.fallback.provider] || chief.fallback.provider}` : otherModels.length ? `Continuar com ${PROVIDER_NAMES[providerOf(otherModels[0])] || providerOf(otherModels[0])}` : 'Modelo reserva',
        sub: otherModels.length ? 'Troca sozinho e avisa' : 'Conecte outra IA para usar como reserva',
        end: <Toggle accessibilityLabel="Usar modelo reserva se o limite acabar" value={fallbackOn} disabled={busy || active || !otherModels.length}
          onValueChange={toggleFallback} />
      }]} />
      {fallbackOn && otherModels.length > 1 ? <View style={s.chips}>
        {otherModels.map(m => { const on = m.model === chief.fallback.model && providerOf(m) === chief.fallback.provider;
          return <Chip key={`${providerOf(m)}|${m.model}`} title={m.displayName} icon={on ? 'check' : undefined}
            onPress={() => { if (!on) update({ fallback: { provider: providerOf(m), model: m.model, reasoningEffort: m.defaultEffort ?? null } }); }} />; })}
      </View> : null}

      <Heading>Onde ele roda</Heading>
      <Card>
        {[
          ['phone', 'phone', 'Neste celular', 'Funciona sem computador'],
          ...(hasPc ? [['any', 'laptop', pcName, 'Preferido quando ligado'], ['pc', 'laptop', `Só em ${pcName}`, 'Aguarda o computador estar ligado']] : [])
        ].map(([value, icon, title, sub], idx) => {
          const selected = (chief.home || 'phone') === value;
          return <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${title}. ${sub}`} accessibilityState={{ selected }}
            disabled={busy || active} onPress={() => { if (!selected) update({ home: value }); }}
            style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }, idx > 0 && s.rule]}>
            <View style={s.square}><Icon name={icon} size={20} color={C.text} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.text, fontFamily: F.s, fontSize: 15 }}>{title}</Text>
              <Text style={{ color: C.muted, fontFamily: F.m, fontSize: 13 }}>{sub}</Text>
            </View>
            <View style={[s.radio, selected && s.radioOn]} />
          </Pressable>;
        })}
      </Card>
    </Page>
  </View>;
}

/** Tópicos de memória que o bot usa (0.94.45) + atalhos para a tela Memória e para o mapa da Biblioteca. */
export function BotMemoryView({ chief, call, onBack, onOpenMemory, onOpenMap }) {
  const [memory, setMemory] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (typeof call !== 'function') { setMemory({ topics: [], paused: false }); return undefined; }
    let live = true;
    call('memory.get', {}).then(res => { if (live) setMemory(res || { topics: [] }); })
      .catch(e => { if (live) { setMemory({ topics: [] }); setError(e?.message || 'Não consegui ler a memória.'); } });
    return () => { live = false; };
  }, [call]);

  const topics = (memory?.topics || []).filter(t => t.lines?.length);

  return <View style={s.screen}>
    <TopBar title="Memória" left={<RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    <Page tabs={false}>
      {error ? <Note style={{ color: C.red }}>{error}</Note> : null}
      {memory === null ? <LoadingCard label="Carregando tópicos…" />
        : <>
          <Card style={{ paddingVertical: 13, marginBottom: 6 }}>
            <Text style={{ color: C.text, fontFamily: F.b, fontSize: 15.5 }}>{memory.paused ? 'Memória pausada' : `O que ${chief.name} lembra de você`}</Text>
            <Text style={[s.diarySub, { marginTop: 3 }]}>{memory.paused ? 'As lembranças ficam guardadas até você retomar na tela Memória.' : 'Os tópicos abaixo são compartilhados pela equipe nas conversas.'}</Text>
          </Card>

          {topics.length ? topics.map(topic => <View key={topic.id}>
            <Heading>{topic.title}</Heading>
            <Group rows={topic.lines.slice(0, 4).map(line => ({
              key: line.id,
              title: line.text,
              sub: `${line.source?.label || 'da conversa'} · ${new Date(line.at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`,
              onPress: onOpenMemory || undefined
            }))} />
          </View>) : <Card style={s.emptyCard}>
            <Icon name="memory" size={26} color={C.accent} />
            <Text style={s.emptyTitle}>Nenhuma lembrança guardada ainda</Text>
            <Text style={s.emptySub}>Diga na conversa o que quer que {chief.name} lembre, ou importe o que outras IAs já sabem de você.</Text>
          </Card>}
        </>}
    </Page>
    <View style={s.footer}>
      {onOpenMemory ? <Pill title="Abrir tela Memória" onPress={onOpenMemory} /> : null}
      {onOpenMap ? <Pill title="Mapa dos documentos na Biblioteca" ghost onPress={onOpenMap} /> : null}
    </View>
  </View>;
}

const parseDiarySections = body => {
  const sections = [];
  let current = { title: '', lines: [] };
  for (const raw of String(body || '').split(/\r?\n/)) {
    const heading = /^##\s+(.+)$/.exec(raw.trim());
    if (heading) {
      if (current.title || current.lines.length) sections.push(current);
      current = { title: heading[1].trim(), lines: [] };
    } else if (raw.trim()) {
      current.lines.push(raw.trim());
    }
  }
  if (current.title || current.lines.length) sections.push(current);
  return sections;
};

/** Maquete 41: Diário do bot com seções Ajudou / Errei / Em andamento / Para amanhã e dias anteriores. */
export function DiaryView({ chief, loadDiary, call, onBack, onAsk }) {
  const [entry, setEntry] = useState(undefined);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setError('');
    Promise.resolve(loadDiary?.()).then(val => { if (live) setEntry(val || null); })
      .catch(e => { if (live) { setEntry(null); setError(e?.message || 'Não consegui abrir o diário.'); } });
    return () => { live = false; };
  }, [loadDiary]);

  const loadDays = async () => {
    if (history !== null) { setHistory(null); setError(''); return; }
    if (typeof call !== 'function') { setHistory([]); return; }
    setError('');
    try {
      const res = await call('notes.list', { prefix: 'chefe/diario/', limit: 20 });
      setHistory(res?.notes || []);
    } catch (e) { setError(e?.message || 'Não consegui carregar os dias anteriores.'); }
  };

  const openNote = async note => {
    if (typeof call !== 'function') return;
    setError('');
    try {
      const full = await call('notes.read', { path: note.path });
      setEntry({ day: note.path.slice('chefe/diario/'.length, -3), body: full.body, updatedAt: full.updatedAt });
      setHistory(null);
    } catch (e) { setError(e?.message || 'Não consegui abrir este diário.'); }
  };

  const dayTitle = useMemo(() => {
    if (!entry?.day) return '';
    const d = new Date(entry.day + 'T12:00:00');
    if (Number.isNaN(d.getTime())) return entry.day;
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (entry.day === yesterday) return 'Ontem à noite';
    const text = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    return text.charAt(0).toUpperCase() + text.slice(1);
  }, [entry?.day]);

  const sections = entry ? parseDiarySections(entry.body) : [];

  return <View style={s.screen}>
    <TopBar title="Diário" left={<RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    <Page tabs={false}>
      {entry === undefined ? <LoadingCard label="Carregando diário…" />
        : history !== null ? <>
          <Heading>Dias anteriores</Heading>
          {history.length ? <Group rows={history.map(item => ({
            key: item.path,
            icon: 'book',
            title: new Date(item.path.slice(-13, -3) + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'long' }),
            sub: item.snippet || 'Registro do fim do dia',
            onPress: () => openNote(item)
          }))} /> : <Card style={s.emptyCard}><Text style={s.emptySub}>Nenhum outro dia registrado ainda.</Text></Card>}
        </> : entry ? <>
          <View style={s.diaryHead}>
            <Avatar bot={chief} size={58} state="sleeping" animated={false} />
            <View style={{ flex: 1 }}>
              <Text style={s.diaryTitle}>{dayTitle}</Text>
              <Text style={s.diarySub}>o que aprendi e o que preparo</Text>
            </View>
          </View>
          {sections.length ? sections.map((sec, idx) => <View key={sec.title || idx}>
            {sec.title ? <Heading>{sec.title}</Heading> : null}
            {/para amanh/i.test(sec.title) ? <Group rows={sec.lines.map((line, lineIdx) => ({
              key: `${idx}-${lineIdx}`,
              icon: 'check',
              title: line.replace(/^[-*]\s*/, ''),
              subLines: 3
            }))} /> : <Card style={s.diaryCard}>
              <RichText id={`diary-${entry.day}-${idx}`} text={sec.lines.join('\n')} textStyle={s.diaryBody} />
            </Card>}
          </View>) : <Card style={s.diaryCard}><RichText id={'diary-' + entry.day} text={entry.body} textStyle={s.diaryBody} /></Card>}
        </> : <Card style={s.emptyCard}>
          <Avatar bot={chief} size={74} state="sleeping" animated />
          <Text style={s.emptyTitle}>Nenhum diário escrito ainda</Text>
          <Text style={s.emptySub}>{error || `${chief.name} escreve o diário todo dia às 21h30, quando vocês conversaram no dia. Amanhã cedo ele usa o que anotou no resumo da manhã.`}</Text>
        </Card>}
      {error && (entry || history !== null) ? <Text style={s.error}>{error}</Text> : null}
    </Page>
    <View style={s.footer}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {onAsk ? <Pill title="Corrigir algo" ghost onPress={() => onAsk('Sobre o seu diário: ')} style={{ flex: 1 }} /> : null}
        <Pill title={history !== null ? 'Voltar ao diário' : 'Dias anteriores'} ghost onPress={loadDays} style={{ flex: 1 }} />
      </View>
    </View>
  </View>;
}

/** Quando ele fala primeiro (resumo da manhã, rondas, diário e silêncio). */
export function InitiativeView({ initiative, call, reload, onBack }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const value = initiative || {};
  const toggle = async patch => {
    setBusy(true); setError('');
    try { await call('initiative.set', patch); await reload(); }
    catch (e) { setError(e?.message || 'Não consegui atualizar.'); }
    finally { setBusy(false); }
  };
  const rows = [
    ['morningOn', 'Resumo da manhã', `${value.morning || '08:00'} · prazos, decisões e agenda`],
    ['roundsOn', 'Rondas', `${(value.rounds || ['11:00', '15:00', '19:00']).join(', ')} · só avisa com novidade`],
    ['diaryOn', 'Diário noturno', `${value.diary || '21:30'} · o que ajudou e o que prepara`],
    ['quietOn', 'Horário de silêncio', `${(value.quiet || ['22:00', '07:00']).join(' às ')} · segura avisos até acordar`]
  ];
  return <View style={s.screen}>
    <TopBar title="Quando ele fala primeiro" left={<RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    <Page tabs={false}>
      <Heading>Iniciativa do Chefe</Heading>
      <Group rows={rows.map(([key, title, sub]) => ({
        key, title, sub,
        end: <Toggle accessibilityLabel={title} value={Boolean(value[key])} disabled={busy}
          onValueChange={on => toggle({ [key]: on })} />
      }))} />
      {error ? <Text style={s.error}>{error}</Text> : null}
      <Note>Para ajustar horários exatos, abra Ajustes → Iniciativa e avisos ou peça na conversa.</Note>
    </Page>
  </View>;
}

/** Maquete 43: Uso e limites das assinaturas e gasto por bot. */
export function UsageView({ data, onRefreshLimits, onUsage, onBack }) {
  const [busyProvider, setBusyProvider] = useState('');
  const [error, setError] = useState('');
  const usage = data.usage || {};
  const limits = usage.limits || {};
  const connections = data.connections || {};
  const bots = (data.bots || []).filter(b => !b.deletedAt);
  const providers = ['claude', 'codex', 'agy'].filter(p => limits[p] || connections[p]?.loggedIn);
  const NAMES = { claude: 'Claude', codex: 'ChatGPT', agy: 'Gemini' };
  const hasDays = (usage.days || []).some(d => d.input + d.output > 0);

  const refresh = async provider => {
    if (!onRefreshLimits || busyProvider) return;
    setBusyProvider(provider); setError('');
    try { await onRefreshLimits(provider); }
    catch (e) { setError(e?.message || 'Não consegui consultar agora.'); }
    finally { setBusyProvider(''); }
  };

  return <View style={s.screen}>
    <TopBar title="Uso" left={<RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    <Page tabs={false}>
      {providers.length ? providers.map(provider => {
        const item = limits[provider];
        const win = item?.windows?.[0];
        const used = win?.used ?? null;
        return <Card key={provider} style={s.limitCard}>
          <View style={s.limitHead}>
            <Text style={s.limitName}>{NAMES[provider] || provider}</Text>
            {used === null ? <Text style={s.limitPct}>Sem leitura</Text> : null}
          </View>
          <Text style={s.diarySub}>{win?.resetsAt ? resetLabel(win.resetsAt) : item ? 'Limites da conta' : 'Aparece após a próxima resposta'}</Text>
          {Number.isFinite(used) ? <UsageMeter used={used} /> : null}
          {connections[provider]?.loggedIn && onRefreshLimits ? <View style={{ alignItems: 'flex-start', marginTop: 6 }}>
            <Chip title={busyProvider === provider ? 'Consultando…' : 'Consultar agora'} icon="refresh" onPress={() => refresh(provider)} />
          </View> : null}
        </Card>;
      }) : <Card style={s.emptyCard}>
        <Icon name="activity" size={26} color={C.accent} />
        <Text style={s.emptyTitle}>Nenhuma IA conectada</Text>
        <Text style={s.emptySub}>Conecte o Claude, o Codex ou o Antigravity em Ajustes para acompanhar os limites da sua conta.</Text>
      </Card>}

      {error ? <Text style={s.error}>{error}</Text> : null}

      {hasDays ? <>
        <Heading>Últimos 7 dias</Heading>
        <UsageChartCard usage={usage} bots={bots} />
        <BotSpendCard usage={usage} bots={bots} />
      </> : <Card style={s.emptyCard}>
        <Text style={s.emptyTitle}>Sem respostas registradas ainda</Text>
        <Text style={s.emptySub}>Depois das primeiras conversas, aparecem aqui os tokens e o gasto estimado de cada bot na semana.</Text>
      </Card>}
      {data.interruptions?.length ? <>
        <Heading>Interrupções</Heading>
        <Group rows={data.interruptions.slice(0, 5).map(item => ({
          key: item.id, icon: 'clock', title: item.detail,
          sub: new Date(item.created_at).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
        }))} />
      </> : null}
    </Page>
    {onUsage ? <View style={s.footer}>
      <Pill title="Ver atividade completa" ghost onPress={onUsage} />
    </View> : null}
  </View>;
}
