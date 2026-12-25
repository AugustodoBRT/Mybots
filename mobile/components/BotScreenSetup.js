import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { C, F } from '../theme';
import { botScreenOpen, botScreenPair, botScreenStart, botScreenStatus, botScreenStop, notificationPermission } from '../native';
import { BottomSheet } from './BottomSheet';
import { Note, Pill, RoundButton, Row } from './kit';

const PAIR_INSTRUCTIONS = 'Toque em “Parear o dispositivo com um código” e digite os seis números no aviso do MyBots.';

export function botScreenStep(status, error = '') {
  if (!status) return { text: error || 'Carregando…', action: error ? 'refresh' : null, button: 'Tentar de novo' };
  if (!status.supported) return { text: 'Disponível a partir do Android 14.' };
  if (status.running) return {
    text: 'Os bots agora têm uma tela só deles.',
    action: 'stop', button: 'Desligar',
    detail: 'Quando o celular reiniciar, a tela volta ao se conectar a uma rede Wi-Fi já permitida.',
  };
  if (!status.developer) return { part: 1,
    text: status.xiaomi ? 'Toque sete vezes em “Versão do HyperOS” ou “Versão do MIUI”.' : 'Toque sete vezes em “Número da versão” para liberar as Opções do desenvolvedor.',
    action: 'about', button: 'Abrir informações do celular',
  };
  if (!status.wifi) return { part: 2, text: 'Conecte o celular a uma rede Wi-Fi.', action: 'wifi', button: 'Abrir Wi-Fi' };
  if (!status.wireless) return { part: 2,
    text: 'Ligue a Depuração sem fio e marque “Sempre permitir nesta rede”.',
    action: 'developer', button: 'Abrir Opções do desenvolvedor',
  };
  if (status.pairing) return { part: 3, text: PAIR_INSTRUCTIONS, action: 'developer', button: 'Voltar à Depuração sem fio' };
  if (status.paired && !/recusou a chave/.test(error || status.message || '')) {
    return { text: 'Pareamento salvo. Ligue a tela dos bots quando quiser.', action: 'start', button: 'Ligar' };
  }
  if (!status.notices) return { part: 3, text: 'Libere as notificações do MyBots para responder com o código do Android.', action: 'notices', button: 'Liberar notificações' };
  return { part: 3, text: PAIR_INSTRUCTIONS, action: 'pair', button: 'Parear' };
}

export default function BotScreenSetup() {
  const [status, setStatus] = useState(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++request.current;
    try {
      const next = await botScreenStatus();
      if (id === request.current) setStatus(next);
    } catch {
      if (id === request.current) setError('Não consegui conferir as configurações. Tente de novo.');
    }
  }, []);
  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') { setError(''); void refresh(); } });
    return () => { subscription.remove(); request.current++; };
  }, [refresh]);
  useEffect(() => {
    if (!visible || !status?.pairing) return undefined;
    const interval = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, 1000);
    return () => clearInterval(interval);
  }, [visible, status?.pairing, refresh]);

  const step = botScreenStep(status, error);
  const act = async () => {
    setError('');
    setBusy(true);
    try {
      switch (step.action) {
        case 'refresh': break;
        case 'pair': await botScreenPair(); await botScreenOpen('developer'); break;
        case 'start': await botScreenStart(); break;
        case 'stop': await botScreenStop(); break;
        case 'notices': {
          await notificationPermission();
          if (!(await botScreenStatus()).notices) await botScreenOpen('notices');
          break;
        }
        default: await botScreenOpen(step.action);
      }
    } catch (failure) {
      setError(failure.message || 'Não consegui concluir. Tente de novo.');
    } finally {
      await refresh();
      setBusy(false);
    }
  };

  if (!status?.supported && !error) return null;
  const notice = error || (!status?.running && status?.message !== 'Pronto! Pode voltar ao MyBots.' ? status?.message : null);
  return <>
    <Row first flat icon="phone" title="Tela só dos bots" sub={status?.running ? 'Ligada' : 'O bot usa outros apps sem ocupar a sua tela'} onPress={() => { setVisible(true); void refresh(); }} />
    <BottomSheet visible={visible} onClose={() => setVisible(false)}>
      <View style={{ gap: 14, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontFamily: F.b, fontSize: 22, flex: 1 }}>Tela só dos bots</Text>
          <RoundButton icon="close" label="Fechar" onPress={() => setVisible(false)} />
        </View>
        {!status?.running ? <Text style={{ color: C.muted, fontFamily: F.m, lineHeight: 20 }}>O bot trabalha numa tela separada e você continua usando o celular. A tela usa um recurso de desenvolvedor do Android que você pode desligar quando quiser.</Text> : null}
        {step.part ? <Text style={{ color: C.muted, fontFamily: F.s, fontSize: 13 }}>Passo {step.part} de 3</Text> : null}
        <Text accessibilityLiveRegion="polite" style={{ color: C.text, fontFamily: F.s, fontSize: 16, lineHeight: 23 }}>{step.text}</Text>
        {notice ? <Text accessibilityRole="alert" style={{ color: C.red, fontFamily: F.m }}>{notice}</Text> : null}
        {step.action ? <Pill title={busy ? 'Aguarde…' : step.button} onPress={act} disabled={busy} /> : null}
        {step.detail ? <Note>{step.detail}</Note> : null}
      </View>
    </BottomSheet>
  </>;
}
