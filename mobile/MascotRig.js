import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { BOX, RIG } from './assets/mascot/rig';
import { HEAD } from './assets/mascot';

// The mascot moved piece by piece: the pictures of assets/mascot/rig (head without a face, body, arms, hands) with the face drawn
// here, so it breathes, blinks, looks around, waves an arm, types and sleeps. Every measure is in the 512 × 512 picture. All of it
// runs on the native thread, and stops where it is when `running` ends.

const N = 512, INK = '#1D2123';
const SEAT_OF = { trabalhando: 'work', dormindo: 'sleep' };
// Where the head and the face go in each way of sitting: the head's place and size, and how far the face is from its middle.
const SEAT = {
  stand: { x: 0, y: 0, scale: 1, face: [0, 0], crop: 'parado' },
  work: { x: -13, y: 14, scale: 1.03, face: [24, 6], crop: 'trabalhando' },
  sleep: { x: 0, y: 20, scale: 1.03, face: [0, 17], crop: 'dormindo' }
};
const SIN = Easing.inOut(Easing.sin), OUT = Easing.out(Easing.cubic), IN = Easing.in(Easing.cubic);
const between = (min, max) => min + Math.random() * (max - min);
const to = (value, toValue, duration, easing = SIN) => Animated.timing(value, { toValue, duration, easing, useNativeDriver: true, isInteraction: false });
const spring = (value, toValue, speed = 7, bounciness = 7) => Animated.spring(value, { toValue, speed, bounciness, useNativeDriver: true, isInteraction: false });
const REST = { breath: 0, lookX: 0, lookY: 0, tilt: 0, blink: 0, armL: 0, armR: 0, hop: 0, squash: 0, talk: 0, typeL: 0, typeR: 0, turn: 0 };

/** Turns a piece around a point of the picture (React Native turns around the middle of the view). */
function around([px, py], [left, top, right, bottom], unit, turn) {
  const dx = (px - (left + right) / 2) * unit, dy = (py - (top + bottom) / 2) * unit;
  return [{ translateX: dx }, { translateY: dy }, ...turn, { translateX: -dx }, { translateY: -dy }];
}

/** What each pose does, over and over, until the returned function is called. `v` are the moving values. */
function play(pose, v, { sad, talking }) {
  const timers = new Set(), live = new Set(); let over = false;
  const run = (motion, then) => { if (over) return; live.add(motion); motion.start(({ finished }) => { live.delete(motion); if (finished && !over) then?.(); }); };
  const later = (ms, action) => { const timer = setTimeout(() => { timers.delete(timer); if (!over) action(); }, ms); timers.add(timer); };
  const look = (x, y, tilt, ms = 420) => run(Animated.parallel([to(v.lookX, x, ms, OUT), to(v.lookY, y, ms, OUT), to(v.tilt, tilt, ms * 1.5, SIN)]));
  const blink = () => run(Animated.sequence([to(v.blink, 1, 70, OUT), to(v.blink, 0, 120, IN)]));
  const blinking = () => later(between(1900, 5200), () => { blink(); if (Math.random() < 0.2) later(260, blink); blinking(); });
  const arms = (left, right) => { run(spring(v.armL, left)); run(spring(v.armR, right)); };

  const slow = pose === 'dormindo';
  const breathe = () => run(Animated.sequence([to(v.breath, 1, slow ? 2300 : 1700), to(v.breath, 0, slow ? 2700 : 1900)]), breathe);
  breathe();
  if (!slow) blinking();
  if (pose !== 'comemorando') run(to(v.hop, 0, 160, IN));
  if (!talking) run(to(v.talk, 0, 120));

  if (pose === 'vestindo') {
    // Being drawn: turns around like in front of a mirror, looks at itself, turns again.
    arms(18, -18);
    const twirl = () => {
      look(0, 0.5, 0, 200);
      run(Animated.sequence([to(v.squash, 0.5, 120, OUT), Animated.parallel([to(v.turn, 1, 620, Easing.inOut(Easing.cubic)), Animated.sequence([to(v.hop, 0.45, 300, OUT), to(v.hop, 0, 300, IN)]), to(v.squash, 0, 300)])]), () => {
        v.turn.setValue(0); run(spring(v.squash, 0)); look(-0.8, 0.8, -4, 320); later(520, () => look(0.8, 0.8, 4, 420)); later(1300, twirl);
      });
    };
    twirl();
  } else if (pose === 'trabalhando') {
    arms(0, 0);
    // Types in bursts, one hand and then the other, eyes on the laptop; now and then looks up at whoever is watching.
    const tap = left => {
      if (left <= 0) { later(between(260, 900), () => tap(Math.round(between(5, 14)))); return; }
      const hand = left % 2 ? v.typeL : v.typeR, ms = between(65, 105);
      run(Animated.sequence([to(hand, 1, ms, OUT), to(hand, 0, ms * 0.8, IN)]), () => tap(left - 1));
    };
    tap(8);
    const read = () => {
      look(between(-0.25, 0.45), between(0.35, 0.7), between(-1, 2), 520);
      later(between(1500, 2600), () => {
        if (Math.random() < 0.3) { blink(); look(-1.5, -0.5, -2.5, 380); later(between(1000, 1700), () => { blink(); read(); }); } else read();
      });
    };
    read();
  } else if (pose === 'dormindo') {
    arms(0, 0); run(Animated.parallel([to(v.lookX, 0, 500), to(v.lookY, 0, 500)]));
    // Nods slowly, and once in a while the head drops and comes back.
    const nod = () => run(Animated.sequence([to(v.tilt, -15.5, 2300), to(v.tilt, -12, 2700)]), nod);
    run(to(v.tilt, -13, 500), nod);
  } else if (pose === 'pensando' && !sad) {
    run(spring(v.armL, 0)); run(spring(v.armR, 112, 5, 5));
    const wonder = side => {
      look(side * between(0.5, 1), between(-1, -0.6), side * between(3, 6), 640);
      if (Math.random() < 0.6) later(700, () => run(Animated.sequence([to(v.armR, 105, 150), to(v.armR, 113, 150), to(v.armR, 106, 150), to(v.armR, 112, 180)])));
      later(between(1700, 3000), () => { if (Math.random() < 0.4) blink(); wonder(-side); });
    };
    wonder(1);
  } else if (pose === 'pensando') {
    arms(5, -5);
    const mope = () => { look(between(-0.6, 0.6), between(0.6, 1), between(-4, -2), 900); later(between(2600, 4200), mope); };
    mope();
  } else if (pose === 'acenando') {
    run(spring(v.armL, 0));
    const wave = () => {
      look(0.15, -0.25, 4, 420);
      run(spring(v.armR, -128, 8, 9));
      const swing = [];
      for (let i = 0; i < 4; i++) swing.push(to(v.armR, -104, 170), to(v.armR, -142, 190));
      later(420, () => run(Animated.sequence(swing), () => {
        run(spring(v.armR, 0, 4, 5)); look(0, 0, 0, 600);
        later(between(1800, 2600), () => look(between(-0.8, 0.8), between(-0.3, 0.3), between(-2, 2)));
        later(between(5200, 8200), wave);
      }));
    };
    wave();
  } else if (pose === 'comemorando') {
    look(0, -0.35, 0, 200);
    const jump = left => {
      run(Animated.sequence([
        to(v.squash, 1, 130, OUT),
        Animated.parallel([to(v.hop, 1, 250, OUT), to(v.squash, -0.6, 150, OUT), to(v.armL, 128, 220, OUT), to(v.armR, -128, 220, OUT)]),
        Animated.parallel([to(v.hop, 0, 220, IN), to(v.squash, -0.2, 220, IN), to(v.armL, 100, 220), to(v.armR, -100, 220)]),
        to(v.squash, 0.8, 80, OUT)
      ]), () => {
        if (left > 1) { jump(left - 1); return; }
        run(spring(v.squash, 0, 10, 12)); arms(0, 0);
        const dance = side => run(Animated.parallel([to(v.tilt, 4 * side, 520), to(v.lookX, 0.4 * side, 520)]), () => dance(-side));
        dance(1);
      });
    };
    jump(3);
  } else {
    arms(0, 0);
    // Awake with nothing to do: looks here and there, back to the person, shifts the arms a little.
    const wander = () => {
      const away = Math.random() < 0.6;
      if (away && Math.random() < 0.5) blink();
      if (away) look(between(0.5, 1) * (Math.random() < 0.5 ? -1 : 1), between(-0.6, 0.5), between(-4, 4), 380); else look(0, 0, between(-1.5, 1.5), 460);
      if (Math.random() < 0.35) { run(spring(v.armL, between(-4, 12), 3, 6)); run(spring(v.armR, between(-12, 4), 3, 6)); }
      later(away ? between(1100, 2200) : between(1800, 3800), wander);
    };
    look(0, 0, 0); later(between(700, 1600), wander);
  }
  if (talking) {
    const speak = () => run(Animated.sequence([to(v.talk, between(0.45, 1), between(80, 130), OUT), to(v.talk, between(0, 0.25), between(80, 140), IN)]), speak);
    speak();
  }
  return () => { over = true; for (const timer of timers) clearTimeout(timer); for (const motion of [...live]) motion.stop(); };
}

// Eyes and mouth are dark, except on a dark face.
const inkOn = tone => { const [r, g, b] = [1, 3, 5].map(at => parseInt(String(tone || '#ffffff').slice(at, at + 2), 16)); return 0.3 * r + 0.59 * g + 0.11 * b < 62 ? '#F3EEE6' : INK; };

/**
 * `look` is a custom character (mobile/characters.js) with the same pieces as the standard one; `small` draws it as one still picture
 * with the face on, for the lists.
 */
export function MascotRig({ color, look = null, pose, size, round = false, sad = false, talking = false, running = true, small = false }) {
  const values = useRef(null);
  if (!values.current) values.current = Object.fromEntries(Object.entries(REST).map(([key, value]) => [key, new Animated.Value(value)]));
  const v = values.current;
  // What is drawn. Between standing and sitting the body shrinks for a moment, changes and springs back.
  const [shown, setShown] = useState(pose);
  useEffect(() => {
    if (shown === pose) return undefined;
    if (!running || (SEAT_OF[shown] || 'stand') === (SEAT_OF[pose] || 'stand')) { setShown(pose); return undefined; }
    const duck = to(v.squash, 1.5, 120, OUT);
    duck.start(({ finished }) => {
      if (!finished) return;
      for (const key of ['armL', 'armR', 'typeL', 'typeR', 'hop']) v[key].setValue(0);
      v.tilt.setValue(pose === 'dormindo' ? -10 : 0);
      setShown(pose);
    });
    return () => duck.stop();
  }, [pose, shown, running]);
  useEffect(() => {
    if (!running) return undefined;
    const settle = shown === 'comemorando' ? null : spring(v.squash, 0, 11, 13); settle?.start();
    const stop = play(shown, v, { sad, talking });
    return () => { settle?.stop(); stop(); };
  }, [shown, running, sad, talking]);

  const pieces = look?.pieces || RIG[color] || RIG['34c9a8'], places = look?.box || BOX, ink = look ? inkOn(look.tone) : INK;
  const seatName = small ? 'stand' : SEAT_OF[shown] || 'stand', seat = SEAT[seatName];
  const [cx, cy, r] = look?.crop ? [look.crop[0] + seat.x / N, look.crop[1] + seat.y / N, look.crop[2] * seat.scale] : HEAD[seat.crop];
  const picture = round ? size * 0.4 / r : size, unit = picture / N;
  const left = round ? size / 2 - cx * picture : 0, top = round ? size * 0.47 - cy * picture : 0;
  const range = (value, from, till, low = 0, high = 1) => value.interpolate({ inputRange: [low, high], outputRange: [from, till] });
  const degrees = value => value.interpolate({ inputRange: [-180, 180], outputRange: ['-180deg', '180deg'] });
  const piece = (name, transform, key = name) => {
    const [x0, y0, x1, y1] = places[name];
    return <Animated.View key={key} style={{ position: 'absolute', left: x0 * unit, top: y0 * unit, width: (x1 - x0) * unit, height: (y1 - y0) * unit, transform }}>
      <Image source={pieces[name]} style={{ width: (x1 - x0) * unit, height: (y1 - y0) * unit }} resizeMode="stretch" fadeDuration={0} />
    </Animated.View>;
  };
  // The body fills up from the feet when breathing; the head goes along with it.
  const chest = name => around([256, 505], places[name], unit, [{ scaleY: range(v.breath, 1, 1.018) }, { scaleX: range(v.breath, 1, 1.008) }]);
  const asleep = shown === 'dormindo', happy = shown === 'comemorando', line = Math.max(5, 1.25 / unit);
  const drawing = (box, children, transform) => <Animated.View style={{ position: 'absolute', left: box[0] * unit, top: box[1] * unit, width: box[2] * unit, height: box[3] * unit, transform }}>
    <Svg width={box[2] * unit} height={box[3] * unit} viewBox={`0 0 ${box[2]} ${box[3]}`}>{children}</Svg></Animated.View>;
  const eye = (x, key) => {
    const box = [x - 22, 162, 44, 44];
    if (asleep || happy) return <View key={key} style={{ position: 'absolute', left: 0, top: 0 }}>{drawing(box, <Path d={asleep ? 'M7 20 Q22 35 37 20' : 'M8 28 Q22 9 36 28'} stroke={ink} strokeWidth={line + 0.5} strokeLinecap="round" fill="none" />)}</View>;
    return <View key={key} style={{ position: 'absolute', left: 0, top: 0 }}>{drawing(box, <><Circle cx={22} cy={22} r={Math.max(10, 2.1 / unit)} fill={ink} /><Circle cx={19} cy={18.5} r={2.6} fill="#FFFFFF" opacity={0.75} /></>, [{ scaleY: range(v.blink, 1, 0.1) }, { scaleX: range(v.blink, 1, 1.15) }])}</View>;
  };
  const mouth = sad ? 'M12 30 Q30 14 48 30' : shown === 'pensando' ? 'M20 24 Q31 29 41 22' : happy ? 'M10 16 Q30 44 50 16 Z' : 'M12 17 Q30 36 48 17';
  const headBox = places[small ? 'still' : 'head'];

  return <View pointerEvents="none" style={{ position: 'absolute', left, top, width: picture, height: picture }}>
    <Animated.View style={{ width: picture, height: picture, transform: [
      { translateY: range(v.hop, 0, -40 * unit) }, { scaleX: v.turn.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [1, 0.06, 1, 0.06, 1] }) },
      ...around([256, 505], [0, 0, N, N], unit, [{ scaleY: range(v.squash, 1.1, 0.88, -1, 1) }, { scaleX: range(v.squash, 0.94, 1.07, -1, 1) }])
    ] }}>
      {small ? null : piece(seatName === 'stand' ? 'body' : seatName, chest(seatName === 'stand' ? 'body' : seatName))}
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: picture, height: picture, transform: [
        { translateX: seat.x * unit }, { translateY: seat.y * unit }, { translateX: range(v.lookX, -5 * unit, 5 * unit, -1, 1) }, { translateY: range(v.breath, 0, -4 * unit) }, { translateY: range(v.lookY, -3 * unit, 4 * unit, -1, 1) },
        ...around([256, 285], [0, 0, N, N], unit, [{ rotate: degrees(v.tilt) }, { scale: seat.scale }])
      ] }}>
        <Image source={small ? pieces.still : pieces.head} style={{ position: 'absolute', left: headBox[0] * unit, top: headBox[1] * unit, width: (headBox[2] - headBox[0]) * unit, height: (headBox[3] - headBox[1]) * unit }} resizeMode="stretch" fadeDuration={0} />
        <Animated.View style={{ position: 'absolute', left: seat.face[0] * unit, top: seat.face[1] * unit, width: picture, height: picture, transform: [{ translateX: range(v.lookX, -17 * unit, 17 * unit, -1, 1) }, { translateY: range(v.lookY, -13 * unit, 13 * unit, -1, 1) }] }}>
          {[171, 345].map(x => <View key={x} style={{ position: 'absolute', left: 0, top: 0 }}>{drawing([x - 34, 178, 68, 68], <><Defs><RadialGradient id={`blush${x}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#F4808A" stopOpacity="0.62" /><Stop offset="0.5" stopColor="#F4808A" stopOpacity="0.42" /><Stop offset="1" stopColor="#F4808A" stopOpacity="0" /></RadialGradient></Defs><Circle cx={34} cy={34} r={34} fill={`url(#blush${x})`} /></>)}</View>)}
          {eye(203, 'left')}{eye(313, 'right')}
          {talking && !asleep ? drawing([232, 188, 52, 52], <><Circle cx={26} cy={26} r={17} fill="#5B2A33" stroke={ink} strokeWidth={3} /><Circle cx={26} cy={36} r={8} fill="#E8737F" /></>, [{ scaleY: range(v.talk, 0.16, 0.95) }, { scaleX: range(v.talk, 1.05, 0.85) }])
            : drawing([228, 186, 60, 48], <Path d={mouth} stroke={ink} strokeWidth={line} strokeLinecap="round" strokeLinejoin="round" fill={happy ? '#5B2A33' : 'none'} />)}
        </Animated.View>
      </Animated.View>
      {seatName === 'stand' && !small ? [['armL', [168, 314]], ['armR', [344, 314]]].map(([name, pivot]) => piece(name, [{ translateY: range(v.breath, 0, -3 * unit) }, ...around(pivot, places[name], unit, [{ rotate: degrees(v[name]) }])])) : null}
      {seatName === 'work' ? [['handL', 'typeL', [150, 375]], ['handR', 'typeR', [300, 340]]].map(([name, value, pivot]) => piece(name, around(pivot, places[name], unit, [{ translateY: range(v[value], 0, -5 * unit) }, { rotate: v[value].interpolate({ inputRange: [0, 1], outputRange: ['0deg', name === 'handL' ? '-5deg' : '4deg'] }) }]))) : null}
    </Animated.View>
  </View>;
}
