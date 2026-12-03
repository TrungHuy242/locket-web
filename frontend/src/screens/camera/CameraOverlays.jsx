// Viewfinder overlays, rich caption editor, visual Creative Tools bottom sheet, and recipient groups picker.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '../../components/Avatar.jsx';
import { useBottomSheetGesture } from '../../hooks/useBottomSheetGesture.js';
import { Icon, SYMBOLS, SymbolIcon } from '../../lib/icons.jsx';
import { FILTERS, filterById } from '../../lib/filters.js';
import { FILM_PRESETS, formatQuartzDate } from '../../lib/filmPresets.js';
import { CLIP_S, SELF, mmss } from '../../lib/cameraMedia.js';
import { isColored, overlayStyle, safeColor, vibrate } from '../../lib/format.js';
import { deleteGroup, saveGroup, useGroups } from '../../lib/closeFriends.js';
import { ui } from '../../ui/overlays.jsx';

// Rich warm-hour photographic fallback sample so Film/CCD color grades are immediately distinct even before camera starts
const SAMPLE_SCENE_URI = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180">'
  + '<defs>'
  + '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="0.52" stop-color="#f97316"/><stop offset="1" stop-color="#fde047"/></linearGradient>'
  + '<linearGradient id="sea" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e3a8a"/><stop offset="1" stop-color="#0f766e"/></linearGradient>'
  + '</defs>'
  + '<rect width="180" height="118" fill="url(#sky)"/>'
  + '<circle cx="128" cy="64" r="24" fill="#fff7cc"/>'
  + '<path d="M0 116 L46 74 L92 108 L138 82 L180 116 Z" fill="#4c1d45" opacity="0.88"/>'
  + '<rect y="116" width="180" height="64" fill="url(#sea)"/>'
  + '<ellipse cx="126" cy="134" rx="34" ry="6" fill="#fde047" opacity="0.65"/>'
  + '<circle cx="54" cy="112" r="22" fill="#f43f5e"/>'
  + '<circle cx="54" cy="108" r="14" fill="#ffe4d6"/>'
  + '<path d="M28 180 C30 146 78 146 80 180 Z" fill="#18181b"/>'
  + '</svg>',
);

function ModeArtStandard() {
  return (
    <svg viewBox="0 0 120 76" className="ct-art-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ctStdBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2c3e66" />
          <stop offset="1" stopColor="#161822" />
        </linearGradient>
      </defs>
      <rect x="20" y="6" width="80" height="64" rx="14" fill="url(#ctStdBg)" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
      <circle cx="76" cy="24" r="7" fill="#ffd86b" opacity="0.9" />
      <path d="M24 58 L48 34 L68 50 L82 39 L96 58 Z" fill="#60a5fa" opacity="0.45" />
      <path d="M32 21 V15 H38 M88 21 V15 H82 M32 55 V61 H38 M88 55 V61 H82" fill="none" stroke="#ffc629" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="60" cy="38" r="7.5" fill="none" stroke="#fff" strokeWidth="1.8" strokeDasharray="3 2.5" opacity="0.85" />
    </svg>
  );
}

function ModeArtDual() {
  return (
    <svg viewBox="0 0 120 76" className="ct-art-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ctDualMain" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0ea5e9" />
          <stop offset="1" stopColor="#1e1b4b" />
        </linearGradient>
        <linearGradient id="ctDualPip" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f472b6" />
          <stop offset="1" stopColor="#9333ea" />
        </linearGradient>
      </defs>
      <rect x="20" y="6" width="80" height="64" rx="14" fill="url(#ctDualMain)" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
      <path d="M22 62 L52 38 L78 55 L98 42 L98 68 L22 68 Z" fill="rgba(15,23,42,0.55)" />
      <circle cx="82" cy="24" r="6" fill="#fde047" />
      {/* Inner Picture-in-Picture selfie window */}
      <rect x="27" y="13" width="28" height="35" rx="7.5" fill="url(#ctDualPip)" stroke="#ffffff" strokeWidth="2.2" />
      <circle cx="41" cy="25" r="5.5" fill="#fde8d8" />
      <path d="M32 45 C33 36 49 36 50 45 Z" fill="#1f1630" />
    </svg>
  );
}

function ModeArtBooth() {
  return (
    <svg viewBox="0 0 120 76" className="ct-art-svg" aria-hidden="true">
      <rect x="24" y="4" width="72" height="68" rx="10" fill="#f8f5ef" />
      <rect x="30" y="10" width="27" height="24" rx="4.5" fill="#fb7185" />
      <rect x="63" y="10" width="27" height="24" rx="4.5" fill="#38bdf8" />
      <rect x="30" y="39" width="27" height="24" rx="4.5" fill="#f59e0b" />
      <rect x="63" y="39" width="27" height="24" rx="4.5" fill="#a78bfa" />
      <circle cx="43.5" cy="20" r="4.8" fill="#fff3e6" />
      <circle cx="76.5" cy="20" r="4.8" fill="#fff3e6" />
      <circle cx="43.5" cy="49" r="4.8" fill="#fff3e6" />
      <circle cx="76.5" cy="49" r="4.8" fill="#fff3e6" />
      <path d="M36 33 C37 27 50 27 51 33 M69 33 C70 27 83 27 84 33 M36 62 C37 56 50 56 51 62 M69 62 C70 56 83 56 84 62" fill="#27272a" opacity="0.72" />
    </svg>
  );
}

function ModeArtArLook() {
  return (
    <svg viewBox="0 0 120 76" className="ct-art-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ctArBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <rect x="20" y="6" width="80" height="64" rx="14" fill="url(#ctArBg)" opacity="0.92" />
      {/* Stylized portrait face */}
      <circle cx="60" cy="42" r="19" fill="#ffe0c2" />
      {/* 3D Sunglasses */}
      <rect x="44" y="34" width="14" height="9" rx="4" fill="#18181b" stroke="#ffc629" strokeWidth="1.6" />
      <rect x="62" y="34" width="14" height="9" rx="4" fill="#18181b" stroke="#ffc629" strokeWidth="1.6" />
      <path d="M58 38 H62" stroke="#ffc629" strokeWidth="1.8" />
      <path d="M53 50 Q60 55 67 50" fill="none" stroke="#9a3412" strokeWidth="2.2" strokeLinecap="round" />
      {/* Mini golden crown + sparkles */}
      <path d="M49 23 L53 15 L60 20 L67 15 L71 23 Z" fill="#ffc629" stroke="#fef08a" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M32 22 L34 17 L36 22 L41 24 L36 26 L34 31 L32 26 L27 24 Z" fill="#fef08a" />
      <circle cx="88" cy="24" r="2.6" fill="#fff" />
      <circle cx="85" cy="54" r="2" fill="#fde047" />
    </svg>
  );
}

const TIMER_OPTIONS = [
  { val: 0, label: 'Tắt' },
  { val: 3, label: '3s' },
  { val: 5, label: '5s' },
  { val: 10, label: '10s' },
];

export function CreativeToolsSheet({
  open,
  onClose,
  mode,
  dualCam,
  boothEnabled,
  looksEnabled,
  activeLook,
  activeLookThumb,
  filmId,
  filmDateStamp,
  captureTimer = 0,
  previewThumb,
  onSelectStandard,
  onSelectDual,
  onSelectBooth,
  onOpenLooks,
  onClearLook,
  onSelectFilm,
  onToggleDateStamp,
  onSelectTimer,
  onResetAll,
}) {
  const [entered, setEntered] = useState(false);
  const sheetRef = useRef(null);
  const backdropRef = useRef(null);
  const scrollRef = useRef(null);

  const { dismissAnimated } = useBottomSheetGesture({
    open,
    sheetRef,
    backdropRef,
    scrollRef,
    onClose,
  });

  useEffect(() => {
    if (!open) {
      setEntered(false);
      return undefined;
    }
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setEntered(true));
    });
    const onKey = (e) => { if (e.key === 'Escape') dismissAnimated(); };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, dismissAnimated]);

  if (!open) return null;

  const layers = document.getElementById('layers');
  if (!layers) return null;

  const isStandard = mode === 'photo' && !dualCam && !activeLook;
  const hasAnyActive = !isStandard || filmId !== 'none' || !!filmDateStamp || captureTimer > 0;
  const thumbSrc = previewThumb || SAMPLE_SCENE_URI;

  return createPortal(
    <div
      className={`ct-portal ${entered ? 'in' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Hiệu ứng và Công cụ"
    >
      <div ref={backdropRef} className="ct-backdrop" onClick={() => dismissAnimated()} />
      <div ref={sheetRef} className="ct-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="ct-grab" data-sheet-handle="true" onClick={() => dismissAnimated()}><i /></div>

        <div className="ct-head" data-sheet-handle="true">
          <div className="ct-head-title">
            <span className="ct-head-ic"><Icon name="sparkles" /></span>
            <h3>Hiệu ứng &amp; Công cụ</h3>
          </div>
          <div className="ct-head-actions">
            {hasAnyActive ? (
              <button
                type="button"
                className="ct-reset-btn"
                onClick={() => { vibrate(8); onResetAll(); }}
              >
                Đặt lại
              </button>
            ) : null}
            <button type="button" className="ct-close-btn" aria-label="Đóng" onClick={() => dismissAnimated()}>
              <Icon name="closeSm" />
            </button>
          </div>
        </div>

        <div ref={scrollRef} className="ct-body">
          {/* Nhóm 1: Chế độ chụp với hình minh họa SVG trực quan */}
          <div className="ct-sec-label">Chế độ chụp</div>
          <div className="ct-mode-grid">
            <button
              type="button"
              className={`ct-mode-card pressable ${isStandard ? 'on' : ''}`}
              onClick={() => { vibrate(8); onSelectStandard(); dismissAnimated(240); }}
            >
              <div className="ct-mode-art"><ModeArtStandard /></div>
              <span className="ct-mode-name">Chụp thường</span>
              {isStandard ? <span className="ct-check"><Icon name="check" /></span> : null}
            </button>

            <button
              type="button"
              className={`ct-mode-card pressable ${mode === 'photo' && dualCam ? 'on' : ''}`}
              onClick={() => { vibrate(8); onSelectDual(); dismissAnimated(240); }}
            >
              <div className="ct-mode-art"><ModeArtDual /></div>
              <span className="ct-mode-name">2 Camera</span>
              {mode === 'photo' && dualCam ? <span className="ct-check"><Icon name="check" /></span> : null}
            </button>

            {boothEnabled ? (
              <button
                type="button"
                className={`ct-mode-card pressable ${mode === 'booth' ? 'on' : ''}`}
                onClick={() => { vibrate(8); onSelectBooth(); dismissAnimated(240); }}
              >
                <div className="ct-mode-art"><ModeArtBooth /></div>
                <span className="ct-mode-name">Photobooth</span>
                {mode === 'booth' ? <span className="ct-check"><Icon name="check" /></span> : null}
              </button>
            ) : null}

            {looksEnabled ? (
              <button
                type="button"
                className={`ct-mode-card pressable ${activeLook ? 'on' : ''}`}
                onClick={() => { vibrate(8); onClose(); onOpenLooks(); }}
              >
                <div className="ct-mode-art">
                  {activeLook && activeLookThumb ? (
                    <img className="ct-look-preview" src={activeLookThumb} alt="" />
                  ) : (
                    <ModeArtArLook />
                  )}
                </div>
                <span className="ct-mode-name">{activeLook ? activeLook.name : 'Diện mạo AR'}</span>
                {activeLook ? (
                  <span
                    className="ct-check ct-clear"
                    role="button"
                    tabIndex={0}
                    aria-label="Tắt diện mạo AR"
                    onClick={(e) => { e.stopPropagation(); vibrate(6); onClearLook(); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onClearLook(); } }}
                  >
                    <Icon name="closeSm" />
                  </span>
                ) : null}
              </button>
            ) : null}
          </div>

          {/* Hẹn giờ chụp ảnh: Tắt / 3s / 5s / 10s */}
          <div className="ct-timer-row">
            <div className="ct-timer-head">
              <span className="ct-timer-ic"><Icon name="timer" /></span>
              <div>
                <b>Hẹn giờ chụp</b>
                <small>Đếm ngược rảnh tay trước khi máy ảnh tự bấm chụp</small>
              </div>
            </div>
            <div className="ct-timer-seg" role="radiogroup" aria-label="Hẹn giờ chụp">
              {TIMER_OPTIONS.map((opt) => {
                const on = captureTimer === opt.val;
                return (
                  <button
                    key={opt.val}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`ct-timer-btn pressable ${on ? 'on' : ''}`}
                    onClick={() => { vibrate(8); onSelectTimer?.(opt.val); }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dấu ngày máy ảnh cổ có preview chữ LED cam */}
          <div className="ct-date-row">
            <div className="ct-led-preview" aria-hidden="true">
              <span>{formatQuartzDate()}</span>
            </div>
            <div className="ct-date-meta">
              <b>Dấu ngày máy ảnh cổ</b>
              <small>In chữ số LED cam kiểu máy phim vào góc ảnh</small>
            </div>
            <button
              type="button"
              className="switch gold-switch pressable"
              role="switch"
              aria-checked={filmDateStamp ? 'true' : 'false'}
              aria-label="Dấu ngày máy ảnh cổ"
              onClick={() => { vibrate(8); onToggleDateStamp(); }}
            />
          </div>

          {/* Nhóm 2: Carousel vuốt ngang Bộ lọc màu Film & CCD với ảnh xem trước màu thực tế */}
          <div className="ct-sec-label">Bộ lọc màu Film &amp; CCD</div>
          <div
            className="ct-film-carousel"
            data-horizontal-scroll="true"
            role="radiogroup"
            aria-label="Bộ lọc màu Film và CCD"
          >
            {FILM_PRESETS.map((f) => {
              const selected = filmId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`ct-film-card pressable ${selected ? 'on' : ''}`}
                  onClick={() => { vibrate(8); onSelectFilm(f.id); }}
                >
                  <span className={`ct-film-thumb f-${f.id}`}>
                    <img src={thumbSrc} alt="" draggable="false" style={f.css ? { filter: f.css } : undefined} />
                    {selected ? <span className="ct-film-check"><Icon name="check" /></span> : null}
                  </span>
                  <span className="ct-film-name">{f.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    layers,
  );
}

export function BoothOverlays({
  mode,
  preview,
  run,
  timerCount,
  booth,
  boothRatio,
  onCancel,
  onFinishEarly,
  onCancelTimer,
  onToggleShots,
  onCycleCountdown,
  onToggleSound,
  onPickGallery,
}) {
  const readyCount = run ? run.shots.filter(Boolean).length : 0;
  return (
    <>
      {mode === 'booth' && !preview ? <div className="booth-guide" data-when="capture" style={{ '--ar': boothRatio }}><i /></div> : null}
      {run && run.count > 0 ? <div className="booth-count" key={`${run.index}-${run.count}`}>{run.count}</div> : null}
      {timerCount > 0 ? (
        <button type="button" className="booth-count timer-count" key={`tm-${timerCount}`} onClick={onCancelTimer} title="Chạm để hủy hẹn giờ">
          {timerCount}
        </button>
      ) : null}
      {run ? (
        <div className="booth-progress" data-when="capture">
          {Array.from({ length: run.total }, (_, i) => (
            <span key={i} className={`${i === run.index ? 'now' : ''} ${run.shots[i] ? 'done' : ''}`}>{run.shots[i] ? <img src={run.shots[i].thumb} alt="" /> : i + 1}</span>
          ))}
          {run.manual && readyCount >= 2 ? (
            <button type="button" className="booth-done-early" onClick={onFinishEarly}>Xong</button>
          ) : null}
          <button type="button" className="booth-cancel" aria-label="Dừng chụp" onClick={onCancel}><Icon name="closeSm" /></button>
        </div>
      ) : null}
      {mode === 'booth' && !run && !preview ? (
        <div className="booth-bar" data-when="capture">
          <button type="button" onClick={onToggleShots}>{booth.shots} ảnh</button>
          <button type="button" onClick={onCycleCountdown}>{booth.countdown ? <><Icon name="timer" />{booth.countdown}s</> : 'Thủ công'}</button>
          <button type="button" aria-label={booth.sound !== false ? 'Tắt âm đếm ngược' : 'Bật âm đếm ngược'} title="Âm thanh đếm ngược" onClick={onToggleSound}>
            <Icon name={booth.sound !== false ? 'sound' : 'mute'} />
          </button>
          <button type="button" className="booth-gallery-pill" onClick={onPickGallery}>
            <Icon name="gallery" /><span>Thư viện</span>
          </button>
        </div>
      ) : null}
    </>
  );
}

export function FilterTray({ open, preview, previewPhoto = false, filterId, filterAmount, thumbs, onPick, onAmount }) {
  if (!open || (preview && !previewPhoto)) return null;
  return (
    <div className={`fx-tray ${previewPhoto ? 'in-preview' : ''}`} onPointerUp={(e) => e.stopPropagation()}>
      <div className="fx-row">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className={`fx-chip ${filterId === f.id ? 'on' : ''}`} onClick={() => onPick(f.id)}>
            {thumbs[f.id] ? <img src={thumbs[f.id]} alt="" /> : <i />}<span>{f.name}</span>
          </button>
        ))}
      </div>
      {filterId !== 'none' ? (
        <label className="fx-amount"><span>{filterById(filterId).name}</span>
          <input type="range" min="0" max="1" step="0.05" value={filterAmount} aria-label="Cường độ bộ lọc" onChange={(e) => onAmount(Number(e.target.value))} />
          <b>{Math.round(filterAmount * 100)}%</b></label>
      ) : null}
    </div>
  );
}

export function PreviewLayers({
  preview,
  shotVideoRef,
  soundOn,
  trimStart,
  canEditBooth,
  onEditBooth,
  onShotTime,
  onToggleSound,
  onTrim,
}) {
  if (!preview) return null;
  return (
    <>
      {preview.imageUrl ? <img className="shot" data-when="preview" src={preview.imageUrl} alt="Ảnh vừa chụp" /> : null}
      {preview.videoUrl ? <video ref={shotVideoRef} className={`shot shot-video ${preview.mirrorVideo ? 'flip' : ''}`} src={preview.videoUrl} playsInline muted loop autoPlay controls={false} disablePictureInPicture onTimeUpdate={onShotTime} /> : null}
      {preview.library && !preview.decodable ? (
        <div className="vf-msg"><b>Không xem trước được video này</b><span>Trình duyệt không giải mã được định dạng của video. Bạn vẫn có thể gửi: máy chủ sẽ xử lý và tạo ảnh bìa.</span></div>
      ) : null}
      {preview.video ? (
        <div className="shot-tools" data-when="preview">
          <div className="shot-tools-left">
            {canEditBooth ? (
              <button type="button" className="shot-edit-booth" onClick={onEditBooth}><Icon name="pencil" /><span>Sửa khung</span></button>
            ) : null}
          </div>
          {preview.audio !== false ? (
            <button type="button" className="vf-btn sound" aria-label={soundOn ? 'Tắt tiếng' : 'Bật tiếng'} onClick={onToggleSound}><Icon name={soundOn ? 'sound' : 'mute'} /></button>
          ) : null}
        </div>
      ) : canEditBooth ? (
        <div className="shot-tools" data-when="preview">
          <button type="button" className="shot-edit-booth" onClick={onEditBooth}><Icon name="pencil" /><span>Sửa khung</span></button>
        </div>
      ) : null}
      {preview.library && preview.duration > CLIP_S + 0.05 ? (
        <div className="trim-bar" data-when="preview" onPointerUp={(e) => e.stopPropagation()}>
          <input type="range" min={0} max={Math.max(0, preview.duration - CLIP_S)} step={0.1} value={trimStart}
            aria-label={`Chọn đoạn ${CLIP_S} giây`} onChange={(e) => onTrim(Number(e.target.value))} />
          <span>Đoạn {CLIP_S}s: {mmss(trimStart)} – {mmss(trimStart + CLIP_S)} / {mmss(preview.duration)}</span>
        </div>
      ) : null}
    </>
  );
}

function PresetIcon({ icon }) {
  if (!icon) return null;
  if (typeof icon === 'string' || icon.kind === 'emoji') return <span className="ico">{typeof icon === 'string' ? icon : icon.value}</span>;
  if (icon.kind === 'image' && icon.value) return <img className="ico art" src={icon.value} alt="" draggable="false" />;
  if (icon.kind === 'symbol' && SYMBOLS[icon.value]) {
    return <span className="ico sym" style={{ color: safeColor(icon.color, 'currentColor') }}><SymbolIcon name={icon.value} /></span>;
  }
  return null;
}

export function CaptionEditor({
  preview,
  preset,
  placeholder,
  captionRef,
  onCaptionInput,
  musicPlaying = false,
  onToggleMusic,
  aiSuggesting = false,
  aiSuggestions = [],
  onRequestAiSuggest,
  onPickAiSuggestion,
  onClearAiSuggestions,
}) {
  if (!preview) return null;
  const hasMusicPreview = preset?.type === 'music' && !!preset?.previewProxy && !!onToggleMusic;
  return (
    <div className="caption-wrap" data-when="preview">
      {aiSuggestions?.length ? (
        <div className="ai-cap-strip" role="listbox" aria-label="Gợi ý caption từ AI" onClick={(e) => e.stopPropagation()}>
          <div className="ai-cap-head">
            <span><Icon name="sparkles" /> Gợi ý AI cho ảnh này</span>
            <button type="button" className="ai-cap-close" aria-label="Đóng gợi ý" onClick={onClearAiSuggestions}>
              <Icon name="closeSm" />
            </button>
          </div>
          <div className="ai-cap-chips">
            {aiSuggestions.map((item, idx) => (
              <button
                key={`${item.tone || idx}-${item.text}`}
                type="button"
                className="ai-cap-chip pressable"
                onClick={() => onPickAiSuggestion?.(item.text)}
              >
                <em>{item.label}</em>
                <span>{item.text}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className={`caption-edit ${isColored(preset) ? 'colored' : ''} ${musicPlaying ? 'playing' : ''}`} style={preset ? overlayStyle(preset) : undefined} onClick={() => captionRef.current?.focus()}>
        <PresetIcon icon={preset?.icon} />
        {typeof preset?.rating === 'number' ? <span className="rate"><Icon name="starFill" size={13} /> {preset.rating}</span> : null}
        <span ref={captionRef} className="txt" contentEditable suppressContentEditableWarning spellCheck={false} data-placeholder={placeholder}
          onFocus={(e) => { setTimeout(() => e.target?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 180); }}
          onInput={onCaptionInput}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
          onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' ')); }} />
        {hasMusicPreview ? (
          <button type="button" className="caption-play-btn" aria-label={musicPlaying ? 'Dừng nghe thử nhạc' : 'Nghe thử nhạc 30 giây'}
            onClick={(e) => { e.stopPropagation(); onToggleMusic(); }}>
            <Icon name={musicPlaying ? 'mute' : 'play'} />
          </button>
        ) : null}
        {onRequestAiSuggest ? (
          <button
            type="button"
            className="caption-ai-btn pressable"
            disabled={aiSuggesting}
            title="AI gợi ý 4 caption tiếng Việt"
            aria-label="Gợi ý caption bằng AI"
            onClick={(e) => { e.stopPropagation(); onRequestAiSuggest(); }}
          >
            {aiSuggesting ? <span className="spinner sm" /> : <><Icon name="sparkles" /><span>Gợi ý AI</span></>}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function RecipientsBar({ user, friends, selected, showGoldBadge, onToggle, onApplyGroup }) {
  const groups = useGroups();
  const friendIds = new Set(friends.map((f) => f.uid));
  const pickedFriends = [...selected].filter((id) => id !== SELF && friendIds.has(id));

  const createGroup = async () => {
    if (!pickedFriends.length) {
      ui.info('Hãy chạm chọn ít nhất 1 bạn bè trước rồi lưu thành nhóm');
      return;
    }
    const res = await ui.alert({
      title: 'Lưu nhóm người nhận',
      message: `Lưu ${pickedFriends.length} người bạn đang chọn để gửi nhanh 1 chạm.`,
      input: { value: '', placeholder: 'Tên nhóm (vd: Bạn thân)', maxlength: 24 },
      buttons: [{ label: 'Hủy' }, { label: 'Lưu', bold: true }],
    });
    if (res.index === 1 && res.text?.trim()) {
      saveGroup(res.text.trim(), pickedFriends);
      ui.success(`Đã lưu nhóm "${res.text.trim()}"`);
    }
  };

  const onGroupClick = async (g, e) => {
    if (e.shiftKey || e.metaKey) {
      if (await ui.confirm(`Xóa nhóm "${g.name}"?`, '', 'Xóa')) deleteGroup(g.id);
      return;
    }
    const valid = g.uids.filter((u) => friendIds.has(u));
    if (!valid.length) {
      if (await ui.confirm(`Nhóm "${g.name}" không còn thành viên hợp lệ`, 'Xóa nhóm này?', 'Xóa')) deleteGroup(g.id);
      return;
    }
    const already = valid.length === pickedFriends.length && valid.every((u) => selected.has(u));
    if (already) {
      const choice = await ui.actionSheet({
        title: `Nhóm ${g.name} (${valid.length} người)`,
        actions: [
          { label: 'Bỏ chọn nhóm', value: 'clear' },
          { label: 'Xóa nhóm này', value: 'delete', destructive: true },
        ],
      });
      if (choice === 'clear') onToggle('');
      if (choice === 'delete') { deleteGroup(g.id); ui.success(`Đã xóa nhóm "${g.name}"`); }
      return;
    }
    onApplyGroup(valid);
  };

  return (
    <div className="recipients" data-when="preview">
      <button type="button" className={`recipient ${selected.size === 0 ? 'on' : ''}`} onClick={() => onToggle('')}>
        <span className="avatar all"><Icon name="people" /></span><span className="recipient-name">Tất cả</span>
      </button>
      <button type="button" className={`recipient ${selected.has(SELF) ? 'on' : ''}`} onClick={() => onToggle(SELF)}>
        <Avatar user={user} goldBadge={showGoldBadge} /><span className="recipient-name">Chỉ mình tôi</span>
      </button>
      {groups.map((g) => {
        const valid = g.uids.filter((u) => friendIds.has(u));
        const active = valid.length > 0 && valid.length === pickedFriends.length && valid.every((u) => selected.has(u));
        return (
          <button type="button" key={g.id} className={`recipient ${active ? 'on' : ''}`}
            title={`${g.name} (${valid.length} người) — bấm lại khi đang chọn để xóa nhóm`}
            onClick={(e) => onGroupClick(g, e)}>
            <span className="avatar grp"><Icon name="star" /></span><span className="recipient-name">{g.name}</span>
          </button>
        );
      })}
      {pickedFriends.length > 0 ? (
        <button type="button" className="recipient" onClick={createGroup} title="Lưu nhóm đang chọn">
          <span className="avatar add-grp"><Icon name="plus" /></span><span className="recipient-name">Lưu nhóm</span>
        </button>
      ) : null}
      {friends.map((f) => (
        <button type="button" key={f.uid} className={`recipient ${selected.has(f.uid) ? 'on' : ''}`} onClick={() => onToggle(f.uid)}>
          <Avatar user={f} /><span className="recipient-name">{f.firstName || f.name}</span>
        </button>
      ))}
    </div>
  );
}

const PREVIEW_STICKER_CHIPS = [
  '💛', '🔥', '✨', '🥰', '🎉', '🫶', '🍓', '🎀', '🌙', '☕️', '📸', '💫',
];
const TEXT_STYLES = [
  { id: 'pill', label: 'Nền mờ', bg: 'rgba(18, 18, 22, 0.78)', color: '#ffffff' },
  { id: 'gold', label: 'Vàng Gold', bg: 'linear-gradient(135deg, #FFE07D, #D9921E)', color: '#1A1200' },
  { id: 'white', label: 'Trắng sáng', bg: 'rgba(255, 255, 255, 0.94)', color: '#141416' },
  { id: 'pink', label: 'Hồng pastel', bg: 'rgba(255, 179, 204, 0.92)', color: '#4A1228' },
  { id: 'clean', label: 'Chữ nổi', bg: 'transparent', color: '#ffffff' },
];

export function openAddPreviewStickerSheet(onAdd) {
  const ctl = ui.sheet(({ close }) => {
    function Body() {
      const [text, setText] = useState('');
      const [styleId, setStyleId] = useState('pill');

      const addText = (e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t) return;
        const st = TEXT_STYLES.find((s) => s.id === styleId) || TEXT_STYLES[0];
        vibrate(10);
        onAdd({
          id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'text',
          value: t,
          styleId: st.id,
          bg: st.bg,
          color: st.color,
          x: 0.5,
          y: 0.5,
          scale: 1,
          rot: 0,
        });
        close();
      };

      const addEmoji = (em) => {
        vibrate(8);
        onAdd({
          id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'emoji',
          value: em,
          x: 0.5,
          y: 0.48,
          scale: 1,
          rot: 0,
        });
        close();
      };

      return (
        <div className="gold-sheet preview-sticker-sheet">
          <div className="gold-sheet-head">
            <h2>Thêm Chữ &amp; Sticker</h2>
            <p>Kéo tự do trên ảnh — tự động hút căn giữa &amp; kéo xuống thùng rác để xóa</p>
          </div>
          <form onSubmit={addText} className="fb-form">
            <label className="fb-field">
              <span>Nhập dòng chữ nổi</span>
              <input
                type="text"
                maxLength={48}
                placeholder="Ví dụ: Đi cà phê thôi nào ☕️"
                value={text}
                onChange={(e) => setText(e.target.value)}
                autoFocus
              />
            </label>
            <div className="pst-style-row">
              {TEXT_STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`pst-style-chip pressable ${styleId === s.id ? 'on' : ''}`}
                  style={{ background: s.bg === 'transparent' ? 'rgba(255,255,255,0.12)' : s.bg, color: s.color }}
                  onClick={() => setStyleId(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <button type="submit" className="btn btn-gold-cta" disabled={!text.trim()}>
              Đặt chữ lên ảnh
            </button>
          </form>
          <div className="pst-emoji-label">Hoặc chạm nhanh Sticker</div>
          <div className="pst-emoji-grid">
            {PREVIEW_STICKER_CHIPS.map((em) => (
              <button key={em} type="button" className="pst-emoji-btn pressable" onClick={() => addEmoji(em)}>
                {em}
              </button>
            ))}
          </div>
        </div>
      );
    }
    return <Body />;
  }, { className: 'sheet-dark-elevated' });
  return ctl;
}

export function drawPreviewStickersOnCanvas(ctx, size, stickers) {
  if (!stickers?.length) return;
  for (const item of stickers) {
    ctx.save();
    ctx.translate(item.x * size, item.y * size);
    ctx.rotate(item.rot || 0);
    const sc = item.scale || 1;
    ctx.scale(sc, sc);

    if (item.kind === 'emoji') {
      const px = Math.round(size * 0.13);
      ctx.font = `${px}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.34)';
      ctx.shadowBlur = Math.round(size * 0.014);
      ctx.fillText(item.value, 0, 0);
    } else {
      const px = Math.round(size * 0.044);
      ctx.font = `800 ${px}px system-ui, -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const metrics = ctx.measureText(item.value);
      const padX = size * 0.036;
      const padY = size * 0.02;
      const bw = Math.min(size * 0.88, metrics.width + padX * 2);
      const bh = px + padY * 2;
      const r = bh / 2;

      if (item.styleId !== 'clean') {
        ctx.beginPath();
        ctx.moveTo(-bw / 2 + r, -bh / 2);
        ctx.arcTo(bw / 2, -bh / 2, bw / 2, bh / 2, r);
        ctx.arcTo(bw / 2, bh / 2, -bw / 2, bh / 2, r);
        ctx.arcTo(-bw / 2, bh / 2, -bw / 2, -bh / 2, r);
        ctx.arcTo(-bw / 2, -bh / 2, bw / 2, -bh / 2, r);
        ctx.closePath();
        if (item.styleId === 'gold') {
          const g = ctx.createLinearGradient(-bw / 2, -bh / 2, bw / 2, bh / 2);
          g.addColorStop(0, '#FFE07D');
          g.addColorStop(0.55, '#F5B841');
          g.addColorStop(1, '#D9921E');
          ctx.fillStyle = g;
        } else {
          ctx.fillStyle = item.bg || 'rgba(18, 18, 22, 0.78)';
        }
        ctx.shadowColor = 'rgba(0,0,0,0.34)';
        ctx.shadowBlur = Math.round(size * 0.018);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur = Math.round(size * 0.018);
      }
      ctx.fillStyle = item.color || '#ffffff';
      ctx.fillText(item.value, 0, 1);
    }
    ctx.restore();
  }
}

export function PreviewStickersLayer({ items, onUpdate, onDelete }) {
  const layerRef = useRef(null);
  const dragRef = useRef(null);
  const [activeId, setActiveId] = useState(null);
  const [snapGuide, setSnapGuide] = useState({ x: false, y: false });
  const [overTrash, setOverTrash] = useState(false);
  const lastSnapRef = useRef({ x: false, y: false });

  if (!items?.length) return null;

  const startDrag = (e, item, mode = 'move') => {
    e.stopPropagation();
    e.preventDefault();
    const box = layerRef.current?.getBoundingClientRect();
    if (!box || !box.width) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setActiveId(item.id);
    const cxPx = box.left + item.x * box.width;
    const cyPx = box.top + item.y * box.height;
    dragRef.current = {
      id: item.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      box,
      origX: item.x,
      origY: item.y,
      origScale: item.scale || 1,
      origRot: item.rot || 0,
      cxPx,
      cyPx,
      startDist: Math.hypot(e.clientX - cxPx, e.clientY - cyPx) || 36,
      startAng: Math.atan2(e.clientY - cyPx, e.clientX - cxPx),
      overTrash: false,
    };
  };

  const moveDrag = (e) => {
    const d = dragRef.current;
    if (!d) return;
    e.stopPropagation();
    if (d.mode === 'move') {
      let nx = Math.max(0.08, Math.min(0.92, d.origX + (e.clientX - d.startX) / d.box.width));
      let ny = Math.max(0.08, Math.min(0.92, d.origY + (e.clientY - d.startY) / d.box.height));
      const snapX = Math.abs(nx - 0.5) < 0.036;
      const snapY = Math.abs(ny - 0.5) < 0.036;
      if (snapX) nx = 0.5;
      if (snapY) ny = 0.5;
      if ((snapX && !lastSnapRef.current.x) || (snapY && !lastSnapRef.current.y)) {
        vibrate(6);
      }
      lastSnapRef.current = { x: snapX, y: snapY };
      setSnapGuide({ x: snapX, y: snapY });

      const relX = (e.clientX - d.box.left) / d.box.width;
      const relY = (e.clientY - d.box.top) / d.box.height;
      const inTrash = relY > 0.78 && Math.abs(relX - 0.5) < 0.2;
      if (inTrash !== d.overTrash) {
        d.overTrash = inTrash;
        setOverTrash(inTrash);
        if (inTrash) vibrate(12);
      }
      onUpdate(d.id, { x: nx, y: ny });
    } else {
      const dist = Math.hypot(e.clientX - d.cxPx, e.clientY - d.cyPx) || 10;
      const ang = Math.atan2(e.clientY - d.cyPx, e.clientX - d.cxPx);
      const nextScale = Math.max(0.55, Math.min(2.4, d.origScale * (dist / d.startDist)));
      const nextRot = d.origRot + (ang - d.startAng);
      onUpdate(d.id, { scale: nextScale, rot: nextRot });
    }
  };

  const endDrag = (e) => {
    const d = dragRef.current;
    if (!d) return;
    e.stopPropagation();
    const shouldDelete = d.mode === 'move' && d.overTrash;
    const delId = d.id;
    dragRef.current = null;
    setActiveId(null);
    setSnapGuide({ x: false, y: false });
    setOverTrash(false);
    lastSnapRef.current = { x: false, y: false };
    if (shouldDelete) {
      vibrate(15);
      onDelete(delId);
    }
  };

  return (
    <div ref={layerRef} className="vf-preview-stickers" data-when="preview">
      {activeId && snapGuide.x ? <span className="vf-snap-guide vertical" aria-hidden="true" /> : null}
      {activeId && snapGuide.y ? <span className="vf-snap-guide horizontal" aria-hidden="true" /> : null}
      {activeId ? (
        <div className={`vf-trash-zone ${overTrash ? 'hot' : ''}`} aria-hidden="true">
          <Icon name="trash" />
          <span>{overTrash ? 'Thả để xóa' : 'Kéo xuống đây để xóa'}</span>
        </div>
      ) : null}
      {items.map((item) => {
        const isDragging = activeId === item.id;
        return (
          <div
            key={item.id}
            className={`vf-psticker ${item.kind} ${isDragging ? 'dragging' : ''} ${isDragging && overTrash ? 'deleting' : ''}`}
            style={{
              left: `${item.x * 100}%`,
              top: `${item.y * 100}%`,
              transform: `translate(-50%, -50%) rotate(${(item.rot || 0) * (180 / Math.PI)}deg) scale(${(item.scale || 1) * (isDragging && overTrash ? 0.72 : 1)})`,
            }}
            onPointerDown={(e) => startDrag(e, item, 'move')}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {item.kind === 'emoji' ? (
              <span className="vf-psticker-emoji">{item.value}</span>
            ) : (
              <span
                className={`vf-psticker-text st-${item.styleId || 'pill'}`}
                style={{
                  background: item.styleId === 'clean' ? 'transparent' : item.bg,
                  color: item.color,
                }}
              >
                {item.value}
              </span>
            )}
            <span
              className="vf-psticker-resize"
              title="Kéo để xoay & chỉnh cỡ"
              onPointerDown={(e) => startDrag(e, item, 'transform')}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
            >
              <Icon name="rotate" />
            </span>
          </div>
        );
      })}
    </div>
  );
}
