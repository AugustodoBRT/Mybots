import { View, Text, Pressable, ScrollView } from 'react-native';
import { C, F, Icon, themed } from '../theme';
import { TOP } from '../styles';
import { desktop } from '../desktop';

// The phone's building blocks since the redesign: a top bar with round buttons, section titles, grouped lists in one card,
// pill buttons. Pages use these instead of drawing their own so every screen looks the same.
const s = themed(() => ({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: desktop ? 18 : TOP + 10, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: C.bg, ...(desktop ? { width: '100%', maxWidth: 720, alignSelf: 'center' } : {}) },
  pageInner: { paddingHorizontal: 16, paddingTop: 4, ...(desktop ? { width: '100%', maxWidth: 720, alignSelf: 'center' } : {}) },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  roundOn: { backgroundColor: C.accent },
  title: { color: C.text, fontFamily: F.b, fontSize: 18, textAlign: 'center' },
  sub: { color: C.muted, fontFamily: F.m, fontSize: 12.5, textAlign: 'center' },
  dot: { position: 'absolute', top: 6, right: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: C.accent, borderWidth: 2, borderColor: C.surface },
  badge: { position: 'absolute', top: 1, right: 1, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.surface },
  badgeText: { color: C.accentInk, fontFamily: F.x, fontSize: 10 },
  heading: { color: C.muted, fontFamily: F.s, fontSize: 13, marginTop: 14, marginBottom: 8, marginLeft: 6 },
  card: { backgroundColor: C.surface, borderRadius: 22, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, minHeight: 56 },
  rowActive: { backgroundColor: C.surface2, borderRadius: 16, marginHorizontal: -10, paddingHorizontal: 10 },
  rule: { borderTopWidth: 1, borderTopColor: C.line },
  square: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  rowTitle: { color: C.text, fontFamily: F.s, fontSize: 15 },
  rowSub: { color: C.muted, fontFamily: F.m, fontSize: 13, marginTop: 1 },
  pill: { minHeight: 48, borderRadius: 24, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: C.accent },
  pillGhost: { backgroundColor: C.surface2 },
  pillText: { color: C.accentInk, fontFamily: F.b, fontSize: 15 },
  chip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 15, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  chipText: { color: C.text, fontFamily: F.s, fontSize: 14 },
  skelLine: { backgroundColor: C.surface2 },
  loadingCard: { paddingVertical: 16, gap: 10 },
  toggleBtn: { minWidth: 48, height: 44, justifyContent: 'center', alignItems: 'center' },
  toggleRail: { width: 46, height: 28, borderRadius: 14, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.line, paddingHorizontal: 2, justifyContent: 'center' },
  toggleKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.text },
  note: { color: C.muted, fontFamily: F.m, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: 12, paddingVertical: 8 }
}));

/** A round button of the top bar (46, the surface tone; `on` fills it with the accent). */
export function RoundButton({ icon, label, onPress, on, dot, count = 0, children }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => [s.round, on && s.roundOn, pressed && { opacity: 0.7 }]}>
    {children || <Icon name={icon} size={22} color={on ? C.accentInk : C.text} />}
    {count > 0 ? <View style={s.badge}><Text style={s.badgeText}>{count > 99 ? '99+' : count}</Text></View> : dot ? <View style={s.dot} /> : null}
  </Pressable>;
}

/** The top of a page: a round button on the left (menu or back), the title in the middle, an optional one on the right. */
export function TopBar({ title, sub, left, right }) {
  const shownLeft = desktop && left?.props?.icon === 'menu' ? null : left;
  return <View style={s.top}>
    {shownLeft || <View style={{ width: 46 }} />}
    <View style={{ flex: 1 }}><Text style={s.title} numberOfLines={1}>{title}</Text>{sub ? <Text style={s.sub} numberOfLines={1}>{sub}</Text> : null}</View>
    {right || <View style={{ width: 46 }} />}
  </View>;
}

export const Heading = ({ children, style }) => <Text style={[s.heading, style]}>{children}</Text>;
export const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>;

/** A row of a grouped list: an icon (or any picture) in a square, title, a line under it and, at the end, a chevron or `end`. */
export function Row({ icon, picture, title, sub, subLines = 2, end, onPress, first, tint, label, active }) {
  const lead = <>
    {picture || (icon ? <View style={s.square}><Icon name={icon} size={20} color={tint || C.text} /></View> : null)}
    <View style={{ flex: 1, minWidth: 0 }}><Text style={s.rowTitle} numberOfLines={2}>{title}</Text>{sub ? <Text style={s.rowSub} numberOfLines={subLines}>{sub}</Text> : null}</View>
  </>;
  const style = [s.row, !first && !active && s.rule, active && s.rowActive];
  const rowLabel = label || (sub ? `${title}. ${sub}` : title);
  if (onPress && end && typeof end === 'object') {
    return <View style={style}>
      <Pressable accessibilityRole="button" accessibilityLabel={rowLabel} onPress={onPress}
        style={({ pressed }) => [{ flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 13 }, pressed && { opacity: 0.65 }]}>{lead}</Pressable>
      {end}
    </View>;
  }
  const body = <>{lead}{end !== undefined ? end : onPress ? <Icon name="right" size={17} color={C.muted} /> : null}</>;
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={rowLabel} onPress={onPress} style={({ pressed }) => [...style, pressed && { opacity: 0.65 }]}>{body}</Pressable> : <View style={style}>{body}</View>;
}

/** Rows in one card, separated by thin lines: `rows` are Row props (falsy entries are skipped). */
export function Group({ rows, style }) {
  const shown = rows.filter(Boolean);
  if (!shown.length) return null;
  return <Card style={style}>{shown.map(({ key, ...row }, index) => <Row key={key || row.title} {...row} first={index === 0} />)}</Card>;
}

export function Pill({ title, onPress, ghost, icon, disabled, style, color, textStyle }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.pill, ghost && s.pillGhost, disabled && { opacity: 0.4 }, pressed && { opacity: 0.75 }, style]}>
    {icon ? <Icon name={icon} size={18} color={ghost ? (color || C.text) : C.accentInk} stroke={2.2} /> : null}
    <Text style={[s.pillText, ghost && { color: color || C.text }, textStyle]}>{title}</Text>
  </Pressable>;
}

export function Chip({ title, onPress, icon }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [s.chip, pressed && { opacity: 0.65 }]}>
    {icon ? <Icon name={icon} size={16} color={C.accent} /> : null}<Text style={s.chipText}>{title}</Text></Pressable>;
}

export const Note = ({ children, style }) => <Text style={[s.note, style]}>{children}</Text>;

export function SkeletonLine({ width = '100%', height = 14, style }) {
  return <View style={[s.skelLine, { width, height, borderRadius: Math.round(height / 2) }, style]} />;
}

export function LoadingCard({ label = 'Carregando…', lines = 3, style }) {
  return <Card accessibilityLabel={label} style={[s.loadingCard, style]}>
    <SkeletonLine width="46%" height={15} />
    {lines > 1 ? <SkeletonLine width="92%" height={12} /> : null}
    {lines > 2 ? <SkeletonLine width="74%" height={12} /> : null}
    <Note>{label}</Note>
  </Card>;
}

/** A scrolling page body with the room the floating tab bar needs at the bottom, centered to a readable width on desktop. */
export function Toggle({ value, label, accessibilityLabel, disabled, onValueChange, onPress }) {
  const on = Boolean(value);
  const fire = next => {
    const target = typeof next === 'boolean' ? next : !on;
    if (onPress) onPress(target);
    else onValueChange?.(target);
  };
  return <Pressable accessibilityRole="switch" accessibilityLabel={accessibilityLabel || label} accessibilityState={{ checked: on, disabled: Boolean(disabled) }}
    disabled={disabled} onPress={fire} style={({ pressed }) => [s.toggleBtn, (pressed || disabled) && { opacity: 0.65 }]}>
    <View style={[s.toggleRail, on && { backgroundColor: C.accent, borderColor: C.accent, alignItems: 'flex-end' }]}>
      <View style={[s.toggleKnob, on && { backgroundColor: C.accentInk }]} />
    </View>
  </Pressable>;
}

export function Page({ children, tabs = true, style }) {
  return <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={[s.pageInner, { paddingBottom: tabs ? 24 : 30 }, style]} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}
