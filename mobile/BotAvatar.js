import Mascot from './Mascot';
import { HUES } from './theme';
import { FACE_COLORS } from '../lib/mimo.mjs';

// Both the phone and the computer's window show each bot as the plush mascot in its color.
export const BOT_COLORS = HUES;
export const FACE_SWATCHES = FACE_COLORS;
export default function BotAvatar({ bot, size = 54, state = 'idle', animated, mood, head, visible = true }) {
  return <Mascot bot={bot || {}} state={state} size={size} animated={animated ?? size >= 64} mood={mood} head={head} visible={visible} />;
}
