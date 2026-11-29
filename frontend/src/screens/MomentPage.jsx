// One moment in the vertical pager: progressive direct-CDN photo (<200ms) or ORIGINAL video.
import { memo, useEffect, useRef, useState } from 'react';
import { Avatar, GoldBadgeMark } from '../components/Avatar.jsx';
import { CaptionPill } from '../components/CaptionPill.jsx';
import { MyReactions } from './Interactions.jsx';
import { Icon } from '../lib/icons.jsx';
import {
  ago,
  directImageUrl,
  directVideoUrl,
  fmtDuration,
  fullDate,
  isImageDecoded,
  markImageDecoded,
  thumb,
} from '../lib/format.js';

// Locket stores clips as HEVC (hvc1). Safari and many Chrome/Edge builds decode it directly from CDN;
// if direct CDN or HEVC fails, fall back cleanly to proxied stream and then cached server H.264.
export function MomentVideo({ src, proxySrc, poster, onState }) {
  const ref = useRef(null);
  const direct = src || proxySrc;
  const proxy = proxySrc || src;
  const [stage, setStage] = useState(direct && direct !== proxy ? 0 : 1); // 0=direct, 1=proxy, 2=h264
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState({ t: 0, d: 0 });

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
    v.play().catch(() => {});
    const watchdog = setTimeout(() => { if (v.isConnected && v.readyState < 2) fail(); }, stage === 2 ? 25000 : 5000);
    return () => clearTimeout(watchdog);
  }, [source, stage]);

  useEffect(() => { onState?.({ muted, paused, failed }); }, [muted, paused, failed, onState]);

  if (failed) return <span className="verr">Không phát được video này</span>;
  const remaining = time.d ? fmtDuration(Math.max(0, time.d - time.t)) : '';
  return (
    <>
      <video ref={ref} src={source} poster={poster} loop muted={muted} playsInline autoPlay preload="auto"
        style={{ opacity: shown ? 1 : 0 }}
        onError={fail}
        onLoadedMetadata={(e) => { if (!e.currentTarget.videoWidth) fail(); else setTime({ t: 0, d: e.currentTarget.duration }); }}
        onPlaying={() => { setShown(true); setPaused(false); }}
        onPause={() => setPaused(true)}
        onTimeUpdate={(e) => setTime({ t: e.currentTarget.currentTime, d: e.currentTarget.duration || 0 })}
        onClick={(e) => { e.stopPropagation(); const v = e.currentTarget; if (v.paused) v.play().catch(() => {}); else v.pause(); }} />
      <span className="vbar"><i style={{ width: time.d ? `${Math.min(100, (time.t / time.d) * 100)}%` : 0 }} /></span>
      <span className="vbadge"><Icon name="play" /><b>{remaining || 'Video'}</b></span>
      {paused && shown ? <span className="vpaused" aria-hidden="true"><Icon name="play" /></span> : null}
      <button type="button" className="mute" aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'} onClick={(e) => { e.stopPropagation(); setMuted((m) => !m); }}>
        <Icon name={muted ? 'mute' : 'sound'} />
      </button>
    </>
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
    if (m.mine || m.video || !onQuickReact) return;
    if (e.target.closest('button, a, video')) return;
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
        {m.video && !active ? <span className="vbadge"><Icon name="play" /><b>Video</b></span> : null}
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
