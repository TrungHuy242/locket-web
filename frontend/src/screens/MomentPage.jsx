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

// Remember once the user taps/interacts with the page so subsequent Feed videos play with sound automatically.
let audioUnlockedByGesture = false;

// Clean Feed video player:
// - Auto-plays and loops continuously while active, stops immediately on unmount/swipe away.
// - Zero overlay buttons, zero timers/seconds badges, zero progress bars, zero browser controls.
// - iOS Safari autoplay policy: tries unmuted playback; if blocked, silently starts muted and
//   automatically unmutes on the user's very first screen tap without showing any Play overlay.
export function MomentVideo({ src, proxySrc, poster, onState }) {
  const ref = useRef(null);
  const direct = src || proxySrc;
  const proxy = proxySrc || src;
  const [stage, setStage] = useState(direct && direct !== proxy ? 0 : 1); // 0=direct, 1=proxy, 2=h264
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(false);

  const source = stage === 0 ? direct : stage === 1 ? proxy : `${proxy}${proxy.includes('?') ? '&' : '?'}v=h264`;

  const fail = () => {
    setShown(false);
    setStage((prev) => {
      if (prev < 2) return prev + 1;
      setFailed(true);
      return prev;
    });
  };

  useEffect(() => {
    const v = ref.current;
    if (!v) return undefined;
    let alive = true;

    const tryPlay = async () => {
      if (!alive || !v.isConnected) return;
      // Attempt sound-on playback first if unlocked (or optimistically); fall back to muted autoplay cleanly
      v.muted = !audioUnlockedByGesture;
      try {
        await v.play();
        if (!v.muted) audioUnlockedByGesture = true;
      } catch {
        if (!alive || !v.isConnected) return;
        v.muted = true;
        v.play().catch(() => {});
      }
    };

    tryPlay();

    // First user tap anywhere on screen unmutes the currently looping video seamlessly (iOS Safari policy)
    const unlockAudio = () => {
      audioUnlockedByGesture = true;
      if (!alive || !v.isConnected) return;
      if (v.muted) {
        v.muted = false;
        v.play().catch(() => {
          v.muted = true;
          v.play().catch(() => {});
        });
      }
    };

    window.addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });
    window.addEventListener('touchstart', unlockAudio, { capture: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { capture: true, passive: true });

    const watchdog = setTimeout(() => { if (alive && v.isConnected && v.readyState < 2) fail(); }, stage === 2 ? 25000 : 5000);
    return () => {
      alive = false;
      clearTimeout(watchdog);
      window.removeEventListener('pointerdown', unlockAudio, { capture: true });
      window.removeEventListener('touchstart', unlockAudio, { capture: true });
      window.removeEventListener('keydown', unlockAudio, { capture: true });
      try {
        v.pause();
        v.removeAttribute('src');
        v.load();
      } catch { /* ignore */ }
    };
  }, [source, stage]);

  useEffect(() => { onState?.({ failed, shown }); }, [failed, shown, onState]);

  if (failed) return <span className="verr">Không phát được video này</span>;
  return (
    <video
      ref={ref}
      src={source}
      poster={poster}
      autoPlay
      loop
      playsInline
      preload="auto"
      controls={false}
      disablePictureInPicture
      style={{ opacity: shown ? 1 : 0 }}
      onError={fail}
      onLoadedMetadata={(e) => { if (!e.currentTarget.videoWidth) fail(); }}
      onPlaying={() => setShown(true)}
    />
  );
}

export const MomentPage = memo(function MomentPage({ moment: m, active, playingMusic, onMusic, onComments, onQuickReact }) {
  const tapRef = useRef(0);
  const [heartPop, setHeartPop] = useState(0);

  const directSrc = directImageUrl(m);
  const lqipSrc = thumb(m.image, 360);
  const ambientSrc = thumb(m.image, 128);
  const directVid = m.video ? directVideoUrl(m) : null;

  // Stage 0: direct CDN URL (fast <200ms) -> Stage 1: /api/thumb 360px fallback -> Stage 2: /api/media proxy fallback
  const [fallbackStage, setFallbackStage] = useState(0);
  const hdSrc = fallbackStage === 0 ? (directSrc || m.image) : fallbackStage === 1 ? (lqipSrc || m.image) : m.image;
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
        {m.video && active ? <MomentVideo src={directVid} proxySrc={m.video} poster={hdLoaded ? hdSrc : lqipSrc} /> : null}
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
