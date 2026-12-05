import FaceArt from './FaceArt';
import Mascot from './Mascot';
import { HUES } from './theme';
import { desktop } from './desktop';
import { FACE_COLORS } from '../lib/mimo.mjs';

// A bot's avatar: on the phone the mascot in the bot's color (redesign, stage 1); on the computer still the character face (FaceArt).
export const BOT_COLORS = HUES;
export const FACE_SWATCHES = FACE_COLORS;
export default function BotAvatar({ bot, size = 54, state = 'idle', animated = true, mood, head }) {
  if (!desktop) return <Mascot bot={bot || {}} state={state} size={size} animated={animated} mood={mood} head={head} />;
  return <FaceArt bot={bot || {}} state={state} size={size} animated={animated} mood={mood} />;
}
