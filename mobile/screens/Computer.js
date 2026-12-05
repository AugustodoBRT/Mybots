import { View, Text } from 'react-native';
import { useStore } from '../state/useStore';
import { selectHome } from '../state/store';
import { Avatar, ComputerPanel, offline, seenText } from '../components/shared';
import { RemotePanel } from '../components/Setup';
import { PcUpdate } from '../components/PcUpdate';
import { TopBar, RoundButton, Heading, Card, Group, Chip, Page } from '../components/kit';
import { C, F, Icon, themed } from '../theme';

const s = themed(() => ({
  status: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 },
  big: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  name: { color: C.text, fontFamily: F.b, fontSize: 17 },
  state: { fontFamily: F.m, fontSize: 13.5, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }
}));

// What the Chefe can be asked about the computer in one tap: the request goes to the conversation, ready to send.
const ASKS = ['Bloqueie a tela do computador', 'Me mande um arquivo do computador', 'Abra o navegador no computador e pesquise algo', 'O que está rodando no computador?'];

/**
 * Computador (redesign, stage 1): the paired computer, whether it is on, the bots that live on it and requests to the Chefe.
 * Pairing, the computer's update and "use only the computer" are the same panels as in Ajustes.
 */
export function ComputerScreen({ onMenu, menuDot, call, reload, remote, pcLink, pcVia, setupBusy, setupError, pairPc, forgetPc, useComputerOnly, onAsk, onOpenBot }) {
  const data = useStore(selectHome);
  if (!data) return null;
  const computer = data.computer; const node = (data.nodes || []).find(item => item.id === computer?.id);
  const online = remote ? data.supervisorConnected !== false : computer?.state === 'online';
  const paired = remote || computer?.paired;
  const bots = (data.bots || []).filter(bot => !bot.deletedAt && (bot.home === 'pc' || bot.home === 'any'));
  const name = remote ? 'Seu computador' : computer?.paired ? computer.name : 'Nenhum computador';
  const state = !paired ? 'Conecte para os bots usarem o PC' : online ? 'Ligado e conectado' : computer?.state === 'connecting' ? 'Procurando o computador…' : `Desligado${node?.lastSeen ? ` · ${seenText(node, true)}` : ''}`;
  return <View style={{ flex: 1, backgroundColor: C.bg }}>
    <TopBar title="Computador" left={<RoundButton icon="menu" label={menuDot ? 'Abrir o menu, algo espera você' : 'Abrir o menu'} onPress={onMenu} dot={menuDot} />} />
    <Page>
      <Card><View style={s.status}>
        <View style={s.big}><Icon name="laptop" size={28} color={online ? C.accent : C.muted} /></View>
        <View style={{ flex: 1 }}><Text style={s.name} numberOfLines={1}>{name}</Text><Text style={[s.state, { color: online ? C.accent : C.muted }]}>{state}</Text></View>
      </View></Card>

      {paired && online ? <><Heading>Peça direto</Heading>
        <View style={s.chips}>{ASKS.map(text => <Chip key={text} title={text} onPress={() => onAsk(text)} />)}</View></> : null}

      {bots.length ? <Heading>Bots que trabalham no computador</Heading> : null}
      <Group rows={bots.map(bot => ({ key: bot.id, title: bot.name, sub: offline(data, bot.id) ? 'esperando o computador' : data.active?.includes(bot.id) ? 'trabalhando' : 'pronto',
        picture: <Avatar bot={bot} size={40} animated={false} state={offline(data, bot.id) ? 'sleeping' : data.active?.includes(bot.id) ? 'working' : 'idle'} />, onPress: () => onOpenBot(bot.id) }))} />

      <Heading>{paired ? 'Conexão' : 'Conectar'}</Heading>
      {remote ? <RemotePanel link={pcLink} state={{ supervisorConnected: data.supervisorConnected, via: pcVia }} busy={setupBusy} note={setupError} onScanned={pairPc} onForget={() => forgetPc()} />
        : <ComputerPanel computer={computer} nodes={data.nodes} sync={data.sync}
          onPair={async link => { const result = await call('computer.pair', { link }); await reload(); return result; }}
          onForget={async () => { await call('computer.forget', {}); await reload(); }}
          onRetry={async () => { await call('computer.retry', {}); await reload(); }} />}
      {online ? <PcUpdate call={call} /> : null}
      {pcLink && !remote ? <Group rows={[{ icon: 'laptop', title: 'Voltar a usar só o computador', onPress: useComputerOnly }]} style={{ marginTop: 10 }} /> : null}
    </Page>
  </View>;
}
