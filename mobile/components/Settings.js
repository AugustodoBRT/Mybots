import { BottomSheet } from './BottomSheet';
import { UsageMeter, settingsUsage } from './UsageMeter';
import { ScreenFade } from './ScreenFade';
import { useEffect, useRef, useState } from 'react';
import { PhoneSetup } from './PhoneSetup';
import { BackHandler, View, Text, Pressable, ScrollView, TextInput, useWindowDimensions } from 'react-native';
import { styles } from '../styles';
import { C, Icon, F, themed } from '../theme';
import { embeddedEnabled, embeddedSupported, nativeAvailable, passwordsList } from '../native';
import { desktop, desktopBus, native } from '../desktop';
import { Avatar, resetLabel, WINDOW_NAMES, PersonName, ComputerPanel, DesktopPair, WidgetRow, PhoneAccess, ScreenOff, UpdateCard, WalletPanel } from './shared';
import { GoogleAccounts } from './GoogleAccounts';
import { AiAccounts } from './AiAccounts';
import { EmbeddedConnect } from './EmbeddedConnect';
import { ComputerAis } from './Guide';
import { AiRuntimes } from './AiRuntimes';
import { RemotePanel } from './Setup';
import { DesktopUpdate } from './DesktopUpdate';
import { PcUpdate } from './PcUpdate';
import { HistoryImport } from './HistoryImport';
import { Card, Group, Heading, Note, Page, Pill, RoundButton, Toggle, TopBar } from './kit';
import { ReportForm } from './Report';
import { PasswordsScreen } from './Passwords';
import { matchCategories } from '../settings-search.js';
import { showDiagnostics } from '../diagnostics.js';
import { passwordSummary } from '../password-groups.js';


/**
 * Fine controls the Chefe asked for: who reads and writes each shared table (by default every bot), and a monthly spending limit per bot
 * (estimated cost; at the limit its routines stop and the conversation goes on; a notice comes at 80% and 100%).
 */
function ControlsPage({ call, reload, bots, budgets, usage }) {
  const [tables, setTables] = useState(null), [note, setNote] = useState(''), [open, setOpen] = useState(null);
  const load = () => call('tables.list', {}).then(value => setTables(value.tables)).catch(error => setNote(error.message));
  useEffect(() => { load(); }, []);
  const MODES = [['rw', 'Lê e escreve'], ['r', 'Só lê'], ['none', 'Sem acesso']];
  const modeOf = (access, id) => access.write === null || access.write.includes(id) ? 'rw' : access.read === null || access.read.includes(id) ? 'r' : 'none';
  const setMode = async (table, id, mode) => {
    const all = bots.map(bot => bot.id), current = Object.fromEntries(all.map(bot => [bot, modeOf(table.access, bot)])); current[id] = mode;
    const write = all.filter(bot => current[bot] === 'rw'), read = all.filter(bot => current[bot] !== 'none');
    try { await call('table.access', { table: table.name, read: read.length === all.length ? null : read, write: write.length === all.length ? null : write }); await load(); } catch (error) { setNote(error.message); }
  };
  const [limits, setLimits] = useState({});
  useEffect(() => { setLimits(Object.fromEntries(bots.map(bot => [bot.id, budgets[bot.id] ? String(budgets[bot.id]) : '']))); }, [bots.length, JSON.stringify(budgets)]);
  const saveLimit = async id => {
    const text = (limits[id] || '').replace(',', '.').trim(), value = text ? Number(text) : null;
    if (text && !(value > 0)) { setNote('Use um valor em dólares, por exemplo 5 ou 12,50.'); return; }
    if ((budgets[id] || null) === value) return;
    try { await call('budget.set', { botId: id, usd: value }); await reload(); setNote(''); } catch (error) { setNote(error.message); }
  };
  return <>
    <Text style={styles.optionLabel}>Tabelas compartilhadas</Text>
    <Text style={styles.optionDetail}>Os bots criam tabelas para guardar dados que mais de um usa (candidaturas, atividades, gastos). Por padrão todos leem e escrevem; aqui você escolhe por bot.</Text>
    {tables === null ? <Text style={s.empty}>Carregando…</Text> : !tables.length ? <Text style={s.empty}>Nenhuma tabela ainda.</Text> : tables.map(table => <View key={table.name} style={styles.modeOption}>
      <Pressable accessibilityRole="button" accessibilityLabel={table.name} onPress={() => setOpen(open === table.name ? null : table.name)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="list" size={17} color={C.accent} /><View style={{ flex: 1 }}><Text style={styles.optionLabel}>{table.name}</Text>
          <Text style={styles.optionDetail}>{table.rows} {table.rows === 1 ? 'linha' : 'linhas'} · {table.columns.slice(0, 5).join(', ')}{table.access.read === null && table.access.write === null ? ' · todos os bots' : ' · acesso escolhido'}</Text></View>
        <Icon name={open === table.name ? 'down' : 'right'} size={15} color={C.muted} /></Pressable>
      {open === table.name ? bots.map(bot => <View key={bot.id} style={{ marginTop: 10 }}><Text style={[styles.optionDetail, { color: C.text }]}>{bot.name}</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>{MODES.map(([mode, label]) => { const on = modeOf(table.access, bot.id) === mode; return <Pressable key={mode} accessibilityRole="button" accessibilityLabel={label + " para " + bot.name} accessibilityState={{ selected: on }} onPress={() => setMode(table, bot.id, mode)}
          style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: on ? C.accent : C.line2, backgroundColor: on ? C.accent + '22' : 'transparent' }}><Text style={{ color: on ? C.accent : C.muted, fontFamily: F.m, fontSize: 13 }}>{label}</Text></Pressable>; })}</View></View>) : null}
    </View>)}
    <Text style={[styles.optionLabel, { marginTop: 18 }]}>Limite de gasto por mês</Text>
    <Text style={styles.optionDetail}>Em dólares, pelo custo estimado (o mesmo da tela de uso). No limite, as rotinas do bot param até o mês virar; a conversa continua. Você é avisado aos 80% e aos 100%. Em branco: sem limite.</Text>
    {bots.map(bot => { const spent = usage?.bots?.[bot.id]?.cost?.month || 0; return <View key={bot.id} style={[styles.modeOption, styles.rowOption]}>
      <View style={{ flex: 1 }}><Text style={styles.optionLabel}>{bot.name}</Text><Text style={styles.optionDetail}>Este mês: US$ {spent.toFixed(2)}{budgets[bot.id] ? ` de ${budgets[bot.id].toFixed(2)}` : ''}</Text></View>
      <TextInput accessibilityLabel={`Limite de ${bot.name} em dólares`} keyboardType="decimal-pad" placeholder="sem limite" placeholderTextColor={C.faint} value={limits[bot.id] || ''} onChangeText={value => setLimits(old => ({ ...old, [bot.id]: value }))}
        onBlur={() => saveLimit(bot.id)} onSubmitEditing={() => saveLimit(bot.id)} style={[styles.formInput, { width: 110, textAlign: 'right' }]} selectionColor={C.accent} />
    </View>; })}
    {note ? <Text style={[styles.optionDetail, { color: C.amber }]}>{note}</Text> : null}
  </>;
}

/** "3 contas em 2 IAs", or the invitation when there is only the main login of each. */
function aiSummary(aiAccounts) {
  const extra = new Set(); let count = 0;
  for (const device of [aiAccounts?.here, aiAccounts?.computer]) for (const [provider, list] of Object.entries(device?.accounts || {})) for (const item of list) if (!item.default) { count++; extra.add(provider); }
  return count ? `${count} ${count > 1 ? 'contas extras' : 'conta extra'} em ${extra.size} ${extra.size > 1 ? 'IAs' : 'IA'}` : 'Mais de uma conta de Claude, Codex e outras';
}

const NEGOTIATION_STATUS = { active: 'em andamento', awaiting_you: 'espera você', closed: 'encerrada', cancelled: 'cancelada', expired: 'vencida' };

/** Maquete: Carteira nos Ajustes (no celular mostra os cartões; no PC explica que cartões ficam no celular e lista negociações). */
function WalletSettingsPage({ bots = [], negotiations = [], onOpenProfile, remote }) {
  const rows = (negotiations || []).filter(item => bots.some(bot => bot.id === item.botId));
  return <>
    {!desktop && nativeAvailable && !remote ? <WalletPanel bots={bots} /> : <Card style={s.padded}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <View style={{ width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 }}>
          <Icon name="wallet" size={19} color={C.accent} />
        </View>
        <Text style={{ color: C.text, fontFamily: F.b, fontSize: 16 }}>Carteira no celular</Text>
      </View>
      <Note style={s.note}>Os cartões e regras de pagamento ficam guardados só no celular, onde o MyBots confere a loja e preenche o pagamento com segurança.</Note>
    </Card>}
    <Heading>Negociações</Heading>
    {rows.length ? <Group rows={rows.map(item => {
      const bot = bots.find(entry => entry.id === item.botId);
      return {
        key: item.id,
        title: item.objective,
        sub: `${bot?.name || 'Bot'} · ${NEGOTIATION_STATUS[item.status] || item.status}`,
        picture: bot ? <Avatar bot={bot} size={38} animated={false} /> : undefined,
        onPress: bot && onOpenProfile ? () => onOpenProfile(bot, 'negotiate') : undefined
      };
    })} /> : <Card style={s.padded}>
      <Note style={s.note}>Nenhuma negociação aberta. Abra o perfil de um bot na aba Negociar para definir um mandato de compra ou venda.</Note>
    </Card>}
  </>;
}

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 48, borderRadius: 24, backgroundColor: C.surface, marginBottom: 12 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, color: C.text, fontFamily: F.m, fontSize: 15, paddingVertical: 10 },
  input: { color: C.text, backgroundColor: C.surface2, borderRadius: 13, paddingHorizontal: 12, minHeight: 44, fontFamily: F.m, fontSize: 15 },
  stack: { gap: 8, paddingBottom: 12 },
  padded: { paddingVertical: 12 },
  note: { textAlign: 'left', paddingHorizontal: 0 },
  title: { fontFamily: F.s, color: C.text, fontSize: 15 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  empty: { color: C.muted, fontFamily: F.m, fontSize: 14, paddingVertical: 12 },
  message: { borderRadius: 18, padding: 14, maxWidth: '85%' }
}));

const hours = [
  { key: 'morning', toggle: 'morningOn', title: 'Resumo da manhã', sub: 'Prazos, decisões e compromissos do dia' },
  { key: 'diary', toggle: 'diaryOn', title: 'Diário noturno', sub: 'Um registro em Biblioteca depois de um dia de conversa' },
  { key: 'rounds', toggle: 'roundsOn', title: 'Rondas', sub: 'Até seis horários, separados por vírgula' },
  { key: 'quiet', toggle: 'quietOn', title: 'Horário de silêncio', sub: 'Início e fim, separados por vírgula' }
];
const watchModes = { now: 'Avisa na hora', round: 'Na próxima ronda', ignore: 'Silenciado' };

function InitiativePage({ value, memory, call, reload, onOpenLibrary }) {
  const [editing, setEditing] = useState(null), [text, setText] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  if (!value) return <Note>Conecte o MyBots para acessar os horários do Chefe.</Note>;
  const update = async patch => {
    setBusy(true); setError('');
    try { await call('initiative.set', patch); await reload(); setEditing(null); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  const saveSensitive = async sensitive => {
    setBusy(true); setError('');
    try { await call('memory.settings', { sensitive }); await reload(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  const active = hours.find(item => item.key === editing);
  const save = () => {
    const next = text.trim();
    update({ [editing]: ['rounds', 'quiet'].includes(editing) ? next.split(',').map(part => part.trim()) : next });
  };
  const row = ({ key, toggle, title, sub }) => {
    const time = Array.isArray(value[key]) ? value[key].join(', ') : value[key];
    return { key, title, sub: [time, sub].filter(Boolean).join(' · '),
      end: <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <RoundButton icon="edit" label={`Editar horário: ${title}`} onPress={() => { if (!busy) { setEditing(key); setText(time || ''); setError(''); } }} />
        <Toggle accessibilityLabel={title} value={Boolean(value[toggle])} disabled={busy}
          onValueChange={on => update({ [toggle]: on })} />
      </View> };
  };
  return <>
    <Heading>Quando ele toma a iniciativa</Heading>
    <Group rows={hours.slice(0, 3).map(row)} />
    <Heading>Quando você prefere silêncio</Heading>
    <Group rows={[row(hours[3])]} />
    {active ? <><Heading>Horário de {active.title.toLowerCase()}</Heading><Card style={[s.padded, s.stack]}>
      <TextInput accessibilityLabel={`Editar horário de ${active.title.toLowerCase()}`} style={s.input} placeholder="HH:MM" placeholderTextColor={C.muted}
        value={text} onChangeText={setText} editable={!busy} maxLength={46} autoCorrect={false} />
      <Pill title="Salvar horário" onPress={save} disabled={busy || !text.trim()} />
      <Pill title="Cancelar" ghost disabled={busy} onPress={() => setEditing(null)} />
    </Card></> : null}
    {error ? <Note style={{ color: C.red }}>{error}</Note> : null}
    <Heading>Memória</Heading>
    <Group rows={[{ key: 'sensitive', title: 'Guardar assuntos sensíveis', sub: 'Vale de agora em diante. O bot avisa na conversa sempre que guardar.', end:
      <Toggle accessibilityLabel="Guardar assuntos sensíveis" value={Boolean(memory?.sensitive)} disabled={busy}
        onValueChange={saveSensitive} /> }]} />
    <Heading>Assuntos que ele acompanha</Heading>
    {value.watch?.length ? <Group rows={value.watch.map(item => ({ key: item.id, title: item.what, sub: watchModes[item.mode], icon: item.mode === 'ignore' ? 'moon' : 'bell' }))} /> :
      <Note style={s.note}>Nenhum assunto acompanhado por enquanto.</Note>}
    <Pill title="Gerenciar assuntos na Biblioteca" ghost disabled={!onOpenLibrary} onPress={onOpenLibrary} style={{ marginTop: 10 }} />
  </>;
}

function AppearancePage({ value, onSave }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const save = async theme => {
    if (busy || theme === value) return;
    setBusy(true); setError('');
    try { await onSave(theme); } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  return <>
    <Heading>Tema</Heading>
    <View style={s.choices}>{[['light', 'Claro', 'sun'], ['dark', 'Escuro', 'moon'], ['system', 'Do sistema', 'settings']].map(([id, title, icon]) =>
      <Pill key={id} title={title} icon={id === value ? 'check' : icon} ghost={id !== value} disabled={busy} onPress={() => save(id)} />)}</View>
    {error ? <Note style={{ color: C.red }}>{error}</Note> : null}
    <Heading>Conversa</Heading>
    <Card style={[s.padded, s.stack]}>
      <View style={[s.message, { backgroundColor: C.surface2 }]}><Text style={s.title}>Posso organizar seus prazos.</Text></View>
      <View style={[s.message, { alignSelf: 'flex-end', backgroundColor: C.bubble || C.surface2 }]}><Text style={s.title}>Comece pelos desta semana.</Text></View>
    </Card>
  </>;
}

function SavedApprovalPermissions({ items, bots, call, reload }) {
  const [selected, setSelected] = useState(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const revoke = async () => {
    setWorking(true); setError('');
    try {
      await call('approval.permission.revoke', { id: selected });
      await reload();
      setSelected(null);
    } catch { setError('Não consegui revogar a permissão. Tente de novo.'); }
    finally { setWorking(false); }
  };
  return <>
    <Heading>Permissões por destinatário</Heading>
    {items.length ? <Group rows={items.map(item => ({
      key: item.id, icon: 'shield', title: `${item.label} para ${item.recipient}`,
      sub: `${bots.find(bot => bot.id === item.botId)?.name || 'Bot'} · Permitir`,
      onPress: () => { if (!working) { setSelected(item.id); setError(''); } }
    }))} /> : <Note style={s.note}>Use “Sempre permitir” em um pedido para permitir novas ações do mesmo tipo para aquele destinatário.</Note>}
    {selected && items.some(item => item.id === selected) ? <View style={{ gap: 8, marginTop: 8 }}>
      <Note>Ao revogar, o bot volta a perguntar antes de agir.</Note>
      <Pill title={working ? 'Revogando…' : 'Revogar permissão'} disabled={working} onPress={revoke} />
      <Pill title="Voltar" ghost disabled={working} onPress={() => setSelected(null)} />
    </View> : null}
    {error ? <Note style={{ color: C.red }}>{error}</Note> : null}
  </>;
}

export function SettingsSheet({ visible, inline, onClose, a }) {
  const [advancedAis, setAdvancedAis] = useState(false);
  const { data, mode } = a;
  const phone = mode === 'phone', remote = a.backend === 'pc', shownSheet = Boolean(visible || inline);
  const { width } = useWindowDimensions();
  const wide = Boolean(inline && width >= 850);
  const [page, setPage] = useState(null), [query, setQuery] = useState(''), [passwords, setPasswords] = useState(null), [importing, setImporting] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  useEffect(() => {
    if (!shownSheet) { setPage(null); setQuery(''); setImporting(false); setResetOpen(false); }
  }, [shownSheet]);
  useEffect(() => {
    if (!shownSheet || !(nativeAvailable || desktop)) return;
    let live = true;
    passwordsList().then(value => { if (live) setPasswords(value); }).catch(() => { if (live) setPasswords(null); });
    return () => { live = false; };
  }, [shownSheet]);
  const bots = (data?.bots || []).filter(bot => !bot.deletedAt);
  const chief = bots.find(bot => bot.isChief);
  const computers = (data?.nodes || []).some(node => node.online);
  const backupAvailable = !desktop && !remote;
  const categories = [
    { key: 'general', icon: 'user', title: 'Geral', summary: 'Seu nome e os perfis dos bots', keywords: ['equipe', 'novo bot', ...bots.map(bot => bot.name)] },
    { key: 'appearance', icon: 'sun', title: 'Aparência', summary: 'Tema claro, escuro ou do sistema', keywords: ['visual', 'cores'] },
    { key: 'initiative', icon: 'bell', title: 'Iniciativa e avisos', summary: 'Resumos, rondas e horário de silêncio', keywords: ['notificações', 'diário', 'vigiar'] },
    ...(phone || native?.ai ? [{ key: 'ai', icon: 'spark', title: 'IAs e contas', summary: aiSummary(data?.aiAccounts), keywords: ['claude', 'codex', 'antigravity', 'opencode', 'assinatura', 'login', 'instaladas', 'atualizar'] }] : []),
    { key: 'connectors', icon: 'apps', title: 'Conectores', summary: 'Serviços e contas que os bots podem usar', keywords: ['gmail', 'agenda google', 'drive', 'e-mail', 'login'] },
    { key: 'browser', icon: 'globe', title: 'Navegador', summary: 'Contas Google e acesso aos sites', keywords: ['chrome', 'gmail', 'google', 'downloads'] },
    { key: 'permissions', icon: 'shield', title: 'Permissões', summary: 'Acesso dos bots, tabelas e limites', keywords: ['github', 'tela', 'tela dos bots', 'controlar o celular', 'comandos', 'orçamento', 'gastos'] },
    ...(nativeAvailable || desktop ? [{
      key: 'secrets',
      icon: 'key',
      title: 'Carteira e senhas',
      summary: desktop ? 'Senhas de sites, cartões e negociações' : (passwords ? passwordSummary(passwords, bots) : 'Cartões, senhas de sites e negociações'),
      keywords: ['cartão', 'cartões', 'compras', 'pagamento', 'negociações', 'importar', 'cofre', 'senhas', 'carteira']
    }] : [{
      key: 'wallet',
      icon: 'wallet',
      title: 'Carteira',
      summary: 'Cartões no celular e negociações',
      keywords: ['cartão', 'cartões', 'compras', 'pagamento', 'negociações']
    }]),
    { key: 'devices', icon: 'laptop', title: 'Dispositivos', summary: 'Celular, computador e pareamento', keywords: ['sincronizar', 'qr', 'widget', 'bateria', 'tela apagada', 'usar só neste celular', 'parear'] },
    { key: 'backup', icon: 'download', title: 'Dados e backup', summary: 'Cópias dos dados, importação e reset', keywords: ['restaurar', 'salvar', 'diagnóstico', 'copiar', 'conversas', 'resetar', 'apagar'] },
    { key: 'report', icon: 'alert', title: 'Ajuda', summary: a.update?.info?.currentName ? `Como usar, MyBots ${a.update.info.currentName} e suporte` : 'Como usar, novidades e suporte', keywords: ['erro', 'defeito', 'diagnóstico', 'melhoria', 'passo a passo', 'reportar', 'atalhos', 'guia', 'como usar', 'novidades', 'versão', 'atualização', 'privacidade'] }
  ];
  const shown = matchCategories(query, categories);
  const active = page || (wide ? 'general' : null);
  const subpages = { passwords: ['Senhas guardadas', 'secrets'], setup: ['Tudo só no celular', 'devices'], controls: ['Tabelas e limites', 'permissions'] };
  const title = subpages[active]?.[0] || categories.find(item => item.key === active)?.title || 'Ajustes';
  const back = () => page ? setPage(subpages[page]?.[1] || null) : onClose();
  useEffect(() => {
    if (!shownSheet || !inline || desktop) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => subscription.remove();
  }, [shownSheet, inline, page, onClose]);
  const openProfile = (bot, tab) => { onClose(); a.openProfile(bot, tab); };
  const savePerson = async patch => { await a.call('person.update', patch); await a.reload(); };
  const onGuide = () => { onClose(); desktopBus.emit('open-guide'); };
  const group = rows => <Group rows={rows} />;
  const profiles = (tab, sub) => bots.map(bot => ({
    key: bot.id, title: bot.name, sub: sub(bot),
    picture: <Avatar bot={bot} size={40} animated={false} />, onPress: () => openProfile(bot, tab),
    label: tab === 'tools' ? `Acesso de ${bot.name}` : `Perfil de ${bot.name}`
  }));
  const body = key => {
    if (key === 'general') return <>
      <PersonName name={data?.person?.name} onSave={name => savePerson({ name })} />
      <Heading>Seus bots</Heading>
      {bots.length ? group(profiles(null, bot => bot.isChief ? 'Chefe da equipe' : 'Perfil e rotinas')) : <Note style={s.note}>Crie um bot para começar.</Note>}
      <Pill title="Novo bot" icon="plus" disabled={!data?.models?.length} onPress={() => { onClose(); a.onCreate(); }} style={{ marginTop: 10 }} />
    </>;
    if (key === 'initiative') return <InitiativePage value={data?.initiative} memory={data?.memory} call={a.call} reload={a.reload}
      onOpenLibrary={a.openWatches ? () => { onClose(); a.openWatches(); } : null} />;
    if (key === 'ai') return <>
      {native?.ai ? <ComputerAis onChanged={a.checkConnection || a.reload} /> : remote ? <Note>No MyBots do computador, abra Ajustes → IAs e contas e toque em Conectar.</Note> : null}
      {!remote && embeddedEnabled() ? <EmbeddedConnect connections={data?.connections} reload={a.reload} /> : null}
      {native?.ai ? <Pill ghost title="Contas extras e atualizações" icon={advancedAis ? 'down' : 'right'} onPress={() => setAdvancedAis(value => !value)} /> : null}
      {!native?.ai || advancedAis ? <><AiAccounts aiAccounts={data?.aiAccounts} call={a.call} reload={a.reload} /><AiRuntimes call={a.call} /></> : null}
    </>;
    if (key === 'connectors') return <>
      <Heading>Serviços pelo navegador</Heading>
      {group([
        { icon: 'globe', title: 'Contas no navegador do bot', sub: 'Entre no Gmail, Agenda Google, Drive e outros sites para os bots usarem', onPress: () => setPage('browser') }
      ])}
      {data?.email?.configured || data?.apps?.some(app => app.status === 'connected') ? <>
        <Heading>Conectados neste aparelho</Heading>
        {group([
          data.email?.configured && { icon: 'mail', title: data.email.address, sub: data.email.message },
          ...(data.apps || []).filter(app => app.status === 'connected').map(app => ({ key: app.id, icon: 'apps', title: app.name, sub: 'Conectado' }))
        ])}
      </> : null}
      <Note style={s.note}>Os bots acessam esses serviços direto pelo navegador com a conta que você escolher.</Note>
    </>;
    if (key === 'browser') return <>
      <GoogleAccounts accounts={data?.googleAccounts || []} bots={bots} busy={a.busy}
        onAdd={async account => { await a.call('google.accounts.add', { account }); await a.reload(); }}
        onLogin={async (botId, account) => { onClose(); await a.googleLogin(botId, account); }} />
      <Heading>Navegador de cada bot</Heading>
      {group(profiles('tools', bot => bot.googleAccount || 'Usa o navegador padrão'))}
    </>;
    if (key === 'devices') return <>
      <Heading>Celular e computador</Heading>
      {desktop ? <DesktopPair call={a.call} /> : remote ?
        <RemotePanel link={a.pcLink} state={{ supervisorConnected: data?.supervisorConnected, via: a.pcVia }} busy={a.setupBusy} note={a.setupError} onScanned={a.pairPc} onForget={a.forgetPc} /> :
        phone ? <ComputerPanel computer={data?.computer} nodes={data?.nodes} sync={data?.sync}
          onPair={async link => { const result = await a.call('computer.pair', { link }); await a.reload(); return result; }}
          onForget={async () => { await a.call('computer.forget', {}); await a.reload(); }}
          onRetry={async () => { await a.call('computer.retry', {}); await a.reload(); }} /> : null}
      {!desktop && computers ? <PcUpdate call={a.call} /> : null}
      {desktop ? null : <>
        {(nativeAvailable || (!remote && a.pcLink) || (embeddedSupported() && data?.device !== 'Neste celular')) ? <>
          <Heading>Neste celular</Heading>
          {group([
            nativeAvailable && { icon: 'phone', title: 'Tudo só no celular', sub: 'Passo a passo da instalação e das permissões', onPress: () => setPage('setup') },
            !remote && a.pcLink && { icon: 'laptop', title: 'Voltar a usar só o computador', onPress: a.useComputerOnly }
          ])}
          {embeddedSupported() && data?.device !== 'Neste celular' ?
            <Pill title={a.setupBusy ? 'Preparando…' : 'Usar neste celular'} icon="phone" onPress={a.enableEmbedded} disabled={a.setupBusy} style={{ marginTop: 10 }} /> : null}
        </> : null}
        {a.setupError ? <Note style={{ color: C.red }}>{a.setupError}</Note> : null}
        {remote || !nativeAvailable ? null : <><ScreenOff heartbeat={data?.heartbeat} nextRoutineAt={data?.nextRoutineAt} /><WidgetRow /></>}
        {remote ? <Note style={s.note}>Com o app aberto, os avisos dos bots aparecem no celular.</Note> : null}
      </>}
    </>;
    if (key === 'setup') return <PhoneSetup data={data} remote={remote} busy={a.setupBusy} error={a.setupError}
      onEmbedded={a.enableEmbedded} reload={a.reload} onCreate={() => { onClose(); a.onCreate(); }} />;
    if (key === 'permissions') return <>
      <SavedApprovalPermissions items={data?.approvalPermissions || []} bots={bots} call={a.call} reload={a.reload} />
      <Heading>Acesso por bot</Heading>
      {bots.length ? group(profiles('tools', bot => bot.phoneControl ? 'Controla o celular · acesso da conta e do computador' : 'Acesso à conta e ao computador')) :
        <Note style={s.note}>As permissões de cada bot aparecem aqui depois que você o criar.</Note>}
      <Heading>Limites e tabelas</Heading>
      {group([
        { icon: 'list', title: 'Tabelas e limites', sub: 'Leitura, escrita e orçamento mensal por bot', onPress: () => setPage('controls') }
      ])}
      {!desktop && !remote && nativeAvailable ? <PhoneAccess stats={data?.notifications} lastPoll={data?.botNotices?.lastPoll} /> : null}
    </>;
    if (key === 'controls') return <ControlsPage call={a.call} reload={a.reload} bots={bots} budgets={data?.budgets || {}} usage={data?.usage} />;
    if (key === 'secrets') return <>
      <Heading>Senhas</Heading>
      <Note style={s.note}>O bot pode preencher uma senha no site autorizado. A IA não lê a senha.</Note>
      {group([
        { icon: 'key', title: 'Senhas guardadas', sub: passwords ? passwordSummary(passwords, bots) : 'Abrir a lista', onPress: () => setPage('passwords') }
      ])}
      <Heading>Carteira</Heading>
      <WalletSettingsPage bots={bots} negotiations={data?.negotiations || []} onOpenProfile={openProfile} remote={remote} />
    </>;
    if (key === 'wallet') return <WalletSettingsPage bots={bots} negotiations={data?.negotiations || []} onOpenProfile={openProfile} remote={remote} />;
    if (key === 'appearance') return <AppearancePage value={data?.person?.theme || 'dark'} onSave={theme => savePerson({ theme })} />;
    if (key === 'backup') return <>
      <Note style={s.note}>Suas conversas ficam nos seus aparelhos.</Note>
      <Heading>Backup</Heading>
      {backupAvailable ? <>
        <Card style={[s.padded, s.stack]}>
          <Pill title="Salvar um backup" icon="download" disabled={a.busy} onPress={() => a.maintenance(async () => {
            const backup = await a.saveBackup(); a.setText(`Backup salvo em ${backup.path}`);
          })} />
          <Pill title="Restaurar um backup" icon="refresh" ghost disabled={a.busy || Boolean(data?.active?.length)} onPress={() => a.maintenance(async () => {
            const names = await a.call('backup.list'); a.setBackupNames(names.sort().reverse());
            a.setText(names.length ? 'Escolha a cópia que deseja restaurar.' : 'Nenhum backup salvo ainda.');
          })} />
        </Card>
        {a.text ? <Note style={s.note}>{a.text}</Note> : null}
        {group((a.backupNames || []).map(name => ({ key: name, icon: 'file', title: `${name.slice(13, 15)}/${name.slice(11, 13)}/${name.slice(7, 11)} · ${name.slice(16, 18)}:${name.slice(18, 20)}:${name.slice(20, 22)} UTC`, sub: 'Restaurar esta cópia', onPress: a.busy ? undefined : () => a.restoreBackup(name) })))}
      </> : <Note style={s.note}>Use os Ajustes do app no celular para gerenciar backups.</Note>}
      {phone ? <>
        <Heading>Trazer de outro app</Heading>
        {group([{ icon: 'memory', title: 'Importar memória', sub: chief ? 'Do que outras IAs já sabem de você' : 'Crie o Chefe para organizar a memória importada',
          onPress: chief ? () => setImporting(true) : undefined }])}
        <Heading>Zona de cuidado</Heading>
        <Pill title="Resetar o MyBots" icon="trash" ghost color={C.red} disabled={a.busy || !data?.supervisorConnected}
          onPress={() => setResetOpen(true)} />
      </> : null}
    </>;
    if (key === 'report') return <>
      {group([
        { icon: 'book', title: 'Como usar o MyBots', sub: 'Guia para começar', onPress: onGuide },
        ...(desktop ? [{ icon: 'info', title: 'Atalhos do teclado', sub: 'Ctrl+K, Ctrl+Shift+F, Ctrl+N, Ctrl+1…', onPress: () => { onClose(); desktopBus.emit('open-help'); } }] : [])
      ])}
      {desktop ? <><Heading>Versão e atualizações</Heading><DesktopUpdate full /></> : null}
      {nativeAvailable ? a.update?.info?.available ? <UpdateCard compact update={a.update} onInstall={a.installUpdate} /> :
        <><Heading>Versão do aplicativo</Heading>
          {group([{ icon: 'check', title: `MyBots ${a.update?.info?.currentName || ''}`.trim(), sub: a.update?.error ||
            (a.update?.info ? 'Você está na versão mais nova.' : 'O app procura versões ao abrir.') }])}
          <Pill title={a.update?.checking ? 'Procurando…' : 'Procurar atualização'} icon="refresh" ghost disabled={a.update?.checking}
            onPress={() => a.checkUpdate(true)} style={{ marginTop: 10 }} />
        </> : null}
      {backupAvailable ? <><Heading>Diagnóstico</Heading>
        <Card style={[s.padded, s.stack]}>
          <Pill title="Ver diagnóstico do aparelho" icon="info" ghost disabled={a.busy} onPress={() => a.maintenance(() =>
            showDiagnostics({ readDeviceInfo: a.readDeviceInfo, call: a.call, connected: Boolean(data?.supervisorConnected), publish: a.setText }))} />
          {a.text ? <><Text selectable style={styles.optionDetail}>{a.text}</Text>
            <Pill title="Copiar informações" icon="copy" ghost onPress={() => a.copyText(a.text).catch(error => a.setText(error.message))} /></> : null}
        </Card>
      </> : null}
      <Heading>Relatar um problema</Heading><ReportForm active={shownSheet} />
      <Heading>Privacidade</Heading>
      <Card style={s.padded}><Note style={s.note}>Conversas, bots e arquivos ficam nos seus aparelhos. A conexão entre celular e computador usa criptografia de ponta a ponta.</Note></Card>
    </>;
    return null;
  };

  const navigationRows = shown.map(item => ({
    key: item.key, title: item.title, sub: desktop || query.trim() ? item.summary : undefined, icon: item.icon, onPress: () => setPage(item.key),
    tint: wide && active === item.key ? C.accent : undefined, active: wide && active === item.key
  }));
  const plans = desktop ? [] : settingsUsage(data);
  const groups = [['general', 'appearance', 'initiative'], ['ai', 'connectors', 'browser', 'permissions', 'secrets', 'wallet'], ['devices', 'backup', 'report']];
  const navigation = <Page tabs={false}>
    {!desktop ? <Card style={{ paddingVertical: 16, marginBottom: 12, gap: 10 }}>
      <Text style={{ color: C.text, fontFamily: F.r, fontSize: 22 }}>Uso das assinaturas</Text>
      {plans.length ? plans.map(({ provider, name, plan, limit }) => <View key={provider}>
        <Text style={styles.optionLabel}>{name}{plan ? ` · Plano ${plan}` : ''}</Text>
        <Text style={styles.optionDetail}>{[
          limit && WINDOW_NAMES[limit.key],
          limit?.resetsAt && Number.isFinite(Date.parse(limit.resetsAt)) ? resetLabel(limit.resetsAt) : limit ? 'Renovação não informada' : 'Uso ainda não informado'
        ].filter(Boolean).join(' · ')}</Text>
        {limit ? <UsageMeter used={limit.used} /> : null}
      </View>) : <Note style={{ textAlign: 'left', paddingHorizontal: 0 }}>Nenhuma leitura de uso disponível.</Note>}
      {phone || native?.ai ? <Pill title="IAs e contas" ghost onPress={() => setPage('ai')} /> : null}
    </Card> : null}
    <View style={s.search}>
      <Icon name="search" size={18} color={C.muted} />
      <TextInput accessibilityLabel="Buscar um ajuste" value={query} onChangeText={setQuery} placeholder="Buscar um ajuste"
        placeholderTextColor={C.muted} autoCorrect={false} style={s.searchInput} />
    </View>
    {shown.length ? desktop ? group(navigationRows) : <View style={{ gap: 14, paddingTop: 8 }}>
      {(query.trim() ? [navigationRows] : groups.map(keys => keys.flatMap(key => navigationRows.filter(row => row.key === key))))
        .map((rows, index) => <Group key={index} setting rows={rows} />)}
    </View> : <Note>Nenhum ajuste encontrado.</Note>}
  </Page>;
  const pane = active === 'passwords' ? <View style={{ flex: 1, paddingHorizontal: 16 }}><PasswordsScreen bots={bots} onChanged={setPasswords} /></View> :
    <Page key={active} tabs={false}>{body(active)}</Page>;
  const header = <TopBar title={title}
    left={!desktop || (page && !wide) ? <RoundButton icon="back" label="Voltar" onPress={back} /> : null}
    right={!desktop || (inline && wide) ? null : <RoundButton icon="close" label="Fechar os ajustes" onPress={onClose} />} />;
  const inner = <View style={s.screen}>
    {wide ? <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: 300 }}>
        <TopBar title="Ajustes" />
        {navigation}
      </View>
      <View style={{ flex: 1, minWidth: 0, maxWidth: 720 }}>
        <TopBar title={title} left={subpages[active] ? <RoundButton icon="back" label="Voltar" onPress={back} /> : null} />
        {pane}
      </View>
    </View> : desktop ? <>{header}{active ? pane : navigation}</> :
      <ScreenFade screen={active || 'settings-home'} order={active ? subpages[active] ? 5 : 4 : 0} onBack={active ? back : undefined}>
        <View style={{ flex: 1 }}>{header}{active ? pane : navigation}</View>
      </ScreenFade>}
    <HistoryImport visible={importing} call={a.call} onClose={() => setImporting(false)}
      onOpenChief={a.openChief ? () => { onClose(); a.openChief(); } : null} />
    <ResetSheet visible={resetOpen} onClose={() => setResetOpen(false)} onReset={a.resetApp} />
  </View>;
  if (inline) return inner;
  return <BottomSheet visible={Boolean(visible)} onClose={onClose} onBack={back} fullScreen>{visible ? inner : null}</BottomSheet>;
}

export function ResetSheet({ visible = true, onClose, onReset }) {
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const enabled = confirmation === 'RESETAR' && !busy;
  const close = () => { if (!submitting.current) onClose(); };
  const submit = async () => {
    if (!enabled || submitting.current) return;
    submitting.current = true;
    setBusy(true); setError('');
    try { await onReset(confirmation); }
    catch (failure) { setError(failure.message || 'Não consegui resetar o MyBots. Tente de novo.'); }
    finally { submitting.current = false; setBusy(false); }
  };
  const clear = () => { setConfirmation(''); setError(''); };
  return <BottomSheet visible={visible} onDismiss={clear} onClose={close} dismissible={!busy} style={[styles.sheet, { maxWidth: 520 }]}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
          <Text accessibilityRole="header" style={styles.sheetTitle}>Resetar o MyBots?</Text>
          <Text style={styles.optionDetail}>Vale para este MyBots e o outro aparelho pareado. Se ele estiver desligado, o reset chega quando conectar.</Text>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            {[
              ['Vai apagar', 'Bots, conversas e salas', 'Tarefas, rotinas e metas', 'Memória, notas e arquivos', 'Aprovações e atividade'],
              ['Vai manter', 'Contas e conectores', 'Pareamento e dispositivos', 'Senhas e carteira', 'Nome, aparência e limites']
            ].map(([title, ...items]) => <View key={title} style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text style={s.title}>{title}</Text>
              {items.map(item => <Text key={item} style={styles.optionDetail}>{item}</Text>)}
            </View>)}
          </View>
          <Text style={styles.optionDetail}>O MyBots salva um backup antes. Digite RESETAR para confirmar.</Text>
          <TextInput value={confirmation} onChangeText={setConfirmation} accessibilityLabel="Digite RESETAR para confirmar"
            placeholder="RESETAR" placeholderTextColor={C.muted} autoCapitalize="none" autoCorrect={false} editable={!busy} style={[s.input, { minHeight: 48 }]} />
          {error ? <Text accessibilityLiveRegion="polite" style={[styles.optionDetail, { color: C.red }]}>{error}</Text> : null}
          {busy ? <Text accessibilityLiveRegion="polite" style={styles.optionDetail}>Salvando o backup e limpando os dados…</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pill title="Cancelar" ghost disabled={busy} onPress={close} style={{ flexGrow: 1 }} />
            <Pill title={busy ? 'Resetando…' : 'Resetar agora'} ghost color={C.red} disabled={!enabled} onPress={submit} style={{ flexGrow: 1 }} />
          </View>
        </ScrollView>
      </BottomSheet>;
}
