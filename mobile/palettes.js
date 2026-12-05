// The two themes' colors, kept free of React so tests can check their contrast.
export const PALETTES = {
  dark: {
    bg: '#000000', bg2: '#0A0A0C', surface: '#111114', surface2: '#19191D', elevated: '#222227',
    line: '#27272D', line2: '#37373F', text: '#F6F4EF', text2: '#D2CEC5', muted: '#ABA79E', faint: '#928E86',
    accent: '#FF9F1C', accentInk: '#241500', good: '#7BD88F', amber: '#FFC86E', amberInk: '#2E2210', amberSoft: '#17140F', red: '#FF7A6E', sky: '#8AB6FF', lilac: '#C2A5FF', peach: '#FFB38A'
  },
  light: {
    bg: '#FAF8F4', bg2: '#F3F0EA', surface: '#FFFFFF', surface2: '#F1EEE8', elevated: '#FFFFFF',
    line: '#E4E0D7', line2: '#CFCABF', text: '#1B1A17', text2: '#3F3C36', muted: '#5F5B53', faint: '#69655D',
    accent: '#A85600', accentInk: '#FFFFFF', good: '#2A7A43', amber: '#8A5A00', amberInk: '#FFF1D6', amberSoft: '#FFF4DE', red: '#B3261E', sky: '#2F5FBF', lilac: '#6B4BC0', peach: '#B8561F'
  }
};
// The phone's look since the redesign (stage 1, 12/2026): soft near-black and warm off-white, the logo's green, cards told apart by tone, not lines.
// The computer's window keeps PALETTES until its own turn. `bubble` is the person's message.
export const PHONE_PALETTES = {
  dark: {
    bg: '#0C0D0E', bg2: '#0C0D0E', surface: '#18191B', surface2: '#232527', elevated: '#2A2C2F',
    line: '#2A2C2F', line2: '#36393D', text: '#F4F4F3', text2: '#D6D7D9', muted: '#A3A6AB', faint: '#999CA2',
    accent: '#7EE2B8', accentInk: '#06231A', good: '#7EE2B8', amber: '#F4C26B', amberInk: '#2E2210', amberSoft: '#1D1A13', red: '#FF8A8F', sky: '#8AB6FF', lilac: '#C2A5FF', peach: '#FFB38A',
    bubble: '#17342A'
  },
  light: {
    bg: '#F7F6F2', bg2: '#F7F6F2', surface: '#FFFFFF', surface2: '#EEEDE8', elevated: '#FFFFFF',
    line: '#E4E2DC', line2: '#D3D0C8', text: '#16181A', text2: '#3A3D41', muted: '#5C6065', faint: '#5F6368',
    accent: '#0E7A55', accentInk: '#FFFFFF', good: '#0E7A55', amber: '#7A5000', amberInk: '#FFF1D6', amberSoft: '#FFF4DE', red: '#B3262D', sky: '#2F5FBF', lilac: '#6B4BC0', peach: '#A84D1A',
    bubble: '#D9F3E8'
  }
};
// 'dark' | 'light' | 'system' + what the system says → 'dark' | 'light'.
export const resolveTheme = (preference, system) => preference === 'light' ? 'light' : preference === 'system' ? (system === 'light' ? 'light' : 'dark') : 'dark';

export { FACE_COLORS, HUES, botColor } from '../lib/mimo.mjs';
