// Routes between the sign-in page and the app shell (sidebar + home + pushed pages).
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { api, setUnauthorizedHandler } from './api.js';
import { appStore, resetApp, useApp } from './store.js';
import { Icon } from './lib/icons.jsx';
import { getAppIconPngBlob, syncDocumentAppIcon } from './lib/appIcons.js';
import { hydrateGroupsFromServer, registerGroupsSyncHandler } from './lib/closeFriends.js';
import { readAccountSnapshot, readBootUser, writeBootUser } from './lib/outbox.js';
import { hydratePrefsFromServer, registerPrefsSyncHandler } from './lib/settings.js';
import { loadSiteConfig, useSiteConfig } from './lib/siteConfig.js';
import { Overlays, ui } from './ui/overlays.jsx';
import { View, nav, useNav } from './ui/nav.jsx';
import { Login } from './screens/Login.jsx';
import { Home } from './screens/Home.jsx';
import { Sidebar } from './screens/Sidebar.jsx';
import { FriendProfile, FriendsPage } from './screens/Friends.jsx';
import { AppStatus, ErrorBoundary, OfflineScreen, RECONNECT_EVENT } from './components/AppStatus.jsx';

// Pages opened on demand are split into their own chunks so the first paint (camera + feed) loads less
// JavaScript; they are prefetched once the app is idle, so opening them stays instant.
const loaders = {
  chat: () => import('./screens/Chat.jsx'),
  profile: () => import('./screens/Profile.jsx'),
  memories: () => import('./screens/Memories.jsx'),
  notifications: () => import('./screens/Notifications.jsx'),
};
const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const ChatList = page(loaders.chat, 'ChatList');
const ThreadPage = page(loaders.chat, 'ThreadPage');
const Profile = page(loaders.profile, 'Profile');
const Settings = page(loaders.profile, 'Settings');
const Memories = page(loaders.memories, 'Memories');
const Notifications = page(loaders.notifications, 'Notifications');
// Admin is intentionally NOT in `loaders` so normal users download 0 bytes of Admin code.
const Admin = lazy(() => import('./screens/Admin.jsx').then((m) => ({ default: m.Admin })));
const prefetchPages = () => Object.values(loaders).forEach((load) => load().catch(() => {}));

const INVITE_KEY = 'locket.pendingInvite.v1';
const ONBOARD_KEY = 'locket.onboarded.v1';

const ONBOARD_STEPS = [
  {
    icon: 'camera',
    title: 'Chụp & quay 15 giây siêu mượt',
    body: 'Chạm nút chụp để chụp ảnh tức thì, nhấn giữ tới 15 giây với viền vàng chạy quanh khung ngắm. Dùng 2 ngón zoom hoặc bấm ✨ để mở Photobooth, 2 Camera, Diện mạo AR & Hẹn giờ.',
  },
  {
    icon: 'heart',
    title: 'Vuốt xem & tương tác 1 chạm',
    body: 'Vuốt lên từ khung ngắm để xem khoảnh khắc của bạn bè, chạm 5 cảm xúc nhanh hoặc nghe nhạc 30s ngay trên ảnh. Trong Chat, vuốt ngang tin nhắn để trích dẫn trả lời.',
  },
  {
    icon: 'sparkles',
    title: 'Cài Màn hình chính & Locket Gold',
    body: 'Thêm Locket ra Màn hình chính để mở toàn màn hình như app thật, bật Web Push và tùy biến Chủ đề máy ảnh & 36 Biểu tượng Locket Gold.',
  },
];

function OnboardingSheet({ onDone }) {
  const [step, setStep] = useState(0);
  const cur = ONBOARD_STEPS[step];
  const isLast = step === ONBOARD_STEPS.length - 1;
  const finish = () => {
    try { localStorage.setItem(ONBOARD_KEY, '1'); } catch { /* ignore */ }
    onDone?.();
  };
  return (
    <div className="gold-sheet onboard-sheet">
      <div className="onboard-dots" role="tablist" aria-label="Các bước hướng dẫn">
        {ONBOARD_STEPS.map((s, idx) => (
          <button
            key={s.title}
            type="button"
            className={`onboard-dot ${idx === step ? 'on' : ''}`}
            aria-label={`Bước ${idx + 1}`}
            onClick={() => setStep(idx)}
          />
        ))}
      </div>
      <div className="onboard-hero">
        <span className="onboard-ic"><Icon name={cur.icon} /></span>
        <span className="onboard-step-tag">Bước {step + 1} / {ONBOARD_STEPS.length}</span>
        <h2>{cur.title}</h2>
        <p>{cur.body}</p>
      </div>
      <div className="onboard-actions">
        <button type="button" className="btn btn-dark" onClick={finish}>Bỏ qua</button>
        <button
          type="button"
          className="btn btn-gold-cta"
          onClick={() => (isLast ? finish() : setStep((v) => v + 1))}
        >
          {isLast ? 'Bắt đầu ngay' : 'Tiếp theo'}
        </button>
      </div>
    </div>
  );
}

function captureInviteParam() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('invite') || '').trim().replace(/^@/, '');
    if (raw && /^[a-zA-Z0-9._-]{1,64}$/.test(raw)) {
      sessionStorage.setItem(INVITE_KEY, raw);
      params.delete('invite');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  } catch { /* ignore */ }
}

function consumeInviteParam() {
  try {
    const u = sessionStorage.getItem(INVITE_KEY) || '';
    if (u) sessionStorage.removeItem(INVITE_KEY);
    return u;
  } catch {
    return '';
  }
}

const SCREENS = {
  profile: Profile,
  settings: Settings,
  friends: FriendsPage,
  chat: ChatList,
  thread: ThreadPage,
  memories: Memories,
  friend: FriendProfile,
  notifications: Notifications,
  admin: Admin,
};

function AnnouncementBanner() {
  const ann = useSiteConfig((s) => s.announcement);
  const [dismissedKey, setDismissedKey] = useState(() => {
    try { return sessionStorage.getItem('locket.dismissBanner') || ''; } catch { return ''; }
  });
  if (!ann?.enabled || !ann.text) return null;
  const sig = `${ann.type}|${ann.text}|${ann.link || ''}`;
  if (dismissedKey === sig) return null;
  const dismiss = () => {
    setDismissedKey(sig);
    try { sessionStorage.setItem('locket.dismissBanner', sig); } catch { /* ignore */ }
  };
  return (
    <div className={`site-banner ${ann.type || 'info'}`} role="status">
      <span className="site-banner-ic"><Icon name="megaphone" /></span>
      <span className="site-banner-text">{ann.text}</span>
      {ann.link ? (
        <a
          className="site-banner-link"
          href={ann.link}
          target={ann.link.startsWith('/') ? undefined : '_blank'}
          rel={ann.link.startsWith('/') ? undefined : 'noopener noreferrer'}
        >
          {ann.linkLabel || 'Xem thêm'}
        </a>
      ) : null}
      <button type="button" className="site-banner-x" aria-label="Đóng thông báo" onClick={dismiss}>
        <Icon name="closeSm" />
      </button>
    </div>
  );
}

function MaintenanceScreen({ onRetry }) {
  const appName = useSiteConfig((s) => s.appName);
  const message = useSiteConfig((s) => s.maintenance.message);
  return (
    <div className="maint-screen">
      <div className="maint-card">
        <div className="maint-ic"><Icon name="wrench" /></div>
        <h1>{appName} đang bảo trì</h1>
        <p>{message}</p>
        <button type="button" className="btn btn-primary" onClick={onRetry}>Kiểm tra lại</button>
      </div>
    </div>
  );
}

function Shell({ onSignOut, onSwitchAccount }) {
  const stack = useNav();
  const live = stack.filter((v) => !v.closing);
  // the page directly under the top one slides back or scales down into a stacked card, like iOS 18
  const underOf = (i) => {
    const above = stack.slice(i + 1).find((v) => !v.closing);
    if (!above) return null;
    return above.from === 'bottom' ? 'sheet' : above.from;
  };
  const homeUnder = live.length ? (live[0].from === 'bottom' ? 'sheet' : live[0].from) : null;
  return (
    <>
      <Sidebar />
      <div className="screen">
        <main id="app">
          <ErrorBoundary inline title="Không hiển thị được màn hình chính">
            <Home under={homeUnder} />
          </ErrorBoundary>
          {stack.map((view, i) => {
            const Screen = SCREENS[view.type];
            const root = stack.findIndex((v) => !v.closing) === i;
            return (
              <View key={view.id} view={{ ...view, root }} under={underOf(i)} className={view.type === 'admin' ? 'admin-view' : ''}>
                <ErrorBoundary inline onClose={() => nav.pop(view.id)}>
                  <Suspense fallback={<div className="empty page-loading"><span className="spinner" /></div>}>
                    <Screen view={view} onSignOut={onSignOut} onSwitchAccount={onSwitchAccount} />
                  </Suspense>
                </ErrorBoundary>
              </View>
            );
          })}
        </main>
      </div>
    </>
  );
}

// Sections a home-screen shortcut (manifest "shortcuts") may open: /?open=chat etc.
const SHORTCUTS = { chat: 'chat', notifications: 'notifications', memories: 'memories', friends: 'friends' };

export function App() {
  const initialBoot = useRef(null);
  if (initialBoot.current === null) {
    captureInviteParam();
    initialBoot.current = readBootUser() || false;
  }
  const [phase, setPhase] = useState(() => (initialBoot.current ? 'app' : 'boot'));   // boot | login | app | offline
  const [sessionKey, setSessionKey] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const bootedFromCacheRef = useRef(!!initialBoot.current);
  const postAuthRanForRef = useRef('');
  const isAdmin = useApp((s) => s.isAdmin);
  const wakingUp = useApp((s) => s.wakingUp);
  const maintenanceOn = useSiteConfig((s) => s.maintenance.enabled);

  // Instant Cached Boot (<150ms): populate store synchronously on first render & hydrate IndexedDB snapshot
  const hydratedInitRef = useRef(false);
  if (!hydratedInitRef.current && initialBoot.current) {
    hydratedInitRef.current = true;
    appStore.set({
      user: initialBoot.current.user,
      isAdmin: !!initialBoot.current.isAdmin,
      wakingUp: true,
    });
  }

  useEffect(() => {
    const boot = initialBoot.current;
    if (!boot?.uid) return;
    readAccountSnapshot(boot.uid).then((snap) => {
      if (!snap || appStore.get().user?.uid !== boot.uid) return;
      appStore.set((s) => ({
        friends: s.friends.length ? s.friends : (snap.friends || []),
        incoming: s.incoming.length ? s.incoming : (snap.incoming || []),
        outgoing: s.outgoing.length ? s.outgoing : (snap.outgoing || []),
        blocked: s.blocked.length ? s.blocked : (snap.blocked || []),
        friendsLoaded: s.friendsLoaded || !!(snap.friends?.length),
        conversations: s.conversations || snap.conversations || null,
        unread: s.unread || snap.unread || 0,
      }));
    }).catch(() => {});
  }, []);

  const closePortal = useCallback(() => {
    setPortalOpen(false);
    loadSiteConfig();
  }, []);

  // Only open the standalone portal if the server redirected here from the owner's hidden path
  // AND confirms a valid server-issued HttpOnly gate cookie (outsiders probing /?_gate=1 get 404).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('_gate') !== '1') return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    api.admin.authStatus().then(() => setPortalOpen(true)).catch(() => {});
  }, []);

  const runPostAuthFlows = useCallback((session) => {
    const uid = session?.user?.uid;
    if (!uid || postAuthRanForRef.current === uid) return;
    postAuthRanForRef.current = uid;

    const inviteUsername = consumeInviteParam();
    if (inviteUsername) {
      api.lookup(inviteUsername).then((found) => {
        if (!found) {
          ui.warning(`Không tìm thấy tài khoản @${inviteUsername}`);
          return;
        }
        if (found.uid === uid) {
          ui.info('Đây là liên kết Locket của chính bạn');
          return;
        }
        nav.push('friend', { uid: found.uid, user: found });
      }).catch(() => {
        ui.warning(`Không tìm thấy người dùng @${inviteUsername}`);
      });
      return;
    }

    try {
      if (!localStorage.getItem(ONBOARD_KEY)) {
        setTimeout(() => {
          if (!appStore.get().user || ui.hasOpen() || nav.isOpen()) return;
          const ctl = ui.sheet(() => <OnboardingSheet onDone={() => ctl.close()} />, { className: 'sheet-dark-elevated' });
        }, 650);
      }
    } catch { /* ignore */ }
  }, []);

  const signOut = useCallback(() => {
    bootedFromCacheRef.current = false;
    postAuthRanForRef.current = '';
    nav.closeAll();
    ui.closeAll();
    resetApp();
    setPhase('login');
  }, []);

  const start = useCallback((session, { clearCache = false, preserveMounted = false } = {}) => {
    writeBootUser(session);
    if (!preserveMounted) {
      resetApp({ clearCache });
    }
    appStore.set({ user: session.user, isAdmin: !!session.isAdmin, wakingUp: false });
    registerPrefsSyncHandler((patch) => api.savePrefs(patch));
    registerGroupsSyncHandler((closeFriends) => api.savePrefs({ closeFriends }));
    const hasGold = !!(session.user?.gold?.active || session.user?.badge === 'locket_gold' || session.isAdmin);
    api.getPrefs().then(async (prefs) => {
      hydratePrefsFromServer(prefs);
      hydrateGroupsFromServer(prefs?.closeFriends);
      const chosenIcon = prefs?.appIcon || 'classic';
      if (hasGold && chosenIcon !== 'classic') {
        if (prefs?.appIconUrls) {
          syncDocumentAppIcon(chosenIcon, true, prefs.appIconUrls);
        } else {
          syncDocumentAppIcon(chosenIcon, true);
          // Backfill server PNG once for users who picked a custom icon prior to dynamic server icons
          const blob = await getAppIconPngBlob(chosenIcon, 512, { fullBleed: true });
          if (blob) {
            api.setAppIcon(chosenIcon, blob).then((res) => {
              if (res?.custom) syncDocumentAppIcon(chosenIcon, true, res);
            }).catch(() => {});
          }
        }
      } else {
        syncDocumentAppIcon('classic', false);
      }
    }).catch(() => {});
    setPhase('app');
    (window.requestIdleCallback || ((fn) => setTimeout(fn, 1500)))(prefetchPages);
    const params = new URLSearchParams(window.location.search);
    const target = SHORTCUTS[params.get('open')];
    if (params.has('open') || params.has('source')) window.history.replaceState(window.history.state, '', '/');
    if (target) setTimeout(() => nav.openRoot(target), 60);
    runPostAuthFlows(session);
  }, [runPostAuthFlows]);

  const switchAccount = useCallback((session) => {
    bootedFromCacheRef.current = false;
    postAuthRanForRef.current = '';
    nav.closeAll();
    ui.closeAll();
    start(session, { clearCache: true });
    setSessionKey((k) => k + 1);
  }, [start]);

  const checkSession = useCallback(async () => {
    let s;
    try {
      const [sessionRes] = await Promise.all([api.session(), loadSiteConfig()]);
      s = sessionRes;
    } catch (err) {
      const isWakeErr = err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504;
      if (isWakeErr) {
        if (bootedFromCacheRef.current && appStore.get().user) {
          // Stay on Instant Cached Boot UI with gentle wake-up pill — no blocking screen, no red toast
          appStore.set({ wakingUp: true });
          return;
        }
        setPhase('offline');
        return;
      }
      if (!bootedFromCacheRef.current) {
        setPhase('login');
        ui.error('Không kết nối được máy chủ.', 3200);
      }
      return;
    }
    if (s?.authenticated) {
      const wasCachedSameUser = bootedFromCacheRef.current && appStore.get().user?.uid === s.user?.uid;
      const wasWaking = !!appStore.get().wakingUp;
      bootedFromCacheRef.current = false;
      start(s, { preserveMounted: wasCachedSameUser });
      if (wasCachedSameUser && wasWaking) {
        window.dispatchEvent(new Event(RECONNECT_EVENT));
      }
    } else {
      if (bootedFromCacheRef.current) {
        signOut();
      } else {
        setPhase('login');
      }
      if (s?.banned) {
        ui.error(`Tài khoản đã bị hạn chế truy cập.${s.reason ? ` Lý do: ${s.reason}` : ''}`, 4500);
      }
    }
  }, [signOut, start]);

  const retry = useCallback(async () => {
    setRetrying(true);
    try { await checkSession(); } finally { setRetrying(false); }
  }, [checkSession]);

  // the launch screen in index.html stays until we know where to go
  useEffect(() => {
    if (phase === 'boot') return;
    const boot = document.getElementById('boot');
    if (!boot) return;
    boot.classList.add('out');
    setTimeout(() => boot.remove(), 400);
  }, [phase]);

  // offline or Render wake-up background retry: poll every 4-5s + on online/visibilitychange
  useEffect(() => {
    if (phase !== 'offline' && !wakingUp) return undefined;
    const again = () => { if (navigator.onLine && !document.hidden) checkSession(); };
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    const t = setInterval(again, wakingUp ? 4000 : 5000);
    return () => { window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again); clearInterval(t); };
  }, [phase, wakingUp, checkSession]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (!appStore.get().user) return;
      signOut();
      ui.warning('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 3200);
    });
    checkSession();
  }, [signOut, checkSession]);

  const showMaintenance = maintenanceOn && phase === 'app' && !isAdmin && !portalOpen;

  return (
    <div className="shell">
      {phase === 'offline' ? <OfflineScreen onRetry={retry} busy={retrying} /> : null}
      {showMaintenance ? (
        <MaintenanceScreen onRetry={retry} />
      ) : phase === 'app' ? <Shell key={sessionKey} onSignOut={signOut} onSwitchAccount={switchAccount} /> : phase === 'offline' ? null : (
        <div className="screen">
          <main id="app">
            {phase === 'login' ? <Login onAuthenticated={start} /> : null}
          </main>
        </div>
      )}
      {!portalOpen && !showMaintenance && phase !== 'offline' ? <AnnouncementBanner /> : null}
      {portalOpen ? (
        <ErrorBoundary inline title="Không mở được trang Quản trị" onClose={closePortal}>
          <Suspense fallback={<div className="admin-standalone"><div className="empty" style={{ marginTop: 80 }}><span className="spinner lg" /></div></div>}>
            <Admin standalone onClose={closePortal} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      <AppStatus banner={phase !== 'offline'} showInstall={phase === 'app' && !portalOpen && !showMaintenance} />
      <Overlays />
    </div>
  );
}
