// Messages: conversation list and threads with realtime updates (Locket's WebSocket, relayed by the backend),
// cursor-paged history, delivery / read status, reactions, unsend, and moments sent into the chat.
// Phones push the thread over the list; desktop shows list and thread side by side.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { RECONNECT_EVENT } from '../components/AppStatus.jsx';
import { SkeletonBubbles, SkeletonGrid, SkeletonList, StateView } from '../ui/kit.jsx';
import { Avatar, GoldBadgeMark } from '../components/Avatar.jsx';
import { Icon } from '../lib/icons.jsx';
import { ago, clock, fullDate, isDesktop, thumb, vibrate } from '../lib/format.js';
import { MomentVideo } from './MomentPage.jsx';
import { getSettings } from '../lib/settings.js';
import { EMOJI_PALETTE, appStore, fold, getChatDraft, loadUnread, setChatDraft, useApp } from '../store.js';
import { Navbar, nav } from '../ui/nav.jsx';
import { ui } from '../ui/overlays.jsx';

const LIST_POLL_MS = 8000;
const ONLY_EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|‍|️){1,6}$/u;
const REPLY_RE = /^↩ «([^»\n]{1,140})»\n([\s\S]*)$/;

function parseReplyText(text) {
  if (!text) return { quote: '', body: '' };
  const match = REPLY_RE.exec(text);
  if (!match) return { quote: '', body: text };
  return { quote: match[1].trim(), body: match[2] };
}

function snippetOfMessage(m) {
  const { body } = parseReplyText(m?.text || '');
  const clean = body.replace(/\s+/g, ' ').trim();
  if (clean) return clean.length > 56 ? `${clean.slice(0, 55)}…` : clean;
  if (m?.moment?.video) return 'Video khoảnh khắc';
  if (m?.moment?.image) return 'Ảnh khoảnh khắc';
  return 'Tin nhắn';
}

async function squarePhotoBlob(file, size = 1020) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;
    canvas.getContext('2d').drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw new Error('Không xử lý được ảnh đã chọn');
    return blob;
  } finally {
    bitmap.close?.();
  }
}

const dayLabel = (ms) => {
  const d = new Date(ms);
  return d.toDateString() === new Date().toDateString() ? `Hôm nay ${clock(ms)}` : `${d.getDate()} thg ${d.getMonth() + 1}, ${clock(ms)}`;
};

export function ChatList({ view }) {
  const friends = useApp((s) => s.friends);
  const [split, setSplit] = useState(isDesktop);
  const [rows, setRows] = useState(() => appStore.get().conversations);
  const [error, setError] = useState(null);
  const [peer, setPeer] = useState(() => view.props?.peer || (isDesktop() && appStore.get().conversations?.length ? appStore.get().conversations[0].peer : null));   // thread shown in the desktop pane
  const [query, setQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 769px)');
    const onChange = (e) => setSplit(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const load = useCallback(async () => {
    try {
      const { conversations } = await api.conversations();
      setRows(conversations);
      setError(null);
      appStore.set({ conversations, unread: conversations.reduce((sum, c) => sum + (c.unread || 0), 0) });
      return conversations;
    } catch (err) {
      setError(err.message);
      return null;
    }
  }, []);

  useEffect(() => {
    load().then((list) => { if (split && list?.length) setPeer((p) => p || list[0].peer); });
    const t = setInterval(() => { if (!document.hidden) load(); }, LIST_POLL_MS);
    window.addEventListener(RECONNECT_EVENT, load);           // back online: refresh at once
    return () => { clearInterval(t); window.removeEventListener(RECONNECT_EVENT, load); };
  }, [load, split]);

  const open = (p) => {
    if (split) setPeer(p);
    else nav.push('thread', { peer: p, onClose: load });
  };

  const q = fold(query.trim());
  const withChat = new Set((rows || []).map((c) => c.peer.uid));
  const unreadCount = (rows || []).filter((c) => c.unread > 0).length;
  const shownRows = (rows || []).filter((c) => {
    if (unreadOnly && !c.unread) return false;
    if (!q) return true;
    return fold(`${c.peer.name} ${c.peer.username} ${c.lastText || ''}`).includes(q);
  });
  const others = unreadOnly ? [] : friends.filter((f) => !withChat.has(f.uid) && (!q || fold(`${f.name} ${f.username}`).includes(q)));

  return (
    <div className={split ? 'chat-split' : ''} style={{ display: 'flex', flex: 1, minHeight: 0, flexDirection: split ? 'row' : 'column' }}>
      <div className="chat-list">
        <Navbar title="Tin nhắn" onBack={() => nav.pop(view.id)} />
        <div className="view-scroll">
          <div className="chat-tools">
            <div className="search" style={{ marginTop: 0 }}>
              <Icon name="search" />
              <input type="search" placeholder="Tìm cuộc trò chuyện…" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" spellCheck={false} />
              {query ? <button type="button" className="x" aria-label="Xóa" onClick={() => setQuery('')}><Icon name="closeSm" /></button> : null}
            </div>
            <div className="chat-filters">
              <button type="button" className={`chip sm ${!unreadOnly ? 'on' : ''}`} onClick={() => setUnreadOnly(false)}>Tất cả</button>
              <button type="button" className={`chip sm ${unreadOnly ? 'on' : ''}`} onClick={() => setUnreadOnly(true)}>Chưa đọc{unreadCount ? <span className="cnt">{unreadCount}</span> : null}</button>
            </div>
          </div>
          {!rows && !error ? <SkeletonList rows={8} avatar={56} /> : null}
          {!rows && error ? <StateView icon="chat" tone="error" title="Không tải được tin nhắn" text={error} action="Thử lại" onAction={load} /> : null}
          {shownRows.map((c) => (
            <button type="button" key={c.id} className={`conv ${c.unread ? 'unread' : ''} ${peer?.uid === c.peer.uid ? 'sel' : ''}`} onClick={() => open(c.peer)}>
              <Avatar user={c.peer} />
              <div className="grow"><b><span className="name-with-badge">{c.peer.name}<GoldBadgeMark user={c.peer} size={15} /></span><span>{ago(c.lastAt)}</span></b><p>{c.lastMine ? 'Bạn: ' : ''}{c.lastText || 'Đã gửi một khoảnh khắc'}</p></div>
              {c.unread ? <i className="dot" /> : null}
            </button>
          ))}
          {rows && !shownRows.length ? (
            <StateView icon="chat" title={q || unreadOnly ? 'Không có cuộc trò chuyện phù hợp' : 'Chưa có tin nhắn'}
              text={unreadOnly ? 'Bạn đã đọc tất cả tin nhắn.' : q ? `Không khớp với "${query.trim()}".` : 'Trả lời một khoảnh khắc của bạn bè để bắt đầu trò chuyện.'} />
          ) : null}
          {rows && others.length ? (
            <>
              <div className="section-label">Bạn bè</div>
              {others.map((f) => (
                <button type="button" key={f.uid} className={`conv ${peer?.uid === f.uid ? 'sel' : ''}`} onClick={() => open(f)}>
                  <Avatar user={f} /><div className="grow"><b><span className="name-with-badge">{f.name}<GoldBadgeMark user={f} size={15} /></span></b><p>Nhấn để nhắn tin</p></div><span className="chev"><Icon name="chevRight" /></span>
                </button>
              ))}
            </>
          ) : null}
        </div>
      </div>
      {split ? (
        <div className="chat-pane">
          {peer ? <Thread key={peer.uid} peer={peer} onChange={load} embedded /> : <div className="empty" style={{ margin: 'auto' }}><b>Tin nhắn của bạn</b>Chọn một cuộc trò chuyện để bắt đầu.</div>}
        </div>
      ) : null}
    </div>
  );
}

export function ThreadPage({ view }) {
  useEffect(() => () => view.props.onClose?.(), [view]);
  return <Thread peer={view.props.peer} onBack={() => nav.pop(view.id)} />;
}

/* ------------------------------------------------------------------ realtime */
// Locket's chat socket is relayed by the backend (the token stays on the server). Its event format is
// not documented, so every event is treated as "something changed" and the newest messages are re-read.
function useLiveChat(peerUid, onEvent) {
  const [state, setState] = useState('connecting');   // connecting | live | offline
  const handler = useRef(onEvent);
  handler.current = onEvent;
  useEffect(() => {
    let ws = null;
    let alive = true;
    let retry = 0;
    let retryTimer = 0;
    let ping = 0;
    const connect = () => {
      if (!alive) return;
      setState('connecting');
      try {
        ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/chats/${encodeURIComponent(peerUid)}/live`);
      } catch {
        schedule();
        return;
      }
      ws.onmessage = (e) => {
        let msg = null;
        try { msg = JSON.parse(e.data); } catch { /* ignore */ }
        if (msg?.type === 'ready') { retry = 0; setState('live'); }
        if (msg?.type === 'event') handler.current(msg.data);
      };
      ws.onclose = () => { clearInterval(ping); if (alive) { setState('offline'); schedule(); } };
      ws.onerror = () => { try { ws.close(); } catch { /* already closed */ } };
      ping = setInterval(() => { if (ws?.readyState === 1) ws.send('ping'); }, 25000);
    };
    const schedule = () => {
      clearTimeout(retryTimer);
      const delay = [2000, 5000, 10000, 20000, 30000][Math.min(retry, 4)];
      retry += 1;
      retryTimer = setTimeout(connect, delay);
    };
    connect();
    return () => { alive = false; clearTimeout(retryTimer); clearInterval(ping); try { ws?.close(); } catch { /* ignore */ } };
  }, [peerUid]);
  return state;
}

/* ------------------------------------------------------------------ moments inside chat */
function openMoment(moment) {
  ui.sheet(() => (
    <div className="chat-moment-view">
      <div className="moment-media chat-moment-media">
        <img src={moment.image} alt="" draggable="false" />
        {moment.video ? <MomentVideo src={moment.video} poster={moment.image} /> : null}
      </div>
      {moment.caption ? <p className="chat-moment-cap">{moment.caption}</p> : null}
      {moment.createdAt ? <p className="chat-moment-date">{fullDate(moment.createdAt)}</p> : null}
    </div>
  ));
}

function MomentPicker({ onPick }) {
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [state, setState] = useState('loading');
  const load = async (before) => {
    setState('loading');
    try {
      const d = await api.memories({ author: 'me', limit: 30, before });
      setItems((list) => [...list, ...d.moments.filter((m) => !list.some((x) => x.id === m.id))]);
      setCursor(d.nextCursor);
      setState('ready');
    } catch (err) { setState('error'); ui.error(err.message); }
  };
  useEffect(() => { load(); }, []);
  return (
    <div className="moment-picker">
      <div className="sheet-title">Gửi khoảnh khắc</div>
      <div className="sheet-sub">Locket gửi ảnh và video trong chat dưới dạng khoảnh khắc. Chọn một khoảnh khắc của bạn.</div>
      <div className="fp-grid">
        {items.map((m) => (
          <button type="button" key={m.id} className="mem-tile" onClick={() => onPick(m)} title={fullDate(m.createdAt)}>
            <img src={thumb(m.image)} alt="" loading="lazy" decoding="async" draggable="false" />
            {m.video ? <span className="vid"><Icon name="play" /></span> : null}
          </button>
        ))}
      </div>
      {state === 'loading' ? <SkeletonGrid count={9} /> : null}
      {state === 'ready' && !items.length ? <div className="empty">Bạn chưa có khoảnh khắc nào.</div> : null}
      {cursor && state === 'ready' ? <button type="button" className="btn btn-dark btn-sm history-more" onClick={() => load(cursor)}>Tải thêm</button> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ thread */
export function Thread({ peer, onBack, onChange = () => {}, embedded = false }) {
  const threadRef = useRef(null);
  const inputRef = useRef(null);
  const galleryRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [outbox, setOutbox] = useState([]);          // { id, text, moment, createdAt, status: 'sending'|'failed' }
  const [meta, setMeta] = useState({ conversationId: null, read: 0, delivered: 0 });
  const [older, setOlder] = useState({ hasMore: false, before: null, loading: false });
  const [status, setStatus] = useState('loading');   // loading | ready | error
  const [error, setError] = useState('');
  const [canSend, setCanSend] = useState(false);
  const [replyTo, setReplyTo] = useState(null);      // { id, sender, snippet, momentId }
  const [sendingPhoto, setSendingPhoto] = useState(false);
  const [swipeDrag, setSwipeDrag] = useState(null);  // { id, offset, ready }
  const swipeRef = useRef(null);
  const justSwipedAt = useRef(0);
  const stick = useRef(true);
  const keepHeight = useRef(0);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const olderRef = useRef(older);
  olderRef.current = older;
  const inflight = useRef(false);

  // Newest window from Locket: within that window the server is the truth (new, unsent, re-reacted
  // messages); anything older that is already on screen is kept as it is.
  const loadLatest = useCallback(async (first = false) => {
    if (inflight.current && !first) return;
    inflight.current = true;
    try {
      const data = await api.messages(peer.uid, first ? 50 : 30);
      const prev = messagesRef.current;
      let list = data.messages;
      if (!first && prev.length) {
        const edge = list.length ? list[0].createdAt : Infinity;
        const fresh = new Set(list.map((m) => m.id));
        list = [...prev.filter((m) => m.createdAt < edge && !fresh.has(m.id)), ...list];
      }
      const hadNew = list.length && (!prev.length || list[list.length - 1].id !== prev[prev.length - 1]?.id);
      setMessages(list);
      setMeta({ conversationId: data.conversationId, read: data.peerReadAt || 0, delivered: data.peerDeliveredAt || 0 });
      if (first) setOlder({ hasMore: data.hasMore, before: data.nextBefore, loading: false });
      setOutbox((box) => box.filter((t) => t.status === 'failed'
        || !list.some((m) => m.mine && m.text === t.text && m.createdAt >= t.createdAt - 10000)));
      setStatus('ready');
      if (!first && hadNew) onChange();
      if ((first || hadNew) && list.some((m) => !m.mine)) {
        api.markRead(peer.uid, data.conversationId, !getSettings().ghostRead).then(() => { loadUnread(); onChange(); }).catch(() => {});
      }
    } catch (err) {
      if (first) { setStatus('error'); setError(err.message); }
    } finally {
      inflight.current = false;
    }
  }, [peer.uid, onChange]);

  const loadOlder = useCallback(async () => {
    const o = olderRef.current;
    if (!o.hasMore || o.loading || !o.before) return;
    setOlder({ ...o, loading: true });
    olderRef.current = { ...o, loading: true };
    try {
      const data = await api.messages(peer.uid, 50, o.before);
      keepHeight.current = threadRef.current?.scrollHeight || 0;
      setMessages((list) => {
        const have = new Set(list.map((m) => m.id));
        return [...data.messages.filter((m) => !have.has(m.id)), ...list];
      });
      setOlder({ hasMore: data.hasMore, before: data.nextBefore, loading: false });
    } catch (err) {
      setOlder((x) => ({ ...x, loading: false }));
      ui.error(`Không tải được tin cũ: ${err.message}`);
    }
  }, [peer.uid]);

  const live = useLiveChat(peer.uid, () => { setTimeout(() => loadLatest(), 250); });

  useEffect(() => {
    const saved = getChatDraft(peer.uid);
    if (inputRef.current) inputRef.current.value = saved;
    setCanSend(!!saved.trim());
    setReplyTo(null);
    loadLatest(true);
    if (isDesktop()) setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 350);
    return () => loadUnread();
  }, [loadLatest, peer.uid]);

  // safety net: poll fast while the realtime socket is down, slowly while it is up
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) loadLatest(); }, live === 'live' ? 20000 : 3500);
    return () => clearInterval(t);
  }, [live, loadLatest]);

  useLayoutEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    if (keepHeight.current) { el.scrollTop = el.scrollHeight - keepHeight.current; keepHeight.current = 0; return; }
    if (stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, outbox, meta.read]);

  // iOS Safari virtual keyboard: keep the latest message visible above the composer when visualViewport shrinks
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const onResize = () => {
      const el = threadRef.current;
      if (el && stick.current) {
        requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
      }
    };
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  const onScroll = () => {
    const el = threadRef.current;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (el.scrollTop < 140) loadOlder();
  };

  const startReply = (m) => {
    if (!m || m.status) return;
    vibrate(10);
    setReplyTo({
      id: m.id,
      sender: m.mine ? 'Bạn' : (peer.firstName || peer.name || 'Bạn bè'),
      snippet: snippetOfMessage(m),
      momentId: m.moment?.id || null,
    });
    setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 40);
  };

  const onRowTouchStart = (e, m) => {
    if (m.status || e.touches.length !== 1) return;
    const t = e.touches[0];
    swipeRef.current = { id: m.id, mine: !!m.mine, x: t.clientX, y: t.clientY, locked: null, ready: false, offset: 0, msg: m };
  };

  const onRowTouchMove = (e) => {
    const s = swipeRef.current;
    if (!s || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (s.locked === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.locked = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'x' : 'y';
    }
    if (s.locked !== 'x') return;
    // Peer messages swipe right; own messages can swipe left or right cleanly
    const rawPull = s.mine ? (dx < 0 ? -dx : dx) : Math.max(0, dx);
    if (rawPull <= 0) {
      if (s.offset !== 0) { s.offset = 0; setSwipeDrag(null); }
      return;
    }
    const clamped = Math.min(76, rawPull);
    const dir = s.mine && dx < 0 ? -1 : 1;
    const offset = Math.round(dir * clamped * 0.72);
    const ready = clamped >= 48;
    if (ready && !s.ready) vibrate(10);
    s.ready = ready;
    s.offset = offset;
    setSwipeDrag({ id: s.id, offset, ready });
  };

  const onRowTouchEnd = () => {
    const s = swipeRef.current;
    swipeRef.current = null;
    if (!s) return;
    if (Math.abs(s.offset) > 8) justSwipedAt.current = Date.now();
    const shouldReply = s.ready;
    const targetMsg = s.msg;
    setSwipeDrag(null);
    if (shouldReply && targetMsg) startReply(targetMsg);
  };

  const deliver = async (item) => {
    setOutbox((box) => box.map((x) => (x.id === item.id ? { ...x, status: 'sending' } : x)));
    try {
      await api.sendMessage(peer.uid, item.text, item.moment?.id);
      await loadLatest();
      setOutbox((box) => box.filter((x) => x.id !== item.id || x.status === 'failed'));
      if (item.moment) setOutbox((box) => box.filter((x) => x.id !== item.id));
    } catch (err) {
      setOutbox((box) => box.map((x) => (x.id === item.id ? { ...x, status: 'failed', error: err.message } : x)));
      ui.error(err.message);
    }
  };

  const send = (e) => {
    e.preventDefault();
    const raw = inputRef.current.value.trim();
    if (!raw) return;
    const activeReply = replyTo;
    const text = activeReply
      ? `↩ «${activeReply.sender}: ${activeReply.snippet}»\n${raw}`
      : raw;
    inputRef.current.value = '';
    setChatDraft(peer.uid, '');
    setCanSend(false);
    setReplyTo(null);
    stick.current = true;
    const item = {
      id: `tmp-${Date.now()}`,
      text,
      moment: activeReply?.momentId ? { id: activeReply.momentId } : undefined,
      createdAt: Date.now(),
      status: 'sending',
    };
    setOutbox((box) => [...box, item]);
    deliver(item);
  };

  const onGalleryFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || sendingPhoto) return;
    setSendingPhoto(true);
    let previewUrl = '';
    const tmpId = `tmp-photo-${Date.now()}`;
    try {
      const blob = await squarePhotoBlob(file, 1020);
      previewUrl = URL.createObjectURL(blob);
      stick.current = true;
      setOutbox((box) => [...box, {
        id: tmpId,
        text: '',
        moment: { id: null, image: previewUrl, localPreview: true },
        createdAt: Date.now(),
        status: 'sending',
      }]);
      const posted = await api.postMoment({
        image: blob,
        recipients: [peer.uid],
        isPrivate: false,
        caption: '',
      });
      if (posted?.id) {
        await api.sendMessage(peer.uid, '', posted.id);
      }
      await loadLatest();
      setOutbox((box) => box.filter((x) => x.id !== tmpId));
      vibrate(12);
      ui.success(`Đã gửi ảnh cho ${peer.firstName || peer.name}`);
    } catch (err) {
      setOutbox((box) => box.filter((x) => x.id !== tmpId));
      ui.error(err.message || 'Không gửi được ảnh từ thư viện');
    } finally {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSendingPhoto(false);
    }
  };

  const pickEmoji = (anchor) => {
    ui.popover(anchor, ({ close }) => (
      <div className="emoji-pop">
        {EMOJI_PALETTE.map((em) => (
          <button type="button" key={em} onClick={() => {
            close();
            const el = inputRef.current;
            if (!el) return;
            const next = `${el.value}${em}`;
            el.value = next;
            setChatDraft(peer.uid, next);
            setCanSend(!!next.trim());
            el.focus();
          }}>{em}</button>
        ))}
      </div>
    ), { align: 'end', above: true });
  };

  const pickMoment = () => {
    const ctl = ui.sheet(() => (
      <MomentPicker onPick={(m) => {
        ctl.close();
        stick.current = true;
        const item = { id: `tmp-${Date.now()}`, text: '', moment: { id: m.id, image: m.image, video: m.video, caption: m.caption, createdAt: m.createdAt }, createdAt: Date.now(), status: 'sending' };
        setOutbox((box) => [...box, item]);
        deliver(item);
      }} />
    ), { full: true });
  };

  const onMessage = async (e, m) => {
    if (Date.now() - justSwipedAt.current < 320) return;
    if (getSelection().toString() || !metaRef.current.conversationId) return;
    if (e.target.closest('.ref')) { openMoment(m.moment); return; }
    const cid = metaRef.current.conversationId;
    if (m.mine) {
      const actions = [
        { label: 'Trả lời tin nhắn', value: 'reply' },
        { label: 'Thu hồi tin nhắn', value: 'unsend', destructive: true },
      ];
      if (m.text) actions.splice(1, 0, { label: 'Sao chép', value: 'copy' });
      const choice = await ui.actionSheet({ title: fullDate(m.createdAt), actions });
      if (choice === 'reply') startReply(m);
      if (choice === 'copy') navigator.clipboard?.writeText(parseReplyText(m.text).body || m.text).then(() => ui.success('Đã sao chép'));
      if (choice === 'unsend') {
        setMessages((list) => list.filter((x) => x.id !== m.id));
        try { await api.deleteMessage(cid, m.id); } catch (err) { ui.error(err.message); }
        loadLatest();
      }
      return;
    }
    const anchor = e.currentTarget.querySelector('.bubble, .ref') || e.currentTarget;
    const above = e.currentTarget.getBoundingClientRect().top > 320;
    ui.popover(anchor, ({ close }) => (
      <div className="emoji-pop chat-msg-pop">
        {EMOJI_PALETTE.slice(0, 8).map((x) => (
          <button type="button" key={x} className={m.reaction === x ? 'sel' : ''} onClick={async () => {
            close();
            const next = m.reaction === x ? null : x;
            setMessages((list) => list.map((y) => (y.id === m.id ? { ...y, reaction: next } : y)));
            try { await api.reactMessage(cid, m.id, next); } catch (err) { ui.error(err.message); }
            loadLatest();
          }}>{x}</button>
        ))}
        <button
          type="button"
          className="pop-reply-btn"
          title="Trả lời tin nhắn"
          aria-label="Trả lời tin nhắn"
          onClick={() => { close(); startReply(m); }}
        >
          <Icon name="reply" />
        </button>
      </div>
    ), { align: 'center', above });
  };

  const all = [...messages, ...outbox];
  const lastMine = [...messages].reverse().find((m) => m.mine);
  const receipt = lastMine && !outbox.length && all[all.length - 1] === lastMine
    ? (lastMine.createdAt <= meta.read ? 'Đã xem' : lastMine.createdAt <= meta.delivered ? 'Đã nhận' : 'Đã gửi') : null;
  let last = 0;

  return (
    <div className={embedded ? 'thread-view' : ''} style={embedded ? undefined : { display: 'contents' }}>
      <header className="navbar">
        <button type="button" className="icon-btn bare pressable" data-back aria-label="Quay lại" onClick={onBack}><Icon name="chevLeft" /></button>
        <button type="button" className="peer-title" title="Xem hồ sơ" onClick={() => nav.push('friend', { uid: peer.uid, user: peer })}>
          <Avatar user={peer} />
          <span className="peer-name"><span className="name-with-badge">{peer.name}<GoldBadgeMark user={peer} size={15} /></span>
            <small className={`live-state ${live}`}>{live === 'live' ? 'Trực tiếp' : live === 'connecting' ? 'Đang kết nối…' : 'Tự động cập nhật'}</small>
          </span>
        </button>
        <span className="spacer" />
      </header>
      <div className="thread" ref={threadRef} onScroll={onScroll}>
        {status === 'loading' ? <SkeletonBubbles count={9} /> : null}
        {status === 'error' ? <StateView icon="chat" tone="error" title="Không tải được cuộc trò chuyện" text={error} /> : null}
        {older.hasMore ? (
          <button type="button" className="btn btn-dark btn-sm older" onClick={loadOlder}>{older.loading ? 'Đang tải…' : 'Tải tin nhắn cũ hơn'}</button>
        ) : status === 'ready' && messages.length ? <div className="stamp">Bắt đầu cuộc trò chuyện</div> : null}
        {all.map((m, i) => {
          const stamp = m.createdAt - last > 30 * 60 * 1000 ? <div className="stamp">{dayLabel(m.createdAt)}</div> : null;
          last = m.createdAt;
          const next = all[i + 1];
          const endOfRun = !next || next.mine !== m.mine || next.createdAt - m.createdAt > 5 * 60 * 1000 || !!m.status !== !!next.status;
          const parsed = parseReplyText(m.text);
          const big = !m.moment && !parsed.quote && parsed.body && ONLY_EMOJI.test(parsed.body);
          const mine = m.mine || !!m.status;
          const dragging = swipeDrag?.id === m.id ? swipeDrag : null;
          return (
            <div key={m.id} style={{ display: 'contents' }}>
              {stamp}
              <div
                className={`msg-row ${mine ? 'mine' : ''} ${endOfRun ? 'end' : ''} ${dragging ? 'swiping' : ''}`}
                onTouchStart={(e) => onRowTouchStart(e, m)}
                onTouchMove={onRowTouchMove}
                onTouchEnd={onRowTouchEnd}
                onTouchCancel={onRowTouchEnd}
              >
                {dragging ? (
                  <span className={`swipe-reply-ic ${dragging.ready ? 'ready' : ''} ${dragging.offset < 0 ? 'right' : 'left'}`} aria-hidden="true">
                    <Icon name="reply" />
                  </span>
                ) : null}
                {!mine ? <span className="msg-avatar">{endOfRun ? <Avatar user={peer} /> : null}</span> : null}
                <div
                  className={`msg ${mine ? 'mine' : ''} ${m.status ? `pending ${m.status}` : ''}`}
                  style={dragging ? { transform: `translate3d(${dragging.offset}px, 0, 0)`, transition: 'none' } : undefined}
                  title={fullDate(m.createdAt)}
                  onClick={m.status ? undefined : (e) => onMessage(e, m)}
                >
                  {m.moment?.image ? (
                    <span className="ref">
                      <img src={m.moment.localPreview ? m.moment.image : thumb(m.moment.image)} alt="Khoảnh khắc" loading="lazy" />
                      {m.moment.video ? <span className="vid"><Icon name="play" /></span> : null}
                    </span>
                  ) : null}
                  {m.momentDeleted ? <span className="ref gone">Khoảnh khắc đã bị xóa</span> : null}
                  {m.text ? (
                    <div className={`bubble ${big ? 'big' : ''} ${parsed.quote ? 'has-quote' : ''}`}>
                      {parsed.quote ? (
                        <div className="bubble-quote">
                          <span className="bq-bar" />
                          <span className="bq-text">{parsed.quote}</span>
                        </div>
                      ) : null}
                      <span>{parsed.body}</span>
                    </div>
                  ) : null}
                  {m.reaction ? <span className="react">{m.reaction}</span> : null}
                </div>
              </div>
              {m.status === 'sending' && endOfRun ? <div className="seen">Đang gửi…</div> : null}
              {m.status === 'failed' ? (
                <div className="seen failed">Không gửi được · <button type="button" className="link-btn" onClick={() => deliver(m)}>Thử lại</button>
                  {' · '}<button type="button" className="link-btn muted" onClick={() => setOutbox((box) => box.filter((x) => x.id !== m.id))}>Bỏ</button></div>
              ) : null}
            </div>
          );
        })}
        {receipt ? <div className="seen">{receipt}{lastMine ? ` · ${clock(lastMine.createdAt)}` : ''}</div> : null}
        {status === 'ready' && !all.length ? <div className="empty" style={{ marginTop: 'auto' }}><b>{peer.name}</b>Gửi lời chào đầu tiên.</div> : null}
      </div>
      <div className="composer">
        {replyTo ? (
          <div className="reply-banner">
            <span className="rb-bar" />
            <div className="rb-body">
              <b><Icon name="reply" /> Đang trả lời {replyTo.sender}</b>
              <span>{replyTo.snippet}</span>
            </div>
            <button type="button" className="rb-close" aria-label="Hủy trả lời" onClick={() => setReplyTo(null)}>
              <Icon name="closeSm" />
            </button>
          </div>
        ) : null}
        <form onSubmit={send}>
          <button
            type="button"
            className="attach"
            aria-label="Chọn ảnh từ thư viện"
            title="Chọn ảnh từ thư viện"
            disabled={sendingPhoto}
            onClick={() => galleryRef.current?.click()}
          >
            <Icon name="gallery" />
          </button>
          <input ref={galleryRef} type="file" accept="image/*" hidden onChange={onGalleryFile} />
          <button type="button" className="attach" aria-label="Gửi khoảnh khắc đã đăng" title="Gửi khoảnh khắc đã đăng" onClick={pickMoment}>
            <Icon name="grid" />
          </button>
          <input ref={inputRef} type="text" placeholder={replyTo ? `Trả lời ${replyTo.sender}…` : 'Gửi tin nhắn...'} maxLength={1000} autoComplete="off" enterKeyHint="send"
            onInput={(e) => { const v = e.currentTarget.value; setChatDraft(peer.uid, v); setCanSend(!!v.trim()); }} />
          <button type="button" className="attach emoji-btn" aria-label="Chèn biểu cảm" title="Chèn biểu cảm" onClick={(e) => pickEmoji(e.currentTarget)}><Icon name="emojiAdd" /></button>
          <button className="send" disabled={!canSend} aria-label="Gửi"><Icon name="arrowUp" /></button>
        </form>
      </div>
    </div>
  );
}
