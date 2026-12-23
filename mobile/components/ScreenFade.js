import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Animated, PanResponder, View, useWindowDimensions } from 'react-native';
import { C } from '../theme';
import { DURATION, EASE, useReducedMotion } from './Motion';

const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 };
const EdgeBack = createContext(null);

export function useEdgeBack(onBack, nested = false) {
  const register = useContext(EdgeBack);
  const action = useRef(onBack);
  action.current = onBack;
  const enabled = Boolean(onBack);
  useLayoutEffect(() => {
    if (register && enabled) return register({ back: () => action.current?.(), nested });
  }, [register, enabled, nested]);
}

export function startsEdgeBack({ x0, dx, dy, numberActiveTouches }) {
  return x0 <= 28 && numberActiveTouches === 1 && dx > 9 && dx > Math.abs(dy) * 1.7;
}

export function ScreenFade({ screen, order = 0, tabs = 4, onBack, fallback, children }) {
  useEdgeBack(order >= tabs ? onBack : undefined, true);
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const last = useRef(null);
  const trail = useRef([]);
  const local = useRef(null);
  const [gesture, setGesture] = useState(false);
  const [outgoing, setOutgoing] = useState(null);
  const transition = useRef(null);
  const skipNext = useRef(false);
  const latest = useRef({});
  const register = useRef(callback => {
    local.current = callback;
    return () => { if (local.current === callback) local.current = null; };
  }).current;
  const current = { screen, order, children };
  let leaving = outgoing?.leaving;
  if (last.current && last.current.screen !== screen) {
    const before = last.current;
    const earlier = trail.current.findIndex(page => page.screen === screen);
    const back = before.order > order || earlier >= 0;
    const deep = order >= tabs || before.order >= tabs;
    if (order < tabs) trail.current = [];
    else if (earlier >= 0) trail.current = trail.current.slice(0, earlier);
    else if (!back) trail.current = [...trail.current, before].slice(-4);
    leaving = still || skipNext.current ? null : before;
    if (leaving) progress.setValue(0);
    transition.current = { screen, back, deep, leaving };
  }
  last.current = current;
  latest.current = { width, still, onBack, gesture, deep: order >= tabs, fallback, animating: Boolean(leaving) };

  const move = (value, toValue, duration, end) =>
    Animated.timing(value, { toValue, duration, easing: EASE, useNativeDriver: true, isInteraction: false }).start(end);
  useLayoutEffect(() => {
    const next = transition.current;
    if (!next || next.screen !== screen) return;
    transition.current = null;
    skipNext.current = false;
    setOutgoing(next.leaving ? next : null);
    if (!next.leaving) return;
    move(progress, 1, DURATION.base, ({ finished }) => { if (finished) setOutgoing(null); });
    return () => progress.stopAnimation();
  }, [screen]);
  useLayoutEffect(() => {
    if (!still) return;
    drag.stopAnimation(); drag.setValue(0); setGesture(false); setOutgoing(null);
  }, [still]);

  const pan = useRef(null);
  if (!pan.current) {
    const cancel = () => move(drag, 0, DURATION.quick, ({ finished }) => { if (finished) setGesture(false); });
    pan.current = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, movement) => {
        const now = latest.current;
        return now.deep && now.onBack && !local.current?.nested && !now.still && !now.gesture && !now.animating && startsEdgeBack(movement);
      },
      onPanResponderGrant: () => { drag.setValue(0); setGesture(true); },
      onPanResponderMove: (_, { dx }) => drag.setValue(Math.max(0, Math.min(1, dx / latest.current.width))),
      onPanResponderRelease: (_, { dx, vx }) => {
        const { width, onBack } = latest.current;
        const action = local.current?.back || onBack;
        if (!action || (dx < width * 0.32 && !(dx > 26 && vx > 0.55))) { cancel(); return; }
        const from = last.current.screen;
        move(drag, 1, DURATION.quick, ({ finished }) => {
          if (!finished) return;
          skipNext.current = true;
          action();
          setGesture(false);
          requestAnimationFrame(() => {
            if (last.current.screen === from) skipNext.current = false;
            drag.setValue(0);
          });
        });
      },
      onPanResponderTerminate: cancel
    });
  }

  const animation = transition.current ?? outgoing;
  const previous = animation?.leaving;
  const behind = gesture && (trail.current.at(-1) || fallback);
  const between = (from, to) => progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const under = () => {
    if (!animation) return null;
    if (animation.deep) {
      if (animation.back) return { zIndex: 2, transform: [{ translateX: between(0, width) }] };
      return { zIndex: 1, opacity: between(1, 0.58), transform: [{ translateX: between(0, -width * 0.23) }] };
    }
    return { opacity: between(1, 0), transform: [{ translateX: between(0, (animation.back ? 1 : -1) * width * 0.14) }] };
  };
  const front = () => {
    if (gesture) return { zIndex: 2, transform: [{ translateX: drag.interpolate({ inputRange: [0, 1], outputRange: [0, width] }) }] };
    if (!previous || still) return null;
    if (animation.deep) return animation.back
      ? { opacity: between(0.58, 1), transform: [{ translateX: between(-width * 0.23, 0) }] }
      : { zIndex: 2, transform: [{ translateX: between(width, 0) }] };
    return { zIndex: 1, opacity: progress, transform: [{ translateX: between((animation.back ? -1 : 1) * width * 0.14, 0) }] };
  };

  return <View {...pan.current.panHandlers} style={{ flex: 1, overflow: 'hidden', backgroundColor: C.bg }}>
    {behind && behind.screen !== screen && !previous ? <Animated.View key={behind.screen} pointerEvents="none" importantForAccessibility="no-hide-descendants" aria-hidden
      style={[fill, { backgroundColor: C.bg, transform: [{ translateX: drag.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.23, 0] }) }] }]}><EdgeBack.Provider value={null}>{behind.children}</EdgeBack.Provider></Animated.View> : null}
    {previous && previous.screen !== screen && !still ? <Animated.View key={previous.screen} pointerEvents="none" importantForAccessibility="no-hide-descendants" aria-hidden
      style={[fill, { backgroundColor: C.bg }, under()]}><EdgeBack.Provider value={null}>{previous.children}</EdgeBack.Provider></Animated.View> : null}
    <Animated.View key={screen} style={[fill, { backgroundColor: C.bg }, front()]}>
      <EdgeBack.Provider value={register}>{children}</EdgeBack.Provider>
    </Animated.View>
  </View>;
}
