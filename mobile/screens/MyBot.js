import { useState } from 'react';
import { View, Text } from 'react-native';
import { StyleSheetView, DiarySheet } from '../components/MindSheets';
import { useStore } from '../state/useStore';
import { selectHome } from '../state/store';
import { Avatar, offline } from '../components/shared';
import { TopBar, RoundButton, Group, Pill, Note, Page } from '../components/kit';
import { C, F, themed } from '../theme';
import { claudeName } from '../components/shared';

const s = themed(() => ({
  hero: { alignItems: 'center', paddingTop: 2, paddingBottom: 18 },
  name: { color: C.text, fontFamily: F.b, fontSize: 24, letterSpacing: -0.4, marginTop: 4 },
  since: { color: C.muted, fontFamily: F.m, fontSize: 13.5, marginTop: 2 }
}));

const PROVIDERS = { codex: 'ChatGPT (Codex)', claude: 'Claude', antigravity: 'Gemini (Antigravity)', opencode: 'opencode' };
const modelName = bot => bot.provider === 'claude' ? claudeName(bot.model) || 'Claude' : PROVIDERS[bot.provider] ? `${PROVIDERS[bot.provider]}${bot.model ? ` · ${bot.model}` : ''}` : bot.model || 'IA padrão';

/**
 * Meu bot (redesign, stage 1): the Chefe itself, big, and what makes it what it is: its look and profile, its brain (the AI), what it
 * remembers, its routines and what it may do. Then the team, usage and Ajustes. Each row opens a panel that already exists.
 */
export function MyBotScreen({ onStyleSave, loadDiary, onMenu, menuDot, onProfile, onMemory, onCanvas, onTeam, onUsage, onSettings, onCreateChief }) {
  const data = useStore(selectHome);
  const [sheet, setSheet] = useState(null);
  if (!data) return null;
  const bots = (data.bots || []).filter(bot => !bot.deletedAt);
  const chief = bots.find(bot => bot.isChief);
  const top = <TopBar title="Meu bot" left={<RoundButton icon="menu" label={menuDot ? 'Abrir o menu, algo espera você' : 'Abrir o menu'} onPress={onMenu} dot={menuDot} />} />;
  if (!chief) return <View style={{ flex: 1, backgroundColor: C.bg }}>{top}<Page>
    <View style={s.hero}><Avatar bot={{ name: 'Chefe', color: 'green' }} size={190} mood="acenando" /><Text style={s.name}>Seu bot principal</Text></View>
    <Note>O Chefe conversa com você, organiza os outros bots e te avisa do que importa.</Note>
    {onCreateChief ? <Pill icon="plus" title="Criar o meu bot" onPress={onCreateChief} disabled={!data.models?.length} style={{ marginTop: 12 }} /> : null}
  </Page></View>;
  const days = Math.max(1, Math.round((Date.now() - Date.parse(chief.createdAt || Date.now())) / 86400000));
  const state = offline(data, chief.id) ? 'dormindo' : data.active?.includes(chief.id) ? 'trabalhando' : 'conectado';
  const routines = (data.routines || []).filter(item => item.botId === chief.id && item.enabled).length;
  const others = bots.filter(bot => !bot.isChief).length;
  return <View style={{ flex: 1, backgroundColor: C.bg }}>{top}<Page>
    <View style={s.hero}>
      <Avatar bot={chief} size={190} state={data.active?.includes(chief.id) ? 'working' : offline(data, chief.id) ? 'sleeping' : 'idle'} />
      <Text style={s.name}>{chief.name}</Text>
      <Text style={s.since}>com você há {days} {days > 1 ? 'dias' : 'dia'} · {state}</Text>
    </View>
    <Group rows={[
      { icon: 'face', title: 'Perfil e visual', sub: 'Nome, cor e o que ele faz', onPress: () => onProfile(chief) },
      { icon: 'spark', title: 'Cérebro', sub: modelName(chief), onPress: () => onProfile(chief) },
      { icon: 'memory', title: 'Memória', sub: 'O que ele lembra de você', onPress: onMemory },
      { icon: 'chat', title: 'O seu jeito', sub: data.style?.length ? data.style[0] : 'Ele aprende conversando com você', onPress: () => setSheet('style') },
      loadDiary ? { icon: 'book', title: 'Diário', sub: 'O que aprendeu e o que prepara para amanhã', onPress: () => setSheet('diary') } : null,
      { icon: 'bolt', title: 'Rotinas', sub: routines ? `${routines} ${routines > 1 ? 'ligadas' : 'ligada'}` : 'Nenhuma ainda', onPress: () => onProfile(chief, 'routines') },
      { icon: 'shield', title: 'O que ele pode fazer', sub: 'Acesso a apps, arquivos e ao computador', onPress: () => onProfile(chief, 'tools') }
    ]} />
    <Group style={{ marginTop: 12 }} rows={[
      { icon: 'users', title: 'Seus bots', sub: others ? `${others} além do ${chief.name}` : 'Crie especialistas para cada assunto', onPress: onTeam },
      onCanvas ? { icon: 'canvas', title: 'Canvas', sub: 'Cartões e arquivos que os bots montam', onPress: onCanvas } : null,
      { icon: 'activity', title: 'Uso e atividade', sub: 'Quanto as IAs gastaram e o que aconteceu', onPress: onUsage },
      { icon: 'settings', title: 'Ajustes', onPress: onSettings }
    ]} />
  </Page>
    <StyleSheetView visible={sheet === 'style'} chief={chief} lines={data.style || []} onSave={onStyleSave} onClose={() => setSheet(null)} />
    {loadDiary ? <DiarySheet visible={sheet === 'diary'} chief={chief} load={loadDiary} onClose={() => setSheet(null)} /> : null}
  </View>;
}
