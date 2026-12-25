import BotScreenSetup from './components/BotScreenSetup';
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, Keyboard } from 'react-native';
import { BottomSheet } from './components/BottomSheet';
import { Group, Heading, InSheet, Note, Page, RoundButton, Toggle, TopBar } from './components/kit';
import { BrainView, StyleView, VisualView } from './components/MyBotViews';
import { findModel } from './components/shared';
import { botColor, FACE_COLORS } from '../lib/mimo.mjs';
import { C, F, Icon, themed } from './theme';
import { plainText } from './markdown';
import NegotiationPanel from './NegotiationPanel';
import { column, dialogShape } from './desktop';
const when = value => new Date(value).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
/**
 * Android draws the app edge to edge, so the window does not shrink for the keyboard: the sheet leaves its height
 * free at the bottom and scrolls the field being typed in into view.
 */
export function useKeyboardRoom(scroll) {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', event => {
      setHeight(event.endCoordinates.height);
      setTimeout(() => {
        const input = TextInput.State.currentlyFocusedInput?.(); const content = scroll.current?.getInnerViewRef?.() || scroll.current?.getInnerViewNode?.();
        if (input && content) input.measureLayout(content, (x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 140), animated: true }), () => {});
      }, 120);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return height;
}
const SECTIONS = { routines: 'Rotinas', tools: 'Acesso', memory: 'Memória', negotiate: 'Negociar' };

/** On the phone the bot's panel opens as a sheet; its scrolling pages leave room for the keyboard. */
export function BotSheet({ visible, onClose, onBack, children }) {
  const scroll = useRef(null); const keyboard = useKeyboardRoom(scroll);
  return <BottomSheet visible={visible} onClose={onClose} onBack={onBack} style={s.sheet} backdropStyle={{ paddingBottom: keyboard }}>
    <InSheet.Provider value={scroll}>{children}</InSheet.Provider>
  </BottomSheet>;
}

/**
 * The "Perfil" tab of the bot's panel (components/DesktopBotPanel.js), on the computer and on the phone: a list of what can be
 * changed, each item opening its own page (`section`) with the same views as "Meu bot".
 */
export default function BotProfile({ bot, data, section, onSection, call, reload, onStyleSave, onChief, memoryPaused, memories = [], items = [], routines = [], negotiations = [], onNegotiation, phone, active, skills = [], onSkill, loadAgentSkills, onAgentSkills, googleAccounts = [], onGoogleAccount, onGoogleLogin, onPhoneControl, onGithub, onDesktop, grants = [], PhoneControl, onRoutine, onComplete, onDelete }) {
  const [error, setError] = useState(''); const [saving, setSaving] = useState(false); const [account, setAccount] = useState(''); const [openRoutine, setOpenRoutine] = useState(null);
  useEffect(() => { setError(''); }, [section]);
  const act = async action => { setSaving(true); setError(''); try { await action(); } catch (e) { setError(e.message); } finally { setSaving(false); } };
  const radio = (selected, title, detail, onPress, options = {}) => <Pressable key={title} accessibilityRole="radio" accessibilityState={{ selected }} disabled={options.disabled} onPress={onPress}
    style={({ pressed }) => [s.choice, selected && s.choiceOn, selected && options.warn && s.choiceWarn, pressed && s.pressed]}>
    <View style={[s.radio, selected && (options.warn ? s.radioWarn : s.radioOn)]}>{selected ? <View style={[s.radioDot, options.warn && { backgroundColor: C.peach }]} /> : null}</View>
    <View style={{ flex: 1 }}><Text style={s.itemTitle}>{title}</Text>{detail ? <Text style={s.hint}>{detail}</Text> : null}</View>
  </Pressable>;
  // Skills (folders with SKILL.md) found on the computer: the bot only gets the ones turned on here.
  const [catalog, setCatalog] = useState(null); const [skillsOpen, setSkillsOpen] = useState(false);
  const onComputer = Boolean(phone);
  useEffect(() => { if (skillsOpen && onComputer && loadAgentSkills) { setCatalog(null); loadAgentSkills().then(setCatalog, error => setCatalog({ skills: [], message: error.message })); } }, [skillsOpen, onComputer, bot.id]);
  const setSkill = (skill, change) => { const current = bot.skills || []; const rest = current.filter(item => item.path !== skill.path); const mine = current.find(item => item.path === skill.path); return act(() => onAgentSkills(change === null ? rest : [...rest, { path: skill.path, write: true, ...mine, ...change }])); };
  const toggle = (value, onChange, label) => <Toggle label={label} value={value} disabled={saving} onValueChange={onChange} />;
  const back = () => onSection(null);
  const view = { chief: bot, active, call, reload, onBack: back };
  if (section === 'name' || section === 'look') return <VisualView key={section} {...view} initialTab={section} />;
  if (section === 'style') return <StyleView {...view} styleLines={bot.isChief ? data.style || [] : null} onStyleSave={onStyleSave} />;
  if (section === 'brain') return <BrainView {...view} data={data} />;
  const alert = error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null;
  if (SECTIONS[section]) return <View style={{ flex: 1, backgroundColor: C.bg }}>
    <TopBar title={SECTIONS[section]} left={<RoundButton icon="back" label="Voltar" onPress={back} />} />
    <Page tabs={false}>
      {alert}
      {section === 'tools' ? <>
          <Text style={[s.hint, { marginBottom: 12 }]}>Acesso total por padrão, no celular e no computador. Se algum recurso não estiver disponível, o bot avisa na conversa.</Text>
          <View style={s.group}><View style={[s.permission, { borderBottomWidth: 0 }]}>
            <View style={s.permissionCopy}><Text style={s.itemTitle}>Controlar o celular</Text><Text style={s.hint}>Permite ver a tela e usar os outros apps do celular. Você pode interromper pelo botão Parar.</Text></View>
            {toggle(bot.phoneControl === true, on => act(() => onPhoneControl(on)), 'Controlar o celular')}
          </View></View>
          {bot.phoneControl && PhoneControl ? <><PhoneControl /><BotScreenSetup /></> : null}
          {onGithub ? <View style={[s.group, { marginTop: 10 }]}><View style={[s.permission, { borderBottomWidth: 0 }]}>
            <View style={s.permissionCopy}><Text style={s.itemTitle}>Usar o seu GitHub</Text><Text style={s.hint}>No computador, o bot usa o gh e o git com a sua conta: vê seus repositórios, cria projetos, faz commit e push. Desligado, sua conta fica escondida dele.</Text></View>
            {toggle(grants.some(item => item.name === 'github' && item.allowed), on => act(() => onGithub(on)), 'Usar o seu GitHub')}
          </View></View> : null}
          {onDesktop ? <View style={[s.group, { marginTop: 10 }]}><View style={[s.permission, { borderBottomWidth: 0 }]}>
            <View style={s.permissionCopy}><Text style={s.itemTitle}>Controlar a tela do computador</Text><Text style={s.hint}>Mexe no mouse e no teclado do seu PC, na sua tela de verdade (um bot por vez). Desligado, o bot usa só o navegador próprio dele, que não ocupa a sua tela.</Text></View>
            {toggle(grants.some(item => item.name === 'desktop' && item.allowed), on => act(() => onDesktop(on)), 'Controlar a tela do computador')}
          </View></View> : null}
          <Text style={s.label}>Conta Google</Text>
          <Text style={[s.hint, { marginBottom: 12 }]}>Gmail, Agenda, Drive e outros serviços abrem direto no navegador. A primeira opção é o navegador que todos os bots usam. Cada conta abaixo tem um navegador só dela, isolado dos outros, que guarda o login: escolha uma e este bot passa a usá-lo.</Text>
          {radio(!bot.googleAccount, 'Navegador padrão', 'O de todos os bots, com a conta que estiver aberta nele', () => act(() => onGoogleAccount('')), { disabled: saving || active })}
          {[...new Set([...googleAccounts, bot.googleAccount].filter(Boolean))].map(email => radio(bot.googleAccount === email, email, 'Navegador próprio, separado do padrão', () => act(() => onGoogleAccount(email)), { disabled: saving || active }))}
          <View style={[s.permission, { borderBottomWidth: 0 }]}>
            <TextInput accessibilityLabel="E-mail de outra conta Google" value={account} onChangeText={setAccount} placeholder="Outra conta Google" placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" style={[s.input, { flex: 1 }]} />
            <Pressable accessibilityRole="button" accessibilityLabel="Adicionar conta Google" disabled={saving || active || !account.trim()} onPress={() => act(async () => { await onGoogleAccount(account.trim().toLowerCase()); setAccount(''); })} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}><Text style={s.link}>Adicionar</Text></Pressable>
          </View>
          {bot.googleAccount ? <Pressable accessibilityRole="button" disabled={saving || active} onPress={() => act(() => onGoogleLogin(bot.googleAccount))} style={s.smallButton}><Icon name="globe" size={16} color={C.accent} /><Text style={s.link}>Entrar nesta conta no navegador dela</Text></Pressable> : null}
          <Text style={s.hint}>Entre uma vez em cada conta (botão acima): o login fica guardado no navegador dela e vale para todos os bots que usarem essa conta. Os logins do celular e do PC são separados; as contas Google funcionam no navegador do computador.</Text>
          {onComputer && onAgentSkills ? <>
            <Pressable accessibilityRole="button" onPress={() => setSkillsOpen(value => !value)} style={s.disclosure}><Text style={s.link}>Skills{(bot.skills || []).length ? ` · ${(bot.skills || []).length} ligada${(bot.skills || []).length === 1 ? '' : 's'}` : ''}</Text><Icon name={skillsOpen ? 'down' : 'back'} size={15} color={C.accent} /></Pressable>
            {skillsOpen && <View style={s.group}>
              <Text style={[s.hint, { padding: 14, paddingBottom: 4 }]}>Skills são pastas com instruções e scripts que ficam no computador (as de ~/.claude, ~/.codex e ~/.agents). {bot.name} usa as que você escolher aqui, do mesmo jeito no Claude e no Codex.</Text>
              {catalog === null ? <Text style={[s.hint, { padding: 14 }]}>Procurando no computador…</Text> : catalog.skills.length === 0 ? <Text style={[s.hint, { padding: 14 }]}>{catalog.message || 'Nenhuma skill encontrada no computador.'}</Text> : catalog.skills.map(skill => {
                const mine = (bot.skills || []).find(item => item.path === skill.path);
                return <View key={skill.path} style={[s.permission, { alignItems: 'flex-start' }]}>
                  <View style={s.permissionCopy}><Text style={s.itemTitle}>{skill.name}</Text>{skill.source ? <Text style={[s.hint, { color: C.faint }]}>{skill.source}</Text> : null}<Text style={s.hint} numberOfLines={mine ? undefined : 2}>{skill.description || 'Sem descrição.'}</Text>
                  </View>
                  <Toggle accessibilityLabel={`Ligar ${skill.name}`} value={Boolean(mine)} disabled={saving || active} onValueChange={on => setSkill(skill, on ? {} : null)} />
                </View>;
              })}
            </View>}</> : null}
      </> : null}
      {section === 'routines' ? <><Text style={s.hint}>Peça na conversa, por exemplo: “todo dia às 8h me resume os e-mails” ou “quando chegar notificação do SIGAA, anote a atividade”. Você pode consultar e pausar as rotinas aqui.</Text>
          {routines.length ? routines.map(item => <View key={item.id} style={s.item}>
            <View style={s.routineHead}><View style={s.itemIcon}><Icon name={item.trigger?.type === 'notification' ? 'bell' : 'clock'} size={17} color={item.enabled ? C.sky : C.faint} /></View><Text style={[s.itemTitle, { flex: 1 }]}>{item.title}</Text>{toggle(item.enabled, enabled => act(() => onRoutine('routine.update', item.id, { enabled })), `Rotina ${item.title} ${item.enabled ? 'ativa' : 'pausada'}`)}</View>
            <Text style={s.routineTrigger}>{item.label}</Text>
            <Pressable accessibilityRole="button" onPress={() => setOpenRoutine(openRoutine === item.id ? null : item.id)}>
              <Text style={s.itemText} numberOfLines={openRoutine === item.id ? undefined : 3}>{item.instructions}</Text>
              <Text style={s.more}>{openRoutine === item.id ? 'Mostrar menos' : 'Ver instruções completas'}</Text>
            </Pressable>
            <Text style={s.hint}>{!item.enabled ? 'Pausada' : item.nextRunAt ? `Próxima: ${when(item.nextRunAt)}` : item.pending ? 'Notificação nova; roda em instantes' : 'Aguardando notificação'}{item.lastRunAt ? ` · Última: ${when(item.lastRunAt)}` : ''}{item.runsToday ? ` · ${item.runsToday} em 24 h` : ''}</Text>
            {item.lastResult ? <Text style={s.result} numberOfLines={3}>{plainText(item.lastResult)}</Text> : null}
            <View style={s.routineActions}><Pressable accessibilityRole="button" disabled={saving || active} onPress={() => act(() => onRoutine('routine.run', item.id))} style={[s.smallButton, active && s.disabled]}><Icon name="play" size={14} color={C.accent} /><Text style={s.link}>Executar agora</Text></Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => act(() => onRoutine('routine.delete', item.id))} style={s.smallButton}><Icon name="trash" size={14} color={C.red} /><Text style={s.deleteText}>Apagar</Text></Pressable></View>
          </View>) : <View style={s.emptyBox}><Icon name="bolt" size={26} color={C.faint} /><Text style={s.empty}>Nenhuma rotina ainda. Peça uma na conversa.</Text></View>}
          <Text style={[s.hint, { marginTop: 10 }]}>O resultado de cada rotina chega como notificação do MyBots.</Text>
          {skills.length ? <><Text style={s.label}>Habilidades</Text>
            <Text style={s.hint}>Programas que você aprovou. Rodam neste celular, isolados e sem usar a IA: só acessam os sites listados, sem seus arquivos e sem outros programas.</Text>
            {skills.map(skill => <View key={skill.id} style={s.item}>
              <View style={s.routineHead}><View style={s.itemIcon}><Icon name="spark" size={17} color={C.sky} /></View><Text style={[s.itemTitle, { flex: 1 }]}>{skill.title}</Text><Text style={s.hint}>v{skill.version}</Text></View>
              <Text style={s.itemText}>{skill.description}</Text>
              <Text style={s.hint}>{skill.sites?.length ? `Acessa: ${skill.sites.join(', ')}` : 'Não acessa a internet'}</Text>
              <View style={s.routineActions}><Pressable accessibilityRole="button" disabled={saving} onPress={() => act(() => onSkill('skill.run', skill.id))} style={s.smallButton}><Icon name="play" size={14} color={C.accent} /><Text style={s.link}>{saving ? 'Rodando…' : 'Rodar agora'}</Text></Pressable>
                <Pressable accessibilityRole="button" disabled={saving} onPress={() => act(() => onSkill('skill.remove', skill.id))} style={s.smallButton}><Icon name="trash" size={14} color={C.red} /><Text style={s.deleteText}>Remover</Text></Pressable></View>
            </View>)}</> : null}</> : null}
      {section === 'negotiate' ? <NegotiationPanel bot={bot} negotiations={negotiations} onNegotiation={onNegotiation} disabled={saving} /> : null}
      {section === 'memory' ? <><Text style={s.hint}>{memoryPaused ? 'A memória está pausada.' : 'A equipe usa as mesmas lembranças nas conversas.'}</Text>
          {memories.length ? memories.map(item => <View key={item.id} style={s.item}><Text style={s.itemTitle}>{item.key}</Text><Text selectable style={s.itemText}>{item.text}</Text></View>) : <View style={s.emptyBox}><Icon name="memory" size={26} color={C.faint} /><Text style={s.empty}>{memoryPaused ? 'Volte à tela Memória para retomar.' : 'Nenhuma lembrança ainda. Peça para o bot guardar algo.'}</Text></View>}
          <Text style={s.label}>Pendências</Text>
          {items.length ? items.map(item => <View key={item.id} style={[s.item, item.state === 'done' && { opacity: 0.55 }]}>
            <View style={s.routineHead}><View style={[s.check, item.state === 'done' && s.checkDone]}>{item.state === 'done' ? <Icon name="check" size={13} color={C.accentInk} stroke={3} /> : null}</View><Text style={[s.itemTitle, { flex: 1 }]}>{item.course ? `${item.course} · ` : ''}{item.title}</Text></View>
            {item.dueLabel ? <Text style={s.routineTrigger}>Prazo {item.dueLabel}</Text> : null}{item.details ? <Text style={s.itemText}>{item.details}</Text> : null}{item.source ? <Text style={s.hint}>Fonte: {item.source}</Text> : null}
            {item.state === 'open' && <Pressable accessibilityRole="button" disabled={saving} onPress={() => act(() => onComplete(item.id))} style={s.smallButton}><Icon name="check" size={14} color={C.accent} /><Text style={s.link}>Marcar como concluída</Text></Pressable>}</View>)
            : <View style={s.emptyBox}><Icon name="list" size={26} color={C.faint} /><Text style={s.empty}>As pendências criadas pelo bot aparecem aqui.</Text></View>}</> : null}
    </Page>
  </View>;
  const hex = botColor(bot).toLowerCase(), color = FACE_COLORS.find(([value]) => value.toLowerCase() === hex)?.[1];
  const model = findModel(data.models || [], bot.model ? bot : data.defaultSelection);
  const chief = (data.bots || []).find(item => item.isChief && item.id !== bot.id);
  const on = routines.filter(item => item.enabled).length, open = items.filter(item => item.state === 'open').length;
  const go = (key, icon, title, sub) => ({ key, icon, title, sub, onPress: () => onSection(key) });
  return <>
    {alert}
    <Heading style={{ marginTop: 6 }}>Identidade</Heading>
    <Group rows={[
      go('name', 'edit', 'Nome e função', bot.instructions?.trim() || 'Diga o que ele faz'),
      go('look', 'spark', 'Visual', bot.character?.text || (color ? `Cor ${color}` : 'Personagem e cor')),
      go('style', 'face', 'Jeito de ser', bot.soul?.trim() || 'Personalidade e limites'),
      go('brain', 'memory', 'Cérebro', model?.displayName || 'Escolha a IA')
    ]} />
    {phone ? <>
      <Heading>Como trabalha</Heading>
      <Group rows={[
        go('routines', 'bolt', 'Rotinas', on ? `${on} ${on > 1 ? 'ligadas' : 'ligada'}` : 'Nenhuma ligada'),
        go('tools', 'shield', 'Acesso', 'Celular, computador, contas e skills'),
        go('memory', 'book', 'Memória', open ? `${open} ${open > 1 ? 'pendências abertas' : 'pendência aberta'}` : 'O que ele usa e as pendências'),
        onNegotiation ? go('negotiate', 'hand', 'Negociar', 'Compras e vendas em seu nome') : null,
        { key: 'chief', icon: 'users', title: 'Chefe da equipe', sub: chief && !bot.isChief ? `Assume o lugar de ${chief.name}` : 'Coordena os outros bots', end: toggle(Boolean(bot.isChief), value => act(() => onChief(value)), 'Chefe da equipe') }
      ]} />
    </> : null}
    {active ? <Note>Aguarde esta resposta terminar para mudar o perfil.</Note> : null}
    <Pressable accessibilityRole="button" disabled={saving || active} onPress={onDelete} style={[s.delete, active && s.disabled]}><Icon name="trash" size={16} color={C.red} /><Text style={s.deleteText}>Apagar bot e conversa</Text></Pressable>
  </>;
}
const boxOf = () => ({ backgroundColor: C.surface, borderRadius: 22 });
const s = themed(() => ({
  sheet: { height: '92%', ...column, paddingHorizontal: 0, paddingBottom: 0, backgroundColor: C.bg2, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden', ...dialogShape },
  pressed: { opacity: 0.75 },
  hint: { color: C.muted, fontFamily: F.m, fontSize: 12.5, lineHeight: 19 },
  label: { color: C.text2, fontFamily: F.b, fontSize: 15, marginTop: 24, marginBottom: 10 },
  input: { backgroundColor: C.surface, borderRadius: 18, color: C.text, fontFamily: F.m, paddingHorizontal: 15, paddingVertical: 13, minHeight: 52, fontSize: 15 },
  choice: { ...boxOf(), flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 15, marginBottom: 9 },
  choiceOn: { backgroundColor: C.accent + '18' }, choiceWarn: { backgroundColor: C.peach + '14' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.line2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  radioOn: { borderColor: C.accent }, radioWarn: { borderColor: C.peach }, radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.accent },
  disabled: { opacity: 0.35 },
  delete: { flexDirection: 'row', gap: 7, minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  deleteText: { color: C.red, fontFamily: F.b, fontSize: 13 }, error: { color: C.red, fontFamily: F.m, fontSize: 13, marginTop: 10 },
  disclosure: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 46 },
  group: { ...boxOf(), overflow: 'hidden' },
  permission: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: C.line, paddingVertical: 14, paddingHorizontal: 14, gap: 12 },
  permissionCopy: { flex: 1, gap: 4 },
  itemTitle: { color: C.text, fontFamily: F.b, fontSize: 14.5 },
  itemText: { color: C.text2, fontFamily: F.r, fontSize: 14, lineHeight: 21, marginTop: 6 },
  itemIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sky + '14' },
  item: { ...boxOf(), padding: 15, marginTop: 11, gap: 2 },
  result: { color: C.text2, fontFamily: F.m, fontSize: 12.5, lineHeight: 18, marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: C.surface2 },
  emptyBox: { ...boxOf(), alignItems: 'center', gap: 8, paddingVertical: 26, paddingHorizontal: 20, marginTop: 12, borderStyle: 'dashed' },
  empty: { color: C.muted, fontFamily: F.m, fontSize: 13.5, lineHeight: 20, textAlign: 'center' },
  smallButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginTop: 6 },
  link: { color: C.accent, fontFamily: F.b, fontSize: 13 }, more: { color: C.muted, fontFamily: F.s, fontSize: 12, marginTop: 4 },
  routineHead: { flexDirection: 'row', alignItems: 'center', gap: 10 }, routineTrigger: { color: C.sky, fontFamily: F.s, fontSize: 12.5, marginTop: 8 },
  routineActions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' }, checkDone: { backgroundColor: C.accent, borderColor: C.accent }
}));
