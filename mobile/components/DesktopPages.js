import { View, Text, Pressable } from 'react-native';
import { C, F, Icon, themed } from '../theme';
import { RoomFaces, latestInRoom, plain, Avatar } from './shared';
import { Card, Group, Heading, Note, Page, Pill, TopBar } from './kit';

const s = themed(() => ({
  wrap: { flex: 1, backgroundColor: C.bg },
  editBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  cardBody: { color: C.text2, fontFamily: F.m, fontSize: 13.5, lineHeight: 20 }
}));

const NEGOTIATION_STATUS = { active: 'em andamento', awaiting_you: 'espera você', closed: 'encerrada', cancelled: 'cancelada', expired: 'vencida' };

/** Salas page on desktop: lists all multi-bot rooms and creates new ones. */
export function RoomsPage({ rooms = [], bots = [], onRoom, onNewRoom, onEditRoom }) {
  const liveBots = bots.filter(bot => !bot.deletedAt);
  const rows = rooms.filter(room => !room.deletedAt && !room.side).map(room => {
    const members = (room.botIds || []).map(id => liveBots.find(bot => bot.id === id)).filter(Boolean);
    const latest = latestInRoom(room);
    const who = latest?.role === 'user' ? 'Você' : members.find(bot => bot.id === latest?.botId)?.name;
    const sub = latest ? `${who ? `${who}: ` : ''}${plain(latest.text)}` : members.map(bot => bot.name).join(', ');
    return {
      key: room.id,
      title: room.name,
      sub: sub || 'Sem mensagens ainda',
      picture: <RoomFaces bots={members} size={36} />,
      onPress: () => onRoom(room.id),
      end: onEditRoom ? <Pressable accessibilityRole="button" accessibilityLabel={`Editar sala ${room.name}`} hitSlop={8} onPress={event => { event?.stopPropagation?.(); onEditRoom(room); }} style={s.editBtn}>
        <Icon name="edit" size={16} color={C.muted} />
      </Pressable> : undefined
    };
  });
  return <View style={s.wrap}>
    <TopBar title="Salas" sub="Vários bots conversando juntos" />
    <Page tabs={false}>
      {rows.length ? <Group rows={rows} /> : <Card style={{ paddingVertical: 22, alignItems: 'center', gap: 10 }}>
        <Icon name="bots" size={28} color={C.accent} />
        <Text style={[s.cardBody, { color: C.text, fontFamily: F.b, fontSize: 15.5, textAlign: 'center' }]}>Nenhuma sala ainda</Text>
        <Text style={[s.cardBody, { textAlign: 'center' }]}>Junte dois ou mais bots na mesma conversa. Sem @ todos respondem; com @Nome, só quem você chamar.</Text>
      </Card>}
      <Pill icon="plus" title="Nova sala" disabled={liveBots.length < 2} onPress={onNewRoom} style={{ marginTop: 16 }} />
      {liveBots.length < 2 ? <Note style={{ marginTop: 8 }}>Crie pelo menos dois bots para abrir uma sala.</Note> : null}
    </Page>
  </View>;
}

/** Carteira page on desktop: shows native wallet if available, otherwise explains cards live on the phone and shows negotiations. */
export function WalletPage({ bots = [], negotiations = [], onOpenProfile, nativeWallet = null }) {
  const rows = (negotiations || []).filter(item => bots.some(bot => bot.id === item.botId));
  return <View style={s.wrap}>
    <TopBar title="Carteira" sub="Cartões, limites e negociações" />
    <Page tabs={false}>
      {nativeWallet || <Card style={{ paddingVertical: 18, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={s.editBtn}><Icon name="wallet" size={18} color={C.accent} /></View>
          <Text style={{ color: C.text, fontFamily: F.b, fontSize: 16 }}>Carteira no celular</Text>
        </View>
        <Text style={s.cardBody}>Os cartões e regras de pagamento ficam guardados só no celular, onde o MyBots confere a loja e preenche o pagamento com segurança.</Text>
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
      })} /> : <Card style={{ paddingVertical: 16 }}>
        <Text style={s.cardBody}>Nenhuma negociação aberta. Abra o perfil de um bot na aba Negociar para definir um mandato de compra ou venda.</Text>
      </Card>}
    </Page>
  </View>;
}
