import { useRef, useState } from 'react';
import { View } from 'react-native';
import { C, Icon } from '../theme';
import { PressScale, haptic } from './Motion';

export function CompletionButton({ title, onComplete, disabled, tone = C.muted }) {
  const [checked, setChecked] = useState(false);
  const pending = useRef(false);
  const complete = async () => {
    if (pending.current) return;
    pending.current = true;
    setChecked(true);
    haptic('confirm');
    try { if (await onComplete() !== false) return; }
    catch { /* The parent reports the failure. */ }
    pending.current = false;
    setChecked(false);
  };
  return <PressScale accessibilityRole="checkbox" accessibilityLabel={`Concluir ${title}`}
    accessibilityState={{ checked, disabled: Boolean(checked || disabled) }} disabled={checked || disabled} onPress={complete}
    style={{ width: 56, minHeight: 56, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: checked ? C.accent : tone,
      backgroundColor: checked ? C.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      {checked ? <Icon name="check" size={16} color={C.accentInk} /> : null}
    </View>
  </PressScale>;
}
