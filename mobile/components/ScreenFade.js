import { useLayoutEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { EASE, reducedMotion } from './Motion';

/**
 * Slides and fades the new screen in when the phone changes screen. The children are not remounted by this. `order` is the place
 * of the screen (the tabs from left to right, deeper screens after them): going to a place on the left slides in from the left.
 */
export function ScreenFade({ screen, order = 0, children }) {
  const progress = useRef(new Animated.Value(1)).current;
  const seen = useRef(screen), seenOrder = useRef(order), side = useRef(1), mounted = useRef(false);
  // Decided while drawing the new screen, so its first frame already starts on the right side.
  if (seen.current !== screen) { side.current = order < seenOrder.current ? -1 : 1; seen.current = screen; seenOrder.current = order; }
  useLayoutEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    if (reducedMotion()) return;
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: 240, easing: EASE, useNativeDriver: true }).start();
  }, [screen, progress]);
  return <Animated.View style={{ flex: 1, opacity: progress, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [16 * side.current, 0] }) }] }}>{children}</Animated.View>;
}
