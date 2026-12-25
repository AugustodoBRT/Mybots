import { BottomSheet } from './components/BottomSheet';
import { countBell } from './state/bell';
import { canDraftWithChief } from './state/ideas';
import { LibraryScreen } from './screens/Library';
import { IdeasScreen } from './screens/Ideas';
import { FeedScreen } from './screens/Feed';
import { TourTip } from './components/TourTip';
import { GoalsScreen } from './screens/Goals';
import { PersonMemoryScreen } from './screens/PersonMemory';
import { NotificationsScreen } from './screens/Notifications';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { appStore, selectShell } from './state/store';
import { useStore } from './state/useStore';
import { useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { useColorScheme, View, BackHandler, Linking, AppState, Alert, useWindowDimensions, StatusBar, Text, Pressable, ScrollView, ActivityIndicator, InteractionManager } from 'react-native';
import { styles } from './styles';
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { nativeMessage, formatRunLog, shareText, DesktopNetwork, Avatar, PrimaryButton, DesktopPair, RoomSheet, SheetHeader, PersonName, ThemeChoice, ScreenOff, ComputerPanel, WidgetRow, PhoneAccess, PhoneControlAccess, WalletPanel, UpdateCard, ApprovalCard, ShareSheet, ShareTargets, RunLogModal } from './components/shared';
import { Splash } from './components/Splash';
import { decisionHandler, routineHandler } from './components/Message';
import { mergeNextStepDraft, nextStepDraft, nextStepFile } from './next-step';
import { SearchSheet } from './components/Search';
import { SettingsSheet } from './components/Settings';
import { NewBot } from './components/NewBot';
import { DesktopShell } from './components/DesktopShell';
import { RoomsPage, WalletPage } from './components/DesktopPages';
import { desktop, pwa, column, paintPage, desktopBus } from './desktop';
import { downloadFromComputer } from './web-file';
import { DEFAULT_ACCOUNT } from './ai-accounts';
import { syncPasswords } from './password-sync';
import { useComputerVault } from './native';
import { loadLink, currentLink, pairFromQr, forgetLink, RemoteSocket } from './pc-backend';
import { SetupScreen } from './components/Setup';
import { DesktopUpdate } from './components/DesktopUpdate';
import { emptyLocalStore, createId, validateBackup, conversationCache, cachedState } from './local';
import { embeddedEnabled, embeddedSupported, setEmbedded, nativeAvailable, passwordOffer, onPasswordOffer, runNative, readLocalStore, writeLocalStore, readSecretsKey, notificationPermission, readConnectorBundle, flushNotifications, startKeepAlive, showBotNotification, readPairing, supervisorParts, savePairing, fileStage, fileAction, resetBotCache, copyLogText, takeLaunchBot, takeLaunchIntent, onOpenBot, takeShare, onShare, updateCheck, onUpdate, updateCanInstall, updateInstall, passwordOfferAnswer, readDeviceInfo, phoneStopNow } from './native';
import { SupervisorClient } from './supervisor-client';
import { localSupervisorRecovery, localSupervisorAlive } from './local-supervisor';
import { browserFrames, browserEvents, PhoneLiveCard } from './BotBrowserPanel';
import { decodeWindowFrame } from './window-frame';
import { setImageReader } from './attachment-images';
import { RoomScreen } from './screens/Room';
import { ChatScreen } from './screens/Chat';
import { C, Icon, setTheme, resolveTheme } from './theme';
import { destination } from './state/chief-home';
import { notifyReply, notifyBot } from './desktop-notify';
import { HomeScreen, TeamScreen } from './screens/Home';
import { TodayScreen } from './screens/Today';
import { ComputerScreen } from './screens/Computer';
import { MyBotScreen } from './screens/MyBot';
import { Drawer, botStatus } from './components/Drawer';
import { RoutinesScreen, NEW_ROUTINE, editRoutine } from './screens/Routines';
import { PhoneTabs, PHONE_TABS } from './components/PhoneTabs';
import { ScreenFade } from './components/ScreenFade';
import { connectCharacters, syncDrawing } from './characters';
import { PhoneTabFrame } from './components/PhoneTop';
import { botStateInfo } from './mascot-state';
import BotProfile, { BotSheet } from './BotProfile';
import { DesktopBotPanel } from './components/DesktopBotPanel';
import { FilePreview } from './components/FilePreview';
import { WhatsNew } from './components/WhatsNew';
import { EmbeddedConnect } from './components/EmbeddedConnect';
import { Guide, useFirstUse } from './components/Guide';
import { Onboarding } from './components/Onboarding';
import { FileBadge, formatSize } from './RichMessage';
import { SideChatCreateModal, SideChatMenuModal, SideChatRenameModal } from './components/SideChats';
import { regularRooms, sideChatsOf, sideDeleteCopy, createSideChat, renameSideChat, deleteSideChat } from './state/side-chats';

const UPLOAD_PART = 3 * 1024 * 1024;
const blobBase64 = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
  reader.onerror = () => reject(new Error('Não consegui ler o arquivo.'));
  reader.readAsDataURL(blob);
});
/** Files picked in the computer's window go to the phone in 3 MB parts, so no size limit applies; the phone's own files travel inline. */
// The command that starts a new IA session in the open conversation.
const CLEAR = /^\/(clear|limpar|nova)$/i;
// Base64 text in parts of 3 MB of file (4 MB of text): a multiple of 4 characters, so each part decodes on its own.
const TEXT_PART = UPLOAD_PART / 3 * 4;
async function uploadWebFiles(call, botId, files) {
  const out = [];
  for (const file of files) {
    if (!file.blob) {
      // The phone's own files: small ones go inside the message; bigger ones in parts, like the computer's, so many files fit.
      if (!file.data || file.data.length <= 1400000) { out.push({ name: file.name, mime: file.mime, data: file.data }); continue; }
      const { upload } = await call('file.uploadStart', { botId, name: file.name, mime: file.mime });
      for (let at = 0; at < file.data.length; at += TEXT_PART) await call('file.uploadChunk', { upload, offset: at / 4 * 3, data: file.data.slice(at, at + TEXT_PART) });
      out.push({ upload }); continue;
    }
    const { upload } = await call('file.uploadStart', { botId, name: file.name, mime: file.mime });
    for (let offset = 0; offset < file.blob.size; offset += UPLOAD_PART) await call('file.uploadChunk', { upload, offset, data: await blobBase64(file.blob.slice(offset, offset + UPLOAD_PART)) });
    out.push({ upload });
  }
  return out;
}


// Where the pairing and the small cache can be kept: the phone's native side, or the page's own storage in the iPhone's web app.
const canStore = nativeAvailable || pwa || desktop;
const cacheKey = desktop ? 'mybots.store.desktop.' + (desktop.source || 'local') : undefined;

export default function App() {
  const [fonts] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  return fonts ? <KeyboardProvider><AppMain /></KeyboardProvider> : <View style={styles.app} />;
}

function AppMain() {
  const data = useStore(selectShell);
  // The look (dark, light or the system's) is applied before anything below renders; a change repaints the tree through `key`.
  const systemScheme = useColorScheme();
  const look = resolveTheme(data?.person?.theme, systemScheme); setTheme(look);
  useEffect(() => { paintPage({ bg: C.bg, line2: C.line2, dark: look === 'dark' }); }, [look]);
  const { setData, setChats } = appStore;
  // 'loading' until the app knows where its MyBots is; then 'phone' (its own, or the computer's).
  const [mode, setMode] = useState(desktop ? 'phone' : 'loading');
  // Where the phone's MyBots lives: 'pc' (the computer's) or 'embedded' (its own, inside the app).
  // Not chosen yet (null) shows the welcome screen.
  const [backend, setBackend] = useState(null); const backendRef = useRef(null); backendRef.current = backend;
  const [setup, setSetup] = useState(false); const [setupBusy, setSetupBusy] = useState(false); const [setupError, setSetupError] = useState('');
  const [localCache, setLocalCache] = useState(emptyLocalStore());
  const localCacheRef = useRef(localCache);
  useEffect(() => { localCacheRef.current = localCache; }, [localCache]);
  // On the computer's window the saved logins are the computer's own vault, asked through its supervisor (see native.js).
  useEffect(() => { if (desktop) useComputerVault((method, params) => supervisor.current.call(method, params)); }, []);
  const [route, navigate] = useState({ kind: 'home' });
  const savedRoute = useRef({ kind: 'home' });
  const [warmOpening, setWarmOpening] = useState(false);
  const { selected, roomId, team, tab: pageTab } = destination(data, route);
  // The tab the phone came from, so leaving the list or another conversation goes back there (redesign: four tabs at the bottom).
  const lastTab = useRef('home'); if (['home', 'today', 'pc', 'me'].includes(route.kind)) lastTab.current = route.kind;
  const [feedVersion, setFeedVersion] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pcDetail, setPcDetail] = useState(false);
  const [routineId, setRoutineId] = useState(null);
  const routineEditId = useRef(null);
  const chiefId = data?.bots?.find(item => item.isChief && !item.deletedAt)?.id;
  const setSelected = id => navigate(old => id ? { kind: 'bot', id } : old.kind === 'bot' ? { kind: 'home' } : old);
  const setRoomId = id => navigate(old => id ? { kind: 'room', id } : old.kind === 'room' ? { kind: 'home' } : old);
  const desktopDrafts = useRef(new Map()); const viewingKey = useRef(null);
  const [conversationDrafts, setConversationDrafts] = useState({});
  const draftField = (key, field, fallback) => ({
    value: conversationDrafts[key]?.[field] ?? fallback,
    set: update => setConversationDrafts(old => {
      const previous = old[key]?.[field] ?? fallback;
      const value = typeof update === 'function' ? update(previous) : update;
      return { ...old, [key]: { ...old[key], [field]: value } };
    })
  });
  const selectedBotRef = useRef(selected); selectedBotRef.current = selected;
  // The open room, and the create/edit sheet (null closed, {} new, {room} editing).
  const [roomSheet, setRoomSheet] = useState(null);
  const [sideCreateBot, setSideCreateBot] = useState(null);
  const [sideMenuRoom, setSideMenuRoom] = useState(null);
  const [sideRenameRoom, setSideRenameRoom] = useState(null);
  const [drawerSideAll, setDrawerSideAll] = useState({});
  const [draft, setDraft] = useState('');
  // A promotion can redirect Home while someone is typing. Keep that draft with its original recipient.
  const lastChief = useRef(chiefId);
  useLayoutEffect(() => {
    const previous = lastChief.current;
    lastChief.current = chiefId;
    if (previous === chiefId || route.kind !== 'home') return;
    if (previous) desktopDrafts.current.set(previous, draft);
    setDraft(desktopDrafts.current.get(chiefId) || '');
  }, [chiefId, route.kind, draft]);
  const [loadError, setLoadError] = useState('');
  const [runLog, setRunLog] = useState(null);
  const [logsVisible, setLogsVisible] = useState(false);
  const [logsCopied, setLogsCopied] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [connectionBusy, setConnectionBusy] = useState(false);
  // The window on the computer opens before its supervisor is up. For up to half a minute that is starting, not an error to act on.
  const [wakeOver, setWakeOver] = useState(false), everConnected = useRef(false);
  if (data?.supervisorConnected) everConnected.current = true;
  const starting = desktop && Boolean(data) && !everConnected.current && !wakeOver;
  useEffect(() => { if (!starting) return undefined; const timer = setTimeout(() => setWakeOver(true), 30000); return () => clearTimeout(timer); }, [starting]);
  const shownError = starting ? '' : loadError;
  const [sending, setSending] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [profileId, setProfileId] = useState(null); const [profileTab, setProfileTab] = useState(null);
  const [approvalBusy, setApprovalBusy] = useState(null);
  const [maintenanceVisible, setMaintenanceVisible] = useState(false);
  const [maintenanceBusy, setMaintenanceBusy] = useState(false);
  const [maintenanceText, setMaintenanceText] = useState('Backups ficam guardados neste celular, dentro do MyBots.');
  const [backupNames, setBackupNames] = useState([]);
  const [deskPage, setDeskPage] = useState(null); const [deskReturn, setDeskReturn] = useState(null); const [meVisit, setMeVisit] = useState(0); const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState(''); const [focusMessage, setFocusMessage] = useState(null); const [launchNotice, setLaunchNotice] = useState(null);
  const [libraryNotePath, setLibraryNotePath] = useState(null); const [memoryTopic, setMemoryTopic] = useState(null);
  const [walletVisible, setWalletVisible] = useState(false);
  const needsStateDetails = Boolean(pageTab || deskPage || maintenanceVisible || profileId || walletVisible);
  const stateDetails = useRef(needsStateDetails); stateDetails.current = needsStateDetails;
  // A file in the conversation: fetched from the supervisor in parts, then opened, shared or saved.
  const [fileSheet, setFileSheet] = useState(null);
  const [fileBusy, setFileBusy] = useState(null);
  const [fileNote, setFileNote] = useState('');
  // Shared from another app: waiting for the person to pick a bot (share), then handed to that chat (incoming).
  const [share, setShare] = useState(null);
  const [incoming, setIncoming] = useState(null);
  // In-app update: the latest release found, the download/install step, and when it was last checked.
  const [update, setUpdate] = useState(null);
  // A login the person typed in a bot's browser, waiting for "Salvar?" (the app keeps the password; this holds site and user).
  const [passwordAsk, setPasswordAsk] = useState(null);
  useEffect(() => {
    if (!nativeAvailable) return undefined;
    Promise.resolve(passwordOffer()).then(offer => offer && setPasswordAsk(offer)).catch(() => {});
    const subscription = onPasswordOffer(setPasswordAsk);
    return () => subscription.remove();
  }, []);
  const updateChecked = useRef(0);
  const staged = useRef(new Set());
  const supervisor = useRef(null);
  decisionHandler.current = (id, answer) => supervisor.current.call("decision.answer", { id, ...answer });
  const [notesVersion, setNotesVersion] = useState(0);
  const [noticesVersion, setNoticesVersion] = useState(0);
  const [voiceTrigger, setVoiceTrigger] = useState(0);
  const callNotes = useCallback((method, params) => supervisor.current.call(method, params), []);
  const phoneMode = useRef(mode); phoneMode.current = mode;
  const eventRefresh = useRef(null);
  // The supervisor's state has no messages: the open conversations are loaded by page (chat.page) and kept up to date
  // by the message events. `seq` is the number of the last applied event; a gap reloads the state and these pages.
  const chatsRef = { get current() { return appStore.getSnapshot().chats; } };
  const loadingPages = useRef(new Map());
  const lastReset = useRef('');
  useLayoutEffect(() => {
    if (!data?.reset || data.reset === lastReset.current) return;
    lastReset.current = data.reset;
    desktopDrafts.current.clear();
    staged.current.clear();
    resetBotCache(data.reset, backendRef.current || 'embedded').catch(error => setLoadError(nativeMessage(error)));
    setDraft(''); setConversationDrafts({}); setIncoming(null); setShare(null);
    setFileSheet(null); setProfileId(null); setRoomSheet(null); setCreateVisible(false);
    setSideCreateBot(null); setSideMenuRoom(null); setSideRenameRoom(null); setDrawerSideAll({});
    setMenuOpen(false); setSearchVisible(false); setRoutineId(null); routineEditId.current = null;
    setMaintenanceVisible(false); setDeskReturn(null); setDeskPage(null); navigate({ kind: 'home' });
    setNotesVersion(version => version + 1);
  }, [data?.reset]);
  const chatVersions = useRef(new Map());
  // Skills, memories and permissions of the bot whose profile is open (bot.profile).
  const [profile, setProfile] = useState(null);
  const phoneConnecting = useRef(null);
  const resyncing = useRef(null);
  useEffect(() => {
    let timer, idle; let writing = Promise.resolve();
    let previous = appStore.getSnapshot();
    const persist = () => {
      const { data, chats } = appStore.getSnapshot();
      if (!canStore || phoneMode.current !== 'phone' || !data?.supervisorConnected) return;
      const cache = conversationCache(localCacheRef.current, data, chats, savedRoute.current);
      localCacheRef.current = cache;
      writing = writing.catch(() => {}).then(() => writeLocalStore(cache, cacheKey)).catch(() => setLoadError('Não consegui atualizar a cópia local. Os dados continuam salvos no supervisor.'));
    };
    const stop = appStore.subscribe(() => {
      const next = appStore.getSnapshot();
      if (next.data === previous.data && next.chats === previous.chats) return;
      previous = next;
      clearTimeout(timer); idle?.cancel();
      timer = setTimeout(() => { idle = InteractionManager.runAfterInteractions(persist); }, 200);
    });
    const foreground = AppState.addEventListener('change', state => { if (state !== 'active') persist(); });
    const hide = () => persist();
    globalThis.addEventListener?.('pagehide', hide);
    return () => { stop(); foreground.remove(); globalThis.removeEventListener?.('pagehide', hide); clearTimeout(timer); idle?.cancel(); persist(); };
  }, []);


  const openSubPage = (nextPage, backTo = null) => { setDeskReturn(desktop ? backTo : null); setDeskPage(nextPage); };
  const closeDeskPage = () => { const target = deskReturn; setDeskReturn(null); setDeskPage(target); };
  const goHome = () => {
    routineEditId.current = null;
    if (selected) desktopDrafts.current.set(selected, draft);
    navigate({ kind: 'home' }); setDeskReturn(null); setDeskPage(null);
    setDraft(desktopDrafts.current.get(chiefId) || '');
  };
  const goTab = kind => {
    if (kind === 'home') return goHome();
    if (selected) desktopDrafts.current.set(selected, draft);
    navigate({ kind }); setDeskReturn(null); setDeskPage(null);
  };
  const openTeam = () => {
    if (selected) desktopDrafts.current.set(selected, draft);
    navigate({ kind: 'team' }); setDeskReturn(null); setDeskPage(null); setDraft('');
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!desktop && maintenanceVisible) return false;
      if (deskPage === 'memory' || deskPage === 'goals' || ['library', 'library-watches', 'library-style', 'library-map'].includes(deskPage)) return false;
      if (!desktop && deskPage === 'routines') { if (routineId) setRoutineId(null); else closeDeskPage(); return true; }
      if (['guide', 'ideas', 'notifications', 'feed'].includes(deskPage)) { closeDeskPage(); return true; }
      // The phone opens on the Chefe's conversation: back there leaves the app, from the list it returns to it, and from any
      // other conversation it goes to the list.
      if (!desktop) {
        if (route.kind === 'home') return false;
        if (['today', 'pc', 'me'].includes(route.kind)) goHome();
        else if (route.kind === 'team') goTab(lastTab.current);
        else if (lastTab.current !== 'home') goTab(lastTab.current); else openTeam();
        return true;
      }
      if (desktop && !roomId && !team && (!selected || selected === chiefId)) return false;
      goHome(); return true;
    });
    return () => subscription.remove();
  }, [selected, roomId, team, chiefId, draft, deskPage, route.kind, routineId, maintenanceVisible]);

  const stateRequest = useRef(0);
  const loadSupervisorState = useCallback(async () => {
    const request = ++stateRequest.current;
    const next = await supervisor.current.call('state.get', stateDetails.current ? {} : { view: 'startup' });
    if (phoneMode.current !== 'phone') return next;
    if (request !== stateRequest.current) return appStore.getSnapshot().data || next;
    const applied = appStore.snapshot(next); setLoadError('');
    // An event passed this answer on the way, so it was left out: read again, or what changed (an approval) would wait for the next event.
    if (!applied) { clearTimeout(eventRefresh.current); eventRefresh.current = setTimeout(() => { if (phoneMode.current === 'phone') loadSupervisorState().catch(error => setLoadError(error.message)); }, 300); }
    return applied ? next : appStore.getSnapshot().data || next;
  }, []);
  useEffect(() => {
    if (needsStateDetails && supervisor.current?.authenticated) loadSupervisorState().catch(error => setLoadError(error.message));
  }, [needsStateDetails, loadSupervisorState]);
  // Every (re)connection hands the supervisor the secrets key and, once per release, the connector bundle.
  const prepareSupervisor = useCallback(async () => {
    // The window on the computer only talks to the phone; secrets, connectors and the time zone are the phone's.
    if (desktop) return;
    // Using the computer's MyBots there is no supervisor here to prepare. Only the notices need a permission.
    if (backendRef.current === 'pc') { if (!pwa) notificationPermission().catch(() => {}); return; }
    await supervisor.current.call('secrets.unlock', { key: await readSecretsKey() });
    // Bot notifications are shown by MyBots itself; Android 13+ asks once.
    notificationPermission().catch(() => {});
    // Daily routines run on the phone's wall clock; the Node of the phone's Linux may not know the Android time zone.
    try { await supervisor.current.call('device.timezone', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }); } catch {}
    if (!(await supervisor.current.call('connectors.status')).installed) {
      await new Promise(resolve => InteractionManager.runAfterInteractions(resolve));
      if (supervisor.current.authenticated && backendRef.current !== 'pc')
        await supervisor.current.call('connectors.install', { data: await readConnectorBundle() });
    }
    // Notifications queued while the supervisor was down are delivered now.
    flushNotifications().catch(() => {});
    // Keeps routines and notices working with the screen off (only if the person did not turn it off).
    startKeepAlive()?.catch(() => {});
  }, []);
  // A page of a conversation: the latest (replacing what was loaded) or the one before the oldest loaded.
  const loadChat = useCallback(async (target, older = false, limit) => {
    const key = target.botId || target.roomId;
    const pending = loadingPages.current.get(key);
    // The other kind of page is on its way: wait for it and then ask for this one, or the tap would be lost.
    if (pending) { if (older !== pending.older) { await pending.work.catch(() => {}); return loadChat(target, older, limit); } return pending.work; }
    const before = older ? chatsRef.current[key]?.before : undefined;
    if (older && !before) return;
    let stale = false;
    const work = (async () => {
    const baseline = appStore.getSnapshot().chats[key]?.messages || [];
    const reset = appStore.getSnapshot().data?.reset;
    const version = chatVersions.current.get(key);
    const page = await supervisor.current.call('chat.page', { ...target, ...(before ? { before } : {}), ...(limit ? { limit } : {}) });
    // Read across a reset: what came may be from before it. Ask again, or the conversation would stay empty.
    if (appStore.getSnapshot().data?.reset !== reset || chatVersions.current.get(key) !== version) { stale = true; return; }
    appStore.page(key, page, older, baseline);
    })().finally(() => loadingPages.current.delete(key)).then(() => stale && !older ? loadChat(target, false, limit) : undefined);
    loadingPages.current.set(key, { work, older }); return work;
  }, []);
  // After a missed event or a reconnection: the state again, and the latest page of each loaded conversation.
  const resync = useCallback(() => {
    if (resyncing.current) return resyncing.current;
    resyncing.current = (async () => {
    const next = await loadSupervisorState();
    const known = [...(next.bots || []).map(bot => bot.id), ...(next.rooms || []).map(room => room.id)];
    setChats(old => Object.fromEntries(Object.entries(old).filter(([key]) => known.includes(key))));
    const key = viewingKey.current;
    if (key && known.includes(key)) await loadChat((next.rooms || []).some(room => room.id === key) ? { roomId: key } : { botId: key }).catch(() => {});
    })().finally(() => { resyncing.current = null; });
    return resyncing.current;
  }, []);
  useEffect(() => { if (data?.supervisorConnected) connectCharacters((method, params) => supervisor.current.call(method, params)); }, [data?.supervisorConnected]);
  useEffect(() => { syncDrawing(data?.drawing); }, [data?.drawing]);
  if (!supervisor.current) supervisor.current = Object.assign(new SupervisorClient({
    // Using the computer's MyBots the socket goes to the computer (pc-backend.js); otherwise, to the supervisor on this phone.
    WebSocketClass: function BackendSocket(url) { return backendRef.current === 'pc' ? new RemoteSocket(url) : new globalThis.WebSocket(url); },
    onEvent: (event, data) => {
      // A bot notice while the app is open: MyBots shows it and confirms, so it is not shown twice.
      if (event === 'bot.notify' && data?.id && pwa) return;
      if (event === 'bot.notify' && data?.id && !desktop) {
        showBotNotification(backendRef.current === 'pc' ? { ...data, remote: true } : data).then(shown => shown && backendRef.current !== 'pc' && supervisor.current.call('outbox.ack', { ids: [data.id] })).catch(() => {});
        return;
      }
      if (desktop && event === 'bot.notify' && data?.id) {
        notifyBot(data, { snapshot: appStore.getSnapshot(), openKey: viewingKey.current, open: item => openNotice(item) });
        return;
      }
      // Frames of a bot's Chrome on the computer go straight to its open panel, without reloading the state.
      // The reply as it is written goes straight to the store, without reloading anything.
      if (desktop && event === 'message.added') notifyReply(data, { snapshot: appStore.getSnapshot(), openKey: viewingKey.current, open: item => openNotice(item) });
      if (event === 'notices.changed') {
        setNoticesVersion(version => version + 1);
        if (typeof data?.unreadNotices === 'number') setData(old => old ? { ...old, unreadNotices: data.unreadNotices, unreadNoticesByPending: data.unreadNoticesByPending } : old);
        return;
      }
      if (event === 'feed.changed') { setFeedVersion(value => value + 1); return; }
      if (event === 'memory.changed') { setNotesVersion(version => version + 1); return; }
      if (event === 'notes.changed') { setNotesVersion(version => version + 1); return; }
      if (event === 'message.draft') { appStore.draft(data); return; }
      if (event === 'browser.frame') { for (const listener of browserFrames) listener(data); return; }
      // The browser's timeline and downloads go to the open conversation's panels.
      if (event === 'browser.step' || event === 'browser.download') { for (const listener of browserEvents) listener(event, data); return; }
      if (phoneMode.current === 'phone' && typeof data?.seq === 'number') {
        const result = appStore.event(event, data);
        if (result.duplicate) return;
        if (result.gap) { clearTimeout(eventRefresh.current); resync().catch(error => setLoadError(error.message)); return; }
        if (['message.added', 'message.updated', 'message.deleted', 'task.settled', 'chat.read'].includes(event) || (event === 'bot.updated' && 'bot' in data)) return;
        if (event === 'chat.reset') {
          const key = data.botId || data.roomId;
          chatVersions.current.set(key, (chatVersions.current.get(key) || 0) + 1);
          if (viewingKey.current === key) loadChat(data.botId ? { botId: key } : { roomId: key }).catch(() => {});
          return;
        }
        if (event === 'task.progress' && ('step' in data || (data.task && !data.task.roomId))) return;
      }
      clearTimeout(eventRefresh.current);
      eventRefresh.current = setTimeout(() => { if (phoneMode.current === 'phone') loadSupervisorState().catch(error => setLoadError(error.message)); }, 150);
    },
    onConnection: connected => {
      stateRequest.current++;
      if (connected) { setNotesVersion(version => version + 1); setFeedVersion(version => version + 1); }
      if (phoneMode.current !== 'phone') return;
      // A supervisor that restarted counts its events from zero again.
      if (connected) appStore.sequence(null);
      if (connected) {
        void resync().catch(error => setLoadError(error.message));
        void prepareSupervisor().catch(error => setLoadError(error.message));
      }
      else setData(current => current ? { ...current, supervisorConnected: false, connection: { available: false, loggedIn: false, message: desktop ? everConnected.current ? 'O MyBots do computador reiniciou. Reconectando…' : 'O MyBots está abrindo. Leva alguns segundos.' : backendRef.current === 'pc' ? 'Sem conexão com o computador. Ele precisa estar ligado. Reconectando…' : 'A conexão com o MyBots deste celular caiu. Reconectando…' } } : current);
    }
  }), {
    // The window on the computer: a refused token means the page is older than the node's; a fresh page has the right one.
    onFrame: buffer => { decodeWindowFrame(buffer).then(frame => { if (!frame) return; try { for (const listener of browserFrames) listener(frame); } finally { frame.bitmap.close(); } }).catch(() => {}); },
    onRefused: error => { if (desktop && /Acesso negado/.test(error?.message || '')) setTimeout(() => globalThis.location?.reload(), 1500); }
  });

  const localRecovery = useRef(null);
  // The saved conversations, with the reset generation they belong to: without it the first state looked like a reset just made and wiped the screen.
  const openSaved = saved => {
    if (appStore.getSnapshot().data) return;
    const opened = cachedState(saved, appStore.getSnapshot());
    if (!opened) return;
    if (opened.data.reset) lastReset.current = opened.data.reset;
    localCacheRef.current = saved;
    savedRoute.current = opened.route;
    navigate(route => route.kind === 'home' ? opened.route : route);
    setWarmOpening(true);
    appStore.hydrate(opened);
    setInitialLoading(false);
  };
  const refreshPhone = useCallback(async (saved = localCache) => {
    if (!nativeAvailable && !desktop && !pwa) throw new Error('O supervisor exige o APK próprio do MyBots.');
    if (phoneConnecting.current) return phoneConnecting.current;
    phoneConnecting.current = (async () => {
      // Using the computer's MyBots: connect to it over the secure channel and load its state.
      if (backendRef.current === 'pc') {
        // The conversation saved from the computer shows right away; a copy of the phone's own MyBots is another history.
        openSaved(saved?.backend === 'pc' ? saved : null);
        setData(current => ({ active: [], models: [], supervisorConnected: false, connection: { available: false, loggedIn: false, message: 'Conectando ao seu computador…' }, device: 'MyBots no computador', ...(current || {}), bots: current?.bots || [] }));
        await supervisor.current.connect({ port: 0, token: 'canal' });
        return loadSupervisorState();
      }
      if (desktop) {
        openSaved(saved);
        setData(current => current || { bots: [], active: [], models: [], supervisorConnected: false, connection: { available: false, loggedIn: false, message: 'Conectando ao celular pelo computador…' }, device: 'MyBots no computador' });
        await supervisor.current.connect({ port: desktop.port, token: desktop.token });
        return loadSupervisorState();
      }
      const store = { ...emptyLocalStore(), ...(saved || {}), mode: 'phone', bots: saved?.bots || [] };
      setLocalCache(store);
      openSaved(store);
      // While reconnecting the screen keeps what it had: the old saved list in its place sent the conversation back to the start page for an instant.
      setData(current => ({ ...(current || {}), bots: current?.bots || store.bots.filter(bot => !bot.deletedAt), rooms: current?.rooms || store.rooms || [], active: current?.active || [], models: current?.models || [],
        supervisorConnected: supervisor.current.authenticated, connection: supervisor.current.authenticated ? current?.connection : { available: false, loggedIn: false, message: 'Conectando ao MyBots deste celular…' }, device: 'Neste celular' }));
      localRecovery.current ||= localSupervisorRecovery({ client: supervisor.current, readPairing, savePairing, isAlive: localSupervisorAlive, start: async () => {
        if (!embeddedEnabled()) throw new Error('Ative "Usar só neste celular" em Ajustes ou conecte o computador.');
        setData(current => ({ ...current, connection: { available: false, loggedIn: false, message: 'Iniciando o MyBots neste celular…' } }));
        // Pairing returns a secret: never pass this operation through the diagnostic logger.
        const parts = await supervisorParts();
        for (let index = 0; index < parts; index++) {
          const staged = await runNative('pairPart', { index });
          if (staged.exitCode !== 0 || staged.errorMessage) throw new Error('Não consegui preparar o MyBots deste celular. Toque em conectar novamente.');
        }
        const result = await runNative('pair', {});
        if (result.exitCode !== 0 || result.errorMessage) {
          setRunLog({ operation: 'pair', startedAt: new Date().toISOString(), exitCode: result.exitCode, stderr: result.stderr, errorMessage: result.errorMessage });
          throw new Error('Não consegui iniciar o MyBots deste celular. Toque em conectar novamente; se repetir, envie os detalhes em Ajustes → Ajuda.');
        }
        let envelope; try { envelope = JSON.parse(result.stdout.trim().split('\n').pop()); } catch { throw new Error('O MyBots deste celular não confirmou o início.'); }
        return envelope;
      } });
      await localRecovery.current();
      return loadSupervisorState();
    })().finally(() => { phoneConnecting.current = null; });
    return phoneConnecting.current;
  }, [localCache, loadSupervisorState]);
  const refresh = useCallback(() => refreshPhone(), [refreshPhone]);
  useEffect(() => {
    let mounted = true;
    const loadFromLink = async url => {
      if (desktop) { await refreshPhone(await readLocalStore(cacheKey)); return; }
      // The iPhone: the computer's QR opens this page with the pairing in the fragment (never sent to a server). Pair and clear it.
      if (pwa && /#p=/.test(globalThis.location?.hash || '')) {
        const link = globalThis.location.href;
        try { globalThis.history.replaceState(null, '', globalThis.location.pathname + globalThis.location.search); } catch {}
        if (mounted) setSetup(true);
        await pairPc(link); return;
      }
      {
        const [saved, pc] = canStore ? await Promise.all([readLocalStore(), loadLink()]) : [null, null];
        // The person's choice wins; before any choice, a pairing with a computer means the computer's MyBots, and a phone that
        // already ran its own supervisor keeps it.
        let chosen = saved?.backend || (saved?.supervisorMigrated || saved?.mode === 'phone' ? 'embedded' : pc ? 'pc' : null);
        // 'termux' is what versions before 0.94.17 saved for the phone's own MyBots: it now always runs inside the app. Nothing is
        // brought over from an old Termux; what the computer has comes back by syncing.
        if (chosen === 'termux') { chosen = 'embedded'; if (saved) { saved.backend = 'embedded'; if (canStore) Promise.resolve().then(() => writeLocalStore(saved)).catch(() => {}); } }
        if (chosen === 'embedded' && !embeddedEnabled()) {
          if (embeddedSupported()) setEmbedded(true);
          else chosen = pc ? 'pc' : null;
        }
        if (chosen === 'pc' && pc) {
          backendRef.current = 'pc';
          if (mounted) { setBackend('pc'); setMode('phone'); if (saved) setLocalCache(saved); }
          await refreshPhone(saved);
          return;
        }
        if (chosen === 'embedded') {
          backendRef.current = 'embedded';
          if (mounted) { setBackend('embedded'); setMode('phone'); setLocalCache(saved); }
          await refreshPhone(saved);
          return;
        }
        // Nothing set up yet: the welcome screen (connect to the computer, or the phone's own MyBots).
        if (mounted) setSetup(true);
        return;
      }
    };
    const subscription = Linking.addEventListener('url', event => {
      loadFromLink(event.url).catch(error => { if (mounted) setLoadError(error.message); })
        .finally(() => { if (mounted) setInitialLoading(false); });
    });
    Linking.getInitialURL().then(url => loadFromLink(url))
      .catch(error => { if (mounted) setLoadError(error.message); })
      .finally(() => { if (mounted) setInitialLoading(false); });
    return () => { mounted = false; subscription.remove(); };
  }, []);

  // The phone's own MyBots runs inside the app and Android may stop it (memory, battery, child processes). While the app is on the
  // screen and it does not answer, it is started again instead of only knocking on the socket; also as soon as the app comes back.
  useEffect(() => {
    if (desktop || pwa || mode !== 'phone' || backend !== 'embedded') return undefined;
    let down = 0, failures = 0;
    const revive = () => {
      if (supervisor.current.authenticated || phoneConnecting.current || AppState.currentState !== 'active') return;
      refreshPhone().then(() => { failures = 0; setLoadError(''); }).catch(error => { failures++; setLoadError(error.message); });
    };
    // Every 5 s; the first try after 10 s down (the socket's own reconnection gets a chance), later ones up to a minute apart.
    const timer = setInterval(() => {
      if (supervisor.current.authenticated) { down = 0; failures = 0; return; }
      if (++down >= Math.min(12, 2 * 2 ** failures)) { down = 0; revive(); }
    }, 5000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') setTimeout(revive, 1500); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [mode, backend, refreshPhone]);

  // Using the computer's MyBots, the computer holds the other half of the saved logins: they meet whenever the app is open and connected, and every 30 s.
  useEffect(() => {
    if (!nativeAvailable || backend !== 'pc' || mode !== 'phone' || desktop || pwa) return;
    let busy = false;
    const run = () => { if (busy || AppState.currentState !== 'active' || !supervisor.current.authenticated) return; busy = true; syncPasswords((method, params) => supervisor.current.call(method, params)).catch(() => {}).finally(() => { busy = false; }); };
    run(); const timer = setInterval(run, 30000);
    return () => clearInterval(timer);
  }, [backend, mode, data?.supervisorConnected]);
  useEffect(() => {
    if (mode !== 'phone') { supervisor.current.close(); return; }
    const refreshState = (latest = false) => {
      if (supervisor.current.authenticated) (latest ? resync() : loadSupervisorState()).catch(error => setLoadError(error.message));
      else if (!phoneConnecting.current) refreshPhone().catch(error => setLoadError(error.message));
    };
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refreshState(true); });
    const timer = setInterval(() => { if (AppState.currentState === 'active' && supervisor.current.authenticated) refreshState(); }, 15000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, [mode, loadSupervisorState, refreshPhone, resync]);
  useEffect(() => () => { clearTimeout(eventRefresh.current); supervisor.current.close(); }, []);

  // Pictures in the conversation are read through the same file call as Open / Share / Save (in 3 MB parts).
  useEffect(() => {
    setImageReader(async file => {
      let offset = 0, data = '';
      do { const part = await supervisor.current.call('file.read', { id: file.id, offset }); data += part.chunk; offset = part.next; } while (offset !== null);
      return `data:${file.mime};base64,${data}`;
    });
  }, []);
  const openConversationFile = file => {
    setFileNote('');
    if (!file.id && file.reference && file.botId) {
      const messages = chatsRef.current[file.botId]?.messages || [];
      const matches = new Map(messages.flatMap(message => message.attachments || []).filter(item => item.name === file.name).map(item => [item.id, item]));
      if (matches.size === 1) file = [...matches.values()][0];
    }
    setFileSheet({ ...file });
  };
  const fileAct = async (file, action) => {
    setFileBusy(file.id); setFileNote('');
    // On the computer the node saves the file in ~/Downloads and opens it with the default app.
    if (desktop) {
      try { const result = await supervisor.current.call('desktop.file', { id: file.id, name: file.name, action }); if (action === 'save') setFileNote(`Salvo em ${result.path}.`); else setFileSheet(null); }
      catch (error) { setFileNote(error.message); } finally { setFileBusy(null); }
      return;
    }
    // The iPhone's web app: the file is read from the computer and handed to the browser as a download.
    if (pwa) {
      try { await downloadFromComputer((method, params) => supervisor.current.call(method, params), file); if (action === 'save') setFileNote('Arquivo baixado.'); else setFileSheet(null); }
      catch (error) { setFileNote(error.message); } finally { setFileBusy(null); }
      return;
    }
    const reset = appStore.getSnapshot().data?.reset;
    try {
      if (!staged.current.has(file.id)) {
        let offset = 0, first = true;
        do {
          const part = await supervisor.current.call('file.read', { id: file.id, offset });
          if (appStore.getSnapshot().data?.reset !== reset) return;
          await fileStage(file.id, file.name, part.chunk, !first); first = false; offset = part.next;
        } while (offset !== null);
        staged.current.add(file.id);
      }
      const result = await fileAction(file.id, file.name, file.mime || 'application/octet-stream', action);
      if (action === 'save') setFileNote(`Salvo em ${result}.`); else setFileSheet(null);
    } catch (error) { setFileNote(nativeMessage(error)); }
    finally { setFileBusy(null); }
  };
  const completeItem = async id => {
    try { await supervisor.current.call('item.complete', { id }); await loadSupervisorState(); return true; } catch (error) { setLoadError(error.message); return false; }
  };
  const checkConnection = async () => {
    setConnectionBusy(true);
    try {
      if (supervisor.current.authenticated) { await supervisor.current.call('connection.refresh'); await loadSupervisorState(); }
      else await refreshPhone();
    }
    catch (error) { setLoadError(error.message); }
    finally { setConnectionBusy(false); }
  };
  const pinMessage = (message, pinned) => supervisor.current.call('message.pin', { messageId: message.id, pinned });
  const reactMessage = (message, emoji) => supervisor.current.call('message.react', { messageId: message.id, emoji });
  const deleteMessage = async message => {
    await supervisor.current.call('message.delete', { messageId: message.id });
    await loadSupervisorState();
  };
  const openSearch = initial => { setSearchQuery(typeof initial === 'string' ? initial : ''); setSearchVisible(true); };
  const jumpToMessage = async item => {
    if (desktop) setDeskPage(null);
    const target = item.kind === 'room' ? { roomId: item.ownerId } : { botId: item.ownerId };
    if (item.kind === 'room') { setRoomId(item.ownerId); setSelected(null); }
    else { setSelected(item.ownerId); setRoomId(null); setDraft(''); }
    const msgId = item.message?.id;
    if (!msgId) return;
    setFocusMessage({ id: msgId, seq: Date.now(), notice: true, ownerId: item.ownerId });
    const hasMessage = () => chatsRef.current[item.ownerId]?.messages?.some(entry => entry.id === msgId);
    if (hasMessage() || !supervisor.current.authenticated) return;
    if (!chatsRef.current[item.ownerId]?.before) await loadChat(target).catch(() => null);
    while (!hasMessage() && chatsRef.current[item.ownerId]?.more) {
      const before = chatsRef.current[item.ownerId].before;
      await loadChat(target, true, 200).catch(() => null);
      if (chatsRef.current[item.ownerId]?.before === before) break;
    }
  };
  const openNotice = item => {
    setDeskReturn(null); setDeskPage(null); setProfileId(null); setCreateVisible(false);
    setMaintenanceVisible(false); setFileSheet(null);
    setLaunchNotice(item);
  };
  useEffect(() => {
    if (!launchNotice) return;
    const { id, botId, roomId, messageId } = launchNotice;
    const ownerId = roomId || botId;
    if (!ownerId) { setLaunchNotice(null); return; }
    void jumpToMessage({ kind: roomId ? 'room' : 'bot', ownerId, message: { id: messageId } });
    if (data?.supervisorConnected) {
      if (id) supervisor.current.call('notices.read', { id }).catch(() => {});
      setLaunchNotice(null);
    }
  }, [launchNotice, data?.supervisorConnected]);
  const sendConversation = async (target, text, options = {}) => {
    const key = target.botId || target.roomId;
    const requestId = createId();
    const optimistic = text.length > 0 && text.length <= 8000 && !options.attachments?.length;
    if (optimistic) appStore.showOutgoing(key, requestId, text);
    try {
      const result = await supervisor.current.call(target.roomId ? 'room.send' : 'chat.send', { ...target, requestId, text, ...options });
      if (optimistic && appStore.awaiting(key, requestId)) {
        if (result?.messageId) await loadChat(target).catch(() => {});
        appStore.clearOutgoing(key, requestId);
      }
      return result;
    } catch (error) {
      if (optimistic) appStore.clearOutgoing(key, requestId);
      throw error;
    }
  };
  const send = async (text, files = []) => {
    const bot = data?.bots.find(item => item.id === selected);
    // The supervisor queues messages sent while the bot works.
    if (!bot || maintenanceBusy || (!text.trim() && !files.length) || sending) return false;
    const clearSentDraft = () => { desktopDrafts.current.delete(bot.id); if (selectedBotRef.current === bot.id) setDraft(''); };
    // "/clear" (or /limpar, /nova): not a message for the bot but a new IA session for this conversation, like in a terminal chat.
    if (CLEAR.test(text.trim()) && !files.length) {
      setSending(true);
      try { await supervisor.current.call('bot.newSession', { botId: bot.id }); clearSentDraft(); await loadSupervisorState(); return true; }
      catch (error) { setLoadError(error.message); return false; } finally { setSending(false); }
    }
    setSending(true);
    // Like any messenger, the field empties at once; the text only comes back if it could not be sent.
    const editingRoutine = bot.isChief && routineEditId.current;
    clearSentDraft();
    try { await sendConversation({ botId: bot.id }, text.trim(), { ...(editingRoutine ? { routineEditId: editingRoutine } : {}), ...(files.length ? { attachments: await uploadWebFiles((...args) => supervisor.current.call(...args), bot.id, files) } : {}) }); }
    catch (error) { if (selectedBotRef.current === bot.id) setDraft(old => old.trim() ? old : text); setLoadError(error.message); setSending(false); return false; }
    routineEditId.current = null;
    setSending(false);
    loadSupervisorState().catch(error => setLoadError(error.message));
    return true;
  };
  const cancelTask = async taskId => {
    try { await supervisor.current.call('task.cancel', { taskId }); await loadSupervisorState(); }
    catch (error) { setLoadError(error.message); }
  };
  // "Usar outra IA" when the limit ran out: that IA becomes the bot's reserve (Perfil > Se o limite acabar), which answers while the limit lasts.
  const reserveFor = async fallback => {
    const bot = data?.bots.find(item => item.id === selected); if (!bot) return;
    await supervisor.current.call('bot.update', { botId: bot.id, fallback });
    await loadSupervisorState();
  };
  const saveSettings = async (model, reasoningEffort, provider, account) => {
    const bot = data?.bots.find(item => item.id === selected);
    if (!bot || maintenanceBusy || savingSettings || data.active?.includes(bot.id)) return;
    setSavingSettings(true);
    try {
      await supervisor.current.call('bot.update', { botId: bot.id, model, reasoningEffort, ...(provider ? { provider } : {}), ...(account !== undefined ? { aiAccount: account === DEFAULT_ACCOUNT ? '' : account } : {}) });
      await loadSupervisorState();
    }
    catch (error) { setLoadError(error.message); }
    finally { setSavingSettings(false); }
  };
  const createBot = async (payload, extra = {}) => {
    if (maintenanceBusy) throw new Error('Aguarde o backup ou a restauração terminar.');
    const bot = await supervisor.current.call('bot.create', payload);
    await loadSupervisorState(); if (desktop) setDeskPage(null); setSelected(bot.id); setDraft(extra.first || ''); setCreateVisible(false);
  };
  // Where this phone's MyBots lives: the computer's (paired by its QR), or a supervisor of its own inside the app that
  // syncs with the computer. Switching never deletes anything: the data stays where it was.
  const saveChoice = async (patch) => {
    const saved = { ...((canStore ? await readLocalStore() : null) || emptyLocalStore()), ...patch, mode: 'phone' };
    if (canStore) await writeLocalStore(saved); setLocalCache(saved); return saved;
  };
  const openBackend = async (next, saved) => {
    backendRef.current = next; setBackend(next); setMode('phone'); setSetup(false); setLoadError('');
    supervisor.current.close(); setData(null); setInitialLoading(true);
    try { await refreshPhone(saved); } catch (error) { setLoadError(error.message); } finally { setInitialLoading(false); }
  };
  const pairPc = async qr => {
    setSetupBusy(true); setSetupError('');
    try { await pairFromQr(qr); } catch (error) { setSetupError(error.message || 'Não consegui parear com o computador.'); setSetupBusy(false); return; }
    try { setEmbedded(false); await openBackend('pc', await saveChoice({ backend: 'pc' })); } finally { setSetupBusy(false); }
  };
  // The phone's own MyBots with everything inside the app, run by EmbeddedRuntime.
  const enableEmbedded = async () => {
    if (data?.active?.length) { setSetupError('Aguarde a resposta atual terminar.'); return; }
    setSetupBusy(true); setSetupError(''); setConnectionBusy(true);
    try { setEmbedded(true); await openBackend('embedded', await saveChoice({ backend: 'embedded' })); } finally { setSetupBusy(false); setConnectionBusy(false); }
  };
  const useComputerOnly = async () => {
    if (!currentLink()) return;
    if (data?.active?.length) { setLoadError('Aguarde a resposta atual terminar antes de trocar.'); return; }
    setConnectionBusy(true);
    try { setEmbedded(false); await openBackend('pc', await saveChoice({ backend: 'pc' })); } finally { setConnectionBusy(false); }
  };
  const forgetPc = async () => {
    await forgetLink(); supervisor.current.close();
    const saved = { ...((canStore ? await readLocalStore() : null) || emptyLocalStore()) }; delete saved.backend;
    if (canStore) await writeLocalStore(saved);
    backendRef.current = null; setBackend(null); setData(null); setMaintenanceVisible(false); setSetup(true);
  };
  const saveBackup = async () => {
    return supervisor.current.call('backup.create');
  };
  const maintenance = async action => {
    if (maintenanceBusy) return;
    setMaintenanceBusy(true);
    try { await action(); }
    catch (error) { setMaintenanceText(error.message); }
    finally { setMaintenanceBusy(false); }
  };
  const restoreBackup = name => Alert.alert('Restaurar este backup?', 'Bots e conversas serão substituídos pelo estado salvo. Antes, uma cópia do estado atual será salva neste celular.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Restaurar', onPress: () => maintenance(async () => {
      if (data?.active?.length || sending) throw new Error('Aguarde as respostas terminarem antes de restaurar.');
      const backup = validateBackup(await supervisor.current.call('backup.read', { name }));
      await supervisor.current.call('backup.restore', { snapshot: backup });
      await resync();
      setDraft('');
      setMaintenanceText('Backup restaurado. Bots e identificadores foram preservados.');
    }) }
  ]);
  const deleteBot = target => Alert.alert(`Apagar ${target.name}?`, 'O bot e suas conversas serão removidos. Backups anteriores continuam disponíveis.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Apagar bot', style: 'destructive', onPress: async () => {
      try {
        if (maintenanceBusy) throw new Error('Aguarde a manutenção terminar.');
        await supervisor.current.call('bot.delete', { botId: target.id }); await loadSupervisorState();
        if (profileId === target.id) setProfileId(null);
        if (selected === target.id) { setSelected(null); setDraft(''); }
      } catch (error) { setLoadError(error.message); }
    } }
  ]);
  const copyLogs = async () => {
    if (!runLog) return;
    try {
      await copyLogText(formatRunLog(runLog));
      setLogsCopied(true);
    } catch { setLogsCopied(false); }
  };
  const respondApproval = async (approval, approved, always = false, reason = '') => {
    setApprovalBusy(approval.id);
    try { await supervisor.current.call(...(approval.kind === 'negotiation' ? ['negotiation.respond', { offerId: approval.offerId, accept: approved, reason }] : ['approval.respond', { approvalId: approval.id, actionHash: approval.actionHash, approved, always, reason }])); await loadSupervisorState(); }
    catch (error) { Alert.alert('Não consegui registrar a decisão', nativeMessage(error)); }
    finally { setApprovalBusy(null); }
  };
  const openLogs = runLog ? () => { setLogsCopied(false); setLogsVisible(true); } : null;
  const { width: windowWidth } = useWindowDimensions();
  // React Native's Alert does nothing on the web: on the computer the same confirmations open as a small dialog.
  const [confirm, setConfirm] = useState(null);
  useEffect(() => { if (desktop) Alert.alert = (title, message, buttons = [{ text: 'OK' }]) => setConfirm({ title, message, buttons }); }, []);
  const resetApp = async confirmation => {
    const result = await supervisor.current.call('app.reset', { confirmation });
    setMaintenanceVisible(false); setDeskReturn(null); setDeskPage(null); navigate({ kind: 'home' });
    const where = result.deviceKind === 'computer' ? 'no computador' : 'no celular';
    const message = [
      `Backup salvo ${where} em ${result.backup.path}.`,
      result.paired && 'O outro aparelho recebe o reset quando se conectar.',
      result.cleanupPending && 'Alguns arquivos locais ainda aguardam limpeza.'
    ].filter(Boolean).join('\n\n');
    setConfirm({ title: 'MyBots resetado', message, buttons: [{ text: 'OK' }] });
    loadSupervisorState().catch(error => setLoadError(error.message));
  };
  const bot = data?.bots.find(item => item.id === selected);
  const room = data?.rooms?.find(item => item.id === roomId);
  const chatCovered = deskPage || profileId || maintenanceVisible || searchVisible || menuOpen || createVisible ||
    roomSheet || fileSheet || confirm;
  const visibleKey = chatCovered ? null : room?.id || bot?.id;
  const openKey = mode === 'phone' && data?.supervisorConnected ? room?.id || bot?.id : null;
  useEffect(() => {
    if (!openKey) return;
    loadChat(room ? { roomId: openKey } : { botId: openKey }).catch(error => setLoadError(nativeMessage(error)));
  }, [openKey]);
  useEffect(() => {
    if (!visibleKey) return;
    const next = room ? { kind: 'room', id: visibleKey } : route.kind === 'home' ? { kind: 'home' } : { kind: 'bot', id: visibleKey };
    if (next.kind === savedRoute.current.kind && next.id === savedRoute.current.id) return;
    savedRoute.current = next;
    const { data, chats } = appStore.getSnapshot();
    if (canStore && data?.bots?.length) {
      const cache = conversationCache(localCacheRef.current, data, chats, next);
      localCacheRef.current = cache;
      writeLocalStore(cache, cacheKey).catch(() => {});
    }
  }, [visibleKey, roomId, route.kind]);
  // On entry, leave the divider in view even if the first unread message is on an older page.
  useEffect(() => {
    const targetKey = room?.id || bot?.id;
    if (!targetKey || launchNotice) return;
    let cancelled = false;
    const target = room ? { roomId: targetKey } : { botId: targetKey };
    const position = async () => {
      const snapshot = appStore.getSnapshot();
      const id = (room ? snapshot.data?.rooms : snapshot.data?.bots)?.find(item => item.id === targetKey)?.firstUnreadId;
      if (!id) return;
      const hasMessage = () => chatsRef.current[targetKey]?.messages.some(message => message.id === id);
      if (!hasMessage() && openKey) {
        await loadChat(target);
        while (!cancelled && !hasMessage() && chatsRef.current[targetKey]?.more) {
          const before = chatsRef.current[targetKey].before;
          await loadChat(target, true, 200);
          if (chatsRef.current[targetKey]?.before === before) break;
        }
      }
      if (!cancelled && hasMessage()) setFocusMessage(current => current?.notice && current.ownerId === targetKey ? current : { id, seq: Date.now(), quiet: true });
    };
    position().catch(() => {});
    return () => { cancelled = true; };
  }, [room?.id, bot?.id, openKey]);
  const reading = useRef({ key: null, seen: new Set() });
  const markVisible = useCallback(ids => {
    if (!visibleKey || AppState.currentState === 'background' || AppState.currentState === 'inactive' ||
        globalThis.document?.visibilityState === 'hidden' || globalThis.document?.hasFocus?.() === false) return;
    if (reading.current.key !== visibleKey) reading.current = { key: visibleKey, seen: new Set() };
    const { seen } = reading.current;
    for (const id of ids) seen.add(id);
    const snapshot = appStore.getSnapshot();
    const item = (room ? snapshot.data?.rooms : snapshot.data?.bots)?.find(item => item.id === visibleKey);
    if (!item?.firstUnreadId || !seen.has(item.firstUnreadId) || !supervisor.current.authenticated) return;
    const target = room ? { roomId: visibleKey } : { botId: visibleKey };
    const messageIds = [item.firstUnreadId, ...[...seen].filter(id => id !== item.firstUnreadId).slice(-499)];
    supervisor.current.call('chat.read', { ...target, messageIds }).catch(() => {});
  }, [visibleKey, Boolean(room)]);
  useEffect(() => { if (!visibleKey) reading.current = { key: null, seen: new Set() }; }, [visibleKey]);
  const loadProfile = useCallback(id => supervisor.current.call('bot.profile', { botId: id }).then(setProfile).catch(error => setLoadError(nativeMessage(error))), []);
  useEffect(() => { if (profileId && mode === 'phone') loadProfile(profileId); else setProfile(null); }, [profileId, notesVersion]);
  const shownProfile = profile?.botId === profileId ? profile : null;
  // After a change in the profile: the state and the profile's own lists.
  const profileChanged = async () => { await loadSupervisorState(); if (profileId) await loadProfile(profileId); };
  const roomSave = async payload => {
    if (roomSheet?.room) await supervisor.current.call('room.update', { roomId: roomSheet.room.id, ...payload });
    else { const created = await supervisor.current.call('room.create', payload); if (desktop) setDeskPage(null); setRoomId(created.id); setSelected(null); }
    await loadSupervisorState(); setRoomSheet(null);
  };
  const roomDelete = target => Alert.alert(`Apagar a sala ${target.name}?`, 'A conversa da sala some. Os bots e as conversas privadas deles continuam.', [{ text: 'Cancelar', style: 'cancel' },
    { text: 'Apagar sala', style: 'destructive', onPress: async () => { try { await supervisor.current.call('room.delete', { roomId: target.id }); setRoomSheet(null); setRoomId(null); await loadSupervisorState(); } catch (error) { setLoadError(nativeMessage(error)); } } }]);
  const openMainChatOf = targetRoom => {
    const ownerId = targetRoom?.botIds?.[0];
    setRoomId(null);
    if (desktop) setDeskPage(null);
    if (ownerId && ownerId !== chiefId) openDesktopBot(ownerId);
    else goHome();
  };
  const sideDelete = async target => {
    const owner = data?.bots?.find(item => target?.botIds?.includes(item.id));
    const copy = await sideDeleteCopy(callNotes, target.id, owner?.name).catch(error => { setLoadError(nativeMessage(error)); return null; });
    if (copy) setConfirm({
      ...copy,
      buttons: [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Apagar conversa', style: 'destructive', onPress: async () => {
          try {
            await deleteSideChat(callNotes, loadSupervisorState, target.id);
            if (roomId === target.id) openMainChatOf(target);
          } catch (error) { setLoadError(nativeMessage(error)); }
        } }
      ]
    });
  };
  // Tapping a bot notification or widget opens that bot's conversation, whether MyBots was closed or in the background.
  useEffect(() => {
    if (!nativeAvailable) return undefined;
    const open = payload => {
      const id = typeof payload === 'string' ? payload : payload?.botId;
      const action = typeof payload === 'object' ? payload?.action : null;
      const noticeId = typeof payload === 'object' ? payload?.noticeId : null;
      if (noticeId) openNotice({ id: noticeId, botId: id, roomId: payload.roomId, messageId: payload.messageId });
      if (id || action === 'voice') {
        setDeskPage(null); setRoomId(null); setProfileId(null); setCreateVisible(false); setMaintenanceVisible(false); setFileSheet(null); setDraft('');
        if (id && !noticeId) setSelected(id); else if (!id && !noticeId) navigate({ kind: 'home' });
        if (action === 'voice') setVoiceTrigger(Date.now());
        if (id) supervisor.current?.call('state.get').then(state => { if (/captcha|desafio/i.test(state.browser?.help?.[id]?.reason || '')) return supervisor.current.call('browser.control', { botId:id,who:'person' }).then(loadSupervisorState); }).catch(() => {});
      }
    };
    const check = () => { Promise.resolve(takeLaunchIntent ? takeLaunchIntent() : takeLaunchBot()).then(open).catch(() => {}); };
    check();
    const subscription = onOpenBot(open);
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') check(); });
    return () => { subscription.remove(); foreground.remove(); };
  }, []);
  useEffect(() => {
    if (!nativeAvailable) return undefined;
    const check = () => { Promise.resolve(takeShare()).then(next => next && setShare(next)).catch(() => {}); };
    check();
    const subscription = onShare(check);
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') check(); });
    return () => { subscription.remove(); foreground.remove(); };
  }, []);
  const checkUpdate = useCallback(async function checkUpdate(manual = false, foreground = false) {
    if (!nativeAvailable) return;
    if (!manual && Date.now() - updateChecked.current < (foreground ? 0.25 : 6) * 3600000) return;
    updateChecked.current = Date.now();
    if (manual) setUpdate(old => ({ ...old, checking: true, error: '' }));
    try { const info = await updateCheck(); setUpdate(old => ({ ...old, info, checking: false, error: '', dismissed: manual ? false : old?.dismissed })); }
    catch (error) {
      setUpdate(old => ({ ...old, checking: false, error: manual ? nativeMessage(error) : '' }));
      // The network may not be up yet when the app opens: try again in a minute.
      if (!manual) { updateChecked.current = 0; setTimeout(() => checkUpdate(), 60000); }
    }
  }, []);
  useEffect(() => {
    if (!nativeAvailable) return undefined;
    checkUpdate();
    const subscription = onUpdate(step => setUpdate(old => ({ ...old, step })));
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') { checkUpdate(false, true); resumeUpdate.current?.(); } });
    return () => { subscription.remove(); foreground.remove(); };
  }, [checkUpdate]);
  // Back from "Instalar apps desconhecidos": the update continues by itself.
  const resumeUpdate = useRef(null);
  resumeUpdate.current = () => { if (update?.step?.state === 'permission') updateCanInstall().then(allowed => allowed && installUpdate()).catch(() => {}); };
  const installUpdate = async () => {
    const info = update?.info; if (!info?.apkUrl) return;
    setUpdate(old => ({ ...old, step: { state: 'downloading', percent: 0 } }));
    try { const result = await updateInstall(info.apkUrl, info.shaUrl); if (result === 'permission') setUpdate(old => ({ ...old, step: { state: 'permission' } })); }
    catch (error) { setUpdate(old => ({ ...old, step: { state: 'error', message: nativeMessage(error) } })); }
  };
  const pickShare = target => {
    setIncoming({ ...share, botId: target.id }); setShare(null);
    setSelected(target.id); setRoomId(null); setProfileId(null); setCreateVisible(false);
    const text = shareText(share);
    setDraft(old => selected === target.id && old.trim() ? `${old.trim()}\n${text}`.trim() : text);
  };
  // Direct Share from the system sheet names its bot; the others ask which one.
  useEffect(() => {
    if (!share?.botId || !data?.bots) return;
    const target = data.bots.find(item => item.id === share.botId);
    if (target) pickShare(target); else setShare({ ...share, botId: null });
  }, [share, data?.bots]);
  const deliveryStep = mode === 'phone' ? async (step, message) => {
    if (step.kind === 'save') return callNotes('library.save_reply', { id: message.id });
    if (step.kind === 'routine' && chiefId) {
      goHome();
      setDraft(mergeNextStepDraft(desktopDrafts.current.get(chiefId) || '', nextStepDraft(step, message)));
    }
    if (step.kind === 'view_routine') openRoutines(message.routineDelivery.id);
    const file = nextStepFile(message);
    if (step.kind === 'library') {
      setDeskPage('library');
      if (file) openConversationFile(file);
    }
    if (step.kind === 'open_pc' && desktop && file) return callNotes('desktop.file', { id: file.id, name: file.name, action: 'open' });
  } : undefined;
  const showFeature = id => {
    if (id === 'routines') { setDeskPage(null); openRoutines(); }
    else if (id === 'rooms') {
      if (desktop) setDeskPage('rooms');
      else {
        openTeam();
        if (data.bots.filter(item => !item.deletedAt).length >= 2) setRoomSheet({});
      }
    } else if (id === 'pc' && !desktop) goTab('pc');
    else setDeskPage(id);
  };
  const roomText = room && desktop ? draftField(`room:${room.id}`, 'text', '') : null;
  const roomFiles = room && desktop ? draftField(`room:${room.id}`, 'files', []) : null;
  const botFiles = bot && desktop ? draftField(`bot:${bot.id}`, 'files', []) : null;
  const roomView = data && room ? <RoomScreen savedDraft={roomText} savedFiles={roomFiles} onPin={pinMessage} onReact={reactMessage} onDeleteMessage={deleteMessage} focusMessage={focusMessage} onVisibleMessages={markVisible} room={{ ...room, messages: chatsRef.current[room.id]?.messages || [] }} data={data} phone={mode === 'phone' && nativeAvailable} call={(method, params) => supervisor.current.call(method, params)} more={Boolean(chatsRef.current[room.id]?.more)} onEarlier={() => loadChat({ roomId: room.id }, true).catch(error => setLoadError(nativeMessage(error)))} onBack={room.side ? () => openMainChatOf(room) : desktop ? null : openTeam} onEdit={() => room.side ? setSideMenuRoom(room) : setRoomSheet({ room })} onRespond={respondApproval} approvalBusy={approvalBusy} onFile={openConversationFile} fileBusy={fileBusy}
          onDeliveryStep={deliveryStep} hasChief={Boolean(chiefId)} memoryVersion={notesVersion} onSend={async (text, files = []) => { if (CLEAR.test(text.trim()) && !files.length) { await supervisor.current.call('room.newSession', { roomId: room.id }); await loadSupervisorState(); return; } const attachments = files.length ? await uploadWebFiles((...args) => supervisor.current.call(...args), room.botIds[0], files) : []; await sendConversation({ roomId: room.id }, text.trim(), attachments.length ? { attachments } : {}); void loadSupervisorState().catch(error => setLoadError(error.message)); }}
          onCancel={botId => { const task = data.tasks?.find(item => room.activeTasks?.includes(item.id) && item.bot_id === botId); if (task) cancelTask(task.id); }} /> : null;
  const chiefCanDraft = canDraftWithChief(data);
  const bellCount = countBell(data || {});
  const phoneCall = (method, params) => supervisor.current.call(method, params);
  const stopPhone = async () => {
    await Promise.resolve().then(phoneStopNow).catch(() => {});
    await phoneCall('phone.stop', {});
    await loadSupervisorState();
  };
  // Assumir brings the bot's app to the phone's own screen: only for who is holding it.
  const controlPhone = !desktop ? async who => {
    await phoneCall('phone.control', { who });
    await loadSupervisorState();
  } : null;
  const chatView = data && bot && !room ? <ChatScreen tourTip={bot.isChief && data.tour ? <TourTip key={`${backend}:${data.reset || ''}:${chiefId}`} tour={data.tour} call={callNotes} onShow={showFeature}
          available={data.supervisorConnected && !deskPage && !menuOpen && !profileId && !maintenanceVisible && !createVisible && !searchVisible && !roomSheet && !sideCreateBot && !sideMenuRoom && !sideRenameRoom &&
            !confirm && !fileSheet && !data.approvals?.length && !data.decisions?.length && !data.active?.includes(chiefId) && !draft.trim()} /> : null} onNewRoutine={chiefId ? () => draftRoutine(NEW_ROUTINE) : null} connectionBusy={connectionBusy || starting} savedFiles={botFiles} onPin={pinMessage} onReact={reactMessage} onDeleteMessage={deleteMessage} focusMessage={focusMessage} onVisibleMessages={markVisible} voiceTrigger={bot.isChief || !selected ? voiceTrigger : 0} onQueuePause={async (botId, paused) => { await supervisor.current.call('queue.pause', { botId, paused }); await loadSupervisorState(); }} onSteer={async (botId, text) => { await supervisor.current.call('task.steer', { botId, requestId: createId(), text }); await loadSupervisorState(); }} onCancelTask={cancelTask} bot={mode === 'phone' ? { ...bot, messages: chatsRef.current[bot.id]?.messages || [] } : bot} data={data}
          more={mode === 'phone' && Boolean(chatsRef.current[bot.id]?.more)} onEarlier={() => loadChat({ botId: bot.id }, true).catch(error => setLoadError(nativeMessage(error)))} error={shownError} onLogs={openLogs} draft={draft} setDraft={setDraft} sending={sending} saving={savingSettings || maintenanceBusy} mode={mode}
          onBack={desktop || bot.isChief ? null : () => (lastTab.current !== 'home' ? goTab(lastTab.current) : openTeam())}
          memoryVersion={notesVersion} nav={desktop ? null : { menu: () => setMenuOpen(true) }} bell={!desktop && bot.isChief ? { count: bellCount, onPress: () => openSubPage('notifications') } : null} onApprovals={() => openSubPage('notifications')} onMemory={mode === 'phone' && !desktop ? () => setDeskPage('memory') : null} onTeam={openTeam} onTeamBot={id => { setDeskPage(null); openDesktopBot(id); }} onTeamRoom={id => { setDeskPage(null); openDesktopRoom(id); }} onSend={send} onRetry={send} onSettings={saveSettings} onConnection={checkConnection} onProfile={() => { setProfileTab(null); setProfileId(bot.id); }} onRespond={respondApproval} approvalBusy={approvalBusy} onActivity={() => openSubPage('notifications')} onReserve={reserveFor} onDelete={() => deleteBot(bot)}
          onFile={openConversationFile} fileBusy={fileBusy} onDeliveryStep={deliveryStep} incoming={incoming?.botId === bot.id ? incoming : null} onIncoming={() => setIncoming(null)}
          passwordAsk={passwordAsk} onPasswordAnswer={async scope => { await passwordOfferAnswer(scope).catch(error => setLoadError(nativeMessage(error))); setPasswordAsk(null); }}
          onBrowserControl={async who => { await supervisor.current.call('browser.control', { botId: bot.id, who }); await loadSupervisorState(); }} browserCall={(method, params) => supervisor.current.call(method, params)} onCancel={() => { const task = data.tasks?.find(item => item.bot_id === bot.id && ['queued','running','waiting_approval'].includes(item.state)); if (task) cancelTask(task.id); }}
          onPhoneStop={stopPhone} onPhoneControl={controlPhone} /> : null;
  const googleLogin = async (botId, account) => {
    setProfileId(null); setMaintenanceVisible(false); setDeskPage(null); setRoomId(null); setSelected(botId);
    try { await supervisor.current.call('google.login', { botId, account }); await loadSupervisorState(); }
    catch (error) { setLoadError(error.message); throw error; }
  };
  const settingsContext = { data, mode, googleLogin, resetApp, call: (method, params) => supervisor.current.call(method, params), reload: loadSupervisorState, checkConnection,
      busy: maintenanceBusy, text: maintenanceText, setText: setMaintenanceText, backupNames, setBackupNames, maintenance, saveBackup, restoreBackup, update, checkUpdate, installUpdate,
      openProfile: (bot, tab) => { setProfileTab(tab || null); setProfileId(bot.id); }, openChief: goHome,
      openWatches: () => setDeskPage('library-watches'), onCreate: () => setCreateVisible(true), openWallet: () => setWalletVisible(true), readDeviceInfo, copyText: copyLogText,
      backend, pcLink: currentLink(), pcVia: data?.via, setupBusy, setupError, pairPc, forgetPc, enableEmbedded, useComputerOnly };
  // Desktop navigation keeps each bot's unsent text.
  const openDesktopBot = id => {
    if (!desktop && id && id === chiefId) { goHome(); return; }
    if (selected) desktopDrafts.current.set(selected, draft);
    if (selected !== id) setDraft(desktopDrafts.current.get(id) || '');
    setSelected(id); setRoomId(null);
  };
  const openBotRef = useRef(null); openBotRef.current = openDesktopBot;
  useEffect(() => desktopBus.on('open-bot', id => openBotRef.current?.(id)), []);
  const openDesktopRoom = id => {
    if (selected) desktopDrafts.current.set(selected, draft);
    setRoomId(id); setSelected(null);
  };
  viewingKey.current = roomId || selected;
  // Desktop, PWA and paired phones use the same supervisor RPC. The old token-based HTTP API has no chief role.
  const canCreateChief = mode === 'phone' && !chiefId;
  const startChief = () => setCreateVisible('chief');
  const draftForChief = text => {
    if (!chiefId) return;
    goHome();
    const previous = desktopDrafts.current.get(chiefId)?.trim();
    setDraft(previous ? [text, previous].join('\n\n') : text);
  };
  const closeRoutines = () => { setRoutineId(null); if (deskPage === 'routines') closeDeskPage(); };
  const openRoutines = (id = null) => {
    setRoutineId(id);
    setDeskPage('routines');
  };
  const draftRoutine = text => { closeRoutines(); draftForChief(text); };
  routineHandler.current = {
    confirm: (id, evenQuiet) => callNotes('routine.confirm', { id, ...(evenQuiet !== undefined && { evenQuiet }) }),
    edit: proposal => { draftRoutine(editRoutine(proposal.title)); routineEditId.current = proposal.id; },
    open: openRoutines,
    openBot: openDesktopBot
  };
  const routineProps = { routines: data?.routines, bots: data?.bots, timeZone: data?.timeZone, selected: routineId,
    onSelect: setRoutineId, onDraft: chiefId ? draftRoutine : null, call: callNotes, reload: loadSupervisorState };
  const teamView = data && <HomeScreen onRoutines={() => openRoutines()} tabs={!desktop} onWeekly={mode === 'phone' ? async () => { await supervisor.current.call('chief.weekly', {}); await loadSupervisorState(); } : null} onMemory={mode === 'phone' && !desktop ? () => setDeskPage('memory') : null} team={team} onHome={goHome} onCreateChief={canCreateChief ? startChief : null} remote={backend === 'pc'} onSearch={openSearch} data={data} error={shownError} onRetry={() => refresh().catch(error => setLoadError(error.message))} onLogs={openLogs}
            onCreate={() => setCreateVisible(true)} onOpen={openDesktopBot} onConnection={checkConnection} mode={mode} onProfile={(target, tab) => { setProfileTab(tab || null); setProfileId(target.id); }} onRespond={respondApproval} approvalBusy={approvalBusy} onMaintenance={() => setMaintenanceVisible(true)} onWallet={nativeAvailable && !desktop && backend !== 'pc' ? () => setWalletVisible(true) : undefined} onActivity={() => openSubPage('notifications')}
            update={update} onUpdate={installUpdate} onUpdateDismiss={() => setUpdate(old => ({ ...old, dismissed: true }))}
            onRoom={openDesktopRoom} onNewRoom={() => setRoomSheet({})} />;
  // The phone's pages since the redesign: the list of bots, the day, the computer and the bot itself, plus one side menu for all of them.
  const openMenu = () => setMenuOpen(true);
  const phoneTeam = data && !desktop ? <TeamScreen onBack={route.kind === 'home' ? null : () => goTab(lastTab.current)} onOpen={openDesktopBot} onProfile={target => { setProfileTab(null); setProfileId(target.id); }} onCreate={() => setCreateVisible(true)}
    onRoom={openDesktopRoom} onNewRoom={() => setRoomSheet({})} onCreateChief={canCreateChief ? startChief : null} onSearch={openSearch} /> : null;
  const tabPage = data && !desktop ? (pageTab === 'today' ? <TodayScreen onInitiative={async patch => { await supervisor.current.call('initiative.set', patch); await loadSupervisorState(); }} onUnwatch={async id => { await supervisor.current.call('initiative.unwatch', { id }); await loadSupervisorState(); }} onMenu={openMenu} onNotifications={() => openSubPage('notifications')} bellCount={bellCount} unreadNotices={data?.unreadNotices || 0} onRespond={respondApproval} approvalBusy={approvalBusy}
      onCancelTask={cancelTask} onComplete={completeItem} onRoutines={() => openRoutines()} onGoals={() => openSubPage('goals')} onFeed={() => openSubPage('feed')} onIdeas={() => openSubPage('ideas')} onDraft={chiefCanDraft ? draftForChief : null} onOpenChat={goHome}
      call={callNotes} feedVersion={feedVersion}
      onWeekly={mode === 'phone' ? async () => { await supervisor.current.call('chief.weekly', {}); await loadSupervisorState(); } : null}
      error={shownError} onRetry={() => refresh().catch(error => setLoadError(error.message))} onLogs={openLogs} onConnection={checkConnection}
      update={update} onUpdate={installUpdate} onUpdateDismiss={() => setUpdate(old => ({ ...old, dismissed: true }))} />
    : pageTab === 'pc' ? <ComputerScreen onMenu={openMenu} onDetailChange={setPcDetail} onNotifications={() => openSubPage('notifications')} bellCount={bellCount} call={(method, params) => supervisor.current.call(method, params)} reload={loadSupervisorState}
      remote={backend === 'pc'} pcLink={currentLink()} pcVia={data?.via} setupBusy={setupBusy} setupError={setupError} pairPc={pairPc} forgetPc={forgetPc} useComputerOnly={useComputerOnly}
      onAsk={text => { if (!chiefId) return; goHome(); setDraft(text); }} onOpenBot={openDesktopBot} onFileAction={fileAct} fileBusy={fileBusy} fileNote={fileNote} allowShare={nativeAvailable && !desktop} />
    : pageTab === 'me' ? <MyBotScreen onStyleSave={async lines => { await supervisor.current.call('style.set', { lines }); await loadSupervisorState(); }} loadDiary={() => supervisor.current.call('diary.latest', {})} onMenu={openMenu} onNotifications={() => openSubPage('notifications')} bellCount={bellCount} onProfile={(target, tab) => { setProfileTab(tab || null); setProfileId(target.id); }}
      onMemory={mode === 'phone' ? () => openSubPage('memory') : null} onOpenMap={mode === 'phone' ? () => openSubPage('library-map') : null} onTeam={openTeam}
      onSettings={() => setMaintenanceVisible(true)} onCreateChief={canCreateChief ? startChief : null} call={(method, params) => supervisor.current.call(method, params)} reload={loadSupervisorState}
      onAsk={text => { if (!chiefId) return; goHome(); setDraft(text); }} onRefreshLimits={async provider => { await supervisor.current.call('limits.refresh', { provider }); await loadSupervisorState(); }} />
    : null) : null;
  const chiefBot = data?.bots?.find(item => item.isChief && !item.deletedAt);
  const chiefStatus = botStateInfo(chiefBot, data);
  // Meu bot already shows the mascot at full size: there the bar keeps only its title.
  const phoneTabPage = tabPage ? <PhoneTabFrame title={pageTab === 'me' ? null : PHONE_TABS.find(([key]) => key === pageTab)?.[2]}
    bot={chiefBot} state={chiefStatus.state} status={chiefStatus.chatLabel || (data?.presence?.[chiefId]?.where === 'pc' ? 'No computador' : '')}
    onProfile={chiefBot ? () => { setProfileTab(null); setProfileId(chiefId); } : undefined}
    actions={[{ icon: 'settings', label: 'Ajustes', onPress: () => setMaintenanceVisible(true) }]}>{tabPage}</PhoneTabFrame> : null;
  const menuBots = data ? [
    ...(chiefBot ? [chiefBot] : []),
    ...(data.bots || []).filter(item => !item.deletedAt && !item.isChief).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 8)
  ] : [];
  const menuRooms = data ? regularRooms(data.rooms || []).slice(0, 4) : [];
  // The four tabs: where the bar shows and the menu opens with a drag.
  const menuPlace = !maintenanceVisible && !deskPage && !roomId && Boolean(pageTab || route.kind === 'home');
  const menuItems = data ? [
    { key: 'team', label: 'Seus bots', sub: 'Conversas e salas', icon: 'users', onPress: openTeam },
    { key: 'library', label: 'Biblioteca', icon: 'folder', onPress: () => setDeskPage('library') },
    { key: 'routines', label: 'Rotinas', icon: 'bolt', onPress: () => openRoutines() },
    ...(menuBots.length || menuRooms.length ? [{ key: 'bots', section: 'Conversas e salas' }] : []),
    ...menuBots.flatMap(item => {
      const list = sideChatsOf(data.rooms || [], item.id);
      const showAll = Boolean(drawerSideAll[item.id]);
      const shown = showAll ? list : list.slice(0, 3);
      return [
        {
          key: item.id,
          label: item.name,
          bot: item,
          count: item.unread || null,
          onPress: () => openDesktopBot(item.id),
          ...(item.isChief ? { sub: 'Conversa principal' } : desktop ? {} : botStatus(item, data)),
          end: { icon: 'plus', label: `Nova conversa sobre um assunto com ${item.name}`, onPress: () => setSideCreateBot(item) }
        },
        ...shown.map(sideItem => ({
          key: 'side:' + sideItem.id,
          label: sideItem.name,
          sideChat: true,
          on: roomId === sideItem.id,
          count: sideItem.unread || null,
          onPress: () => openDesktopRoom(sideItem.id),
          end: { icon: 'more', label: `Opções da conversa ${sideItem.name}`, onPress: () => setSideMenuRoom(sideItem) }
        })),
        ...(list.length > 3 ? [{
          key: 'side-all:' + item.id,
          sideAll: true,
          label: showAll ? 'Mostrar menos' : `Ver todas (${list.length})`,
          accessibilityLabel: showAll ? `Mostrar menos conversas de ${item.name}` : `Ver todas as conversas de ${item.name}`,
          onPress: () => setDrawerSideAll(old => ({ ...old, [item.id]: !old[item.id] }))
        }] : [])
      ];
    }),
    ...menuRooms.map(item => ({ key: item.id, label: item.name, icon: 'users', count: item.unread || null, onPress: () => openDesktopRoom(item.id) })),
  ] : [];
  // On the computer these are whole pages beside the icon bar instead of sheets.
  const openActivityOrigin = ({ roomId: originRoom, botId: originBot }) => {
    setDeskReturn(null); setDeskPage(null);
    if (originRoom && data?.rooms?.some(item => item.id === originRoom && !item.deletedAt)) openDesktopRoom(originRoom);
    else if (originBot && data?.bots?.some(item => item.id === originBot && !item.deletedAt)) openDesktopBot(originBot);
  };
  const closeLibraryFile = () => { setFileSheet(null); setFileNote(''); };
  useEffect(() => {
    if (['library', 'library-watches', 'library-style', 'library-map'].includes(deskPage)) return closeLibraryFile;
  }, [deskPage]);
  const inLibrary = ['library', 'library-watches', 'library-style', 'library-map'].includes(deskPage);
  const libraryView = inLibrary && data && <LibraryScreen key={`${deskPage}:${libraryNotePath || ''}`} initialArea={deskPage === 'library-watches' ? 'watch' : deskPage === 'library-style' ? 'style' : deskPage === 'library-map' ? 'map' : null} initialPath={libraryNotePath} data={data} call={callNotes} version={notesVersion}
    onBack={() => { setLibraryNotePath(null); closeDeskPage(); }} onDraft={chiefId ? draftForChief : null} onCreateChief={startChief}
    onOpenChief={() => goHome()} onFile={openConversationFile} onCloseFile={closeLibraryFile}
    filePreview={fileSheet ? <FilePreview file={fileSheet} call={callNotes} onClose={closeLibraryFile}
      onAction={fileAct} busy={fileBusy} note={fileNote} allowShare={nativeAvailable && !desktop} /> : null} />;
  const searchHistoryScope = `${backend}:${data?.reset || ''}:${chiefId || ''}`;
  const feedView = deskPage === 'feed' && <FeedScreen call={callNotes} version={feedVersion} onMenu={openMenu} onBack={closeDeskPage} nextRound={data?.initiative?.nextRound} canPublish={chiefCanDraft}
    onDiscuss={chiefCanDraft ? post => draftForChief(`Quero conversar sobre esta publicação do Feed.\n\n> ${post.title}\n> ${post.text}\n> Fonte · ${post.source.url || post.source.label}`) : null} />;
  const ideasView = deskPage === 'ideas' && <IdeasScreen data={data || {}} onDraft={chiefCanDraft ? draftForChief : null} onCreateChief={data?.supervisorConnected && canCreateChief ? startChief : null} onFeature={data?.supervisorConnected ? showFeature : null} onBack={closeDeskPage} />;
  const goalsView = deskPage === 'goals' && <GoalsScreen goals={data?.goals} call={callNotes} reload={loadSupervisorState} onBack={closeDeskPage} />;
  const memoryView = deskPage === 'memory' && <PersonMemoryScreen key={memoryTopic || 'all'} initialArea={memoryTopic} call={callNotes} version={notesVersion} onClose={() => { setMemoryTopic(null); closeDeskPage(); }} onOpenChief={id => {
    setMemoryTopic(null); setDeskReturn(null); setDeskPage(null); if (desktop) openDesktopBot(id); else { setRoomId(null); setSelected(id); }
  }} />;
  const phoneOwnerId = data?.phone?.controller?.botId || Object.keys(data?.phone?.help || {})[0];
  const phoneOwner = data?.phone?.own && data.bots.find(item => item.id === phoneOwnerId && !item.deletedAt);
  const notificationsView = deskPage === 'notifications' && data && <NotificationsScreen data={data} call={callNotes} version={noticesVersion}
    onBack={desktop && !deskReturn ? null : closeDeskPage} onRespond={respondApproval} approvalBusy={approvalBusy} onOrigin={openActivityOrigin}
    onOpenNotice={openNotice} phoneCard={phoneOwner ? <PhoneLiveCard bot={phoneOwner} phone={data.phone}
      call={phoneCall} onStop={stopPhone} onControl={controlPhone} /> : null} />;
  // Once it started it stays through a dropped connection: what was typed is not lost and nothing else opens on top.
  const anyBot = (data?.bots || []).some(item => !item.deletedAt), onboarding = useRef(false);
  const showOnboarding = Boolean(data) && !anyBot && (Boolean(data.supervisorConnected) || onboarding.current);
  onboarding.current = showOnboarding;
  // Just installed on the computer: its own supervisor takes some seconds to start. Until then it is still waking up, not an empty home with an
  // error and a QR on it. After half a minute the usual page shows, with its "Tentar".
  const waking = starting && !anyBot && !showOnboarding;
  useFirstUse(!initialLoading && Boolean(data?.supervisorConnected) && anyBot, () => setDeskPage('guide'));
  useEffect(() => desktopBus.on('open-guide', () => { setMaintenanceVisible(false); setDeskReturn(null); setDeskPage('guide'); }), []);
  // The phone's own AIs (inside the app) connect right in the guide.
  const guidePage = deskPage === 'guide' && <Guide onClose={closeDeskPage} onChanged={checkConnection}
    connect={!desktop && nativeAvailable && mode === 'phone' && backend !== 'pc' && embeddedEnabled() ? <EmbeddedConnect connections={data?.connections} reload={checkConnection} /> : null} />;
  const myBotPage = initialView => <MyBotScreen key={`me-${meVisit}`} initialView={initialView} onStyleSave={async lines => { await supervisor.current.call('style.set', { lines }); await loadSupervisorState(); }} loadDiary={() => supervisor.current.call('diary.latest', {})} onMenu={() => {}} onProfile={(target, tab) => { setProfileTab(tab || null); setProfileId(target.id); }}
    onMemory={() => openSubPage('memory', 'me')} onOpenMap={() => openSubPage('library-map', 'me')} onTeam={() => openSubPage('bots', 'me')}
    onSettings={() => { setDeskReturn(null); setDeskPage('settings'); }} onCreateChief={canCreateChief ? startChief : null} call={(method, params) => supervisor.current.call(method, params)} reload={loadSupervisorState}
    onAsk={text => { if (!chiefId) return; setDeskReturn(null); setDeskPage(null); goHome(); setDraft(text); }} onRefreshLimits={async provider => { await supervisor.current.call('limits.refresh', { provider }); await loadSupervisorState(); }} />;
  const deskPages = desktop ? {
    routines: <RoutinesScreen {...routineProps} />,
    goals: goalsView,
    ideas: ideasView,
    notifications: notificationsView,
    feed: feedView,
    library: libraryView,
    'library-watches': libraryView,
    'library-style': libraryView,
    'library-map': libraryView,
    guide: guidePage,
    today: <TodayScreen onInitiative={async patch => { await supervisor.current.call('initiative.set', patch); await loadSupervisorState(); }} onUnwatch={async id => { await supervisor.current.call('initiative.unwatch', { id }); await loadSupervisorState(); }} onMenu={() => {}} onNotifications={() => openSubPage('notifications', 'today')} bellCount={bellCount} unreadNotices={data?.unreadNotices || 0} onRespond={respondApproval} approvalBusy={approvalBusy}
      onCancelTask={cancelTask} onComplete={completeItem} onRoutines={() => openRoutines()} onGoals={() => openSubPage('goals', 'today')} onFeed={() => openSubPage('feed', 'today')} onIdeas={() => openSubPage('ideas', 'today')} onDraft={chiefCanDraft ? draftForChief : null} onOpenChat={() => { setDeskReturn(null); setDeskPage(null); goHome(); }}
      call={callNotes} feedVersion={feedVersion}
      onWeekly={async () => { await supervisor.current.call('chief.weekly', {}); await loadSupervisorState(); }}
      error={shownError} onRetry={() => refresh().catch(error => setLoadError(error.message))} onLogs={openLogs} onConnection={checkConnection} />,
    pc: <ComputerScreen onMenu={() => {}} call={(method, params) => supervisor.current.call(method, params)} reload={loadSupervisorState}
      remote={false} pcLink={currentLink()} pcVia={data?.via} setupBusy={setupBusy} setupError={setupError} pairPc={pairPc} forgetPc={forgetPc} useComputerOnly={useComputerOnly}
      onAsk={text => { if (!chiefId) return; setDeskPage(null); goHome(); setDraft(text); }} onOpenBot={id => { setDeskPage(null); openDesktopBot(id); }} onFileAction={fileAct} fileBusy={fileBusy} fileNote={fileNote} allowShare={false} />,
    me: myBotPage(null),
    bots: <TeamScreen onBack={deskReturn ? closeDeskPage : null} onOpen={id => { setDeskReturn(null); setDeskPage(null); openDesktopBot(id); }} onProfile={target => { setProfileTab(null); setProfileId(target.id); }} onCreate={() => setCreateVisible(true)}
      onRoom={id => { setDeskReturn(null); setDeskPage(null); openDesktopRoom(id); }} onNewRoom={() => setRoomSheet({})} onCreateChief={canCreateChief ? startChief : null} onSearch={openSearch} />,
    rooms: <RoomsPage rooms={data?.rooms || []} bots={data?.bots || []} onRoom={id => { setDeskPage(null); openDesktopRoom(id); }} onNewRoom={() => setRoomSheet({})} onEditRoom={target => setRoomSheet({ room: target })} />,
    wallet: <WalletPage bots={(data?.bots || []).filter(item => !item.deletedAt)} negotiations={data?.negotiations || []} onOpenProfile={(target, tab) => { setProfileTab(tab || null); setProfileId(target.id); }} />,
    memory: memoryView,
    'activity-usage': myBotPage('usage'),
    settings: <SettingsSheet inline onClose={() => { setDeskReturn(null); setDeskPage(null); }} a={settingsContext} />
  } : {};
  const profileBot = profileId ? data?.bots.find(item => item.id === profileId) : null;
  const closeProfile = () => { setCreateVisible(false); setProfileId(null); };
  const profileBack = () => { if (profileTab) setProfileTab(null); else closeProfile(); };
  const updateProfile = async (method, params) => { await supervisor.current.call(method, { botId: profileId, ...params }); await profileChanged(); };
  const botProfile = profileBot ? <BotProfile key={profileId} bot={profileBot} data={data} section={profileTab} onSection={setProfileTab} call={callNotes} reload={profileChanged}
      phone={mode === 'phone'} active={data.active?.includes(profileId)} grants={shownProfile?.grants || []}
      onStyleSave={async lines => { await supervisor.current.call('style.set', { lines }); await loadSupervisorState(); }}
      onChief={isChief => updateProfile('bot.update', { isChief })}
      memoryPaused={shownProfile?.memoryPaused} memories={shownProfile?.memories || []} items={(data.pendingItems || []).filter(item => item.botId === profileId)}
      routines={(data.routines || []).filter(item => item.botId === profileId)}
      negotiations={data.negotiations || []} onNegotiation={async (method, params) => { await supervisor.current.call(method, params); await loadSupervisorState(); }}
      googleAccounts={data.googleAccounts || []}
      onGoogleAccount={async googleAccount => { await supervisor.current.setGoogleAccount(profileId, googleAccount); await profileChanged(); }}
      onGoogleLogin={account => googleLogin(profileId, account)}
      onPhoneControl={on => updateProfile('bot.phoneControl', { on })}
      onGithub={allowed => updateProfile('grants.set', { tool: 'github', allowed })}
      onDesktop={allowed => updateProfile('grants.set', { tool: 'desktop', allowed })}
      loadAgentSkills={() => supervisor.current.call('agent.skills', {})}
      onAgentSkills={skills => updateProfile('bot.update', { skills })}
      skills={shownProfile?.skills || []}
      onSkill={async (method, id) => {
        if (method === 'skill.remove') await new Promise((resolve, reject) => Alert.alert('Remover a habilidade?', 'O programa e a rotina dele saem deste celular.', [{ text: 'Cancelar', style: 'cancel', onPress: () => reject(new Error('')) }, { text: 'Remover', style: 'destructive', onPress: resolve }]));
        await supervisor.current.call(method, method === 'skill.run' ? { id, botId: profileId } : { id }); await profileChanged();
      }}
      onRoutine={async (method, id, params = {}) => { await supervisor.current.call(method, { id, ...params }); await loadSupervisorState(); }}
      PhoneControl={!desktop && nativeAvailable && backend !== 'pc' ? PhoneControlAccess : null}
      onComplete={async id => { await supervisor.current.call('item.complete', { id }); await loadSupervisorState(); }}
      onDelete={() => deleteBot(profileBot)} /> : null;
  // One panel for everything about a bot: the window's right bar on the computer, a sheet on the phone.
  const profileSheet = desktop ? botProfile : <BotSheet visible={Boolean(profileBot)} onClose={closeProfile} onBack={profileBack}>
    {profileBot ? <DesktopBotPanel key={profileId} bot={profileBot} data={data} call={callNotes} profile={botProfile} section={profileTab} initialTab="profile" onClose={closeProfile} onRespond={respondApproval} approvalBusy={approvalBusy}
      onPage={nextPage => { closeProfile(); openSubPage(nextPage); }} onOpen={openDesktopBot} onRoom={id => { closeProfile(); openDesktopRoom(id); }} /> : null}
  </BotSheet>;
  const phoneRoutineDetail = deskPage === 'routines' && routineId;
  const phoneRoutine = deskPage === 'routines' && <RoutinesScreen {...routineProps} onClose={closeRoutines} />;
  const phoneBack = maintenanceVisible ? () => setMaintenanceVisible(false) : phoneRoutineDetail ? () => setRoutineId(null) : deskPage ? closeDeskPage : room?.side ? () => openMainChatOf(room)
    : room ? openTeam : route.kind === 'team' ? () => goTab(lastTab.current)
    : lastTab.current !== 'home' ? () => goTab(lastTab.current) : openTeam;
  const baseHasTabs = !roomId && Boolean(pageTab || route.kind === 'home');
  const phoneBasePage = <View style={{ flex: 1 }}>
    <View style={{ flex: 1 }}>{phoneTabPage || roomView || chatView || phoneTeam}</View>
    {baseHasTabs ? <PhoneTabs current={pageTab || 'chat'} dots={{}} onPick={key => key === 'chat' ? goHome() : goTab(key)} /> : null}
  </View>;
  return <View key={look} style={styles.app}>
    <ShareTargets />
    <StatusBar barStyle={look === 'light' ? 'dark-content' : 'light-content'} backgroundColor={C.bg} />
    {desktop && !data ? <DesktopUpdate /> : null}
    {desktop ? <DesktopNetwork notice call={(method, params) => supervisor.current.call(method, params)} /> : null}
    {(initialLoading && !data) || waking ? <View style={styles.loading}><Avatar bot={{ name: 'MyBots', color: 'green', avatar: 'orbit' }} size={110} state="working" /><Text style={styles.loadingTitle}>mybots</Text><Text style={styles.loadingText}>Acordando seu time…</Text></View>
      : !data && setup ? <SetupScreen onScanned={pairPc} onEmbedded={embeddedSupported() ? enableEmbedded : null} busy={setupBusy} error={setupError} />
      : !data ? <View style={styles.loading}><Avatar bot={{ name: 'MyBots', color: 'orange', avatar: 'cat' }} size={96} state="waiting" /><Text style={styles.loadingTitle}>Não consegui conectar</Text><Text style={styles.loadingText}>{loadError}</Text><PrimaryButton icon="refresh" title={connectionBusy ? 'Conectando…' : 'Tentar novamente'} disabled={connectionBusy} onPress={() => refresh().catch(error => setLoadError(error.message))} style={{ alignSelf: 'stretch' }} />{openLogs ? <Pressable accessibilityRole="button" onPress={openLogs} style={styles.changeModeButton}><Text style={styles.changeModeText}>Ver detalhes do erro</Text></Pressable> : null}{desktop ? <DesktopPair compact call={(method, params) => supervisor.current.call(method, params)} /> : <Pressable accessibilityRole="button" onPress={() => { setLoadError(''); setSetup(true); }} style={styles.changeModeButton}><Text style={styles.changeModeText}>Conectar de outro jeito</Text></Pressable>}</View>
      : showOnboarding ? <Onboarding key={data.reset || 'initial'} data={data} remote={backend === 'pc'} call={callNotes} reload={loadSupervisorState}
          onCheckConnection={checkConnection}
          onSetupPair={!desktop && backend !== 'pc' ? () => { supervisor.current.close(); backendRef.current = null; setBackend(null); setData(null); setSetup(true); } : null}
          onFinished={() => { setDeskPage(null); setDraft(''); navigate({ kind: 'home' }); }} />
      : desktop ? <DesktopShell key={data.reset || 'initial'} fileKey={fileSheet} onFile={openConversationFile} profileOpen={Boolean(profileBot)} profileId={profileBot ? profileId : null} profileSection={profileTab} profilePanel={profileSheet} onProfileClose={closeProfile} onProfileBack={profileBack} onBrowserControl={async (botId, who) => { await supervisor.current.call('browser.control', { botId, who }); await loadSupervisorState(); }} onSend={send} fileOpen={!inLibrary && Boolean(fileSheet)} onFileClose={() => { setFileSheet(null); setFileNote(''); }}
          filePanel={fileSheet ? <FilePreview file={fileSheet} call={(method, params) => supervisor.current.call(method, params)} onClose={() => { setFileSheet(null); setFileNote(''); }} onAction={fileAct} busy={fileBusy} note={fileNote} /> : null} page={deskPage} onPage={nextPage => { if (nextPage === 'me') setMeVisit(value => value + 1); setRoutineId(null); setDeskReturn(null); setDeskPage(nextPage); }} pages={deskPages} data={data} starting={starting} error={shownError} selected={room ? null : selected} roomId={roomId} onConnection={checkConnection}
          onOpen={openDesktopBot} onRoom={openDesktopRoom} team={team} onTeam={openTeam} onCreateChief={canCreateChief ? startChief : null} onHome={goHome} onSearch={openSearch} onCreate={() => setCreateVisible(true)} onNewRoom={() => setRoomSheet({})} onNewSideChat={target => setSideCreateBot(target)} onSideMenu={target => setSideMenuRoom(target)}
          onProfile={(target, tab) => { setProfileTab(tab || null); setProfileId(target.id); }} onMaintenance={() => setMaintenanceVisible(true)} onWallet={nativeAvailable && !desktop && backend !== 'pc' ? () => setWalletVisible(true) : undefined} onRespond={respondApproval} approvalBusy={approvalBusy} onComplete={completeItem} call={callNotes}>
          {roomView || chatView || teamView}</DesktopShell>
      : <View style={{ flex: 1, backgroundColor: C.bg }}><Drawer visible={menuOpen} onOpen={() => setMenuOpen(true)} onClose={() => setMenuOpen(false)} canDrag={menuPlace && !(pageTab === 'pc' && pcDetail)} items={menuItems} onSearch={openSearch}
          onSettings={() => setMaintenanceVisible(true)} onCompose={() => setCreateVisible(true)} head={{ bot: chiefBot || { name: 'mybots' }, sub: chiefBot && !data?.connection?.loggedIn ? 'verificando a IA…' : null }}><ScreenFade screen={maintenanceVisible ? 'phone-settings' : phoneRoutineDetail ? `routine:${routineId}` : deskPage || roomId || selected || pageTab || (route.kind === 'home' ? 'chat' : 'team')}
          order={menuPlace ? PHONE_TABS.findIndex(([key]) => key === (pageTab || 'chat')) : maintenanceVisible || phoneRoutineDetail ? 10 : 9}
          onBack={!menuPlace && !menuOpen ? phoneBack : undefined}
          fallback={deskPage ? { screen: roomId || selected || pageTab || 'chat', children: phoneBasePage } : undefined}>
          {maintenanceVisible ? <SettingsSheet inline onClose={() => setMaintenanceVisible(false)} a={settingsContext} /> :
            guidePage || notificationsView || libraryView || feedView || ideasView || goalsView || memoryView || phoneRoutine || phoneBasePage}
        </ScreenFade></Drawer></View>}
    <BottomSheet visible={Boolean(confirm)} style={{ maxWidth: 440 }} onClose={() => { setConfirm(null); confirm.buttons.find(item => item.style === 'cancel')?.onPress?.(); }}>
      {confirm ? <>
        <Text style={styles.optionLabel}>{confirm.title}</Text>{confirm.message ? <Text style={[styles.optionDetail, { marginTop: 6 }]}>{confirm.message}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>{confirm.buttons.map(button => <Pressable key={button.text} accessibilityRole="button" onPress={() => { setConfirm(null); button.onPress?.(); }}
          style={[button.style === 'cancel' ? styles.denyButton : styles.confirmButton, { flex: 1 }, button.style === 'destructive' && { backgroundColor: C.red + '22', borderColor: C.red + '66' }]}>
          <Text style={[styles.denyText, button.style === 'destructive' && { color: C.red }, !button.style && { color: C.accent }]}>{button.text}</Text></Pressable>)}</View>
      </> : null}
    </BottomSheet>
    {data ? <RoomSheet visible={Boolean(roomSheet)} room={roomSheet?.room} bots={data.bots || []} onClose={() => setRoomSheet(null)} onSave={roomSave} onDelete={() => roomDelete(roomSheet.room)} /> : null}
    {data ? <SideChatCreateModal visible={Boolean(sideCreateBot)} bot={sideCreateBot} onClose={() => setSideCreateBot(null)}
      onCreate={async title => {
        const created = await createSideChat(callNotes, loadSupervisorState, { botId: sideCreateBot.id, title });
        setSideCreateBot(null);
        if (desktop) setDeskPage(null);
        openDesktopRoom(created.id);
      }} /> : null}
    {data ? <SideChatMenuModal visible={Boolean(sideMenuRoom)} room={sideMenuRoom}
      bot={data.bots?.find(item => sideMenuRoom?.botIds?.includes(item.id))}
      onClose={() => setSideMenuRoom(null)}
      onRename={target => setSideRenameRoom(target)}
      onDelete={target => sideDelete(target)} /> : null}
    {data ? <SideChatRenameModal visible={Boolean(sideRenameRoom)} room={sideRenameRoom} onClose={() => setSideRenameRoom(null)}
      onSave={async title => {
        await renameSideChat(callNotes, loadSupervisorState, sideRenameRoom.id, title);
        setSideRenameRoom(null);
      }} /> : null}
    {data ? <NewBot canChooseChief={canCreateChief} firstBot={createVisible === 'chief' || !data.bots.length} visible={Boolean(createVisible)} models={data.models || []} defaultSelection={data.defaultSelection} connections={data.connections} aiAccounts={data.aiAccounts} nodes={data.nodes || []} phone={mode === 'phone'}
      freeChoice={mode === 'phone' && !desktop && nativeAvailable && backend !== 'pc'} onClose={() => setCreateVisible(false)} onCreate={createBot} /> : null}
    {desktop ? null : profileSheet}
    {desktop ? <SettingsSheet visible={maintenanceVisible} onClose={() => setMaintenanceVisible(false)} a={settingsContext} /> : null}
    <BottomSheet visible={walletVisible} onClose={() => setWalletVisible(false)} style={[styles.sheet, styles.sheetTall]}>
        <SheetHeader title="Carteira" subtitle="Cartões dos seus bots, com limites que só você muda." onClose={() => setWalletVisible(false)} />
        <ScrollView style={styles.sheetOptions} contentContainerStyle={{ paddingBottom: 18 }}>
          {walletVisible ? <WalletPanel bots={(data?.bots || []).filter(bot => !bot.deletedAt)} /> : null}
        </ScrollView>
      </BottomSheet>
    <SearchSheet key={searchHistoryScope} historyScope={searchHistoryScope} migrateHistory={Boolean(data?.supervisorConnected && chiefId && !data.reset)} visible={searchVisible} initialQuery={searchQuery} call={callNotes} bots={data?.bots || []} rooms={data?.rooms || []} onClose={() => setSearchVisible(false)} onTask={(target, text) => { if (desktop) setDeskPage(null); setRoomId(null); setSelected(target.id); setDraft(text); }}
      onOpen={jumpToMessage}
      onOpenLibrary={item => { if (item.type === 'note') { setLibraryNotePath(item.path); setDeskPage('library'); } else if (item.available) openConversationFile(item); else { setLibraryNotePath(null); setDeskPage('library'); } }}
      onOpenRoutine={item => { if (desktop) { setDeskPage(null); openDesktopBot(item.botId); } setProfileTab('routines'); setProfileId(item.botId); }}
      onOpenGoal={() => setDeskPage('goals')}
      onOpenMemory={item => { setMemoryTopic(item.topic || null); setDeskPage('memory'); }} />
    <BottomSheet visible={!desktop && !inLibrary && Boolean(fileSheet)} onClose={() => { setFileSheet(null); setFileNote(''); }}>
        {fileSheet ? <View style={{ alignItems: 'center', marginBottom: 6 }}><FileBadge file={fileSheet} size={64} /></View> : null}
        <SheetHeader title={fileSheet?.name || ''} subtitle={`${fileSheet ? formatSize(fileSheet.size) : ''}${fileBusy ? ' · preparando…' : ''}`} onClose={() => { setFileSheet(null); setFileNote(''); }} />
        {(desktop ? [['open', 'Abrir', 'No programa padrão do computador (fica salvo em Downloads).', 'open'], ['save', 'Salvar em Downloads', 'Na pasta Downloads do computador.', 'download']]
          : [['open', 'Abrir', 'Num app do celular que abra este tipo de arquivo.', 'open'], ['share', 'Compartilhar', 'WhatsApp, Drive, e-mail ou outro app.', 'share'], ['save', 'Salvar em Downloads', 'Fica na pasta Download/MyBots.', 'download']]).map(([action, title, detail, icon]) =>
          <Pressable key={action} accessibilityRole="button" disabled={Boolean(fileBusy)} onPress={() => fileAct(fileSheet, action)} style={({ pressed }) => [styles.modeOption, styles.rowOption, fileBusy && { opacity: 0.5 }, pressed && styles.pressed]}>
            <View style={styles.rowIcon}><Icon name={icon} size={19} color={C.accent} /></View>
            <View style={{ flex: 1 }}><Text style={styles.optionLabel}>{title}</Text><Text style={styles.optionDetail}>{detail}</Text></View>
            {fileBusy === fileSheet?.id ? <ActivityIndicator color={C.accent} /> : <Icon name="right" size={16} color={C.faint} />}
          </Pressable>)}
        {fileNote ? <View style={styles.fileNote}><Icon name={/Salvo/.test(fileNote) ? 'check' : 'info'} size={16} color={/Salvo/.test(fileNote) ? C.accent : C.amber} /><Text selectable style={styles.fileNoteText}>{fileNote}</Text></View> : null}
      </BottomSheet>
    {data && !share?.botId ? <ShareSheet share={share} bots={data.bots || []} phone={mode === 'phone'} onPick={pickShare} onClose={() => setShare(null)} /> : null}
    <RunLogModal visible={logsVisible} log={runLog} copied={logsCopied} onClose={() => setLogsVisible(false)} onCopy={copyLogs} />
    <WhatsNew ready={!initialLoading && Boolean(data) && !showOnboarding} />
    {desktop || warmOpening ? null : <Splash bot={data?.bots?.find(item => item.isChief && !item.deletedAt) || null} ready={!initialLoading && !String(data?.connection?.message || '').startsWith('Preparando')} note={String(data?.connection?.message || '').startsWith('Preparando') ? data.connection.message : ''} />}
  </View>;
}
