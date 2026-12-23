import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { styles, TOP } from '../styles';
import { C } from '../theme';
import { DURATION, EASE, useReducedMotion } from './Motion';

export function sheetShouldClose(distance, velocity) {
  return distance > 110 || (distance > 24 && velocity > 0.65);
}

// The grip owns the gesture, leaving the sheet's scroll view, fields and sliders free.
export function BottomSheet({ visible, onClose, onBack = onClose, children, style, backdropStyle, onDismiss, dismissible = true, fullScreen = false }) {
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const y = useRef(new Animated.Value(height)).current;
  const deadline = useRef(null);
  const saved = useRef(children);
  if (visible) saved.current = children;
  const latest = useRef({}); latest.current = { onClose, onDismiss, dismissible, reduced, visible };
  const finish = () => {
    saved.current = null;
    setMounted(false);
    latest.current.onDismiss?.();
  };
  const stop = () => { clearTimeout(deadline.current); y.stopAnimation(); };
  const run = (toValue, duration, end) => Animated.timing(y, { toValue, duration, easing: EASE, useNativeDriver: true, isInteraction: false }).start(end);
  const spring = () => Animated.spring(y, { toValue: 0, stiffness: 510, damping: 40, mass: 0.72,
    overshootClamping: true, restSpeedThreshold: 8, restDisplacementThreshold: 0.5, useNativeDriver: true }).start();
  useEffect(() => {
    if (!visible && !mounted) return;
    if (reduced) {
      y.setValue(visible ? 0 : height);
      if (!visible) finish();
      else setMounted(true);
      return;
    }
    if (visible) {
      if (!mounted) y.setValue(height);
      setMounted(true);
      spring();
      deadline.current = setTimeout(() => { y.stopAnimation(); y.setValue(0); }, 320);
      return stop;
    }
    run(height, DURATION.base, ({ finished }) => {
      if (finished) finish();
    });
    return () => y.stopAnimation();
  }, [visible, reduced, height]);

  const drag = useRef(null);
  if (!drag.current) {
    drag.current = PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy, numberActiveTouches }) => latest.current.visible &&
        latest.current.dismissible && !latest.current.reduced && numberActiveTouches === 1 && dy > 6 && dy > Math.abs(dx),
      onPanResponderGrant: stop,
      onPanResponderMove: (_, { dy }) => y.setValue(Math.max(0, dy)),
      onPanResponderRelease: (_, { dy, vy }) => {
        if (latest.current.dismissible && sheetShouldClose(dy, vy)) latest.current.onClose();
        else run(0, DURATION.quick);
      },
      onPanResponderTerminate: () => run(0, DURATION.quick)
    });
  }
  const shade = y.interpolate({ inputRange: [0, Math.min(height, 440), Math.max(height, 441)], outputRange: [0.67, 0.14, 0], extrapolate: 'clamp' });
  if (!visible && !mounted) return null;
  return <Modal transparent visible={Boolean(visible || mounted)} animationType="none" onRequestClose={visible && dismissible ? onBack : () => {}}>
    <View style={[{ flex: 1, justifyContent: 'flex-end' }, backdropStyle]} pointerEvents={visible ? 'auto' : 'none'}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: '#000000', opacity: shade }]} />
      <Pressable accessible={false} style={StyleSheet.absoluteFillObject} onPress={dismissible && visible ? onClose : undefined} />
      <Animated.View accessibilityViewIsModal style={[styles.sheet, fullScreen && { height: '100%', maxHeight: '100%', paddingHorizontal: 0, paddingBottom: 0, paddingTop: TOP, backgroundColor: C.bg }, style, { transform: [{ translateY: y }] }]}>
        <View {...drag.current.panHandlers} style={{ height: 32, justifyContent: 'center', alignItems: 'center', marginTop: fullScreen ? 0 : -10 }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: C.line2 }} />
        </View>
        {saved.current}
      </Animated.View>
    </View>
  </Modal>;
}
