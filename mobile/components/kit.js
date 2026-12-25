import { Children, createContext, useContext, useLayoutEffect } from 'react';
import { Animated, View, Text, Pressable, ScrollView } from 'react-native';
import { C, F, Icon, themed } from '../theme';
import { TOP } from '../styles';
import { desktop } from '../desktop';
import { PhoneTab, PhoneTop, PageTitle, TOP_SPACE } from './PhoneTop';
import { PressScale } from './Motion';
import { useEdgeBack } from './ScreenFade';
import { MotionRows } from './MotionRows';

// The phone's building blocks since the redesign: a top bar with round buttons, section titles, grouped lists in one card,
// pill buttons. Pages use these instead of drawing their own so every screen looks the same.
const s = themed(() => ({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: desktop ? 18 : TOP + 10, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: C.bg, ...(desktop ? { width: '100%', maxWidth: 720, alignSelf: 'center' } : {}) },
  pageInner: { paddingHorizontal: 16, paddingTop: 4, ...(desktop ? { width: '100%', maxWidth: 720, alignSelf: 'center' } : {}) },
  round: { width: desktop ? 46 : 56, height: desktop ? 46 : 56, borderRadius: desktop ? 23 : 28, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  roundOn: { backgroundColor: C.accent },
  title: { color: C.text, fontFamily: desktop ? F.b : F.r, fontSize: desktop ? 18 : 22, textAlign: 'center' },
  flat: { paddingHorizontal: 0, backgroundColor: 'transparent' },
  lineIcon: { width: 28, height: 34, backgroundColor: 'transparent' },
  sub: { color: C.muted, fontFamily: F.m, fontSize: 12.5, textAlign: 'center' },
  dot: { position: 'absolute', top: 6, right: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: C.accent, borderWidth: 2, borderColor: C.surface },
  badge: { position: 'absolute', top: 1, right: 1, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.surface },
  badgeText: { color: C.accentInk, fontFamily: F.x, fontSize: 10 },
  heading: { color: C.muted, fontFamily: F.s, fontSize: desktop ? 13 : 17, marginTop: 20, marginBottom: 6, marginLeft: desktop ? 6 : 0 },
  card: { backgroundColor: C.surface, borderRadius: 22, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, minHeight: 56 },
  rowActive: { backgroundColor: C.surface2, borderRadius: 16, marginHorizontal: -10, paddingHorizontal: 10 },
  rule: { borderTopWidth: 1, borderTopColor: C.line },
  square: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  rowTitle: { color: C.text, fontFamily: desktop ? F.s : F.m, fontSize: desktop ? 15 : 17 },
  rowSub: { color: C.muted, fontFamily: F.m, fontSize: 13, marginTop: 1 },
  pill: { minHeight: desktop ? 48 : 56, borderRadius: 28, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: C.accent },
  pillGhost: { backgroundColor: C.surface2 },
  pillText: { color: C.accentInk, flexShrink: 1, textAlign: 'center', fontFamily: F.b, fontSize: 15 },
  chip: { minHeight: desktop ? 44 : 56, borderRadius: 28, paddingHorizontal: 15, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  chipText: { color: C.text, fontFamily: F.s, fontSize: 14 },
  skelLine: { backgroundColor: C.surface2 },
  loadingCard: { paddingVertical: 16, gap: 10 },
  toggleBtn: { minWidth: desktop ? 48 : 56, height: desktop ? 44 : 56, justifyContent: 'center', alignItems: 'center' },
  toggleRail: { width: 46, height: 28, borderRadius: 14, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.line, paddingHorizontal: 2, justifyContent: 'center' },
  toggleKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.text },
  note: { color: C.muted, fontFamily: F.m, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: 12, paddingVertical: 8 }
}));

/** A round button of the top bar (46, the surface tone; `on` fills it with the accent). */
const Action = desktop ? Pressable : PressScale;

export function RoundButton({ icon, label, onPress, on, dot, count = 0, children }) {
  return <Action accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={!onPress} hitSlop={4} style={({ pressed }) => [s.round, on && s.roundOn, pressed && { opacity: 0.7 }]}>
    {children || <Icon name={icon} size={22} color={on ? C.accentInk : C.text} />}
    {count > 0 ? <View style={s.badge}><Text style={s.badgeText}>{count > 99 ? '99+' : count}</Text></View> : dot ? <View style={s.dot} /> : null}
  </Action>;
}

/** Inside a sheet (a ref for its scrolling page): the pages' top bar needs no room for the phone's status bar. */
export const InSheet = createContext(null);

/** The top of a page: a round button on the left (menu or back), the title in the middle, an optional one on the right. */
export function TopBar({ title, sub, left, right, prominent = false }) {
  const tab = useContext(PhoneTab), sheet = useContext(InSheet);
  useEdgeBack(left?.props?.icon === 'back' ? left.props.onPress : undefined);
  const floating = !desktop && tab?.title === title && left?.props?.icon === 'menu';
  const setInset = tab?.setInset;
  useLayoutEffect(() => {
    if (!floating) return;
    setInset(current => current || TOP_SPACE);
    return () => setInset(0);
  }, [floating, setInset]);
  if (floating) {
    const buttons = Children.toArray(right?.props?.icon ? right : right?.props?.children)
      .map(button => button.props).filter(action => action?.onPress);
    return <PhoneTop bot={tab.bot} state={tab.state} status={tab.status} onProfile={tab.onProfile}
      scroll={tab.scroll} onInset={setInset} left={left.props} actions={[...buttons, ...tab.actions]} />;
  }
  const shownLeft = desktop && left?.props?.icon === 'menu' ? null : left;
  const rail = <View style={[s.top, sheet && { paddingTop: 4 }]}>
    {shownLeft || <View style={{ width: desktop ? 46 : 56 }} />}
    <View style={{ flex: 1 }}>
      {!prominent || desktop ? <Text accessibilityRole="header" style={s.title}>{title}</Text> : null}
      {sub && (!prominent || desktop) ? <Text style={s.sub} numberOfLines={1}>{sub}</Text> : null}
    </View>
    {right || <View style={{ width: desktop ? 46 : 56 }} />}
  </View>;
  if (!prominent || desktop) return rail;
  return <View>{rail}<View style={{ paddingHorizontal: 16 }}>
    <PageTitle>{title}</PageTitle>
    {sub ? <Text style={[s.sub, { textAlign: 'left', marginBottom: 8 }]}>{sub}</Text> : null}
  </View></View>;
}

export const Heading = ({ children, style }) => <Text style={[s.heading, style]}>{children}</Text>;
export const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>;

/** A row of a grouped list: an icon (or any picture) in a square, title, a line under it and, at the end, a chevron or `end`. */
export function Row({ icon, picture, title, sub, subLines = 2, end, onPress, first, tint, label, active, flat, setting }) {
  const lead = <>
    {picture || (icon ? <View style={[s.square, !desktop && (flat || setting) && s.lineIcon]}><Icon name={icon} size={20} color={tint || C.text} /></View> : null)}
    <View style={{ flex: 1, minWidth: 0 }}><Text style={s.rowTitle} numberOfLines={desktop ? 2 : undefined}>{title}</Text>{sub ? <Text style={s.rowSub} numberOfLines={subLines}>{sub}</Text> : null}</View>
  </>;
  const style = [s.row, !first && !active && !flat && s.rule, active && s.rowActive, setting && { minHeight: 76 }];
  const rowLabel = label || (sub ? `${title}. ${sub}` : title);
  if (onPress && end && typeof end === 'object') {
    return <View style={style}>
      <Action accessibilityRole="button" accessibilityLabel={rowLabel} onPress={onPress}
        style={({ pressed }) => [{ flex: 1, minWidth: 0, minHeight: desktop ? 44 : 56, flexDirection: 'row', alignItems: 'center', gap: 13 }, pressed && { opacity: 0.65 }]}>{lead}</Action>
      {end}
    </View>;
  }
  const body = <>{lead}{end !== undefined ? end : onPress ? <Icon name="right" size={17} color={C.muted} /> : null}</>;
  return onPress ? <Action accessibilityRole="button" accessibilityLabel={rowLabel} onPress={onPress} style={({ pressed }) => [...style, pressed && { opacity: 0.65 }]}>{body}</Action> : <View style={style}>{body}</View>;
}

/** Rows in one card, separated by thin lines: `rows` are Row props (falsy entries are skipped). */
export function Group({ rows, style, flat = false, setting = false }) {
  const shown = rows.filter(Boolean);
  const render = ({ key, ...row }, index) => <Row key={key || row.title} {...row}
    flat={flat && !desktop} setting={setting && !desktop} first={index === 0} />;
  const card = flat && !desktop ? [s.flat, style] : style;
  if (desktop || setting) return shown.length ? <Card style={card}>{shown.map(render)}</Card> : null;
  return <View style={[s.card, card, !shown.length && { backgroundColor: 'transparent' }]}><MotionRows rows={shown} render={render} /></View>;
}

export function Pill({ title, label = title, onPress, ghost, icon, disabled, style, color, textStyle }) {
  return <Action accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.pill, ghost && s.pillGhost, disabled && { opacity: 0.4 }, pressed && { opacity: 0.75 }, style]}>
    {icon ? <Icon name={icon} size={18} color={ghost ? (color || C.text) : C.accentInk} stroke={2.2} /> : null}
    <Text style={[s.pillText, ghost && { color: color || C.text }, textStyle]}>{title}</Text>
  </Action>;
}

export function Chip({ title, onPress, icon }) {
  return <Action accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [s.chip, pressed && { opacity: 0.65 }]}>
    {icon ? <Icon name={icon} size={16} color={C.accent} /> : null}<Text style={s.chipText}>{title}</Text></Action>;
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
  return <Action accessibilityRole="switch" accessibilityLabel={accessibilityLabel || label} accessibilityState={{ checked: on, disabled: Boolean(disabled) }}
    disabled={disabled} onPress={fire} style={({ pressed }) => [s.toggleBtn, (pressed || disabled) && { opacity: 0.65 }]}>
    <View style={[s.toggleRail, on && { backgroundColor: C.accent, borderColor: C.accent, alignItems: 'flex-end' }]}>
      <View style={[s.toggleKnob, on && { backgroundColor: C.accentInk }]} />
    </View>
  </Action>;
}

export function Page({ children, tabs = true, style }) {
  const tab = useContext(PhoneTab), sheet = useContext(InSheet);
  const inset = tab?.inset;
  if (inset) return <Animated.ScrollView style={{ flex: 1, backgroundColor: C.bg }} onScroll={tab.scroll.onScroll}
    scrollEventThrottle={tab.scroll.scrollEventThrottle} contentContainerStyle={[s.pageInner, style, { paddingTop: inset, paddingBottom: 30 }]} keyboardShouldPersistTaps="handled">
    <PageTitle>{tab.title}</PageTitle>{children}
  </Animated.ScrollView>;
  return <ScrollView ref={sheet || undefined} style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={[s.pageInner, { paddingBottom: tabs ? 24 : 30 }, style]} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}
