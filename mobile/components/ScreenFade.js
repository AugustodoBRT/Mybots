import { useLayoutEffect, useRef, useState } from 'react';
import { Animated, View, useWindowDimensions } from 'react-native';
import { C } from '../theme';
import { reducedMotion } from './Motion';

const MOVE = { stiffness: 300, damping: 34, mass: 0.9, overshootClamping: true, restDisplacementThreshold: 0.002, restSpeedThreshold: 0.01, useNativeDriver: true };
const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 };

/**
 * The phone's screens as places next to each other. A deeper screen (order above the tabs) comes over the old one from the right,
 * pushing it a little to the left, and going back undoes it; between tabs both move together, a shorter way. The old screen stays
 * drawn, frozen, only until the movement ends. `order` is the place of the screen: the tabs from left to right, deeper ones after.
 */
export function ScreenFade({ screen, order = 0, tabs = 4, children }) {
  const { width } = useWindowDimensions();
  const progress = useRef(new Animated.Value(1)).current;
  const last = useRef({ screen, order, children });
  const [old, setOld] = useState(null);
  const motion = useRef(null);
  // Decided while drawing the new screen, so its first frame already starts in the right place.
  let leaving = old;
  if (last.current.screen !== screen) {
    const before = last.current;
    motion.current = { from: before.screen, to: screen, back: order < before.order, deep: order >= tabs || before.order >= tabs };
    leaving = reducedMotion() ? null : { screen: before.screen, children: before.children };
    if (leaving) progress.setValue(0);
  }
  last.current = { screen, order, children };
  useLayoutEffect(() => {
    if (!motion.current || motion.current.to !== screen || motion.current.done) return undefined;
    motion.current.done = true;
    if (!leaving) { progress.setValue(1); setOld(null); return undefined; }
    setOld(leaving);
    const move = Animated.spring(progress, { ...MOVE, toValue: 1 });
    move.start(({ finished }) => { if (finished) setOld(null); });
    return undefined;
  }, [screen]);
  const { back, deep } = motion.current || {};
  const between = (from, to) => progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const near = deep ? width * 0.28 : width * 0.16;
  const style = entering => {
    if (!leaving) return null;
    if (deep) {
      // The deeper of the two travels the whole width, on top; the other one waits a little behind, darker.
      const above = entering !== Boolean(back);
      if (above) return { zIndex: 2, transform: [{ translateX: entering ? between(width, 0) : between(0, width) }] };
      return { zIndex: 1, opacity: entering ? between(0.5, 1) : between(1, 0.5), transform: [{ translateX: entering ? between(-near, 0) : between(0, -near) }] };
    }
    const side = back ? -1 : 1;
    return { zIndex: entering ? 2 : 1, opacity: entering ? progress : between(1, 0), transform: [{ translateX: entering ? between(near * side, 0) : between(0, -near * side) }] };
  };
  const layers = [...(leaving && leaving.screen !== screen ? [{ ...leaving, entering: false }] : []), { screen, children, entering: true }];
  return <View style={{ flex: 1, overflow: 'hidden', backgroundColor: C.bg }}>
    {layers.map(layer => <Animated.View key={layer.screen} pointerEvents={layer.entering ? 'auto' : 'none'} aria-hidden={layer.entering ? undefined : true}
      importantForAccessibility={layer.entering ? 'auto' : 'no-hide-descendants'} style={[fill, { backgroundColor: C.bg }, style(layer.entering)]}>{layer.children}</Animated.View>)}
  </View>;
}
