import { useLayoutEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { DURATION, EASE, useReducedMotion } from './Motion';

const keyOf = row => row.key ?? row.title;
const timing = (value, toValue, end) => Animated.timing(value, {
  toValue, duration: DURATION.base, easing: EASE, useNativeDriver: true, isInteraction: false
}).start(end);

function MovingRow({ children, entering, leaving, still, onExit, onPosition }) {
  const offset = useRef(new Animated.Value(entering && !still ? 10 : 0)).current;
  const opacity = useRef(new Animated.Value(entering && !still ? 0 : 1)).current;
  const position = useRef(null);
  useLayoutEffect(() => {
    if (still) { opacity.setValue(1); offset.setValue(0); return; }
    if (leaving) {
      timing(offset, -8);
      timing(opacity, 0, ({ finished }) => { if (finished) onExit(); });
    } else if (entering || position.current !== null) {
      timing(opacity, 1);
      if (entering) timing(offset, 0);
    }
    return () => { opacity.stopAnimation(); offset.stopAnimation(); };
  }, [Boolean(leaving), still]);
  const layout = ({ nativeEvent: { layout } }) => {
    const previous = position.current;
    position.current = layout.y;
    onPosition(layout);
    if (still || previous === null || previous === layout.y) return;
    offset.setValue(previous - layout.y);
    timing(offset, 0);
  };
  return <View onLayout={leaving ? undefined : layout} pointerEvents={leaving ? 'none' : 'auto'}
    accessibilityElementsHidden={Boolean(leaving)} importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'}
    style={leaving ? { position: 'absolute', top: leaving.y, left: 0, right: 0, zIndex: 1 } : undefined}>
    <Animated.View style={{ opacity, transform: [{ translateY: offset }] }}>{children}</Animated.View>
  </View>;
}

export function MotionRows({ rows, render }) {
  const still = useReducedMotion();
  const last = useRef(rows);
  const [exits, setExits] = useState([]);
  const current = new Set(rows.map(keyOf));
  const previous = new Set(last.current.map(keyOf));
  const positions = useRef(new Map()).current;
  const removed = last.current.flatMap((row, index) => {
    const key = keyOf(row), position = positions.get(key);
    return position && !current.has(key) ? [{ row, index, key, y: position.y }] : [];
  });
  const exiting = still ? [] : [...exits.filter(item => !current.has(item.key)), ...removed];
  useLayoutEffect(() => {
    last.current = rows;
    if (still) for (const key of positions.keys()) { if (!current.has(key)) positions.delete(key); }
    if (removed.length || exiting.length !== exits.length) setExits(exiting);
  }, [rows, still]);
  const layers = [
    ...rows.map((row, index) => ({ row, index, key: keyOf(row) })),
    ...exiting.map(item => ({ ...item, leaving: item }))
  ];
  return <View collapsable={false} style={{ position: 'relative' }}>
    {layers.map(({ row, index, key, leaving }) => <MovingRow key={key} entering={!leaving && !previous.has(key)}
      leaving={leaving} still={still} onPosition={layout => positions.set(key, layout)}
      onExit={() => { positions.delete(key); setExits(old => old.filter(exit => exit.key !== key)); }}>
      {render(row, index)}
    </MovingRow>)}
  </View>;
}
