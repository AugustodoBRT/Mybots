import { ScreenFade } from '../components/ScreenFade';
import { CompletionButton } from '../components/CompletionButton';
import { haptic } from '../components/Motion';
import { useEffect, useState } from 'react';
import { BackHandler, Text, TextInput, View } from 'react-native';
import { desktop } from '../desktop';
import { C, F, themed } from '../theme';
import { Card, Group, Heading, Note, Page, Pill, RoundButton, TopBar } from '../components/kit';

const areas = {
  saude: 'Saúde', relacionamentos: 'Relacionamentos', financas: 'Finanças',
  carreira: 'Carreira', interesses: 'Interesses', produtividade: 'Produtividade', outra: 'Outra'
};
const formFields = [
  ['title', 'Título da meta', 120, 'Ex.: Caminhar três vezes por semana'],
  ['progress', 'O que aconteceu', 160, 'Última novidade sobre a meta'],
  ['nextStep', 'Próximo passo', 160, 'O que vem a seguir'],
  ['nextDate', 'Próxima data', 10, 'DD/MM/AAAA']
];
const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  intro: { color: C.text, fontFamily: F.b, fontSize: 26, lineHeight: 33, marginBottom: 9 },
  empty: { paddingVertical: 21, marginBottom: 16 },
  input: { paddingHorizontal: 15, minHeight: 48, backgroundColor: C.surface, borderRadius: 15, color: C.text, fontFamily: F.m, fontSize: 15 },
  areas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { gap: 8, marginTop: 20 }
}));

const showDate = date => date ? date.split('-').reverse().join('/') : '';
const saveDate = date => date.includes('/') ? date.split('/').reverse().join('-') : date;

function situation(goal) {
  return [goal.progress, goal.nextStep && `Próximo passo: ${goal.nextStep}`, goal.nextDate && `Em ${showDate(goal.nextDate)}`]
    .filter(Boolean).join(' · ') || (goal.completedAt ? 'Meta concluída.' : 'Aguardando a primeira atualização.');
}

export function GoalsScreen({ goals = [], call, reload, onBack }) {
  const [form, setForm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const open = (goal = null, area = 'outra') => {
    setError(''); setDeleting(false);
    setForm(goal ? { ...goal, original: goal, nextDate: showDate(goal.nextDate) } : { area, title: '', progress: '', nextStep: '', nextDate: '' });
  };
  const back = () => {
    if (busy) return;
    setError('');
    if (deleting) setDeleting(false);
    else if (form) setForm(null);
    else onBack();
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  });
  const change = async (method, params) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await call(method, params);
      setForm(null); setDeleting(false);
      await reload();
      return true;
    } catch (failure) { setError(failure.message || 'Não consegui salvar a meta.'); return false; }
    finally { setBusy(false); }
  };
  const save = () => {
    const { id, original, area, title, progress, nextStep, nextDate } = form;
    const values = { area, title: title.trim(), progress: progress.trim(), nextStep: nextStep.trim(), nextDate: saveDate(nextDate.trim()) };
    if (!id) return change('goal.create', values);
    const edits = Object.entries(values).filter(([key, value]) => original[key] !== value);
    if (!edits.length) { setForm(null); return; }
    return change('goal.edit', { id, ...Object.fromEntries(edits) });
  };
  const chooseArea = selected => <View style={s.areas}>{Object.entries(areas).map(([area, label]) =>
    <Pill key={area} title={label} icon={area === selected ? 'check' : undefined} ghost={area !== selected}
      onPress={() => form ? setForm({ ...form, area }) : open(null, area)} />)}</View>;
  const rows = done => goals.filter(goal => Boolean(goal.completedAt) === done).map(goal => ({
    key: goal.id, icon: done ? 'check' : undefined, tint: done ? C.good : undefined, title: goal.title,
    sub: `${areas[goal.area]} · ${situation(goal)}`, subLines: 2, onPress: () => open(goal),
    end: done ? undefined : <CompletionButton title={goal.title} disabled={busy} onComplete={() => change('goal.complete', { id: goal.id })} />
  }));
  const active = rows(false), completed = rows(true);
  const page = <View style={s.screen}>
    <TopBar prominent title={form ? (form.id ? 'Editar meta' : 'Nova meta') : 'Metas'}
      left={desktop && !onBack && !form && !deleting ? null : <RoundButton icon="back" label="Voltar" onPress={back} />}
      right={form ? null : <RoundButton on icon="plus" label="Nova meta" onPress={() => open()} />} />
    <Page tabs={false}>
      {form ? <>
        <Heading>Área</Heading>
        {chooseArea(form.area)}
        {formFields.map(([key, label, max, placeholder]) => <View key={key}>
          <Heading>{label}</Heading>
          <TextInput accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={C.muted} style={s.input}
            editable={!busy} maxLength={max} value={form[key]} onChangeText={value => setForm({ ...form, [key]: value })} />
        </View>)}
        <View style={s.actions}>
          {deleting ? <>
            <Note>Apagar esta meta dos seus aparelhos?</Note>
            <Pill title="Apagar meta de vez" ghost color={C.red} disabled={busy} onPress={() => change('goal.delete', { id: form.id })} />
            <Pill title="Cancelar" ghost disabled={busy} onPress={() => setDeleting(false)} />
          </> : <>
            <Pill title="Salvar meta" disabled={busy || !form.title.trim()} onPress={save} />
            {form.id && !form.completedAt ? <Pill title="Concluir meta" ghost icon="check" disabled={busy} onPress={() => { haptic('confirm'); return change('goal.complete', { id: form.id }); }} /> : null}
            {form.id ? <Pill title="Apagar meta" ghost color={C.red} disabled={busy} onPress={() => setDeleting(true)} /> : null}
          </>}
        </View>
      </> : <>
        <Heading>Acompanhamento</Heading>
        <Group flat rows={active} />
        {!active.length ? <Card style={s.empty}>
          <Text style={s.intro}>O que você quer alcançar?</Text>
          <Note style={{ textAlign: 'left', paddingHorizontal: 0, marginBottom: 10 }}>Registre uma meta e acompanhe por aqui os próximos passos que você e o Chefe anotarem.</Note>
          <Pill title="Criar uma meta" icon="plus" onPress={() => open()} />
        </Card> : null}
        {completed.length ? <Heading>Concluídas</Heading> : null}
        <Group flat rows={completed} />
        <Heading>Criar uma meta por área</Heading>
        <Group flat rows={Object.entries(areas).map(([area, title]) => ({
          key: area, title, icon: 'plus', onPress: () => open(null, area)
        }))} />
      </>}
      {error ? <Note style={{ color: C.red }}>{error}</Note> : null}
    </Page>
  </View>;
  return desktop ? page : <ScreenFade screen={deleting ? 'goal-delete' : form ? 'goal-edit' : 'goals-home'}
    order={deleting ? 5 : form ? 4 : 0} onBack={form ? back : undefined}>{page}</ScreenFade>;
}
