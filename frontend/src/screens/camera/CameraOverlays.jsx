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
  previewThumb,
  onSelectStandard,
  onSelectDual,
  onSelectBooth,
  onOpenLooks,
  onClearLook,
  onSelectFilm,
  onToggleDateStamp,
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
  const hasAnyActive = !isStandard || filmId !== 'none' || !!filmDateStamp;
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
      {preview.videoUrl ? <video ref={shotVideoRef} className={`shot shot-video ${preview.mirrorVideo ? 'flip' : ''}`} src={preview.videoUrl} playsInline muted loop autoPlay onTimeUpdate={onShotTime} /> : null}
      {preview.library && !preview.decodable ? (
        <div className="vf-msg"><b>Không xem trước được video này</b><span>Trình duyệt không giải mã được định dạng của video. Bạn vẫn có thể gửi: máy chủ sẽ xử lý và tạo ảnh bìa.</span></div>
      ) : null}
      {preview.video ? (
        <div className="shot-tools" data-when="preview">
          <div className="shot-tools-left">
            <span className="shot-len"><Icon name="play" />{mmss(preview.seconds || 0)}</span>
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
            aria-label="Chọn đoạn 10 giây" onChange={(e) => onTrim(Number(e.target.value))} />
          <span>Đoạn {mmss(trimStart)} – {mmss(trimStart + CLIP_S)} / {mmss(preview.duration)}</span>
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

export function CaptionEditor({ preview, preset, placeholder, captionRef, onCaptionInput, musicPlaying = false, onToggleMusic }) {
  if (!preview) return null;
  const hasMusicPreview = preset?.type === 'music' && !!preset?.previewProxy && !!onToggleMusic;
  return (
    <div className={`caption-edit ${isColored(preset) ? 'colored' : ''} ${musicPlaying ? 'playing' : ''}`} data-when="preview" style={preset ? overlayStyle(preset) : undefined} onClick={() => captionRef.current?.focus()}>
      <PresetIcon icon={preset?.icon} />
      {typeof preset?.rating === 'number' ? <span className="rate">★ {preset.rating}</span> : null}
      <span ref={captionRef} className="txt" contentEditable suppressContentEditableWarning spellCheck={false} data-placeholder={placeholder}
        onInput={onCaptionInput}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
        onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' ')); }} />
      {hasMusicPreview ? (
        <button type="button" className="caption-play-btn" aria-label={musicPlaying ? 'Dừng nghe thử nhạc' : 'Nghe thử nhạc 30 giây'}
          onClick={(e) => { e.stopPropagation(); onToggleMusic(); }}>
          <Icon name={musicPlaying ? 'mute' : 'play'} />
        </button>
      ) : null}
    </div>
  );
}

export function RecipientsBar({ user, friends, selected, onToggle, onApplyGroup }) {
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
        <span className="avatar all"><Icon name="people" /></span><span>Tất cả</span>
      </button>
      <button type="button" className={`recipient ${selected.has(SELF) ? 'on' : ''}`} onClick={() => onToggle(SELF)}>
        <Avatar user={user} /><span>Chỉ mình tôi</span>
      </button>
      {groups.map((g) => {
        const valid = g.uids.filter((u) => friendIds.has(u));
        const active = valid.length > 0 && valid.length === pickedFriends.length && valid.every((u) => selected.has(u));
        return (
          <button type="button" key={g.id} className={`recipient ${active ? 'on' : ''}`}
            title={`${g.name} (${valid.length} người) — bấm lại khi đang chọn để xóa nhóm`}
            onClick={(e) => onGroupClick(g, e)}>
            <span className="avatar grp"><Icon name="star" /></span><span>{g.name}</span>
          </button>
        );
      })}
      {pickedFriends.length > 0 ? (
        <button type="button" className="recipient" onClick={createGroup} title="Lưu nhóm đang chọn">
          <span className="avatar add-grp"><Icon name="plus" /></span><span>Lưu nhóm</span>
        </button>
      ) : null}
      {friends.map((f) => (
        <button type="button" key={f.uid} className={`recipient ${selected.has(f.uid) ? 'on' : ''}`} onClick={() => onToggle(f.uid)}>
          <Avatar user={f} /><span>{f.firstName || f.name}</span>
        </button>
      ))}
    </div>
  );
}
