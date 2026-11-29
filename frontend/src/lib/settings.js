// Device-local preferences with automatic server sync for account-level settings
// (cameraTheme, appIcon, watermark, ghostView, filmDateStamp).
import { createStore } from './createStore.js';

const KEY = 'locket.settings.v1';
const DEFAULTS = {
  mirrorFront: true,
  saveAfterSend: false,
  ghostRead: false,
  ghostView: false,
  notifications: true,
  browserAlerts: false,
  recordAudio: false,
  theme: 'system',
  goldBadge: true,
  appIcon: 'classic',
  cameraTheme: 'classic',
  watermark: true,
  filmDateStamp: false,
  hiddenMoments: [],
};

const SYNCED_KEYS = new Set(['cameraTheme', 'appIcon', 'watermark', 'ghostView', 'filmDateStamp', 'hiddenMoments']);

let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* storage unavailable */ }

export const settingsStore = createStore({ ...DEFAULTS, ...saved });

let syncHandler = null;
let syncTimer = 0;
let pendingPatch = {};

export function registerPrefsSyncHandler(fn) {
  syncHandler = fn;
}

function scheduleServerSync(key, value) {
  if (!syncHandler || !SYNCED_KEYS.has(key)) return;
  pendingPatch[key] = value;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    const payload = pendingPatch;
    pendingPatch = {};
    syncTimer = 0;
    try {
      Promise.resolve(syncHandler(payload)).catch(() => {});
    } catch { /* ignore */ }
  }, 260);
}

export function setSetting(key, value, { sync = true } = {}) {
  settingsStore.set({ [key]: value });
  try { localStorage.setItem(KEY, JSON.stringify(settingsStore.get())); } catch { /* ignore */ }
  if (sync) scheduleServerSync(key, value);
}

export function hydratePrefsFromServer(prefs) {
  if (!prefs || typeof prefs !== 'object') return;
  const patch = {};
  if (typeof prefs.cameraTheme === 'string' && prefs.cameraTheme) patch.cameraTheme = prefs.cameraTheme;
  if (typeof prefs.appIcon === 'string' && prefs.appIcon) patch.appIcon = prefs.appIcon;
  if (typeof prefs.watermark === 'boolean') patch.watermark = prefs.watermark;
  if (typeof prefs.ghostView === 'boolean') patch.ghostView = prefs.ghostView;
  if (typeof prefs.filmDateStamp === 'boolean') patch.filmDateStamp = prefs.filmDateStamp;
  const hiddenRaw = Array.isArray(prefs.hiddenMoments) ? prefs.hiddenMoments : prefs.hidden_moments;
  if (Array.isArray(hiddenRaw)) patch.hiddenMoments = hiddenRaw.filter((x) => typeof x === 'string' && x);
  if (Object.keys(patch).length) {
    settingsStore.set(patch);
    try { localStorage.setItem(KEY, JSON.stringify(settingsStore.get())); } catch { /* ignore */ }
  }
}

export const getSettings = () => settingsStore.get();

// Appearance: 'system' follows the OS (prefers-color-scheme), or force 'light' / 'dark'.
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
export function applyTheme() {
  const pref = settingsStore.get().theme;
  const theme = pref === 'light' || pref === 'dark' ? pref : (darkQuery.matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
  // status bar / browser chrome colour
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f2f2f7' : '#000000');
}
darkQuery.addEventListener?.('change', () => { if (settingsStore.get().theme === 'system') applyTheme(); });
settingsStore.subscribe(applyTheme);
export const useSettings = () => settingsStore.use();
