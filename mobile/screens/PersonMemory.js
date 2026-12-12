import React, { useEffect, useState } from 'react';
import { BackHandler, Platform, TextInput, View } from 'react-native';
import { Card, Group, Heading, LoadingCard, Note, Page, Pill, RoundButton, TopBar } from '../components/kit';
import { C, F, themed } from '../theme';
import { desktop } from '../desktop';
import { fileAction, fileStage } from '../native';
import { createId } from '../local';
import { HistoryImport } from '../components/HistoryImport';
import { RichText } from '../RichMessage';

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  card: { gap: 9, marginBottom: 8 },
  body: { color: C.text, fontFamily: F.m, fontSize: 15, lineHeight: 22 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { color: C.text, backgroundColor: C.surface, borderRadius: 14, padding: 13, minHeight: 56, fontFamily: F.m },
  note: { textAlign: 'left', paddingHorizontal: 0 }
}));
const dateLabel = value => new Date(value).toLocaleDateString('pt-BR');

async function download(call) {
  const { markdown, base64 } = await call('memory.export', {});
  const name = 'minha-memoria.md';
  if (Platform.OS !== 'web') {
    const id = createId();
    await fileStage(id, name, base64, false);
    await fileAction(id, name, 'text/markdown', 'save');
    return;
  }
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
  const link = globalThis.document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PersonMemoryScreen({ call, version, initialArea = null, onClose, onOpenChief }) {
  const [data, setData] = useState(null);
  const [importing, setImporting] = useState(false);
  const [area, setArea] = useState(initialArea);
  useEffect(() => { if (initialArea) setArea(initialArea); }, [initialArea]);
  const [edit, setEdit] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    call('memory.get', {}).then(value => { if (live) setData(value); }, failure => { if (live) setError(failure.message); });
    return () => { live = false; };
  }, [call, version, retry]);
  const back = () => {
    if (busy) return;
    setError(''); setMessage('');
    if (confirm) setConfirm(null);
    else if (edit) setEdit(null);
    else if (area) setArea(null);
    else onClose();
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => subscription.remove();
  });
  const act = async (method, args, done) => {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const result = method === 'download' ? await download(call) : await call(method, args);
      if (method !== 'download') setData(await call('memory.get', {}));
      setMessage(result?.warning || '');
      done?.();
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  const topic = data?.topics.find(item => item.id === area);
  const byId = new Map(data?.topics.flatMap(item => item.lines.map(row => [row.id, row])) || []);
  const topicRows = (data?.topics || []).map(item => ({ key: item.id, title: item.title, icon: 'memory',
    sub: item.lines.length === 1 ? '1 lembrança' : `${item.lines.length} lembranças`, onPress: () => { setMessage(''); setArea(item.id); } }));
  const title = topic?.title || (area === 'history' ? 'Histórico' : 'Memória');
  return <View style={s.screen}>
    <TopBar title={title} left={!desktop || area || confirm ? <RoundButton icon="back" label="Voltar" onPress={back} /> : null} />
    <HistoryImport visible={importing} onClose={() => setImporting(false)} call={call} onOpenChief={onOpenChief} />
    <Page tabs={false}>
      {error ? <Note style={{ color: C.red }}>{error}</Note> : null}
      {message ? <Note>{message}</Note> : null}
      {!data ? error ? <Pill title="Tentar novamente" onPress={() => { setError(''); setRetry(value => value + 1); }} /> : <LoadingCard label="Carregando memória…" /> : null}
      {confirm ? <Card style={s.card}>
        <Heading>{confirm.title}</Heading>
        <Note style={s.note}>{confirm.clear ? 'As conversas e os documentos continuam na Biblioteca e no histórico de conversas. Digite ZERAR para confirmar.' : 'A lembrança será apagada da memória.'}</Note>
        {confirm.clear ? <TextInput style={s.input} accessibilityLabel="Digite ZERAR" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} /> : null}
        <View style={s.actions}>
          <Pill title="Cancelar" ghost disabled={busy} onPress={() => setConfirm(null)} />
          <Pill title={confirm.clear ? 'Zerar a memória' : 'Apagar'} color={C.red} disabled={busy || (confirm.clear && typed !== 'ZERAR')}
            onPress={() => act(confirm.clear ? 'memory.clear' : 'memory.remove', confirm.clear ? { confirm: typed } : { ...confirm.args, confirm: true }, () => { setConfirm(null); if (confirm.args?.topic) setArea(null); })} />
        </View>
      </Card> : data && !area ? <>
        <Card style={s.card}><Heading>{data.paused ? 'Memória pausada' : 'O que seus bots lembram'}</Heading>
          <Note style={s.note}>{data.paused ? 'As lembranças ficam guardadas até você retomar.' : 'Pedidos e preferências que a equipe usa nas conversas. Você pode editar tudo aqui.'}</Note>
        </Card>
        <Group rows={topicRows} />
        <Heading>Controles</Heading>
        <Group rows={[
          { title: 'Histórico', icon: 'clock', sub: 'Desfaça mudanças da revisão por até 30 dias', onPress: () => setArea('history') },
          { title: data.paused ? 'Retomar a memória' : 'Pausar a memória', icon: data.paused ? 'play' : 'pause', sub: 'Escolha se os bots usam e criam lembranças', onPress: () => act('memory.settings', { paused: !data.paused }) },
          ...(!data.paused ? [{ title: 'Importar das IAs', icon: 'download', sub: 'Veja os fatos encontrados antes de guardar', onPress: () => setImporting(true) }] : []),
          { title: 'Baixar a minha memória', icon: 'download', sub: 'Arquivo de texto em Markdown', onPress: () => act('download') },
          { title: 'Zerar a memória', icon: 'trash', onPress: () => { setTyped(''); setConfirm({ clear: true, title: 'Zerar a memória?' }); } }
        ]} />
      </> : topic ? <>
        {edit ? <Card style={s.card}>
          <TextInput accessibilityLabel="Texto da lembrança" autoFocus value={edit.text} onChangeText={text => setEdit({ ...edit, text })} maxLength={600} style={s.input} />
          <View style={s.actions}><Pill title="Cancelar" ghost onPress={() => setEdit(null)} disabled={busy} />
            <Pill title="Salvar" disabled={!edit.text.trim() || busy} onPress={() => act('memory.save', { topic: topic.id, id: edit.id, text: edit.text, sensitive: edit.sensitive }, () => setEdit(null))} /></View>
        </Card> : null}
        {topic.lines.map(row => <Card key={row.id} style={s.card}>
          <RichText id={row.id} textStyle={s.body} text={row.text} />
          <Note style={s.note}>{row.source.label} · {dateLabel(row.at)}{row.sensitive ? ' · Informação sensível' : ''}</Note>
          {row.related?.some(id => byId.has(id)) ? <Note style={s.note}>Relacionado a {row.related.filter(id => byId.has(id)).map(id => byId.get(id).text).join(' · ')}</Note> : null}
          <View style={s.actions}><Pill ghost title="Editar" disabled={busy} onPress={() => setEdit(row)} />
            <Pill ghost title="Apagar" color={C.red} disabled={busy} onPress={() => setConfirm({ title: 'Apagar esta lembrança?', args: { id: row.id } })} /></View>
        </Card>)}
        {!topic.lines.length && !edit ? <Note>Este tópico ainda está vazio.</Note> : null}
        {!edit ? <View style={s.actions}>{!data.paused ? <Pill ghost title="Adicionar lembrança" onPress={() => setEdit({ text: '' })} /> : null}
          {topic.lines.length ? <Pill ghost title="Apagar tópico" color={C.red} onPress={() => setConfirm({ title: `Apagar todas as lembranças de ${topic.title}?`, args: { topic: topic.id } })} /> : null}</View> : null}
      </> : data && area === 'history' ? data.history.length ? data.history.map(row => <Card key={row.id} style={s.card}>
        <RichText id={row.id} textStyle={s.body} text={row.text} />
        <Note style={s.note}>{data.topics.find(item => item.id === row.topic)?.title} · Revisto em {dateLabel(row.archivedAt)}</Note>
        <Pill title="Desfazer" ghost disabled={busy} onPress={() => act('memory.undo', { id: row.id })} />
      </Card>) : <Note>A revisão ainda não moveu nenhuma lembrança para cá.</Note> : null}
    </Page>
  </View>;
}
