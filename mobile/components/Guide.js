import { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { styles, TOP } from '../styles';
import { C, Icon } from '../theme';
import { native } from '../desktop';
import { copyText } from '../native';
import { CHANGELOG } from '../changelog';
import { SheetHeader, PrimaryButton } from './shared';
import { Card, Pill } from './kit';
import { readSeen, saveSeen } from './WhatsNew';

/** True once, on a device that never showed any news: it starts at this guide instead of the list of changes. */
export function useFirstUse(ready, open) {
  useEffect(() => { if (ready && !readSeen()) { saveSeen(CHANGELOG[0].version); open(); } }, [ready]);
}

const steps = () => [
  ['spark', 'Peça ao Chefe', 'Na primeira conversa, escreva como falaria com uma pessoa. Ele faz ou chama o bot que sabe fazer.'],
  ['plus', 'Crie seus bots', 'Um para cada assunto: estudos, vagas, finanças… Em cada um você escolhe a IA e o modelo, no alto da conversa.'],
  ['check', 'Você decide o que importa', 'Antes de ações sensíveis aparece um cartão para aprovar ou recusar.'],
  ['bolt', 'Peça rotinas', 'Por exemplo: "todo dia às 8h, veja minhas tarefas e me avise".'],
  ['alert', 'Algo errado?', 'Em Ajustes → Ajuda você manda direto para quem faz o MyBots.']
];

const activePhases = ['opening', 'installing', 'login'];
const failures = {
  openFailed: 'Não consegui abrir a janela para conectar.',
  installFailed: 'A instalação falhou. Tente de novo.',
  loginFailed: 'A entrada na conta não foi concluída. Tente de novo.',
  expired: 'A conexão demorou demais. Feche a janela anterior e tente de novo.'
};

export function AiConnectionCard({ item, phase, onConnect, onCopy }) {
  const active = activePhases.includes(phase);
  const ready = phase === 'ready' || (item.loggedIn && !active);
  const failure = failures[phase];
  const detail = ready ? 'Pronto'
    : phase === 'opening' ? 'Abrindo…'
    : phase === 'installing' ? 'Instalando…'
    : phase === 'login' ? item.loginNote || 'Agora entre na sua conta na página que abriu no navegador.'
    : failure || (item.unknown ? item.message : item.available ? 'Entre na sua conta' : 'A instalação começa ao conectar.');
  return <Card style={{ paddingBottom: 14 }}>
    <View style={[styles.passwordRow, { paddingVertical: 6 }]}>
      <View style={styles.rowIcon}><Icon name={ready ? 'check' : 'user'} size={16} color={ready ? C.good : C.faint} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.limitName}>{item.name}</Text>
        {item.program ? <Text style={styles.limitMeta}>{item.program}</Text> : null}
      </View>
      {!active && !ready ? <Pill title={failure ? 'Tentar de novo' : 'Conectar'} label={`${failure ? 'Tentar de novo' : 'Conectar'} · ${item.name}`} onPress={onConnect} /> : null}
      {phase === 'login' && !ready ? <Pill ghost title="Abrir de novo" label={`Abrir de novo · ${item.name}`} onPress={onConnect} /> : null}
    </View>
    <Text accessibilityLiveRegion="polite" style={[styles.optionDetail, failure && { color: C.amber }]}>{detail}</Text>
    {failure && item.command ? <Pill ghost title="Copiar comando" onPress={onCopy} style={{ alignSelf: 'flex-start' }} /> : null}
  </Card>;
}

export function ComputerAis({ onChanged }) {
  const [ais, setAis] = useState(null);
  const [phases, setPhases] = useState({});
  const [note, setNote] = useState('');
  const [offline, setOffline] = useState(false);
  const [other, setOther] = useState(false);
  const checkRef = useRef(null);
  const manualUntil = useRef(0);
  const changed = useRef(onChanged);
  changed.current = onChanged;

  useEffect(() => {
    let live = true, pending = false, down = false, connected = null, last = {}, probeAt = 0, polling = false;
    const check = async () => {
      if (pending) return;
      pending = true;
      try {
        const report = await native.ai.check();
        if (!report?.ais) throw new Error();
        if (!live) return;
        setAis(report.ais);
        setOffline(down = report.online === false);
        if (Date.now() >= manualUntil.current) setNote('');
        const next = report.ais.filter(item => item.loggedIn).map(item => item.key).join(',');
        if (next !== connected && (next || connected !== null)) changed.current?.();
        connected = next;
      } catch { if (live) setNote('Não consegui verificar as IAs agora.'); }
      finally { pending = false; }
    };
    const progress = async () => {
      if (polling) return;
      polling = true;
      try {
        const next = await native.ai.progress();
        if (!live) return;
        setPhases(next);
        if (Object.keys(next).some(key => next[key] === 'ready' && last[key] !== 'ready')) {
          changed.current?.();
          check();
        } else if (Object.keys(next).some(key => /Failed$/.test(next[key]) && next[key] !== last[key])) {
          check(); // Was it the internet?
        } else if ((down || Object.values(next).includes('login') || Date.now() < manualUntil.current) && Date.now() - probeAt > (down || next.agy === 'login' ? 8000 : 20000)) {
          probeAt = Date.now();
          check();
        }
        last = next;
      } catch {} finally { polling = false; }
    };
    checkRef.current = check;
    check();
    progress();
    const timer = setInterval(progress, 750);
    return () => { live = false; clearInterval(timer); };
  }, []);

  const render = item => <AiConnectionCard key={item.key} item={item}
    phase={item.loggedIn ? 'ready' : phases[item.key]}
    onConnect={async () => {
      setPhases(previous => ({ ...previous, [item.key]: 'opening' }));
      if (!await native.ai.run(item.key).catch(() => false)) {
        setPhases(previous => ({ ...previous, [item.key]: 'openFailed' }));
      }
    }}
    onCopy={async () => {
      try {
        await copyText(item.command);
        manualUntil.current = Date.now() + 5 * 60000;
        setNote('Comando copiado. Cole na janela de comandos do computador.');
      }
      catch { setNote('Não consegui copiar o comando.'); }
    }} />;

  return <View style={{ gap: 10 }}>
    <Text style={styles.optionDetail}>Escolha uma IA e entre com a conta que você já usa.</Text>
    {offline ? <Text accessibilityLiveRegion="polite" style={[styles.optionDetail, { color: C.amber }]}>Este computador está sem internet. Assim que ela voltar, é só continuar daqui.</Text> : null}
    {ais ? <>
      {ais.filter(item => item.key !== 'opencode').map(render)}
      <Pill ghost title="Outras opções" icon={other ? 'down' : 'right'} onPress={() => setOther(value => !value)} style={{ alignSelf: 'flex-start' }} />
      {other ? ais.filter(item => item.key === 'opencode').map(render) : null}
    </> : !note ? <Text style={styles.optionDetail}>Verificando…</Text> : null}
    {note ? <Text accessibilityLiveRegion="polite" style={styles.optionDetail}>{note}</Text> : null}
    {!ais && note ? <Pill ghost title="Tentar de novo" onPress={() => { setNote(''); checkRef.current?.(); }} /> : null}
  </View>;
}

/** The first-use guide: a page of the app itself. `connect` is the phone's own "Conectar uma IA", when the AIs run on it. */
export function Guide({ onClose, onChanged, connect = null }) {
  return <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingTop: 18 + TOP, paddingBottom: 30, width: '100%', maxWidth: 680, alignSelf: 'center' }}>
    <SheetHeader icon="spark" title="Como usar o MyBots" subtitle="Conecte uma IA e já pode conversar." onClose={onClose} />
    <Text style={[styles.optionLabel, { marginTop: 14, marginBottom: 8 }]}>1. Conecte uma IA (basta uma)</Text>
    {native?.ai ? <ComputerAis onChanged={onChanged} />
      : connect || <View style={styles.modeOption}><Text style={styles.optionDetail}>No MyBots do computador, abra Ajustes → IAs e contas e toque em Conectar. Depois é só usar por aqui.</Text></View>}
    {steps().map(([icon, title, text], position) => <View key={title} style={{ flexDirection: 'row', gap: 12, paddingTop: 16 }}>
      <View style={styles.rowIcon}><Icon name={icon} size={17} color={C.accent} /></View>
      <View style={{ flex: 1 }}><Text style={styles.optionLabel}>{position + 2}. {title}</Text><Text style={styles.optionDetail}>{text}</Text></View>
    </View>)}
    <PrimaryButton icon="check" title="Começar" onPress={onClose} style={{ marginTop: 22 }} />
  </ScrollView>;
}
