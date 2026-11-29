// Home: one vertical pager (camera on top, moments below), the Locket top bar, the reply bar,
// and on desktop the history panel. The feed is paged from the backend and polled for new moments.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { Avatar, GoldBadgeMark } from '../components/Avatar.jsx';
import { getCameraTheme } from '../lib/cameraThemes.js';
import { Icon } from '../lib/icons.jsx';
import { ago, directImageUrl, directVideoUrl, downloadBlob, prefetchAndDecodeImage, thumb, vibrate } from '../lib/format.js';
import { setSetting, useSettings } from '../lib/settings.js';
import { siteConfigStore, useSiteConfig } from '../lib/siteConfig.js';
import {
  discardOutboxItem,
  flushPendingOutbox,
  hydrateOutboxForUser,
  outboxStore,
  readAccountSnapshot,
  registerOutboxPostedHandler,
  sendOutboxItem,
} from '../lib/outbox.js';
import { RECONNECT_EVENT } from '../components/AppStatus.jsx';
import { EMOJI_PALETTE, QUICK_EMOJI, appStore, loadFriends, loadNotifications, loadUnread, readFeedCache, refreshMe, useApp, writeFeedCache } from '../store.js';
import { nav, useSection } from '../ui/nav.jsx';
import { ui } from '../ui/overlays.jsx';
import { SkeletonGrid, Spinner, StateView } from '../ui/kit.jsx';
import { CameraPage } from './Camera.jsx';
import { MomentPage } from './MomentPage.jsx';
import { openFriends } from './Friends.jsx';
import { openActivity, openComments, openEmojiPicker, sendReaction } from './Interactions.jsx';

const FEED_POLL_MS = 25000;
const NOTIF_POLL_MS = 90000;
const ACTIVITY_POLL_MS = 20000;
const PAGE = 30;
const MONTHS = ['tháng 1', 'tháng 2', 'tháng 3', 'tháng 4', 'tháng 5', 'tháng 6', 'tháng 7', 'tháng 8', 'tháng 9', 'tháng 10', 'tháng 11', 'tháng 12'];

// lets the sidebar move the pager without prop drilling
export const homeBus = { go: () => {} };

const sortMoments = (list) => list.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
const sameMoment = (a, b) => a.createdAt === b.createdAt && a.image === b.image && a.video === b.video
  && a.user.name === b.user.name && a.user.avatar === b.user.avatar && a.commentCount === b.commentCount
  && JSON.stringify(a.overlay) === JSON.stringify(b.overlay);

function GridView({ list, title, total, loaded, onPick, onClose, onMore, onCamera }) {
  const [entered, setEntered] = useState(false);
  useEffect(() => { const t = setTimeout(() => setEntered(true), 20); return () => clearTimeout(t); }, []);
  const cells = [];
  let lastMonth = '';
  list.forEach((m, i) => {
    const d = new Date(m.createdAt);
    const label = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    if (label !== lastMonth) { lastMonth = label; cells.push(<div className="grid-month" key={`m-${label}`}>{label}</div>); }
    cells.push(
      <button type="button" key={m.id} className={m.optimistic ? 'optimistic' : ''} onClick={() => onPick(i)}>
        <img src={m.optimistic ? m.image : thumb(m.image)} alt="" loading="lazy" decoding="async" />
        {m.video ? <span className="vid"><Icon name="play" /></span> : null}
        {m.optimistic ? (
          <span className={`opt-pill ${m.outboxStatus || 'uploading'}`}>
            {m.outboxStatus === 'failed' ? 'Lỗi' : m.outboxStatus === 'queued' ? 'Chờ mạng' : 'Đang gửi'}
          </span>
        ) : null}
      </button>,
    );
  });
  return (
    <div className={`grid-view ${entered ? 'in' : ''}`}>
      <header className="navbar">
        <button type="button" className="icon-btn pressable" aria-label="Kỷ niệm" title="Kỷ niệm" onClick={() => { onClose(); nav.openRoot('memories'); }}><Icon name="heart" /></button>
        <h2>{title}</h2>
        <button type="button" className="icon-btn pressable" aria-label="Đóng" onClick={onClose}><Icon name="closeSm" /></button></header>
      <div className="grid-scroll" onScroll={(e) => { const b = e.currentTarget; if (b.scrollHeight - b.scrollTop - b.clientHeight < 300) onMore(); }}>
        {list.length ? <div className="grid">{cells}</div> : <div className="empty"><b>Chưa có khoảnh khắc nào</b></div>}
        {loaded < total ? <p className="history-note">{loaded} / {total} khoảnh khắc</p> : null}
      </div>
      <button type="button" className="shutter-mini grid-fab" aria-label="Về camera" onClick={onCamera} />
    </div>
  );
}

const HistoryTile = memo(function HistoryTile({ moment: m, idx, active, onPick }) {
  return (
    <button type="button" className={`${active ? 'on' : ''} ${m.optimistic ? 'optimistic' : ''}`} title={`${m.mine ? 'Bạn' : m.user.name} · ${ago(m.createdAt)}`}
      onClick={() => onPick(idx)}>
      <img src={m.optimistic ? m.image : thumb(m.image)} alt="" loading="lazy" decoding="async" draggable="false" />
      {m.video ? <span className="vid"><Icon name="play" /></span> : null}
      {m.optimistic ? (
        <span className={`opt-pill ${m.outboxStatus || 'uploading'}`}>
          {m.outboxStatus === 'failed' ? 'Lỗi' : m.outboxStatus === 'queued' ? 'Chờ' : 'Gửi…'}
        </span>
      ) : null}
    </button>
  );
});

const HistoryPanel = memo(function HistoryPanel({ visible, index, filterLabel, feed, syncNote, loadedCount, refreshing, onFilter, onPick, onMore, onRefresh }) {
  return (
    <aside className="history-panel" aria-label="Lịch sử">
      <div className="history-head"><h2>Lịch sử</h2>
        <div className="history-head-actions">
          <button type="button" className={`icon-btn sm ${refreshing ? 'spin-slow' : ''}`} aria-label="Làm mới bảng tin" title="Làm mới bảng tin" onClick={onRefresh}><Icon name="refresh" /></button>
          <button type="button" className="pill" onClick={(e) => onFilter(e.currentTarget)}>{filterLabel}<Icon name="chevDown" /></button>
        </div>
      </div>
      <div className="history-scroll" onScroll={(e) => { const b = e.currentTarget; if (b.scrollHeight - b.scrollTop - b.clientHeight < 260) onMore(); }}>
        {visible.length ? (
          <div className="history-grid">
            {visible.map((m, i) => (
              <HistoryTile key={m.id} moment={m} idx={i} active={i + 1 === index} onPick={onPick} />
            ))}
          </div>
        ) : (
          feed.error ? <StateView icon="grid" tone="error" title="Không tải được" text={feed.error} />
            : !feed.loaded ? <SkeletonGrid count={12} />
              : <StateView icon="camera" title="Chưa có khoảnh khắc nào" text="Ảnh bạn và bạn bè gửi sẽ xuất hiện ở đây." />
        )}
        {syncNote ? <p className="history-note">{syncNote}</p> : null}
        {feed.total > loadedCount ? <button type="button" className="btn btn-dark btn-sm history-more" onClick={onMore}>{feed.loadingMore ? 'Đang tải…' : 'Tải thêm'}</button> : null}
      </div>
    </aside>
  );
});

export function Home({ under }) {
  const user = useApp((s) => s.user);
  const isAdmin = useApp((s) => s.isAdmin);
  const friends = useApp((s) => s.friends);
  const unread = useApp((s) => s.unread);
  const notifUnread = useApp((s) => s.notifUnread);
  const chatEnabled = useSiteConfig((s) => s.features.chat) || isAdmin;
  const settings = useSettings();
  const hasGold = !!(user?.isGold || user?.gold?.active || user?.badge === 'locket_gold' || isAdmin);
  const showGoldBadge = hasGold && (user?.gold?.badgeVisible !== undefined ? Boolean(user.gold.badgeVisible) : settings.goldBadge !== false);
  const camTheme = getCameraTheme(settings.cameraTheme, hasGold);
  const section = useSection();
  const covered = !!section;

  const pagerRef = useRef(null);
  const replyRef = useRef(null);
  const [moments, setMoments] = useState(() => readFeedCache(appStore.get().user?.uid)?.moments || []);
  const [feed, setFeed] = useState(() => {
    const cached = readFeedCache(appStore.get().user?.uid);
    return { loaded: !!cached, error: null, total: cached?.total || 0, syncing: false, loadingMore: false };
  });
  const [refreshing, setRefreshing] = useState(false);
  const [pullDist, setPullDist] = useState(0);
  const pullRef = useRef(null);
  const [filterUid, setFilterUid] = useState(null);
  const [index, setIndex] = useState(0);              // 0 = camera, n = nth moment
  const [previewing, setPreviewing] = useState(false);
  const [typing, setTyping] = useState(false);
  const [grid, setGrid] = useState(false);
  const [bursts, setBursts] = useState([]);
  const [music, setMusic] = useState(null);           // id of the moment whose caption music plays
  const [activity, setActivity] = useState({});       // moment id -> { viewers, count }

  const momentsRef = useRef(moments);
  momentsRef.current = moments;
  const feedRef = useRef(feed);
  feedRef.current = feed;
  const indexRef = useRef(index);
  indexRef.current = index;
  const previewingRef = useRef(previewing);
  previewingRef.current = previewing;
  const scrollRaf = useRef(0);
  const keepIdRef = useRef(null);
  const viewed = useRef(new Set());
  const syncTimer = useRef(0);
  const syncError = useRef(null);
  const warned = useRef(false);
  const alive = useRef(true);
  const player = useRef(null);

  const allOutbox = outboxStore.use((s) => s.items);
  const myOutbox = useMemo(() => allOutbox.filter((it) => it.uid === user?.uid), [allOutbox, user?.uid]);
  const hiddenSet = useMemo(() => new Set(Array.isArray(settings.hiddenMoments) ? settings.hiddenMoments : []), [settings.hiddenMoments]);
  const visible = useMemo(() => {
    const base = hiddenSet.size ? moments.filter((m) => !hiddenSet.has(m.id)) : moments;
    const optList = myOutbox.map((it) => it.tempMoment).filter(Boolean);
    const merged = optList.length ? [...optList, ...base] : base;
    return filterUid ? merged.filter((m) => m.user.uid === filterUid) : merged;
  }, [moments, myOutbox, filterUid, hiddenSet]);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const current = index > 0 ? visible[index - 1] : null;
  const pageCount = 1 + Math.max(1, visible.length);

  /* ------------------------------------------------ data */
  const mergeMoments = useCallback((list) => {
    const byId = new Map(momentsRef.current.map((m) => [m.id, m]));
    let changed = false;
    list.forEach((m) => {
      const old = byId.get(m.id);
      if (!old || !sameMoment(old, m)) changed = true;
      byId.set(m.id, m);
    });
    if (changed) {
      const sorted = sortMoments([...byId.values()]);
      momentsRef.current = sorted;
      setMoments(sorted);
    }
    return changed;
  }, []);

  // Reload every page already on screen (the server-side history changed underneath it).
  const reloadLoaded = useCallback(async () => {
    const want = Math.max(PAGE, momentsRef.current.length);
    const all = [];
    let before;
    let data;
    do {
      data = await api.feed({ before, limit: 60 });
      all.push(...data.moments);
      before = data.nextCursor;
    } while (before && all.length < want);
    setMoments(sortMoments(all));
    return data.total;
  }, []);

  const loadFeed = useCallback(async ({ silent = false, refresh = false } = {}) => {
    try {
      const data = await api.feed({ refresh });
      if (!alive.current) return;
      const prev = feedRef.current;
      const grew = prev.loaded && data.total !== prev.total;
      mergeMoments(data.moments);
      let total = data.total;
      if (grew && momentsRef.current.length > data.moments.length) total = await reloadLoaded();
      if (data.syncError && data.syncError !== syncError.current) ui.warning(data.syncError, 3600);
      syncError.current = data.syncError;
      if (data.warnings?.includes('chat') && !warned.current) { warned.current = true; ui.warning('Không đọc được một số cuộc trò chuyện để lấy khoảnh khắc cũ.', 3600); }
      setFeed((f) => ({ ...f, loaded: true, error: null, total, syncing: !!data.syncing }));
      writeFeedCache(appStore.get().user?.uid, momentsRef.current.length ? momentsRef.current : data.moments, total);
      clearTimeout(syncTimer.current);
      // while the server is still pulling history from Locket, check back quickly
      if (data.syncing) syncTimer.current = setTimeout(() => loadFeed({ silent: true }), 3000);
      else if (prev.syncing && !silent) ui.success('Đã đồng bộ xong lịch sử');
    } catch (err) {
      if (err.status === 401 || !alive.current) return;
      const wakeErr = appStore.get().wakingUp || err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504;
      if (!momentsRef.current.length) {
        if (!wakeErr) setFeed((f) => ({ ...f, loaded: true, error: err.message }));
      } else if (!silent && !wakeErr) {
        ui.error(err.message);
      }
    }
  }, [mergeMoments, reloadLoaded]);

  const loadMore = useCallback(async () => {
    const f = feedRef.current;
    const list = momentsRef.current;
    if (f.loadingMore || !f.loaded || list.length >= f.total) return;
    const last = list[list.length - 1];
    if (!last) return;
    setFeed((x) => ({ ...x, loadingMore: true }));
    feedRef.current = { ...f, loadingMore: true };
    try {
      const data = await api.feed({ before: `${last.createdAt}_${last.id}`, limit: PAGE });
      mergeMoments(data.moments);
      setFeed((x) => ({ ...x, total: data.moments.length ? data.total : list.length }));
    } catch (err) {
      if (err.status !== 401) ui.error(`Không tải thêm được: ${err.message}`);
    } finally {
      setFeed((x) => ({ ...x, loadingMore: false }));
    }
  }, [mergeMoments]);

  useEffect(() => {
    alive.current = true;
    const uid = appStore.get().user?.uid;
    // Instant Cached Boot: hydrate IndexedDB snapshot right away if localStorage cache was empty
    if (uid) {
      readAccountSnapshot(uid).then((snap) => {
        if (!alive.current || !snap?.moments?.length) return;
        if (!momentsRef.current.length) {
          mergeMoments(snap.moments);
          setFeed((f) => ({ ...f, loaded: true, total: Math.max(f.total, snap.total || snap.moments.length) }));
        }
      }).catch(() => {});
      hydrateOutboxForUser(uid, appStore.get().user);
    }
    // Stagger startup calls so the server prioritizes /api/feed + first media on constrained CPUs
    loadFeed({ silent: !!appStore.get().wakingUp });
    const canChat = () => siteConfigStore.get().features.chat || appStore.get().isAdmin;
    const tFriends = setTimeout(() => { if (alive.current) loadFriends(); }, 350);
    const tUnread = setTimeout(() => { if (alive.current && canChat()) loadUnread(); }, 900);
    const tNotif = setTimeout(() => { if (alive.current) loadNotifications(); }, 2200);
    const poll = setInterval(() => {
      if (document.hidden) return;
      if (!replyRef.current?.matches(':focus')) loadFeed({ silent: true });
      if (canChat()) loadUnread();
    }, FEED_POLL_MS);
    const notifPoll = setInterval(() => {
      if (!document.hidden) loadNotifications();
    }, NOTIF_POLL_MS);
    // back online (or the server answers again): refresh everything & auto-flush IndexedDB Outbox!
    const onOnlineFlush = () => {
      const curUid = appStore.get().user?.uid;
      if (curUid) flushPendingOutbox(curUid);
    };
    const onReconnect = () => {
      onOnlineFlush();
      loadFeed({ silent: true });
      if (canChat()) loadUnread();
      loadNotifications();
      loadFriends();
      refreshMe();
    };
    // back to the app after a while (e.g. from the iPhone app): pick up profile / friend changes
    let hiddenAt = 0;
    const onVisible = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > 60000) { refreshMe(); loadFriends(); }
      onOnlineFlush();
    };
    document.addEventListener('visibilitychange', onVisible);
    const profilePoll = setInterval(() => { if (!document.hidden) refreshMe(); }, 5 * 60 * 1000);
    window.addEventListener('online', onOnlineFlush);
    window.addEventListener(RECONNECT_EVENT, onReconnect);
    return () => {
      alive.current = false;
      clearTimeout(tFriends);
      clearTimeout(tUnread);
      clearTimeout(tNotif);
      cancelAnimationFrame(scrollRaf.current);
      clearInterval(poll);
      clearInterval(notifPoll);
      clearTimeout(syncTimer.current);
      window.removeEventListener('online', onOnlineFlush);
      window.removeEventListener(RECONNECT_EVENT, onReconnect);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(profilePoll);
    };
  }, [loadFeed, mergeMoments]);

  /* ------------------------------------------------ paging */
  const goTo = useCallback((i, smooth = true) => {
    const pager = pagerRef.current;
    if (!pager) return;
    pager.scrollTo({ top: i * pager.clientHeight, behavior: smooth ? 'smooth' : 'instant' });
    if (!smooth) setIndex(i);
  }, []);
  homeBus.go = (target) => { if (!previewing) goTo(target === 'feed' ? 1 : 0, false); };

  const onScroll = useCallback(() => {
    if (scrollRaf.current) return;
    scrollRaf.current = requestAnimationFrame(() => {
      scrollRaf.current = 0;
      const pager = pagerRef.current;
      if (!pager || !pager.clientHeight) return;
      const next = Math.round(pager.scrollTop / pager.clientHeight);
      if (next !== indexRef.current) { setIndex(next); replyRef.current?.blur(); }
    });
  }, []);

  const pickHistory = useCallback((i) => {
    if (!previewingRef.current) goTo(i + 1, false);
  }, [goTo]);

  // Keep the reader on the same moment when the list changes (new moments, filter, deletes).
  useLayoutEffect(() => {
    const id = keepIdRef.current;
    if (indexRef.current === 0) return;
    const at = id ? visible.findIndex((m) => m.id === id) : -1;
    const target = at >= 0 ? at + 1 : Math.min(indexRef.current, Math.max(1, visible.length));
    if (target !== indexRef.current) goTo(target, false);
    else pagerRef.current.scrollTop = target * pagerRef.current.clientHeight;
  }, [visible, goTo]);
  useEffect(() => { keepIdRef.current = current?.id ?? null; }, [current]);

  useEffect(() => { appStore.set({ homeView: index === 0 ? 'camera' : 'feed' }); }, [index]);
  useEffect(() => { appStore.set({ moments }); }, [moments]);
  useEffect(() => { if (index > 0 && index >= visible.length - 3) loadMore(); }, [index, visible.length, loadMore]);

  // desktop: drag with the mouse to page, the way a finger swipes on the phone
  useEffect(() => {
    const pager = pagerRef.current;
    let drag = null;
    const down = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || previewing) return;
      if (e.target.closest('button, input, [contenteditable], a, video')) return;
      drag = { y: e.clientY, top: pager.scrollTop, moved: false };
    };
    const move = (e) => {
      if (!drag) return;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dy) < 6) return;
      if (!drag.moved) { drag.moved = true; pager.style.scrollSnapType = 'none'; }
      pager.scrollTop = drag.top - dy;
    };
    const up = () => {
      if (!drag) return;
      const { moved, top } = drag;
      drag = null;
      if (!moved) return;
      const delta = pager.scrollTop - top;
      const from = Math.round(top / pager.clientHeight);
      const target = Math.abs(delta) > 60 ? from + Math.sign(delta) : from;
      goTo(Math.max(0, Math.min(target, pager.children.length - 1)));
      setTimeout(() => { pager.style.scrollSnapType = ''; }, 450);
      const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 80);
    };
    pager.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      pager.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [goTo, previewing]);

  // desktop keyboard paging
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, [contenteditable]') || ui.hasOpen() || nav.isOpen() || previewing) return;
      const last = pagerRef.current.children.length - 1;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); goTo(Math.min(indexRef.current + 1, last)); }
      if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); goTo(Math.max(indexRef.current - 1, 0)); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [goTo, previewing]);

  /* ------------------------------------------------ per-moment side effects */
  const loadActivity = useCallback(async (id) => {
    try {
      const data = await api.activity(id);
      setActivity((a) => ({ ...a, [id]: data }));
    } catch { /* keep what is shown */ }
  }, []);

  useEffect(() => {
    if (!current || covered || current.optimistic) return undefined;
    if (current.mine) {
      loadActivity(current.id);
      const t = setInterval(() => { if (!document.hidden) loadActivity(current.id); }, ACTIVITY_POLL_MS);
      return () => clearInterval(t);
    }
    if (!settings.ghostView && !viewed.current.has(current.id)) {
      viewed.current.add(current.id);
      api.markViewed(current.id).catch(() => {});
    }
    return undefined;
  }, [current, covered, loadActivity, settings.ghostView]);

  /* ------------------------------------------------ 5-Step GPU Feed Prefetcher (images + next video) */
  const videoWarmRef = useRef(null);
  useEffect(() => {
    if (!visible.length || covered) return undefined;
    // currentIdx = -1 when on Camera (prefetches moments 0..4 immediately for <50ms swipe down!)
    const currentIdx = index > 0 ? index - 1 : -1;
    const offsets = [1, 2, -1, 3, 4, 5];
    for (const off of offsets) {
      const targetIdx = currentIdx + off;
      if (targetIdx < 0 || targetIdx >= visible.length) continue;
      const item = visible[targetIdx];
      if (!item) continue;
      const hd = directImageUrl(item);
      if (hd) prefetchAndDecodeImage(hd);
      if (off <= 2 && item.image) {
        // Warm tiny ambient + preview thumbs in parallel
        prefetchAndDecodeImage(thumb(item.image, 128));
      }
    }

    // Preload video metadata/first bytes for currentIndex + 1 so video starts playing instantly on swipe
    const nextItem = visible[currentIdx + 1];
    const nextVidUrl = nextItem?.video ? (directVideoUrl(nextItem) || nextItem.video) : '';
    let preloadLink = document.head.querySelector('link[data-locket-vid-preload="1"]');
    if (nextVidUrl) {
      if (!preloadLink) {
        preloadLink = document.createElement('link');
        preloadLink.rel = 'preload';
        preloadLink.as = 'video';
        preloadLink.dataset.locketVidPreload = '1';
        document.head.appendChild(preloadLink);
      }
      if (preloadLink.href !== nextVidUrl) preloadLink.href = nextVidUrl;

      if (!videoWarmRef.current) {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.preload = 'metadata';
        videoWarmRef.current = v;
      }
      if (videoWarmRef.current.src !== nextVidUrl) {
        videoWarmRef.current.src = nextVidUrl;
        try { videoWarmRef.current.load(); } catch { /* ignore */ }
      }
    } else if (preloadLink) {
      preloadLink.remove();
    }

    return () => {
      const link = document.head.querySelector('link[data-locket-vid-preload="1"]');
      if (link && !visible.length) link.remove();
    };
  }, [index, visible, covered]);

  /* ------------------------------------------------ caption music (direct 30s preview + fallback lookup) */
  const musicPreviewCache = useRef(new Map());
  const stopMusic = useCallback(() => {
    player.current?.pause();
    setMusic(null);
  }, []);
  const toggleMusic = useCallback(async (id, url, overlay) => {
    if (!player.current) {
      player.current = new Audio();
      player.current.addEventListener('ended', () => setMusic(null));
    }
    const a = player.current;
    if (music === id && !a.paused) { stopMusic(); return; }
    let srcUrl = url || musicPreviewCache.current.get(id) || '';
    if (!srcUrl && overlay) {
      const q = [overlay.music?.title, overlay.music?.artist].filter(Boolean).join(' ') || overlay.text || '';
      if (q) {
        try {
          const res = await api.searchMusic(q);
          const track = (res?.tracks || []).find((t) => t.previewProxy || t.previewUrl);
          srcUrl = track?.previewProxy || track?.previewUrl || '';
          if (srcUrl) musicPreviewCache.current.set(id, srcUrl);
        } catch { /* ignore */ }
      }
    }
    if (!srcUrl) {
      ui.info('Bài hát này chưa có đoạn nghe thử 30s');
      return;
    }
    a.src = srcUrl;
    setMusic(id);
    a.play().catch(() => { setMusic(null); ui.error('Không phát được đoạn nhạc này'); });
  }, [music, stopMusic]);
  useEffect(() => { if (music && (current?.id !== music || covered)) stopMusic(); }, [current, covered, music, stopMusic]);
  useEffect(() => () => player.current?.pause(), []);

  /* ------------------------------------------------ actions */
  const burst = (emoji) => {
    const width = pagerRef.current?.clientWidth || 360;
    const items = Array.from({ length: 14 }, (_, i) => ({
      id: `${Date.now()}-${i}`, emoji, left: (0.12 + Math.random() * 0.72) * width,
      dx: (Math.random() - 0.5) * 120, sc: (0.8 + Math.random() * 0.9).toFixed(2), rot: (Math.random() - 0.5) * 50, delay: i * 45,
    }));
    setBursts((b) => [...b, ...items]);
    setTimeout(() => setBursts((b) => b.filter((x) => !items.includes(x))), 2300);
  };

  const reactTo = async (emoji) => {
    const m = current;
    if (!m || m.mine) return;
    burst(emoji);
    vibrate(10);
    const before = m.myReactions || [];
    patchMoment(m.id, { myReactions: [...before, emoji] });          // show it right away
    try {
      patchMoment(m.id, { myReactions: await sendReaction(m, emoji) });
    } catch (err) {
      patchMoment(m.id, { myReactions: before });
      ui.error(err.message);
    }
  };

  const sendReply = async (e) => {
    e.preventDefault();
    const input = replyRef.current;
    const text = input.value.trim();
    if (!current || current.mine || !text) return;
    input.value = '';
    setTyping(false);
    input.blur();
    try {
      await api.sendMessage(current.user.uid, text, current.id);
      patchMoment(current.id, { commentCount: (current.commentCount || 0) + 1 });
      ui.success(`Đã gửi tới ${current.user.firstName || current.user.name}`);
    } catch (err) {
      input.value = text;
      setTyping(true);
      ui.error(err.message);
    }
  };

  const openFilter = useCallback((anchor) => {
    const options = [{ uid: null, name: 'Mọi người' }, ...friends.map((f) => ({ uid: f.uid, name: f.name, user: f })), { uid: user.uid, name: 'Bạn', user }];
    ui.popover(anchor, ({ close }) => (
      <div>
        {options.map((o) => (
          <button type="button" key={o.uid || 'all'} onClick={() => { keepIdRef.current = null; setFilterUid(o.uid); goTo(1, false); close(); }}>
            {o.user ? <Avatar user={o.user} size={32} goldBadge={o.uid === user.uid ? showGoldBadge : undefined} /> : <span className="avatar" style={{ '--s': '32px' }}><Icon name="people" /></span>}
            <span className="name-with-badge">
              {o.name}
              {o.user ? <GoldBadgeMark user={o.user} show={o.uid === user.uid ? showGoldBadge : undefined} size={14} /> : null}
            </span>
            {o.uid === filterUid ? <span className="check"><Icon name="check" /></span> : null}
          </button>
        ))}
      </div>
    ));
  }, [friends, user, filterUid, goTo, showGoldBadge]);

  const patchMoment = useCallback((id, fields) => {
    setMoments((list) => list.map((m) => (m.id === id ? { ...m, ...fields } : m)));
  }, []);
  const showComments = useCallback((m) => {
    openComments(m, { onCount: (n) => patchMoment(m.id, { commentCount: n }) });
  }, [patchMoment]);

  const saveMoment = async (m) => {
    try {
      const blob = await (await fetch(m.video || m.image, { credentials: 'same-origin' })).blob();
      downloadBlob(blob, `locket-${m.id}.${m.video ? 'mp4' : (blob.type.split('/')[1] || 'jpg')}`);
      ui.success('Đã lưu vào máy');
    } catch {
      ui.error('Không lưu được');
    }
  };

  const manualRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await loadFeed({ refresh: true, silent: true });
      ui.success('Đã cập nhật bảng tin', 1500);
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, loadFeed]);

  const onTouchStart = (e) => {
    const pager = pagerRef.current;
    if (!pager || previewing || pager.scrollTop > 2 || e.touches.length !== 1) return;
    pullRef.current = { y: e.touches[0].clientY };
  };
  const onTouchMove = (e) => {
    if (!pullRef.current || !pagerRef.current || pagerRef.current.scrollTop > 2) { pullRef.current = null; setPullDist(0); return; }
    const dy = e.touches[0].clientY - pullRef.current.y;
    if (dy > 12) setPullDist(Math.min(90, dy));
    else setPullDist(0);
  };
  const onTouchEnd = () => {
    const triggered = pullDist >= 72;
    pullRef.current = null;
    setPullDist(0);
    if (triggered) manualRefresh();
  };

  const reactToRef = useRef(reactTo);
  reactToRef.current = reactTo;
  const onQuickReact = useCallback((emoji) => reactToRef.current(emoji), []);

  const hideMoment = async (m) => {
    if (!m?.id) return;
    const prev = Array.isArray(settings.hiddenMoments) ? settings.hiddenMoments : [];
    const next = prev.includes(m.id) ? prev : [...prev, m.id];
    setSetting('hiddenMoments', next, { sync: false });
    vibrate(10);
    try {
      await api.hideMoment(m.id);
      ui.success('Đã ẩn khoảnh khắc này khỏi bảng tin');
    } catch (err) {
      setSetting('hiddenMoments', prev, { sync: false });
      ui.error(err.message || 'Không ẩn được khoảnh khắc này');
    }
  };

  const openMore = async () => {
    const m = current;
    if (!m) return;
    const actions = [
      { label: m.video ? 'Lưu video vào máy' : 'Lưu vào máy', value: 'save' },
      { label: 'Ẩn khoảnh khắc này', value: 'hide' },
    ];
    if (m.mine) actions.push({ label: 'Xóa khoảnh khắc', value: 'delete', destructive: true });
    const choice = await ui.actionSheet({ actions });
    if (choice === 'save') saveMoment(m);
    if (choice === 'hide') hideMoment(m);
    if (choice === 'delete') {
      if (!await ui.confirm('Xóa khoảnh khắc này?', 'Khoảnh khắc sẽ bị gỡ khỏi Locket của bạn bè.', 'Xóa')) return;
      try {
        await api.deleteMoment(m.id);
        setMoments((list) => {
          const next = list.filter((x) => x.id !== m.id);
          writeFeedCache(appStore.get().user?.uid, next, Math.max(0, feedRef.current.total - 1));
          return next;
        });
        setFeed((f) => ({ ...f, total: Math.max(0, f.total - 1) }));
        ui.success('Đã xóa khoảnh khắc');
      } catch (err) {
        ui.error(err.message);
      }
    }
  };

  const onPosted = useCallback((moment) => {
    const nextTotal = feedRef.current.total + (momentsRef.current.some((m) => m.id === moment.id) ? 0 : 1);
    setFeed((f) => ({ ...f, total: nextTotal }));
    setMoments((list) => {
      const next = sortMoments([moment, ...list.filter((m) => m.id !== moment.id)]);
      writeFeedCache(appStore.get().user?.uid, next, nextTotal);
      return next;
    });
    vibrate([10, 30, 10]);
    ui.success('Đã gửi khoảnh khắc');
  }, []);

  useEffect(() => {
    registerOutboxPostedHandler(onPosted);
    return () => registerOutboxPostedHandler(null);
  }, [onPosted]);

  const activeOutbox = myOutbox[0] || null;
  const outboxCount = myOutbox.length;

  /* ------------------------------------------------ render */
  const who = filterUid && (filterUid === user.uid ? { uid: user.uid, name: 'Bạn', badge: showGoldBadge ? 'locket_gold' : null } : friends.find((f) => f.uid === filterUid));
  const filterLabel = who ? (who.firstName || who.name) : 'Mọi người';
  const quick = useMemo(() => {
    const base = [...(current?.suggestedReactions || []), ...QUICK_EMOJI];
    return [...new Set(base)].slice(0, 5);
  }, [current?.suggestedReactions]);
  const view = index === 0 ? 'camera' : 'feed';
  const views = activity[current?.id]?.viewers || [];
  const loadedCount = moments.length;
  const syncNote = feed.syncing ? 'Đang đồng bộ từ Locket…' : feed.total > loadedCount ? `${loadedCount} / ${feed.total} khoảnh khắc` : loadedCount ? `${loadedCount} khoảnh khắc` : '';

  let emptyBody;
  if (!visible.length) {
    if (!feed.loaded) emptyBody = <div className="feed-boot-shimmer" role="status" aria-label="Đang tải khoảnh khắc"><span>Đang chuẩn bị khoảnh khắc…</span></div>;
    else if (feed.error) emptyBody = <><b>Không tải được bảng tin</b>{feed.error}<br /><button type="button" className="btn btn-dark btn-sm" style={{ marginTop: 16 }} onClick={() => { setFeed((f) => ({ ...f, loaded: false, error: null })); loadFeed({ refresh: true }); }}>Thử lại</button></>;
    else if (filterUid && loadedCount < feed.total) emptyBody = <><b>Chưa thấy khoảnh khắc nào</b>Chưa có trong {loadedCount} khoảnh khắc đã tải.<br /><button type="button" className="btn btn-dark btn-sm" style={{ marginTop: 16 }} onClick={loadMore}>Tải thêm</button></>;
    else emptyBody = <><b>Chưa có khoảnh khắc nào</b>Chụp một tấm ảnh hoặc thêm bạn bè để bắt đầu.</>;
  }

  return (
    <div
      className={`home ${under ? `under-${under}` : ''} cam-theme-${camTheme.id}`}
      data-view={view}
      data-mode={previewing ? 'preview' : 'capture'}
      style={{
        '--cam-shell-grad': camTheme.shellGrad,
        '--cam-shutter-ring': camTheme.shutterRing,
        '--cam-shutter-glow': camTheme.shutterGlow || 'none',
        '--cam-accent': camTheme.accent || '#ffc629',
        '--cam-pill-bg': camTheme.pillBg,
        '--cam-pill-border': camTheme.pillBorder || 'rgba(255, 255, 255, 0.12)',
        '--cam-pill-text': camTheme.pillText,
        '--cam-vf-btn-bg': camTheme.vfBtnBg || 'rgba(20, 20, 24, 0.56)',
        '--cam-vf-btn-border': camTheme.vfBtnBorder || 'rgba(255, 255, 255, 0.16)',
      }}
    >
      {activeOutbox ? (
        <div className={`outbox-bar ${activeOutbox.status}`} role="status" aria-live="polite">
          {activeOutbox.previewUrl ? (
            <img className="ob-thumb" src={activeOutbox.previewUrl} alt="" />
          ) : (
            <span className="ob-thumb ob-ph"><Icon name="camera" /></span>
          )}
          <div className="ob-info">
            <b>
              {activeOutbox.status === 'uploading'
                ? `Đang gửi${outboxCount > 1 ? ` (${outboxCount})` : ''} · ${Math.round((activeOutbox.progress || 0) * 100)}%`
                : activeOutbox.status === 'processing'
                  ? 'Đang xử lý & đăng lên Locket…'
                  : activeOutbox.status === 'queued'
                    ? `Đã lưu tạm${outboxCount > 1 ? ` (${outboxCount})` : ''} · Chờ mạng`
                    : 'Không gửi được khoảnh khắc'}
            </b>
            {activeOutbox.error ? <small>{activeOutbox.error}</small> : null}
          </div>
          {activeOutbox.status === 'queued' || activeOutbox.status === 'failed' ? (
            <div className="ob-actions">
              <button type="button" className="ob-retry" onClick={() => sendOutboxItem(activeOutbox.id)}>Thử lại</button>
              <button type="button" className="ob-x" aria-label="Hủy gửi" onClick={() => discardOutboxItem(activeOutbox.id)}>
                <Icon name="closeSm" />
              </button>
            </div>
          ) : (
            <span className="spinner sm" aria-hidden="true" />
          )}
          <span className="ob-track" aria-hidden="true">
            <i
              className={activeOutbox.status === 'processing' ? 'indeterminate' : ''}
              style={{ width: activeOutbox.status === 'uploading' ? `${Math.max(8, Math.round((activeOutbox.progress || 0) * 100))}%` : activeOutbox.status === 'processing' ? '100%' : '0%' }}
            />
          </span>
        </div>
      ) : null}
      {pullDist > 20 || refreshing ? (
        <div className="ptr-pill" role="status">
          {refreshing ? <><span className="spinner" /> Đang làm mới…</> : pullDist >= 72 ? 'Thả ra để làm mới' : 'Kéo xuống để làm mới'}
        </div>
      ) : null}
      <div className="pager" ref={pagerRef} onScroll={onScroll} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        <CameraPage active={index === 0 && !covered} latest={visible[0] || moments[0]} secondLatest={visible[1] || moments[1]} onPreviewChange={setPreviewing} onOpenHistory={() => goTo(1)} />
        {visible.length
          ? visible.map((m, i) => (
            (i + 1 >= index - 1 && i + 1 <= index + 3) ? (
              <MomentPage key={m.id} moment={m} active={i + 1 === index && !covered} playingMusic={music === m.id}
                onMusic={toggleMusic} onComments={showComments} onQuickReact={onQuickReact} />
            ) : (
              <section key={m.id} className="page page-moment" data-id={m.id} aria-hidden="true" />
            )
          ))
          : <section className="page page-empty"><div className="empty">{emptyBody}</div></section>}
      </div>

      {/* Native iOS Topbar: Left Megaphone/Updates · Center Friends/Filter Pill · Right User Avatar */}
      <header className="topbar">
        <button type="button" data-act="updates" className="topbar-circle pressable" aria-label="Thông báo & Cập nhật" onClick={() => nav.openRoot('notifications')}>
          <Icon name="megaphone" />
          {notifUnread ? <i className="badge">{notifUnread > 9 ? '9+' : notifUnread}</i> : null}
        </button>
        <div className="topbar-center">
          <button type="button" className="pill pill-friends" onClick={openFriends}><Icon name="people" />{friends.length ? `${friends.length} người bạn` : 'Thêm bạn bè'}</button>
          <button type="button" className="pill pill-filter" onClick={(e) => openFilter(e.currentTarget)}>
            <span className="name-with-badge">
              {filterLabel}
              {who ? <GoldBadgeMark user={who} size={15} /> : null}
            </span>
            <Icon name="chevDown" />
          </button>
          {settings.ghostView && view === 'feed' ? (
            <span className="ghost-view-pill" title="Chế độ Ghost View đang bật — xem ảnh bạn bè không gửi thông báo đã xem">
              <Icon name="ghost" /> Ẩn danh
            </span>
          ) : null}
        </div>
        <button type="button" data-act="profile" className="topbar-avatar-btn pressable" aria-label="Hồ sơ" onClick={() => nav.openRoot('profile')}>
          <Avatar user={user} goldBadge={showGoldBadge} />
        </button>
      </header>

      {/* Bottom Floating 3-Tab Pill Dock on Camera (Mobile) */}
      <nav className="camera-dock" aria-label="Điều hướng nhanh">
        <div className="dock-pill">
          <button type="button" className="dock-tab pressable" aria-label="Kỷ niệm" onClick={() => nav.openRoot('memories')}>
            <Icon name="calendar" />
          </button>
          <button type="button" className="dock-tab active pressable" aria-label="Máy ảnh" onClick={() => goTo(0)}>
            <Icon name="homeFill" />
          </button>
          {chatEnabled ? (
            <button type="button" className="dock-tab pressable" aria-label="Tin nhắn" onClick={() => nav.openRoot('chat')}>
              <Icon name="chat" />
              {unread ? <i className="badge">{unread > 9 ? '9+' : unread}</i> : null}
            </button>
          ) : null}
        </div>
      </nav>

      <footer className="feedbar">
        {current && !current.mine ? (
          <div className="feed-quick-reply">
            <div className="feed-emoji-strip" role="group" aria-label="Thả nhanh cảm xúc">
              {quick.map((e) => (
                <button type="button" key={e} className="feed-emoji-btn pressable" onClick={() => reactTo(e)} aria-label={`Thả ${e}`}>
                  {e}
                </button>
              ))}
              <button
                type="button"
                className="feed-emoji-btn more pressable"
                aria-label="Thêm cảm xúc"
                onClick={(e) => openEmojiPicker(e.currentTarget, reactTo)}
              >
                <Icon name="emojiAdd" />
              </button>
            </div>
            <form className={`reply ${typing ? 'typing' : ''}`} onSubmit={sendReply}>
              <input ref={replyRef} type="text" placeholder={`Gửi tin nhắn tới ${current.user.firstName || current.user.name}...`} maxLength={300} autoComplete="off" enterKeyHint="send"
                onInput={(e) => setTyping(e.currentTarget.value.trim().length > 0)} />
              <button className="send" aria-label="Gửi"><Icon name="arrowUp" /></button>
            </form>
          </div>
        ) : null}
        {current?.mine ? (
          <button type="button" className="activity glass-activity pressable" onClick={() => openActivity(current)}>
            <span className="act-spark" aria-hidden="true"><Icon name="sparkles" /></span>
            <span>Hoạt động</span>
            {views.length ? <span className="stack">{views.slice(0, 3).map((v) => <Avatar key={v.user.uid} user={v.user} />)}</span> : null}
            {activity[current.id]?.summary?.length ? <span className="act-emojis">{activity[current.id].summary.slice(0, 4).map((x) => x.emoji).join('')}</span> : null}
          </button>
        ) : null}
        <nav className="feednav">
          <button type="button" data-act="grid" className="dock-circle pressable" aria-label="Tất cả khoảnh khắc" onClick={() => setGrid(true)}><Icon name="grid" /></button>
          <div className="dock-pill feed-dock-pill">
            <button type="button" data-act="memories" className="dock-tab pressable" aria-label="Kỷ niệm" onClick={() => nav.openRoot('memories')}>
              <Icon name="calendar" />
            </button>
            <button type="button" className="shutter-mini pressable" aria-label="Về camera" onClick={() => goTo(0)} />
            {chatEnabled ? (
              <button type="button" data-act="chat" className="dock-tab pressable" aria-label="Tin nhắn" onClick={() => nav.openRoot('chat')}>
                <Icon name="chat" />
                {unread ? <i className="badge">{unread > 9 ? '9+' : unread}</i> : null}
              </button>
            ) : null}
          </div>
          <button type="button" className="dock-circle pressable" aria-label="Chia sẻ & Tùy chọn" onClick={openMore}><Icon name="share" /></button>
        </nav>
      </footer>

      <div className="pager-arrows">
        <button type="button" className="icon-btn" aria-label="Trước" disabled={index === 0} onClick={() => goTo(Math.max(index - 1, 0))}><Icon name="arrowUp" /></button>
        <button type="button" className="icon-btn" aria-label="Tiếp" disabled={index >= pageCount - 1} onClick={() => goTo(Math.min(index + 1, pageCount - 1))}><Icon name="arrowDown" /></button>
      </div>

      <HistoryPanel visible={visible} index={index} filterLabel={filterLabel} feed={feed} syncNote={syncNote}
        loadedCount={loadedCount} refreshing={refreshing} onFilter={openFilter} onPick={pickHistory} onMore={loadMore} onRefresh={manualRefresh} />

      {grid ? (
        <GridView list={visible} title={filterLabel} total={feed.total} loaded={loadedCount} onMore={loadMore}
          onPick={(i) => { goTo(i + 1, false); setGrid(false); }} onClose={() => setGrid(false)} onCamera={() => { goTo(0, false); setGrid(false); }} />
      ) : null}

      {bursts.map((b) => (
        <span key={b.id} className="fly-emoji" style={{ left: b.left, '--dx': `${b.dx}px`, '--sc': b.sc, '--rot': `${b.rot}deg`, animationDelay: `${b.delay}ms` }}>{b.emoji}</span>
      ))}
    </div>
  );
}
