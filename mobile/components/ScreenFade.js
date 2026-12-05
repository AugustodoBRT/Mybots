import { useEffect, useLayoutEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

/** Slides and fades the new screen in when the phone changes screen. The children are not remounted by this. */
export function ScreenFade({ screen, children }) {
  const progress = useRef(new Animated.Value(1)).current;
  const last = useRef(screen), still = useRef(false);
  useEffect(() => { AccessibilityInfo?.isReduceMotionEnabled?.().then(value => { still.current = value; }).catch(() => {}); }, []);
  useLayoutEffect(() => {
    if (last.current === screen) return;
    last.current = screen;
    if (still.current) return;
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [screen, progress]);
  return <Animated.View style={{ flex: 1, opacity: progress, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }}>{children}</Animated.View>;
}
