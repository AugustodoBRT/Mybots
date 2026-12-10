import { Platform } from 'react-native';

// The MyBots window on the computer: the page served by the computer's node carries its local connection
// (port and token). Everything else in the app keeps working as on the phone, through the phone's supervisor.
export const desktop = Platform.OS === 'web' && globalThis.MYBOTS_DESKTOP?.token ? globalThis.MYBOTS_DESKTOP : null;
// The iPhone's web app: the same page opened in a browser, with no computer-injected connection. It pairs with the computer and uses its MyBots through the relay.
export const pwa = Platform.OS === 'web' && !desktop;
// The Electron window hosts the bots' browser as real tabs and offers them to the interface (desktop/electron/preload.js).
export const native = desktop && globalThis.mybotsNative ? globalThis.mybotsNative : null;
// On the computer, sheets open as centered dialogs instead of rising from the bottom.
export const dialogBackdrop = desktop ? { justifyContent: 'center', paddingVertical: 28, paddingHorizontal: 20 } : {};
export const dialogShape = desktop ? { borderRadius: 24, borderWidth: 0 } : {};
export const noHandle = desktop ? { display: 'none' } : {};
// A wide window keeps the phone's layout as one centered column, sheets included.
export const column = desktop ? { width: '100%', maxWidth: 720, marginHorizontal: 'auto' } : {};
if (desktop) {
  document.title = 'MyBots'; document.body.style.backgroundColor = '#0C0D0E';
  const style = document.createElement('style'); style.id = 'mybots-scroll';
  style.textContent = '';
  const motion = document.createElement('style'); motion.id = 'mybots-motion';
  motion.textContent = `
    [role=button], [role=tab] { transition: background-color 150ms ease, border-color 150ms ease, opacity 150ms ease; }
    [role=button]:focus-visible, [role=tab]:focus-visible { outline: 2px solid var(--mybots-accent, #7EE2B8); outline-offset: 3px; }
    [data-desktop-message] { animation: message-in 220ms ease-out both; }
    [data-desktop-composer] textarea { field-sizing: content; }
    [data-hover-only=true] { opacity: 0; }
    [data-desktop-message]:hover [data-hover-only=true], [data-hover-only=true]:focus-visible { opacity: 1; }
    textarea, input, textarea:focus, input:focus, textarea:focus-visible, input:focus-visible { outline: none !important; box-shadow: none !important; }
    @keyframes message-in { from { opacity: 0; translate: 0 5px; } to { opacity: 1; translate: 0 0; } }
    @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; scroll-behavior: auto !important; } }
  `; document.head.appendChild(motion);
  document.head.appendChild(style);
}
// The window's page background and scrollbar follow the theme (the app's own views are repainted by React).
export function paintPage(colors) {
  if (!desktop) return;
  document.body.style.backgroundColor = colors.bg; document.documentElement.style.colorScheme = colors.dark ? 'dark' : 'light';
  if (colors.accent) document.documentElement.style.setProperty('--mybots-accent', colors.accent);
  const style = document.getElementById('mybots-scroll'); if (style) style.textContent = `::-webkit-scrollbar{width:6px;height:6px;background:transparent}::-webkit-scrollbar-thumb{background:${colors.line2};border-radius:5px}`;
}

// A bot whose browser should open as soon as its conversation shows (the canvas asks it on the phone).
export const pendingBrowser = { botId: null };
// Small messages between the window's shell and the open conversation (for example "open the browser panel").
const listeners = new Map();
export const desktopBus = {
  on(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); return () => listeners.get(name).delete(fn); },
  emit(name, value) { listeners.get(name)?.forEach(fn => fn(value)); }
};
// Conversation text and the message field stay in a calm reading column.
export const readingColumn = desktop ? { width: '100%', maxWidth: 880, alignSelf: 'center' } : {};
