// One moment in the vertical pager: progressive direct-CDN photo (<200ms) or clean auto-looping video.
import { memo, useEffect, useRef, useState } from 'react';
import { Avatar, GoldBadgeMark } from '../components/Avatar.jsx';
import { CaptionPill } from '../components/CaptionPill.jsx';
import { MyReactions } from './Interactions.jsx';
import { Icon } from '../lib/icons.jsx';
import {
  ago,
  directImageUrl,
  directVideoUrl,
  fullDate,
  isImageDecoded,
  markImageDecoded,
  thumb,
} from '../lib/format.js';

// Remember once the user performs a real click/tap (NOT scroll touchstart) so audio can unmute cleanly.
let audioUnlockedByClick = false;
let _hevcSupported = null;

function supportsHevcPlayback() {
  if (_hevcSupported !== null) return _hevcSupported;
  if (typeof document === 'undefined') return true;
  try {
    const v = document.createElement('video');
    _hevcSupported = Boolean(
      v.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"')
      || v.canPlayType('video/mp4; codecs="hev1.1.6.L93.B0"')
      || v.canPlayType('video/mp4; codecs="hvc1"'),
    );
  } catch {
    _hevcSupported = false;
  }
  return _hevcSupported;
}

// Clean Feed video player:
// - Always mounts with `muted`, `playsInline`, `webkit-playsinline`, `loop`, `controls={false}` so
//   iOS Safari & Chrome Mobile autoplay immediately with ZERO native Play/Pause overlays and ZERO long-press delay.
// - Supports `active={false}` pre-buffering for the adjacent next moment so swiping starts playback in 0ms.
// - Instantly skips redundant proxy fallback on unsupported HEVC codecs (jumps straight to ?v=h264).
// - Never pauses on tap; real click/tap softly unmutes audio once per iOS Safari policy.
export function MomentVideo({ src, proxySrc, poster, active = true, onState }) {
  const ref = useRef(null);
  const direct = src || proxySrc;
  const proxy = proxySrc || src;
  const [stage, setStage] = useState(direct && direct !== proxy ? 0 : 1); // 0=direct, 1=proxy, 2=h264
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(false);

  const source = stage === 0
    ? direct
    : stage === 1
      ? proxy
      : `${proxy}${proxy.includes('?') ? '&' : '?'}v=h264`;

  const advanceStage = (jumpToH264 = false) => {
    setShown(false);
    setStage((prev) => {
      if (jumpToH264 && prev < 2) return 2;
      if (prev < 2) return prev + 1;
      setFailed(true);
      return prev;
    });
  };

  // Ensure DOM attributes required by iOS WebKit are set synchronously on mount/source change
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.defaultMuted = true;
    v.muted = !audioUnlockedByClick;
    v.playsInline = true;
    v.controls = false;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', 'true');
    v.setAttribute('x5-playsinline', 'true');
    v.setAttribute('muted', '');
    v.removeAttribute('controls');
  }, [source]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return undefined;
    let alive = true;

    if (!active) {
      // Pre-buffer mode (adjacent next moment): stay muted & paused at first frame until swiped into view
      v.muted = true;
      try { v.pause(); } catch { /* ignore */ }
      return undefined;
    }

    const playMutedSafe = () => {
      if (!alive || !v.isConnected) return;
      v.defaultMuted = true;
      v.muted = true;
      v.play().catch(() => {});
    };

    const tryPlay = async () => {
      if (!alive || !v.isConnected) return;
      // Start muted on mobile unless explicitly unlocked by a real click; guarantees 0ms autoplay on iOS/Android
      v.muted = !audioUnlockedByClick;
      try {
        await v.play();
        if (!v.muted) audioUnlockedByClick = true;
      } catch {
        playMutedSafe();
      }
    };

    tryPlay();

    // Only real clicks/taps (never scroll touchstart!) unlock audio so swiping never breaks iOS autoplay
    const unlockAudio = () => {
      audioUnlockedByClick = true;
      if (!alive || !v.isConnected) return;
      if (v.paused) {
        v.muted = false;
        v.play().catch(() => playMutedSafe());
        return;
      }
      if (v.muted) {
        v.muted = false;
        if (v.paused) v.play().catch(() => playMutedSafe());
      }
    };

    window.addEventListener('click', unlockAudio, { capture: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { capture: true, passive: true });

    // Tight fallback watchdog: don't leave users staring at a still frame for 5-10s
    const watchdogMs = stage === 2 ? 18000 : (supportsHevcPlayback() ? 2800 : 2200);
    const watchdog = setTimeout(() => {
      if (alive && v.isConnected && v.readyState < 2) {
        advanceStage(!supportsHevcPlayback());
      }
    }, watchdogMs);

    return () => {
      alive = false;
      clearTimeout(watchdog);
      window.removeEventListener('click', unlockAudio, { capture: true });
      window.removeEventListener('keydown', unlockAudio, { capture: true });
      try { v.pause(); } catch { /* ignore */ }
    };
  }, [source, stage, active]);

  // Release media buffers completely on unmount
  useEffect(() => () => {
    const v = ref.current;
    if (!v) return;
    try {
      v.pause();
      v.removeAttribute('src');
      v.load();
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { onState?.({ failed, shown }); }, [failed, shown, onState]);

  if (failed) return <span className="verr">Không phát được video này</span>;
  return (
    <video
      ref={ref}
      src={source}
      poster={poster}
      autoPlay={active}
      muted
      loop
      playsInline
      preload="auto"
      controls={false}
      disablePictureInPicture
      disableRemotePlayback
      style={{ opacity: active && shown ? 1 : 0 }}
      onError={() => advanceStage(stage === 0 && !supportsHevcPlayback())}
      onLoadedMetadata={(e) => {
        if (!e.currentTarget.videoWidth) advanceStage(true);
      }}
      onCanPlay={(e) => {
        if (active && e.currentTarget.paused) {
          e.currentTarget.muted = !audioUnlockedByClick;
          e.currentTarget.play().catch(() => {
            e.currentTarget.muted = true;
            e.currentTarget.play().catch(() => {});
          });
        }
      }}
      onPlaying={() => setShown(true)}
    />
  );
}

export const MomentPage = memo(function MomentPage({ moment: m, active, preload = false, playingMusic, onMusic, onComments, onQuickReact }) {
  const tapRef = useRef(0);
  const [heartPop, setHeartPop] = useState(0);

  const directSrc = directImageUrl(m);
  const lqipSrc = thumb(m.image, 360);
  const directVid = m.video ? directVideoUrl(m) : null;

  // Stage 0: direct CDN URL (fast <200ms) -> Stage 1: /api/thumb 360px fallback -> Stage 2: /api/media proxy fallback
  const [fallbackStage, setFallbackStage] = useState(0);
  const hdSrc = fallbackStage === 0 ? (directSrc || m.image) : fallbackStage === 1 ? (lqipSrc || m.image) : m.image;
  const ambientSrc = hdLoadedSrc(hdSrc, lqipSrc);
  const preDecoded = isImageDecoded(hdSrc);
  const [hdLoaded, setHdLoaded] = useState(preDecoded);

  useEffect(() => {
    setFallbackStage(0);
    setHdLoaded(isImageDecoded(directSrc || m.image));
  }, [m.id, directSrc, m.image]);

  const onHdError = () => {
    setFallbackStage((s) => (s < 2 ? s + 1 : s));
  };

  const onHdLoad = (e) => {
    markImageDecoded(hdSrc, e.currentTarget);
    setHdLoaded(true);
  };

  const onMediaClick = (e) => {
    if (m.mine || !onQuickReact) return;
    if (e.target.closest('button, a')) return;
    const now = performance.now();
    if (now - tapRef.current < 320) {
      tapRef.current = 0;
      setHeartPop((n) => n + 1);
      onQuickReact('💛');
    } else {
      tapRef.current = now;
    }
  };

  return (
    <section className="page page-moment" data-id={m.id}>
      <div className="moment-ambient" aria-hidden="true">
        <img src={ambientSrc} alt="" loading="eager" decoding="async" draggable="false" />
      </div>
      <div className="moment-media" onClick={onMediaClick}>
        {/* Instant lightweight preview layer while HD CDN photo loads/decodes (zero center spinner) */}
        {lqipSrc && !hdLoaded ? (
          <img className="moment-lqip" src={lqipSrc} alt="" decoding="async" draggable="false" aria-hidden="true" />
        ) : null}
        <img
          className={`moment-hd ${preDecoded ? 'instant' : hdLoaded ? 'ready' : ''}`}
          src={hdSrc}
          alt={m.caption || `Khoảnh khắc của ${m.user.name}`}
          loading="eager"
          decoding="async"
          fetchPriority={active ? 'high' : 'auto'}
          referrerPolicy="no-referrer"
          draggable="false"
          onLoad={onHdLoad}
          onError={onHdError}
        />
        {m.video && (active || preload) ? (
          <MomentVideo src={directVid} proxySrc={m.video} poster={hdLoaded ? hdSrc : lqipSrc} active={active} />
        ) : null}
        <CaptionPill overlay={m.overlay} playing={playingMusic} onPlay={(url, ov) => onMusic(m.id, url, ov)} />
        {!m.mine ? <MyReactions list={m.myReactions} /> : null}
        {heartPop ? <span key={heartPop} className="dbl-heart" aria-hidden="true">💛</span> : null}
      </div>
      <div className="moment-meta">
        {!m.mine ? <Avatar user={m.user} /> : null}
        <span className="name-with-badge">
          {m.mine ? 'Bạn' : (m.user.firstName || m.user.name)}
          <GoldBadgeMark user={m.user} size={16} />
        </span>
        <span className="ago" title={m.approxDate ? 'Thời gian ước lượng theo tin nhắn nhắc tới khoảnh khắc này' : fullDate(m.createdAt)}>
          {m.approxDate ? '≈ ' : ''}{ago(m.createdAt)}
        </span>
        {m.commentCount ? (
          <button type="button" className="cmt" aria-label="Bình luận" onClick={() => onComments(m)}><Icon name="chat" />{m.commentCount}</button>
        ) : null}
      </div>
    </section>
  );
});

function hdLoadedSrc(hd, lqip) {
  return isImageDecoded(hd) ? hd : (lqip || hd);
}
