import { useEffect, useRef, useState } from 'react';
import { AppState, Image, Platform, Text, View } from 'react-native';
import { C, F, themed } from '../theme';
import { BottomSheet } from './BottomSheet';
import { Note, Pill, RoundButton } from './kit';

const FRAME_INTERVAL = 350;
const SKIPPED = Symbol();
let framePending = false;
let nextFrameAt = 0;

// A view can unmount while its last RPC is still in flight.
async function readPhoneFrame({ call, botId }) {
  const now = Date.now();
  if (framePending || now < nextFrameAt) return SKIPPED;
  framePending = true;
  nextFrameAt = now + FRAME_INTERVAL;
  try { return await call('phone.frame', { botId }); }
  finally { framePending = false; }
}

const s = themed(() => ({
  body: { flex: 1, gap: 12, paddingHorizontal: 16, paddingBottom: 20, width: '100%', maxWidth: 660, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, color: C.text, fontFamily: F.b, fontSize: 20 },
  stage: { flex: 1, minHeight: 100, borderRadius: 18, backgroundColor: C.surface, overflow: 'hidden', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  error: { color: C.red, fontFamily: F.m },
}));

export function phoneFramePoller({ read, show, fail, delay = FRAME_INTERVAL }) {
  let active = false;
  let pending = false;
  let version = 0;
  let timer;
  let nextAt = 0;

  const schedule = () => {
    if (!active || pending || timer !== undefined) return;
    timer = setTimeout(tick, Math.max(0, nextAt - Date.now()));
  };
  const tick = async () => {
    timer = undefined;
    if (!active || pending) return;
    pending = true;
    nextAt = Date.now() + delay;
    const requested = version;
    try {
      const frame = await read();
      if (active && requested === version && frame !== SKIPPED) show(frame?.own ? frame : null);
    } catch (error) {
      if (active && requested === version) fail(error);
    } finally {
      pending = false;
      schedule();
    }
  };
  return visible => {
    if (visible === active) return;
    active = visible;
    version++;
    clearTimeout(timer);
    timer = undefined;
    schedule();
  };
}

export default function PhoneLive({ bot, visible, phone, call, onClose, onStop, onControl }) {
  const [frame, setFrame] = useState(null);
  const [frameError, setFrameError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const current = useRef(null);
  current.current = { call, botId: bot.id };
  const poll = useRef(null);
  if (!poll.current) poll.current = phoneFramePoller({
    read: () => readPhoneFrame(current.current),
    show: next => { setFrame(next); setFrameError(''); },
    fail: () => { setFrame(null); setFrameError('Não consegui ver a tela dos bots.'); },
  });
  useEffect(() => {
    const doc = globalThis.document;
    let state = AppState.currentState;
    const sync = () => poll.current(visible && Boolean(phone.own) && (state === 'active' || state == null) && !doc?.hidden);
    const app = AppState.addEventListener('change', next => { state = next; sync(); });
    // Opening the Android notification shade does not change AppState.
    const blur = Platform.OS === 'android' ? AppState.addEventListener('blur', () => poll.current(false)) : null;
    const focus = Platform.OS === 'android' ? AppState.addEventListener('focus', sync) : null;
    doc?.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      poll.current(false);
      app?.remove();
      blur?.remove();
      focus?.remove();
      doc?.removeEventListener('visibilitychange', sync);
    };
  }, [visible, phone.own, bot.id]);

  const mine = phone.controller?.botId === bot.id;
  const needsHelp = Boolean(phone.help?.[bot.id]);
  const person = phone.control === 'person';
  const act = async action => {
    setBusy(true);
    setActionError('');
    try { await action(); } catch { setActionError('Não consegui mudar o controle da tela. Tente de novo.'); }
    finally { setBusy(false); }
  };

  return <BottomSheet visible={visible && phone.own === true} onClose={onClose} fullScreen>
    <View style={s.body}>
      <View style={s.top}>
        <Text accessibilityRole="header" style={s.title} numberOfLines={1}>Tela de {bot.name}</Text>
        <RoundButton icon="close" label="Fechar tela do bot" onPress={onClose} />
      </View>
      <View style={s.stage}>
        {frame?.image ? <Image accessibilityLabel={frame.app ? `Tela de ${frame.app}` : 'Tela do bot'} source={{ uri: `data:image/jpeg;base64,${frame.image}` }}
          resizeMode="contain" style={{ width: '100%', height: '100%' }} /> : <Note>{frameError || 'Aguardando a tela do bot…'}</Note>}
      </View>
      {person ? <Note>O bot espera você devolver o controle.</Note> : null}
      {actionError ? <Text accessibilityRole="alert" style={s.error}>{actionError}</Text> : null}
      <View style={s.actions}>
        {mine && onStop ? <Pill title="Parar" icon="stop" ghost color={C.red} disabled={busy} onPress={() => act(onStop)} /> : null}
        {onControl && (mine || person || needsHelp) ? <Pill title={person ? 'Devolver' : 'Assumir'} disabled={busy}
          onPress={() => act(() => onControl(person ? 'bot' : 'person'))} /> : null}
      </View>
    </View>
  </BottomSheet>;
}
