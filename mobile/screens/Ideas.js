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
  const offers = onDraft ? offersFor(data) : [];
  const catalog = onDraft ? ideaCatalog(data) : [];
  const features = onFeature ? (data.tour?.features || []).filter(feature => feature.available && !feature.used && !feature.seen) : [];
  const rows = ideas => ideas.map(({ prompt, ...row }) => ({ ...row, onPress: onDraft ? () => onDraft(prompt) : undefined }));
  return <View style={s.screen}>
    <TopBar title="Ideias" left={desktop ? null : <RoundButton icon="back" label="Voltar" onPress={onBack} />} />
    <Page tabs={false}>
      <Card style={s.hero}>
        <Icon name="spark" size={27} color={C.accent} />
        <Text style={s.title}>Ideias para você</Text>
        <Note style={s.note}>{offers.length || catalog.length ? 'Toque em uma ideia para revisar o pedido na conversa.' : 'Nenhuma ideia para você agora.'}</Note>
      </Card>
      {onCreateChief ? <View style={s.section}>
        <Pill title="Criar o Chefe" onPress={onCreateChief} />
      </View> : null}
      {offers.length ? <>
        <Heading>Para você agora</Heading>
        <Group rows={rows(offers)} />
      </> : null}
      {features.length ? <>
        <Heading>O que o MyBots sabe fazer</Heading>
        <Group rows={features.map(feature => ({
          key: feature.id, icon: feature.icon, title: feature.title, sub: feature.text,
          onPress: () => onFeature(feature.id)
        }))} />
      </> : null}
      {catalog.map(category => <View key={category.title} style={s.section}>
        <Heading>{category.title}</Heading>
        <Group rows={rows(category.ideas)} />
      </View>)}
    </Page>
  </View>;
}
