import { Text, View } from 'react-native';
import { desktop } from '../desktop';
import { C, F, Icon, themed } from '../theme';
import { Card, Group, Heading, Note, Page, Pill, RoundButton, TopBar } from '../components/kit';
import { ideaCatalog, offersFor } from '../state/ideas';

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  hero: { minHeight: 150, padding: 20, justifyContent: 'center', gap: 8 },
  title: { fontFamily: F.b, color: C.text, fontSize: 25, lineHeight: 31, maxWidth: 370 },
  section: { marginBottom: 10 },
  empty: { paddingVertical: 14, gap: 10 },
  note: { textAlign: 'left', paddingHorizontal: 0 }
}));

export function IdeasScreen({ data = {}, onBack, onDraft, onCreateChief, onFeature }) {
  const offers = offersFor(data);
  const rows = ideas => ideas.map(({ prompt, ...row }) => ({ ...row, onPress: onDraft ? () => onDraft(prompt) : undefined }));
  return <View style={s.screen}>
    <TopBar title="Ideias" left={desktop ? null : <RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    <Page tabs={false}>
      <Card style={s.hero}>
        <Icon name="spark" size={27} color={C.accent} />
        <Text style={s.title}>Estou sempre pensando em maneiras de ajudar você</Text>
        <Note style={s.note}>Toque em uma ideia para revisar o pedido na conversa.</Note>
      </Card>
      {!onDraft ? <View style={s.section}>
        <Heading>Converse com o Chefe</Heading>
        <Pill title="Criar o Chefe" onPress={onCreateChief} />
      </View> : null}
      <Heading>Para você agora</Heading>
      {offers.length ? <Group rows={rows(offers)} /> : <Card style={s.empty}>
        <Note style={s.note}>As sugestões aparecem quando houver prazos próximos, espaço para uma rotina ou uma conta sem uso.</Note>
        {onDraft ? <Pill ghost title="Organizar minhas pendências" onPress={() => onDraft(ideaCatalog[0].ideas[0].prompt)} /> : null}
      </Card>}
      {data.tour?.features.length ? <>
        <Heading>O que o MyBots sabe fazer</Heading>
        <Group rows={data.tour.features.map(feature => ({
          key: feature.id, icon: feature.icon, title: feature.title, sub: [feature.used && 'Já usa', feature.seen && 'Dica vista'].filter(Boolean).join(' · ') || feature.text,
          onPress: onFeature ? () => onFeature(feature.id) : undefined
        }))} />
      </> : null}
      <Heading>Outras coisas que posso fazer</Heading>
      {ideaCatalog.map(category => <View key={category.title} style={s.section}>
        <Heading>{category.title}</Heading>
        <Group rows={rows(category.ideas)} />
      </View>)}
    </Page>
  </View>;
}
