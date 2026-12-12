import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, Text, View } from 'react-native';
import { C, F, Icon, themed } from '../theme';
import { TOP } from '../styles';
import { column, desktop } from '../desktop';
import { RoundButton } from './kit';
import BotAvatar from '../BotAvatar';

const WEIGHTS = [0.24, 0.46, 0.76, 0.4, 1, 0.6, 0.86, 0.34, 0.66, 0.28];

const s = themed(() => ({
  screen: { flex: 1, backgroundColor: C.bg },
  inner: { flex: 1, ...(desktop ? { ...column, width: '100%' } : {}) },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: desktop ? 18 : TOP + 10, paddingBottom: 10, paddingHorizontal: 18 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, paddingHorizontal: 28 },
  headline: { color: C.text, fontFamily: F.b, fontSize: 22, textAlign: 'center' },
  wave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 70 },
  bar: { width: 6, borderRadius: 3, backgroundColor: C.accent },
  transcript: { color: C.muted, fontFamily: F.m, fontSize: 16, lineHeight: 23, textAlign: 'center', maxWidth: 360 },
  transcriptActive: { color: C.text2 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 34, paddingBottom: 34 },
  sendBtn: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent },
  disabled: { opacity: 0.4 }
}));

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches));
  useEffect(() => {
    let alive = true;
    AccessibilityInfo?.isReduceMotionEnabled?.().then(v => { if (alive) setReduced(Boolean(v)); }).catch(() => {});
    const sub = AccessibilityInfo?.addEventListener?.('reduceMotionChanged', v => { if (alive) setReduced(Boolean(v)); });
    return () => { alive = false; sub?.remove?.(); };
  }, []);
  return reduced;
}

/**
 * Full-screen voice capture modal (maquete 12): big mascot listening, audio waveform,
 * live transcript appearing, and send / edit-in-box / cancel controls.
 */
export function VoiceSheet({ voice, bot, label, onEdit, onSend, onCancel }) {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState(0);
  const pulse = useRef(new Animated.Value(0)).current;
  const busy = Boolean(voice?.busy);

  useEffect(() => {
    if (!voice || reduced) return undefined;
    const timer = setInterval(() => setPhase(value => (value + 1) % 1000), 140);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin || (x => x)), useNativeDriver: true, isInteraction: false }),
      Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin || (x => x)), useNativeDriver: true, isInteraction: false })
    ]));
    loop.start();
    return () => { clearInterval(timer); loop.stop(); };
  }, [Boolean(voice), reduced]);

  const rawLevel = Math.max(0.18, Math.min(1, voice?.level || 0.35));

  return <Modal visible={Boolean(voice)} animationType="fade" onRequestClose={onCancel}>
    <View style={s.screen}>
      <View style={s.inner}>
        <View style={s.top}>
          <RoundButton icon="close" label="Cancelar ditado" onPress={onCancel} />
          <View style={{ flex: 1 }} />
          <View style={{ width: 46 }} />
        </View>

        <View style={s.center}>
          <Animated.View style={!reduced && !busy ? { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) }] } : undefined}>
            <BotAvatar bot={bot || { name: 'MyBots' }} size={desktop ? 210 : 250} state={busy ? 'working' : 'idle'} animated />
          </Animated.View>
          <Text style={s.headline}>{busy ? 'Transcrevendo…' : 'Estou ouvindo…'}</Text>
          <View accessible accessibilityLabel="Onda de áudio" style={s.wave}>
            {WEIGHTS.map((weight, idx) => {
              const ripple = reduced || busy ? 0.72 : 0.55 + 0.45 * Math.abs(Math.sin(phase * 0.45 + idx * 0.7));
              const height = Math.round(12 + 48 * weight * rawLevel * ripple);
              return <View key={idx} style={[s.bar, { height }]} />;
            })}
          </View>
          <Text style={[s.transcript, voice?.text && s.transcriptActive]} numberOfLines={5}>
            {voice?.text ? `“${voice.text}”` : label}
          </Text>
        </View>

        <View style={s.controls}>
          <RoundButton icon="edit" label="Colocar texto na caixa" onPress={busy ? undefined : onEdit} />
          <Pressable accessibilityRole="button" accessibilityLabel="Enviar mensagem por voz" disabled={busy} onPress={onSend}
            style={({ pressed }) => [s.sendBtn, busy && s.disabled, pressed && { opacity: 0.75 }]}>
            <Icon name="send" size={22} color={C.accentInk} stroke={2.4} />
          </Pressable>
          <RoundButton icon="close" label="Encerrar ditado" onPress={onCancel} />
        </View>
      </View>
    </View>
  </Modal>;
}
