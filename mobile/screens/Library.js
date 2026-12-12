import { useEffect, useState } from 'react';
import { BackHandler, Pressable, Text, TextInput, View } from 'react-native';
import { desktop } from '../desktop';
import { C, F, Icon, themed } from '../theme';
import { Card, Group, Heading, LoadingCard, Note, Page, Pill, RoundButton, TopBar } from '../components/kit';
import { MemoryScreen } from './Memory';

const kinds = {
  documents: ['Arquivos', 'Documentos e outros anexos', 'file'],
  images: ['Imagens', 'Fotos e ilustrações', 'sun'],
  deliveries: ['Entregas', 'Resultados anotados pelos bots', 'folder'],
  canvas: ['Canvas', 'Quadro de trabalho da equipe', 'canvas']
};
const chiefFiles = [
  ['style', 'O seu jeito', 'Preferências de conversa do Chefe.', 'chat'],
  ['diary', 'Diários', 'O que ajudou, o que está em andamento e o que fica para amanhã.', 'book'],
  ['watch', 'O que ele vigia', 'Assuntos que viram avisos, entram nas rondas ou ficam silenciados.', 'bell']
];
const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 6 },
  tile: { flexBasis: '47%', flexGrow: 1, backgroundColor: C.surface, borderRadius: 22, padding: 14, gap: 6, minHeight: 112 },
  tileIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  tileTitle: { color: C.text, fontFamily: F.b, fontSize: 15 },
  tileSub: { color: C.muted, fontFamily: F.m, fontSize: 12.5, lineHeight: 17 },
  section: { gap: 9, paddingVertical: 13 },
  note: { textAlign: 'left', paddingHorizontal: 0 },
  input: { minHeight: 160, backgroundColor: C.surface, color: C.text, padding: 16, borderRadius: 18, fontFamily: F.m, marginBottom: 12 }
}));
const dateLabel = value => new Date(value).toLocaleDateString('pt-BR');

function Empty({ text, title, action }) {
  return <Card style={s.section}>
    <Note style={s.note}>{text}</Note>
    {action ? <Pill title={title} onPress={action} /> : null}
  </Card>;
}

export function LibraryScreen({ data, call, version, initialArea = null, initialPath = null, onBack, onDraft, onOpenChief, onCreateChief, onFile, renderCanvas, filePreview, onCloseFile }) {
  const [area, setArea] = useState(initialArea);
  const [note, setNote] = useState(initialPath);
  useEffect(() => { if (initialPath) setNote(initialPath); }, [initialPath]);
  const [style, setStyle] = useState(() => (data.style || []).join('\n'));
  const [watch, setWatch] = useState(null);
  const [rows, setRows] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileKind = ['documents', 'images'].includes(area) ? area : 'all';
  const listKey = area === 'diary' ? 'diary' : fileKind;
  const listing = !area || ['documents', 'images', 'diary'].includes(area);
  const refetch = data.activity?.[0]?.id;
  const syncAt = data.sync?.at;
  const list = next => listKey === 'diary'
    ? call('notes.list', { prefix: 'chefe/diario/', limit: 30, ...(next ? { cursor: next } : {}) })
    : call('library.files', { kind: fileKind, limit: area ? 30 : 6, ...(next ? { cursor: next } : {}) });

  useEffect(() => {
    if (!listing) return;
    let live = true;
    list(null).then(result => {
      if (!live) return;
      setRows(result.notes || result.files); setCursor(result.nextCursor);
    }).catch(failure => { if (live) { setRows([]); setError(failure.message); } });
    return () => { live = false; };
  }, [call, listing, listKey, area, version, refetch, syncAt, retry]);

  const more = async () => {
    if (fetching || !cursor) return;
    setFetching(true); setError('');
    try {
      const result = await list(cursor);
      const items = result.notes || result.files;
      setRows(previous => {
        if (!previous) return previous;
        const keys = new Set(previous.map(row => row.id || row.path));
        return [...previous, ...items.filter(row => !keys.has(row.id || row.path))];
      });
      setCursor(result.nextCursor);
    } catch (failure) { setError(failure.message); }
    finally { setFetching(false); }
  };
  const open = key => {
    if (fetching) return;
    setRows(null); setCursor(null); setError(''); setWatch(null);
    if (key === 'style') setStyle((data.style || []).join('\n'));
    setArea(key);
  };
  const back = () => {
    if (busy || fetching) return;
    if (filePreview) onCloseFile();
    else if (watch) setWatch(null);
    else if (area) open(null);
    else onBack();
  };
  useEffect(() => {
    if (note || ['memory', 'deliveries', 'canvas', 'map'].includes(area)) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  });
  const change = async (method, params) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await call(method, params); if (method === 'style.set') open(null); else setWatch(null); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  if (filePreview) return filePreview;
  if (note || ['memory', 'deliveries', 'map'].includes(area)) return <MemoryScreen documents bots={data.bots || []} call={call} version={version}
    initialPath={note || undefined} initialKind={area === 'deliveries' ? 'entrega' : undefined} initialView={area === 'map' ? 'graph' : undefined}
    onOpenChief={onOpenChief} onClose={note ? () => { setNote(null); if (initialPath) onBack(); } : () => open(null)} />;
  if (area === 'canvas') return renderCanvas(() => open(null));

  const ask = text => onDraft ? () => onDraft(text) : onCreateChief;
  const files = (rows || []).map(row => {
    const isNote = listKey === 'diary';
    return {
      key: row.path || row.id, icon: isNote ? 'book' : 'file', tint: C.accent,
      title: isNote ? `Diário de ${dateLabel(row.path.slice(-13, -3) + 'T12:00:00')}` : row.name,
      sub: isNote ? (row.snippet || 'Registro do fim do dia') : row.available ? `Guardado por ${row.botName} · ${dateLabel(row.createdAt)}` : 'Disponível no aparelho de origem',
      onPress: isNote ? () => setNote(row.path) : row.available ? () => onFile(row) : undefined
    };
  });
  const watchRows = (data.initiative?.watch || []).map(item => ({
    key: item.id, icon: item.mode === 'ignore' ? 'moon' : 'bell', title: item.what,
    sub: { ignore: 'Silenciado', now: 'Avisa na hora', round: 'Na próxima ronda' }[item.mode],
    onPress: () => setWatch(item)
  }));
  const title = kinds[area]?.[0] || chiefFiles.find(([key]) => key === area)?.[1] || 'Biblioteca';
  return <View style={s.screen}>
    <TopBar title={title} left={desktop && !filePreview && !watch && !area ? null : <RoundButton icon="back" label="Voltar" onPress={back} />} />
    <Page tabs={false}>
      {!area ? <>
        <View style={s.tiles}>{Object.entries(kinds).map(([key, [label, sub, icon]]) =>
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${label}. ${sub}`} onPress={() => open(key)}
            style={({ pressed }) => [s.tile, pressed && { opacity: 0.7 }]}>
            <View style={s.tileIcon}><Icon name={icon} size={20} color={C.accent} /></View>
            <Text style={s.tileTitle}>{label}</Text>
            <Text style={s.tileSub}>{sub}</Text>
          </Pressable>)}</View>
        <Heading>Documentos da equipe</Heading>
        <Group rows={[{ title: 'Notas e arquivo', sub: 'Documentos da equipe e mapa de ligações', icon: 'memory', onPress: () => open('memory') }]} />
        <Heading>Arquivos do Chefe</Heading>
        <Group rows={chiefFiles.map(([key, label, sub, icon]) => ({ title: label, sub, icon, onPress: () => open(key) }))} />
        <Heading>Arquivos recentes</Heading>
      </> : null}
      {listing ? (rows === null ? <LoadingCard label="Carregando arquivos…" lines={2} /> : files.length ? <Group rows={files} /> : error ? null :
        area === 'diary' ? <Empty text="O diário aparece aqui depois que o Chefe registra o dia." title={onDraft ? 'Conversar com o Chefe' : 'Criar o Chefe'} action={ask('Quero conversar sobre como foi meu dia.')} /> :
          <Empty text={area === 'images' ? 'As imagens guardadas pelos bots aparecem aqui.' : 'Os arquivos guardados pelos bots aparecem aqui.'}
            title={onDraft ? 'Pedir um arquivo' : 'Criar o Chefe'} action={ask('Ajude-me a preparar um arquivo. Primeiro, pergunte o que quero guardar.')} />) : null}
      {listing && area && rows?.length && cursor ? <Pill title="Ver mais" ghost disabled={fetching} onPress={more} style={{ marginTop: 10 }} /> : null}
      {area === 'style' ? <>
        <Note style={s.note}>Uma preferência por linha, até 12 linhas curtas. O Chefe usa essa lista nas conversas.</Note>
        <TextInput accessibilityLabel="Preferências de conversa" multiline textAlignVertical="top" maxLength={1931}
          placeholder="Ex.: Prefiro respostas curtas." placeholderTextColor={C.muted} value={style} editable={!busy} onChangeText={setStyle} style={s.input} />
        <Pill title="Salvar preferências" disabled={busy} onPress={() => change('style.set', { lines: style.split(/\r?\n/).map(line => line.trim()).filter(Boolean) })} />
      </> : null}
      {area === 'watch' ? watch ? <Card style={s.section}>
        <Text style={{ color: C.text, fontFamily: F.s }}>{watch.what}</Text>
        <Note style={s.note}>Remover este assunto da lista de acompanhamento?</Note>
        <Pill title="Remover assunto" ghost color={C.red} disabled={busy} onPress={() => change('initiative.unwatch', { id: watch.id })} />
        <Pill title="Cancelar" ghost disabled={busy} onPress={() => setWatch(null)} />
      </Card> : <>
        {watchRows.length ? <Group rows={watchRows} /> : <Note>Nenhum assunto acompanhado. Você pode pedir ao Chefe para ficar de olho em um remetente ou assunto.</Note>}
        <Pill title={onDraft ? 'Adicionar assunto' : 'Criar o Chefe'} onPress={ask('Quero que você vigie um assunto para mim. Pergunte o que deve vigiar e quando avisar.')} style={{ marginTop: 12 }} />
      </> : null}
      {error ? <>
        <Note style={{ color: C.red }}>{error}</Note>
        {listing ? <Pill ghost title="Tentar novamente" onPress={() => { setError(''); setRetry(value => value + 1); }} /> : null}
      </> : null}
    </Page>
  </View>;
}
