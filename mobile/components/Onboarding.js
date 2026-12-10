import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Modal, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { C, F, Icon, themed } from '../theme';
import { BOTTOM, TOP, styles } from '../styles';
import { desktop, native, pwa } from '../desktop';
import { botNotificationStatus, embeddedEnabled, keepAliveStatus, nativeAvailable, notificationAccess, notificationPermission, openAccessibility, openNotificationAccess, openNotificationSettings, openPowerSettings, phoneAccess, setKeepAlive } from '../native';
import { validateBackup } from '../local';
import { FACE_COLORS } from '../../lib/mimo.mjs';
import { CHANGELOG } from '../changelog';
import { Avatar, DesktopPair, PROVIDER_NAMES } from './shared';
import { Card, Group, Note, Pill, RoundButton } from './kit';
import { DURATION, EASE, PressScale, haptic, useReducedMotion } from './Motion';
import { EmbeddedConnect } from './EmbeddedConnect';
import { ComputerAis } from './Guide';
import { saveSeen } from './WhatsNew';

export const ONBOARDING_STEPS = ['Boas-vindas', 'Seu bichinho', 'Conectar uma IA', 'Deixar ele te chamar?', 'Só o necessário'];
export const MASCOT_POSES = [
  ['acenando', 'Acenando'],
  ['parado', 'Parado'],
  ['pensando', 'Pensando'],
  ['trabalhando', 'Trabalhando'],
  ['comemorando', 'Comemorando'],
  ['dormindo', 'Dormindo']
];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DEFAULT_INITIATIVE = { morningOn: true, morning: '08:00', roundsOn: true, rounds: ['11:00', '15:00', '19:00'], diaryOn: true, diary: '21:30', quietOn: true, quiet: ['22:00', '07:00'] };

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  column: { flex: 1, width: '100%', ...(desktop ? { maxWidth: 460, alignSelf: 'center' } : {}) },
  progressWrap: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingTop: desktop ? 18 : TOP + 10, paddingBottom: 4 },
  progressBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: C.surface2 },
  progressDone: { backgroundColor: C.accent },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 },
  topTitle: { flex: 1, textAlign: 'center', color: C.text, fontFamily: F.b, fontSize: 18 },
  topSub: { textAlign: 'center', color: C.muted, fontFamily: F.m, fontSize: 12, marginTop: 1 },
  skipBtn: { minWidth: 46, height: 40, paddingHorizontal: 10, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  skipText: { color: C.muted, fontFamily: F.s, fontSize: 13.5 },
  welcomeBody: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 16, gap: 14 },
  welcomeTitle: { color: C.text, fontFamily: F.x, fontSize: 28, letterSpacing: -0.7, textAlign: 'center', marginTop: 4 },
  welcomeSub: { color: C.muted, fontFamily: F.m, fontSize: 15.5, lineHeight: 22, textAlign: 'center', maxWidth: 340 },
  body: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 14, gap: 12 },
  bodyCenter: { alignItems: 'center', paddingVertical: 6 },
  subtitle: { color: C.muted, fontFamily: F.m, fontSize: 14.5, lineHeight: 21, textAlign: 'center', paddingHorizontal: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 6 },
  swatchRing: { padding: 3, borderRadius: 999, borderWidth: 2.5, borderColor: 'transparent' },
  poses: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 4 },
  poseChip: { minHeight: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: C.surface, justifyContent: 'center', alignItems: 'center' },
  poseChipOn: { backgroundColor: C.accent },
  poseText: { color: C.muted, fontFamily: F.s, fontSize: 12.5 },
  poseTextOn: { color: C.accentInk },
  fieldWrap: { gap: 5 },
  fieldLabel: { color: C.muted, fontFamily: F.s, fontSize: 12.5, paddingLeft: 6 },
  input: { minHeight: 48, borderRadius: 18, backgroundColor: C.surface, color: C.text, fontFamily: F.m, fontSize: 15, paddingHorizontal: 16, paddingVertical: 12 },
  quietEditor: { backgroundColor: C.surface, borderRadius: 22, padding: 14, gap: 10 },
  quietRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  quietInput: { flex: 1, minHeight: 44, borderRadius: 14, backgroundColor: C.surface2, color: C.text, fontFamily: F.m, fontSize: 15, paddingHorizontal: 12, textAlign: 'center' },
  infoCard: { backgroundColor: C.surface, borderRadius: 22, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoText: { flex: 1, color: C.muted, fontFamily: F.m, fontSize: 13.5, lineHeight: 20 },
  readyCard: { backgroundColor: C.surface, borderRadius: 22, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  readyText: { flex: 1, color: C.accent, fontFamily: F.s, fontSize: 14 },
  permBtn: { minHeight: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: C.surface2, justifyContent: 'center', alignItems: 'center' },
  permBtnText: { color: C.text, fontFamily: F.b, fontSize: 13.5 },
  permDone: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  permDoneText: { color: C.accent, fontFamily: F.s, fontSize: 13 },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: desktop ? 20 : Math.max(18, BOTTOM + 8), gap: 10 },
  error: { color: C.red, fontFamily: F.m, fontSize: 13.5, textAlign: 'center' },
  modalHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  modalTitle: { flex: 1, color: C.text, fontFamily: F.b, fontSize: 18 }
}));

function StepFrame({ step, direction, firstFrame, children }) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(firstFrame || reduced ? 1 : 0)).current;
  useEffect(() => {
    if (firstFrame || reduced) { progress.setValue(1); return undefined; }
    progress.setValue(0);
    const motion = Animated.timing(progress, { toValue: 1, duration: DURATION.base, easing: EASE, useNativeDriver: true });
    motion.start();
    return () => motion.stop();
  }, [step, firstFrame, reduced]);
  if (firstFrame || reduced) return <View style={{ flex: 1 }}>{children}</View>;
  const shift = direction < 0 ? -18 : 18;
  return <Animated.View style={{ flex: 1, opacity: progress, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [shift, 0] }) }] }}>{children}</Animated.View>;
}

const formatBackup = name => `${name.slice(13, 15)}/${name.slice(11, 13)}/${name.slice(7, 11)} · ${name.slice(16, 18)}:${name.slice(18, 20)}`;

export function Onboarding({ data, remote = false, call, reload, onCheckConnection, onSetupPair, onFinished }) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const stepped = useRef(false);
  const [personName, setPersonName] = useState(() => data?.person?.name || '');
  const [botName, setBotName] = useState('Pipo');
  const [botColorHex, setBotColorHex] = useState('#34C9A8');
  const [pose, setPose] = useState('acenando');

  const init = data?.initiative || DEFAULT_INITIATIVE;
  const [morningOn, setMorningOn] = useState(Boolean(init.morningOn));
  const [roundsOn, setRoundsOn] = useState(Boolean(init.roundsOn));
  const [diaryOn, setDiaryOn] = useState(Boolean(init.diaryOn));
  const [quietOn, setQuietOn] = useState(Boolean(init.quietOn));
  const [quietStart, setQuietStart] = useState(init.quiet?.[0] || '22:00');
  const [quietEnd, setQuietEnd] = useState(init.quiet?.[1] || '07:00');
  const [editQuiet, setEditQuiet] = useState(false);
  const [initiativeMode, setInitiativeMode] = useState('default'); // 'default' | 'custom' | 'off'

  const [restoreOpen, setRestoreOpen] = useState(false);
  const [pairOpen, setPairOpen] = useState(false);
  const [backups, setBackups] = useState(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreNote, setRestoreNote] = useState('');

  const [notices, setNotices] = useState(null);
  const [listener, setListener] = useState(null);
  const [alive, setAlive] = useState(null);
  const [phoneCtrl, setPhoneCtrl] = useState(null);
  const [webNoticePerm, setWebNoticePerm] = useState(() => (typeof globalThis.Notification !== 'undefined' ? globalThis.Notification.permission : 'unsupported'));

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  const checkPerms = useCallback(() => {
    if (nativeAvailable && !desktop && !pwa) {
      botNotificationStatus().then(setNotices).catch(() => setNotices(null));
      if (!remote) {
        notificationAccess().then(setListener).catch(() => setListener(null));
        keepAliveStatus().then(setAlive).catch(() => setAlive(null));
        phoneAccess().then(setPhoneCtrl).catch(() => setPhoneCtrl(null));
      }
    } else if (typeof globalThis.Notification !== 'undefined') {
      setWebNoticePerm(globalThis.Notification.permission);
    }
  }, [remote]);

  useEffect(() => {
    if (step !== 4) return undefined;
    checkPerms();
    const sub = AppState?.addEventListener?.('change', state => { if (state === 'active') checkPerms(); });
    return () => sub?.remove?.();
  }, [step, checkPerms]);

  const go = next => {
    haptic();
    stepped.current = true;
    setError('');
    setDirection(next >= step ? 1 : -1);
    setStep(next);
  };

  const openRestore = async () => {
    setRestoreOpen(true); setRestoreNote(''); setBackups(null);
    try {
      const list = await call('backup.list', {});
      setBackups(Array.isArray(list) ? list : []);
    } catch (failure) {
      setBackups([]);
      setRestoreNote(failure?.message || 'Não consegui ler os backups.');
    }
  };

  const doRestore = async name => {
    if (restoreBusy) return;
    setRestoreBusy(true); setRestoreNote('');
    try {
      const snap = validateBackup(await call('backup.read', { name }));
      await call('backup.restore', { snapshot: snap });
      saveSeen(CHANGELOG[0].version);
      await reload();
      setRestoreOpen(false);
    } catch (failure) {
      setRestoreNote(failure?.message || 'Não consegui restaurar este backup.');
    } finally {
      setRestoreBusy(false);
    }
  };

  const finish = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true); setError('');
    try {
      const cleanPerson = personName.trim();
      if (cleanPerson && cleanPerson !== (data?.person?.name || '')) {
        await call('person.update', { name: cleanPerson });
      }
      if (initiativeMode === 'off') {
        await call('initiative.set', { morningOn: false, roundsOn: false, diaryOn: false, quietOn: false });
      } else if (initiativeMode === 'custom') {
        const patch = { morningOn, roundsOn, diaryOn, quietOn };
        if (TIME_RE.test(quietStart.trim()) && TIME_RE.test(quietEnd.trim()) && quietStart.trim() !== quietEnd.trim()) {
          patch.quiet = [quietStart.trim(), quietEnd.trim()];
        }
        await call('initiative.set', patch);
      }
      const cleanBot = botName.trim() || 'Pipo';
      const chief = await call('bot.create', {
        name: cleanBot,
        isChief: true,
        color: 'green',
        avatar: 'orbit',
        autonomy: 'ask',
        access: 'full',
        home: 'any',
        face: { seed: cleanBot, color: botColorHex }
      });
      saveSeen(CHANGELOG[0].version);
      haptic('confirm');
      await reload();
      onFinished?.(chief);
    } catch (failure) {
      setError(failure?.message || 'Não consegui preparar o seu Chefe. Tente novamente.');
      submitting.current = false;
      setSaving(false);
    }
  };

  const connectedProviders = [
    ...Object.entries(data?.connections || {}).filter(([, v]) => v?.loggedIn).map(([k]) => k),
    ...(data?.models || []).map(m => m.provider || 'codex'),
    ...(data?.nodes || []).filter(n => n.online).flatMap(n => Object.entries(n.connections || {}).filter(([, v]) => v?.loggedIn).map(([k]) => k))
  ].filter((value, index, list) => list.indexOf(value) === index);
  const anyAiConnected = connectedProviders.length > 0;
  const previewName = botName.trim() || 'Pipo';
  const previewBot = { name: previewName, face: { seed: previewName, color: botColorHex } };

  const validateAndAcceptInitiative = () => {
    if (quietOn && (!TIME_RE.test(quietStart.trim()) || !TIME_RE.test(quietEnd.trim()) || quietStart.trim() === quietEnd.trim())) {
      setError('Informe o horário de silêncio no formato HH:MM, com início diferente do fim.');
      return;
    }
    setInitiativeMode('custom');
    go(4);
  };

  const declineInitiative = () => {
    setInitiativeMode('off');
    go(4);
  };

  const showMobileFullPerms = nativeAvailable && !desktop && !pwa && !remote;
  const showMobileRemotePerms = nativeAvailable && !desktop && !pwa && remote;
  const noticesOk = Boolean(notices?.enabled && !notices?.channelBlocked);
  const aliveOk = Boolean(alive?.enabled && alive?.batteryUnrestricted && alive?.exactAlarms && !alive?.backgroundRestricted);
  const ctrlOk = Boolean(phoneCtrl?.enabled && phoneCtrl?.connected);
  const askNotifications = async () => {
    try {
      const res = await notificationPermission();
      const st = await botNotificationStatus().catch(() => null);
      if (res?.status !== 'granted' && (!st?.enabled || st?.channelBlocked)) {
        await openNotificationSettings().catch(() => {});
      }
    } catch {}
    checkPerms();
  };
  const permDone = (ok, title, onAllow) => ok
    ? <View style={s.permDone}><Icon name="check" size={18} color={C.accent} stroke={2.4} /><Text style={s.permDoneText}>Permitido</Text></View>
    : <Pressable accessibilityRole="button" accessibilityLabel={`Permitir ${title}`} onPress={onAllow} style={({ pressed }) => [s.permBtn, pressed && { opacity: 0.7 }]}><Text style={s.permBtnText}>Permitir</Text></Pressable>;

  const providerList = (desktop ? ['claude', 'codex', 'agy', 'opencode'] : ['claude', 'codex', 'agy']).filter(key => key !== 'opencode' || data?.connections?.[key]);
  const providerDetails = {
    claude: ['Claude', 'Use sua assinatura', '#E8A27C', 'C'],
    codex: ['ChatGPT', 'Pelo Codex', '#9FE3C4', 'G'],
    agy: ['Gemini', 'Pelo Antigravity', '#9CC2FF', 'A'],
    opencode: ['Outros modelos', 'opencode, no computador', '#C9B3FF', 'o']
  };

  const skipAction = step === 1 ? () => { if (!botName.trim()) setBotName('Pipo'); go(2); }
    : step === 2 ? () => go(3)
    : step === 3 ? () => { setInitiativeMode('default'); go(4); }
    : step === 4 ? finish
    : null;

  return <View style={s.screen}>
    <View style={s.column}>
      <View style={s.progressWrap} accessibilityLabel={`Passo ${step + 1} de ${ONBOARDING_STEPS.length}`}>
        {ONBOARDING_STEPS.map((label, index) => <View key={label} style={[s.progressBar, index <= step && s.progressDone]} />)}
      </View>

      {step > 0 ? <View style={s.top}>
        <RoundButton icon="back" label="Voltar" onPress={() => go(step - 1)} />
        <View style={{ flex: 1 }}>
          <Text style={s.topTitle} numberOfLines={1}>{step === 2 ? `Cérebro do ${previewName}` : ONBOARDING_STEPS[step]}</Text>
          <Text style={s.topSub}>Passo {step + 1} de {ONBOARDING_STEPS.length}</Text>
        </View>
        {skipAction && !(step === 2 && anyAiConnected)
          ? <Pressable accessibilityRole="button" accessibilityLabel="Pular" onPress={skipAction} style={({ pressed }) => [s.skipBtn, pressed && { opacity: 0.7 }]}>
              <Text style={s.skipText}>Pular</Text>
            </Pressable>
          : <View style={{ width: 46 }} />}
      </View> : null}

      <StepFrame step={step} direction={direction} firstFrame={!stepped.current}>
        {step === 0 ? <View style={{ flex: 1 }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={s.welcomeBody} showsVerticalScrollIndicator={false}>
            <Avatar bot={previewBot} size={desktop ? 210 : 240} mood="acenando" animated={false} />
            <Text style={s.welcomeTitle}>Oi! Eu sou o seu bot.</Text>
            <Text style={s.welcomeSub}>Eu converso, resolvo coisas no seu celular e no seu computador, e uso a IA que você quiser.</Text>
          </ScrollView>
          <View style={s.footer}>
            <Pill title="Começar" onPress={() => go(1)} />
            {!desktop && !remote ? <Pill ghost title="Já tenho um: restaurar" onPress={openRestore} />
              : desktop && !data?.sync?.peer && !data?.computer?.paired ? <Pill ghost title="Já tenho no celular: parear" onPress={() => setPairOpen(true)} /> : null}
          </View>
        </View> : null}

        {step === 1 ? <View style={{ flex: 1 }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={s.bodyCenter}>
              <Avatar bot={previewBot} size={desktop ? 176 : 200} mood={pose} animated={false} />
              <View style={s.swatches}>
                {FACE_COLORS.map(([hex, label]) => {
                  const on = botColorHex.toLowerCase() === hex.toLowerCase();
                  return <PressScale key={hex} accessibilityRole="radio" accessibilityLabel={`Cor ${label}`} accessibilityState={{ selected: on }}
                    onPress={() => { haptic(); setBotColorHex(hex); }} style={[s.swatchRing, on && { borderColor: C.accent }]}>
                    <Avatar bot={{ name: previewName, face: { seed: previewName, color: hex } }} size={46} head mood={pose} animated={false} />
                  </PressScale>;
                })}
              </View>
              <View style={s.poses}>
                {MASCOT_POSES.map(([key, label]) => {
                  const on = pose === key;
                  return <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Pose ${label}`} accessibilityState={{ selected: on }}
                    onPress={() => setPose(key)} style={({ pressed }) => [s.poseChip, on && s.poseChipOn, pressed && { opacity: 0.7 }]}>
                    <Text style={[s.poseText, on && s.poseTextOn]}>{label}</Text>
                  </Pressable>;
                })}
              </View>
            </View>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>Seu nome</Text>
              <TextInput accessibilityLabel="Seu nome" value={personName} onChangeText={setPersonName} maxLength={60}
                placeholder="Como quer ser chamado?" placeholderTextColor={C.faint} selectionColor={C.accent} style={s.input} />
            </View>
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>Nome do seu Chefe</Text>
              <TextInput accessibilityLabel="Nome do seu Chefe" value={botName} onChangeText={setBotName} maxLength={40}
                placeholder="Pipo" placeholderTextColor={C.faint} selectionColor={C.accent} style={s.input} />
            </View>
            <Note>Você pode trocar o nome e a cor depois no perfil.</Note>
          </ScrollView>
          <View style={s.footer}>
            <Pill title="Continuar" disabled={!botName.trim()} onPress={() => go(2)} />
          </View>
        </View> : null}

        {step === 2 ? <View style={{ flex: 1 }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={s.bodyCenter}>
              <Avatar bot={previewBot} size={96} head mood="pensando" animated={false} />
            </View>
            <Text style={s.subtitle}>
              {anyAiConnected
                ? 'Tudo pronto por aqui. Você já pode continuar ou adicionar outra conta.'
                : 'O bichinho é o mesmo. A IA é quem pensa por ele, e você pode trocar quando quiser.'}
            </Text>
            {anyAiConnected ? <View style={s.readyCard}>
              <Icon name="check" size={20} color={C.accent} stroke={2.4} />
              <Text style={s.readyText}>Pronto: {connectedProviders.map(key => PROVIDER_NAMES[key] || key).join(', ')} conectado.</Text>
            </View> : null}
            {nativeAvailable && !desktop && !remote && embeddedEnabled()
              ? <EmbeddedConnect connections={data?.connections} reload={reload} />
              : desktop && native?.ai
                ? <ComputerAis onChanged={reload} />
                : <Card>
                    {providerList.map((key, index) => {
                      const [title, sub, badgeBg, letter] = providerDetails[key];
                      const connected = connectedProviders.includes(key);
                      return <View key={key} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }, index > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
                        <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: badgeBg, alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ color: '#08110D', fontFamily: F.b, fontSize: 13 }}>{letter}</Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ color: C.text, fontFamily: F.s, fontSize: 15 }}>{title}</Text>
                          <Text style={{ color: C.muted, fontFamily: F.m, fontSize: 13 }}>{connected ? 'Conectado' : sub}</Text>
                        </View>
                        {connected ? <Icon name="check" size={20} color={C.accent} stroke={2.4} />
                          : <Text style={{ color: C.faint, fontFamily: F.s, fontSize: 13 }}>{remote ? 'No PC' : 'Desconectado'}</Text>}
                      </View>;
                    })}
                  </Card>}
            {!anyAiConnected && remote ? <Note>As IAs ficam no seu computador. Conecte uma por lá quando quiser conversar.</Note> : null}
            {!anyAiConnected && onCheckConnection ? <Pill ghost icon="refresh" title="Verificar novamente" onPress={onCheckConnection} /> : null}
          </ScrollView>
          <View style={s.footer}>
            {anyAiConnected
              ? <Pill title="Continuar" onPress={() => go(3)} />
              : <Pill ghost title="Conectar depois" onPress={() => go(3)} />}
          </View>
        </View> : null}

        {step === 3 ? <View style={{ flex: 1 }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={s.bodyCenter}>
              <Avatar bot={previewBot} size={96} head mood="acenando" animated={false} />
            </View>
            <Text style={s.subtitle}>Sem isso ele só responde. Com isso ele te avisa quando algo precisa de você.</Text>
            <Group rows={[
              { key: 'morning', icon: 'sun', title: 'Resumo da manhã', sub: `Todo dia às ${init.morning || '08:00'}`,
                end: <Switch accessibilityLabel="Resumo da manhã" value={morningOn} onValueChange={setMorningOn} trackColor={{ false: C.line2, true: C.accent + '88' }} thumbColor={morningOn ? C.accent : C.muted} /> },
              { key: 'rounds', icon: 'refresh', title: 'Rondas', sub: `Até ${(init.rounds || DEFAULT_INITIATIVE.rounds).length} por dia, só fala se houver novidade`,
                end: <Switch accessibilityLabel="Rondas" value={roundsOn} onValueChange={setRoundsOn} trackColor={{ false: C.line2, true: C.accent + '88' }} thumbColor={roundsOn ? C.accent : C.muted} /> },
              { key: 'diary', icon: 'moon', title: 'Resumo da noite', sub: `Às ${init.diary || '21:30'} · o que ficou para amanhã`,
                end: <Switch accessibilityLabel="Resumo da noite" value={diaryOn} onValueChange={setDiaryOn} trackColor={{ false: C.line2, true: C.accent + '88' }} thumbColor={diaryOn ? C.accent : C.muted} /> },
              { key: 'quiet', icon: 'bell', title: 'Silêncio', sub: quietOn ? `Das ${quietStart} às ${quietEnd}` : 'Desligado', onPress: () => setEditQuiet(value => !value) }
            ]} />
            {editQuiet ? <View style={s.quietEditor}>
              <View style={s.quietRow}>
                <Text style={{ flex: 1, color: C.text, fontFamily: F.s, fontSize: 14.5 }}>Pausar avisos à noite</Text>
                <Switch accessibilityLabel="Silêncio ligado" value={quietOn} onValueChange={setQuietOn} trackColor={{ false: C.line2, true: C.accent + '88' }} thumbColor={quietOn ? C.accent : C.muted} />
              </View>
              {quietOn ? <View style={s.quietRow}>
                <TextInput accessibilityLabel="Início do silêncio" value={quietStart} onChangeText={setQuietStart} placeholder="22:00" placeholderTextColor={C.faint} maxLength={5} style={s.quietInput} />
                <Text style={{ color: C.muted, fontFamily: F.m }}>até</Text>
                <TextInput accessibilityLabel="Fim do silêncio" value={quietEnd} onChangeText={setQuietEnd} placeholder="07:00" placeholderTextColor={C.faint} maxLength={5} style={s.quietInput} />
              </View> : null}
            </View> : null}
            <View style={s.infoCard}>
              <Icon name="shield" size={20} color={C.accent} />
              <Text style={s.infoText}>Na ronda ele só lê. Enviar, pagar ou apagar sempre pede sua aprovação.</Text>
            </View>
            {error ? <Text style={s.error}>{error}</Text> : null}
          </ScrollView>
          <View style={s.footer}>
            <Pill title="Ligar" onPress={validateAndAcceptInitiative} />
            <Pill ghost title="Agora não" onPress={declineInitiative} />
          </View>
        </View> : null}

        {step === 4 ? <View style={{ flex: 1 }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
            <Text style={[s.subtitle, { textAlign: 'left', paddingHorizontal: 4 }]}>Cada acesso é opcional e pode ser desligado depois.</Text>
            {showMobileFullPerms ? <Group rows={[
              { key: 'notices', icon: 'bell', title: 'Notificações', sub: 'Para ele te chamar',
                end: permDone(noticesOk, 'Notificações', askNotifications) },
              { key: 'listener', icon: 'mail', title: 'Ler notificações', sub: 'Para avisar de mensagens importantes',
                end: permDone(Boolean(listener), 'Ler notificações', () => openNotificationAccess().catch(() => {})) },
              { key: 'bg', icon: 'bolt', title: 'Rodar em segundo plano', sub: 'Sem isso o Android pode pausar as rondas',
                end: permDone(aliveOk, 'Rodar em segundo plano', async () => {
                  try {
                    if (!alive?.enabled) await setKeepAlive(true);
                    else if (!alive?.batteryUnrestricted) await openPowerSettings('battery');
                    else if (!alive?.exactAlarms) await openPowerSettings('exactAlarm');
                    else await openPowerSettings('details');
                  } catch {}
                  checkPerms();
                }) },
              { key: 'control', icon: 'phone', title: 'Controlar o celular', sub: 'Tocar e digitar por você',
                end: permDone(ctrlOk, 'Controlar o celular', () => openAccessibility().catch(() => {})) }
            ]} /> : showMobileRemotePerms ? <Group rows={[
              { key: 'notices', icon: 'bell', title: 'Notificações', sub: 'Para ele te chamar',
                end: permDone(noticesOk, 'Notificações', askNotifications) }
            ]} /> : <Group rows={[
              { key: 'web-notices', icon: 'bell', title: 'Notificações', sub: 'Para avisar quando um bot responder',
                end: webNoticePerm === 'granted'
                  ? <View style={s.permDone}><Icon name="check" size={18} color={C.accent} stroke={2.4} /><Text style={s.permDoneText}>Permitido</Text></View>
                  : webNoticePerm === 'denied'
                    ? <Text style={{ color: C.muted, fontFamily: F.m, fontSize: 13 }}>Bloqueado</Text>
                    : webNoticePerm === 'default' && typeof globalThis.Notification?.requestPermission === 'function'
                      ? <Pressable accessibilityRole="button" accessibilityLabel="Permitir Notificações" onPress={() => globalThis.Notification.requestPermission().then(setWebNoticePerm).catch(() => {})} style={s.permBtn}><Text style={s.permBtnText}>Permitir</Text></Pressable>
                      : <View style={s.permDone}><Icon name="check" size={18} color={C.accent} stroke={2.4} /><Text style={s.permDoneText}>Pronto</Text></View> }
            ]} />}
            {!showMobileFullPerms ? <View style={s.infoCard}>
              <Icon name="shield" size={20} color={C.accent} />
              <Text style={s.infoText}>{desktop ? 'No computador, os bots usam os arquivos e o navegador que você autorizar.' : remote ? 'As demais permissões ficam no seu computador.' : 'No navegador, você controla o que compartilha em cada conversa.'}</Text>
            </View> : null}
            {error ? <Text style={s.error}>{error}</Text> : null}
          </ScrollView>
          <View style={s.footer}>
            <Pill title={saving ? 'Preparando…' : 'Pronto'} disabled={saving} onPress={finish} />
          </View>
        </View> : null}
      </StepFrame>
    </View>

    <Modal visible={restoreOpen} transparent animationType="fade" onRequestClose={() => !restoreBusy && setRestoreOpen(false)}>
      <View style={styles.sheetBackdrop}>
        <View style={[styles.sheet, { maxWidth: 460, width: '100%', alignSelf: 'center' }]}>
          <View style={s.modalHead}>
            <Text style={s.modalTitle}>Restaurar uma cópia</Text>
            <RoundButton icon="close" label="Fechar" onPress={() => !restoreBusy && setRestoreOpen(false)} />
          </View>
          {backups === null ? <Note>Procurando cópias salvas…</Note>
            : backups.length ? <Group rows={backups.slice(0, 6).map(name => ({ key: name, icon: 'file', title: formatBackup(name), sub: 'Restaurar esta cópia', onPress: restoreBusy ? undefined : () => doRestore(name) }))} />
            : <Note>Nenhuma cópia salva neste aparelho ainda.</Note>}
          {restoreNote ? <Text style={[s.error, { marginTop: 10 }]}>{restoreNote}</Text> : null}
          {!backups?.length && onSetupPair ? <Pill ghost icon="laptop" title="Parear com o computador" onPress={() => { setRestoreOpen(false); onSetupPair(); }} style={{ marginTop: 12 }} /> : null}
        </View>
      </View>
    </Modal>

    <Modal visible={pairOpen} transparent animationType="fade" onRequestClose={() => setPairOpen(false)}>
      <View style={styles.sheetBackdrop}>
        <View style={[styles.sheet, { maxWidth: 480, width: '100%', alignSelf: 'center' }]}>
          <View style={s.modalHead}>
            <Text style={s.modalTitle}>Parear com o celular</Text>
            <RoundButton icon="close" label="Fechar" onPress={() => setPairOpen(false)} />
          </View>
          <ScrollView style={{ maxHeight: 520 }}><DesktopPair call={call} /></ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}
