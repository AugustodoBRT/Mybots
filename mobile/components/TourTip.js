import { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { C, F, Icon, themed } from '../theme';
import { Card, Pill } from './kit';

const s = themed(() => ({
  card: { marginHorizontal: 16, marginVertical: 8, paddingVertical: 12, gap: 8, maxWidth: 620, alignSelf: 'center', width: '90%' },
  title: { color: C.text, fontFamily: F.b, fontSize: 15 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { color: C.muted, fontFamily: F.m, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }
}));

export function TourTip({ tour, call, available, onShow }) {
  const [shown, setShown] = useState(null);
  const id = tour?.tip?.id;
  useEffect(() => {
    if (!available || !id || shown?.day === tour.day) return;
    let current = true;
    const timer = setTimeout(() => {
      if (AppState.currentState && AppState.currentState !== 'active') return;
      call('tour.show', { id }).then(tip => { if (current && tip) setShown(tip); }).catch(() => {});
    }, 900);
    return () => { current = false; clearTimeout(timer); };
  }, [id, available, call, shown?.day, tour?.day]);
  const feature = tour?.features.find(feature => feature.id === shown?.id);
  const relevant = feature?.available && !feature.used;
  useEffect(() => {
    if (shown && !shown.closed && (!available || !relevant || tour.quiet)) setShown({ ...shown, closed: true });
  }, [shown, available, relevant, tour.quiet]);
  if (!available || !shown || shown.closed || !relevant || tour.quiet || shown.day !== tour.day) return null;
  const dismiss = () => setShown({ ...shown, closed: true });
  return <Card style={s.card}>
    <View style={s.heading}><Icon name={shown.icon} size={18} color={C.accent} /><Text style={s.title}>Dica do dia · {shown.title}</Text></View>
    <Text style={s.text}>{shown.text}</Text>
    <View style={s.actions}>
      <Pill ghost title="Agora não" onPress={dismiss} />
      <Pill title="Mostrar" onPress={() => { dismiss(); onShow(shown.id); }} />
    </View>
  </Card>;
}
