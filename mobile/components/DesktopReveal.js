import { useEffect, useLayoutEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';

const prefersReduced = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// Animate layout itself, so the conversation moves with the panel. Closed panels
// unmount their controls immediately and cannot retain keyboard focus.
// Width changes from window resizing snap immediately without animating so the panel never jumps.
export function DesktopReveal({ open, width = 320, children }) {
  const progress = useRef(new Animated.Value(open ? width : 0)).current;
  const lastOpen = useRef(open);
  useLayoutEffect(() => {
    if (lastOpen.current === open) {
      progress.setValue(open ? width : 0);
      return undefined;
    }
    lastOpen.current = open;
    const motion = Animated.timing(progress, {
      toValue: open ? width : 0,
      duration: prefersReduced() ? 0 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false
    });
    motion.start();
    return () => motion.stop();
  }, [open, width, progress]);
  return <Animated.View style={{ width: progress, overflow: 'hidden', flexShrink: 0 }}>
    {open ? <View style={{ width, flex: 1 }}>{children}</View> : null}
  </Animated.View>;
}

/** Short 180 ms fade + subtle lift when switching areas or conversations on desktop. */
export function DesktopAreaFade({ areaKey, children }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const shift = useRef(new Animated.Value(0)).current;
  const last = useRef(areaKey);
  useEffect(() => {
    if (last.current === areaKey) return undefined;
    last.current = areaKey;
    if (prefersReduced()) {
      opacity.setValue(1);
      shift.setValue(0);
      return undefined;
    }
    opacity.setValue(0.35);
    shift.setValue(6);
    const motion = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.timing(shift, { toValue: 0, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: false })
    ]);
    motion.start();
    return () => motion.stop();
  }, [areaKey, opacity, shift]);
  return <Animated.View style={{ flex: 1, minWidth: 0, opacity, transform: [{ translateY: shift }] }}>{children}</Animated.View>;
}
