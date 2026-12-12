import { useEffect, useState } from 'react';
import { BackHandler, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { desktop } from '../desktop';
import { C, F, Icon, themed } from '../theme';
import { Card, LoadingCard, Note, Page, Pill, RoundButton, TopBar } from '../components/kit';

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  page: { gap: 10 },
  card: { paddingVertical: 14, gap: 6 },
  topic: { alignSelf: 'flex-start', borderRadius: 16, backgroundColor: C.surface2, paddingHorizontal: 10, paddingVertical: 4 },
  topicText: { color: C.text, fontFamily: F.s, fontSize: 12 },
  title: { color: C.text, fontFamily: F.b, fontSize: 17, lineHeight: 23 },
  body: { color: C.text, fontFamily: F.m, fontSize: 14, lineHeight: 21 },
  meta: { color: C.muted, fontFamily: F.m, fontSize: 12.5, lineHeight: 18 },
  source: { minHeight: 44, alignSelf: 'flex-start', alignItems: 'center', flexDirection: 'row', gap: 6 },
  link: { color: C.accent, textDecorationLine: 'underline' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  input: { color: C.text, backgroundColor: C.surface2, padding: 14, borderRadius: 16, minHeight: 120, fontFamily: F.m, fontSize: 15, textAlignVertical: 'top' },
  error: { color: C.red }
}));

export function FeedScreen({ call, version, onMenu, onBack, onDiscuss, nextRound, canPublish }) {
  const [feed, setFeed] = useState(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const editing = draft !== null;
  useEffect(() => {
    let active = true;
    call('feed.get', {}).then(value => { if (active) { setFeed(value); setError(''); } },
      () => { if (active) setError('Não consegui carregar o Feed.'); });
    return () => { active = false; };
  }, [call, version, retry]);
  useEffect(() => {
    if (!editing) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) { setDraft(null); setError(''); }
      return true;
    });
    return () => back.remove();
  }, [editing, busy]);
  const change = async (method, args, message, done) => {
    setBusy(true); setError('');
    try { setFeed(await call(method, args)); done?.(); }
    catch { setError(message); }
    finally { setBusy(false); }
  };
  const errorNote = error ? <Card style={s.card}>
    <Text style={[s.body, s.error]} accessibilityRole="alert">{error}</Text>
    {!editing && !feed ? <Pill ghost title="Tentar de novo" onPress={() => setRetry(value => value + 1)} /> : null}
  </Card> : null;
  return <View style={s.screen}>
    <TopBar title={editing ? 'Instruções do Feed' : 'Feed'}
      left={editing ? <RoundButton icon="back" label="Voltar ao Feed" onPress={() => { if (!busy) { setDraft(null); setError(''); } }} />
        : onBack ? <RoundButton icon="back" label="Voltar" onPress={onBack} />
        : desktop ? null : <RoundButton icon="menu" label="Abrir o menu" onPress={onMenu} />}
      right={!editing && feed ? <RoundButton icon="settings" label="Instruções do Feed" onPress={() => { setError(''); setDraft(feed.instructions); }} /> : null} />
    <Page tabs={false} style={s.page}>
      {errorNote}
      {editing ? <Card style={s.card}>
        <Text style={s.body}>Diga o que você quer ver mais ou menos.</Text>
        <TextInput accessibilityLabel="Instruções do Feed" style={s.input} value={draft} onChangeText={setDraft} multiline maxLength={600}
          editable={!busy} placeholder="Mais sobre investimentos, nada de futebol" placeholderTextColor={C.muted} />
        <Pill title={busy ? 'Salvando…' : 'Salvar'} disabled={busy} onPress={() => change('feed.instructions', { text: draft },
          'Não consegui salvar as instruções. Tente de novo.', () => setDraft(null))} />
      </Card> : null}
      {!editing && !feed && !error ? <LoadingCard label="Carregando o Feed…" /> : null}
      {!editing && feed && !feed.posts.length ? <Card style={s.card}>
        <Text style={s.title}>Ainda não há publicações</Text>
        {canPublish && nextRound ? <>
          <Text style={s.body}>O Chefe usa suas metas e interesses para escolher o que publicar nas rondas.</Text>
          {!feed.instructions ? <Pill ghost title="Dizer o que quero ver" onPress={() => setDraft(feed.instructions)} /> : null}
        </> : null}
      </Card> : null}
      {!editing && feed?.posts.map(post => <Card key={post.id} style={s.card}>
        <View style={s.topic}><Text style={s.topicText}>{post.topic}</Text></View>
        <Text accessibilityRole="header" style={s.title}>{post.title}</Text>
        <Text style={s.body}>{post.text}</Text>
        <Text style={s.meta}>{post.author} · {new Date(post.at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}</Text>
        {post.source.url ? <Pressable accessibilityRole="link" style={s.source}
          onPress={() => Linking.openURL(post.source.url).catch(() => setError('Não consegui abrir a fonte.'))}>
          <Icon name="globe" size={16} color={C.accent} /><Text style={[s.meta, s.link]}>Fonte · {post.source.label}</Text>
        </Pressable> : <Text style={s.meta}>Fonte · {post.source.label}</Text>}
        <View style={s.actions}>
          <Pill ghost title="Menos disso" disabled={busy} onPress={() => change('feed.less', { id: post.id }, 'Não consegui atualizar o Feed. Tente de novo.')} />
          {onDiscuss ? <Pill ghost title="Conversar" onPress={() => onDiscuss(post)} /> : null}
        </View>
      </Card>)}
    </Page>
  </View>;
}
