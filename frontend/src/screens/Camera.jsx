// Camera page: live viewfinder (getUserMedia), tap = photo, hold = video (up to 15s, MediaRecorder), photos and
// videos from the device library (long clips get a 15-second trim window), preview with sound, caption
// style and recipients, then posting to Locket. Photos 1020x1020 WebP, clips 720x720 H.264/AAC MP4.
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { Icon } from '../lib/icons.jsx';
import { cameraManager, dismissIosCamTip, shouldShowIosCamTip } from '../lib/cameraManager.js';
import { openIosCameraPermissionGuide } from './profile/ProfileModals.jsx';
import { clock, downloadBlob, thumb, vibrate, wait } from '../lib/format.js';
import { getSettings, setSetting, useSettings } from '../lib/settings.js';
import { useSiteConfig } from '../lib/siteConfig.js';
import { useApp } from '../store.js';
import { ui } from '../ui/overlays.jsx';
import { Spinner } from '../ui/kit.jsx';
import { ErrorBoundary } from '../components/AppStatus.jsx';
import { centerCrop, filteredCanvas } from '../lib/filters.js';
import { createLiveFaceTracker, drawLookOnSquareCanvas, getLookThumbUrl } from '../lib/cameraLooks.js';
import { getCameraTheme, renderThemedPhotoCanvas } from '../lib/cameraThemes.js';
import { drawRetroDateStamp, formatQuartzDate, getFilmPreset } from '../lib/filmPresets.js';
import { ASPECTS, defaultOptions, isSquareNative, loadStyle } from '../lib/boothConfig.js';
import { playBeep, playShutter } from '../lib/boothAudio.js';
import {
  AUDIO_BITRATE, BOOTH_KEY, BOOTH_SIZE, CANVAS_RECORDING, CLIP_S, HOLD_MS, MAX_FILE_BYTES, MAX_RECORD_MS,
  PHOTO_SIZE, RING, SELF, VIDEO_BITRATE, VIDEO_SIZE,
  drawSquare, openClip, pickMime, readJSON, stillAt, toBlob,
} from '../lib/cameraMedia.js';

function buildClockwiseRoundedRectPath(w, h, borderRadius, strokeWidth = 4) {
  const width = Math.max(40, w || 360);
  const height = Math.max(40, h || 360);
  const inset = strokeWidth / 2 + 0.5;
  const x0 = inset;
  const y0 = inset;
  const x1 = width - inset;
  const y1 = height - inset;
  const r = Math.max(0, Math.min(Math.max(0, (borderRadius || 54) - inset), (x1 - x0) / 2, (y1 - y0) / 2));
  const mx = width / 2;
  return [
    `M ${mx.toFixed(2)} ${y0.toFixed(2)}`,
    `H ${(x1 - r).toFixed(2)}`,
    `A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x1.toFixed(2)} ${(y0 + r).toFixed(2)}`,
    `V ${(y1 - r).toFixed(2)}`,
    `A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(x1 - r).toFixed(2)} ${y1.toFixed(2)}`,
    `H ${(x0 + r).toFixed(2)}`,
    `A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x0.toFixed(2)} ${(y1 - r).toFixed(2)}`,
    `V ${(y0 + r).toFixed(2)}`,
    `A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${(x0 + r).toFixed(2)} ${y0.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function pickAudioMime() {
  if (!window.MediaRecorder) return null;
  return ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
    .find((m) => MediaRecorder.isTypeSupported(m)) || null;
}
// the editor and its renderer (templates, stickers, export) are a separate chunk: loaded when a
// photobooth is opened, prefetched as soon as the PHOTOBOOTH mode is picked
const loadBoothEditor = () => import('./Photobooth.jsx');
const PhotoboothEditor = lazy(() => loadBoothEditor().then((m) => ({ default: m.PhotoboothEditor })));
import { StylePicker } from './camera/StylePicker.jsx';
import { CropSheet } from './camera/CropSheet.jsx';
import {
  BoothOverlays,
  CaptionEditor,
  CreativeToolsSheet,
  PreviewLayers,
  PreviewStickersLayer,
  RecipientsBar,
  drawPreviewStickersOnCanvas,
  openAddPreviewStickerSheet,
} from './camera/CameraOverlays.jsx';
import { DoodleOverlay, drawStrokesOnCanvas } from './camera/DoodleOverlay.jsx';
import { LiveLookOverlay, openLooksSheet } from './camera/LooksSheet.jsx';
import { LiveThemeFrameOverlay, ThemeSparkleField } from './camera/ThemeFrameOverlay.jsx';
import { openSchedulePickerSheet } from './profile/ExclusiveSheets.jsx';
import { enqueueOptimisticMoment } from '../lib/outbox.js';

export function CameraPage({ active, latest, secondLatest, onPreviewChange, onOpenHistory }) {
  const user = useApp((s) => s.user);
  const isAdmin = useApp((s) => s.isAdmin);
  const friends = useApp((s) => s.friends);
  const boothEnabled = useSiteConfig((s) => s.features.photobooth);
  const looksEnabled = useSiteConfig((s) => s.features.cameraLooks !== false);
  const aiLooksEnabled = useSiteConfig((s) => !!s.aiLooksEnabled);
  const settings = useSettings();
  const hasGold = !!(user?.isGold || user?.gold?.active || user?.badge === 'locket_gold' || isAdmin);
  const activeCamTheme = getCameraTheme(settings.cameraTheme, hasGold);

  const vfRef = useRef(null);
  const videoRef = useRef(null);
  const shotVideoRef = useRef(null);
  const flashRef = useRef(null);
  const ringRef = useRef(null);
  const recBorderPathRef = useRef(null);
  const captionRef = useRef(null);
  const [vfGeom, setVfGeom] = useState({ w: 360, h: 360, r: 54 });
  const fileRef = useRef(null);
  const boothFileRef = useRef(null);
  const shutterRef = useRef(null);

  // camera state lives in a ref: it is driven by events and timers, not by renders
  const cam = useRef({ stream: null, track: null, caps: {}, facing: localStorage.getItem('locket.facing') || 'user', starting: null, stopTimer: 0 });
  const [mirrored, setMirrored] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [flashOn, setFlashOn] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [message, setMessage] = useState(null);       // { title, body, retry }
  const [recoverNeeded, setRecoverNeeded] = useState(null); // null | { title, body }
  const [iosPermTip, setIosPermTip] = useState(false);
  const [recording, setRecording] = useState(false);
  const [preview, setPreview] = useState(null);        // { image, video?, mirrorVideo, imageUrl, videoUrl, clip? }
  const [trimStart, setTrimStart] = useState(0);       // library clips: where the 15-second window begins
  const [soundOn, setSoundOn] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const clipRef = useRef(null);                        // detached <video> of the library clip
  const [preset, setPreset] = useState(null);
  const [previewMusicPlaying, setPreviewMusicPlaying] = useState(false);
  const previewAudioRef = useRef(null);
  const [voiceRec, setVoiceRec] = useState(null);      // null | { sec: number } while holding Voice Locket mic
  const [voicePlaying, setVoicePlaying] = useState(false);
  const voiceAudioRef = useRef(null);
  const voiceRecRef = useRef({ recorder: null, mic: null, timer: 0, active: false });
  const [aiCapBusy, setAiCapBusy] = useState(false);
  const [aiCaptions, setAiCaptions] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [sending, setSending] = useState('idle');      // idle | sending | done
  const [progress, setProgress] = useState(null);      // upload fraction 0..1, then 'processing'
  const [spin, setSpin] = useState(0);
  const [draggingFile, setDraggingFile] = useState(false);
  // Dual Camera PiP & Doodle Brush & Themed Frame & Creative Tools Bottom Sheet
  const [dualCam, setDualCam] = useState(false);
  const [dualBusy, setDualBusy] = useState(null); // null | { step, count }
  const [doodleOpen, setDoodleOpen] = useState(false);
  const [themeFrameOn, setThemeFrameOn] = useState(true);
  useEffect(() => { setThemeFrameOn(true); }, [activeCamTheme.id]);
  const [filmId, setFilmId] = useState('none');
  const [captureTimer, setCaptureTimer] = useState(0); // 0 | 3 | 5 | 10
  const [timerCount, setTimerCount] = useState(0);
  const timerStateRef = useRef({ running: false, cancel: false });
  const [exposure, setExposure] = useState(0); // -1..1 EV / brightness offset
  const exposureRef = useRef(0);
  exposureRef.current = exposure;
  const [focusBox, setFocusBox] = useState(null); // { x, y, key } | null (0..100%)
  const focusTimerRef = useRef(0);
  const [zoomToast, setZoomToast] = useState(false);
  const zoomToastRef = useRef(0);
  const pinchStateRef = useRef({ active: false, startDist: 0, startZoom: 1, endedAt: 0 });
  const [previewStickers, setPreviewStickers] = useState([]);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsThumb, setToolsThumb] = useState('');
  const activeFilm = getFilmPreset(filmId);
  const filmRef = useRef(activeFilm);
  filmRef.current = activeFilm;
  // AR Face Looks ("Diện mạo") & Gemini Nano Banana AI Looks
  const [activeLook, setActiveLook] = useState(null);
  const [lookManual, setLookManual] = useState({ dx: 0, dy: 0, scale: 1, rot: 0 });
  const [faceBox, setFaceBox] = useState(null);
  const [aiBusy, setAiBusy] = useState(null); // { label } | null
  const activeLookRef = useRef(activeLook);
  activeLookRef.current = activeLook;
  const lookManualRef = useRef(lookManual);
  lookManualRef.current = lookManual;
  const faceBoxRef = useRef(faceBox);
  faceBoxRef.current = faceBox;
  const trackerRef = useRef(null);
  // photobooth
  const [mode, setMode] = useState('photo');                       // photo | booth
  useEffect(() => { if (!boothEnabled && mode === 'booth') setMode('photo'); }, [boothEnabled, mode]);
  const [booth, setBooth] = useState(() => readJSON(BOOTH_KEY, { shots: 4, countdown: 3, sound: true }));
  const [boothStyle, setBoothStyle] = useState(() => loadStyle(defaultOptions()));
  const [boothLook, setBoothLook] = useState(null);                // filter chosen in the editor
  const [run, setRun] = useState(null);                            // { index, total, count, shots, manual? } while shooting
  const [boothShots, setBoothShots] = useState(null);
  const [editor, setEditor] = useState(false);
  const boothRef = useRef({ cancel: false, takenAt: Date.now(), running: false, manual: null });
  const shotsRef = useRef(null);
  shotsRef.current = boothShots;
  const editorRef = useRef(false);
  editorRef.current = editor;
  const activeRef = useRef(active);
  const previewRef = useRef(preview);
  activeRef.current = active;
  previewRef.current = preview;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const mirrorRef = useRef(mirrored);
  mirrorRef.current = mirrored;

  /* ------------------------------------------------ stream (via singleton cameraManager) */
  const muteTimerRef = useRef(0);
  const stallTimerRef = useRef(0);

  const stop = useCallback(() => {
    clearTimeout(muteTimerRef.current);
    clearTimeout(stallTimerRef.current);
    const c = cam.current;
    c.stream = null;
    c.track = null;
    c.caps = {};
    cameraManager.release('camera');
    if (videoRef.current && cameraManager.getOwner() !== 'qr-scanner') {
      videoRef.current.srcObject = null;
    }
  }, []);

  const applyZoom = useCallback((z) => {
    const c = cam.current;
    if (c.caps.zoom && c.track && c.track.readyState === 'live') {
      const value = Math.min(c.caps.zoom.max, Math.max(c.caps.zoom.min, c.caps.zoom.min * z));
      c.track.applyConstraints({ advanced: [{ zoom: value }] }).catch(() => {});
    }
  }, []);

  const applyExposure = useCallback((ev) => {
    const clamped = Math.max(-1, Math.min(1, ev));
    setExposure(clamped);
    exposureRef.current = clamped;
    const c = cam.current;
    if (c.caps.exposureCompensation && c.track && c.track.readyState === 'live') {
      const min = c.caps.exposureCompensation.min ?? -2;
      const max = c.caps.exposureCompensation.max ?? 2;
      const val = clamped >= 0 ? clamped * max : -clamped * min;
      c.track.applyConstraints({ advanced: [{ exposureCompensation: val }] }).catch(() => {});
    }
  }, []);

  const flashZoomHud = useCallback(() => {
    setZoomToast(true);
    clearTimeout(zoomToastRef.current);
    zoomToastRef.current = setTimeout(() => setZoomToast(false), 950);
  }, []);

  const scheduleFocusHide = useCallback((ms = 3200) => {
    clearTimeout(focusTimerRef.current);
    focusTimerRef.current = setTimeout(() => setFocusBox(null), ms);
  }, []);

  // Native 2-finger pinch-to-zoom on viewfinder ({ passive: false } prevents Safari page zoom)
  useEffect(() => {
    const el = vfRef.current;
    if (!el) return undefined;
    const distOf = (t0, t1) => Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);

    const onTouchStart = (e) => {
      if (previewRef.current || e.touches.length !== 2) return;
      e.preventDefault();
      pinchStateRef.current = {
        active: true,
        startDist: Math.max(12, distOf(e.touches[0], e.touches[1])),
        startZoom: zoomRef.current,
        endedAt: 0,
      };
      setFocusBox(null);
    };
    const onTouchMove = (e) => {
      if (!pinchStateRef.current.active || e.touches.length !== 2 || previewRef.current) return;
      e.preventDefault();
      const d = distOf(e.touches[0], e.touches[1]);
      const ratio = d / pinchStateRef.current.startDist;
      const hwMax = cam.current.caps.zoom
        ? Math.min(5, Math.max(3, cam.current.caps.zoom.max / (cam.current.caps.zoom.min || 1)))
        : 4;
      const next = Math.round(Math.max(1, Math.min(hwMax, pinchStateRef.current.startZoom * ratio)) * 20) / 20;
      if (Math.abs(next - zoomRef.current) >= 0.04) {
        zoomRef.current = next;
        setZoom(next);
        applyZoom(next);
        flashZoomHud();
      }
    };
    const onTouchEnd = (e) => {
      if (pinchStateRef.current.active && e.touches.length < 2) {
        pinchStateRef.current.active = false;
        pinchStateRef.current.endedAt = performance.now();
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [applyZoom, flashZoomHud]);

  useEffect(() => {
    const el = vfRef.current;
    if (!el) return undefined;
    const syncGeom = () => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const cs = window.getComputedStyle(el);
      const r = parseFloat(cs.borderTopLeftRadius) || 54;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      setVfGeom((prev) => (prev.w === w && prev.h === h && prev.r === r ? prev : { w, h, r }));
    };
    syncGeom();
    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(syncGeom);
      ro.observe(el);
    }
    window.addEventListener('resize', syncGeom);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncGeom);
    };
  }, []);

  useEffect(() => () => {
    clearTimeout(focusTimerRef.current);
    clearTimeout(zoomToastRef.current);
    cancelAnimationFrame(rec.current.rafId);
    clearTimeout(rec.current.maxTimer);
  }, []);

  const start = useCallback(async ({ forceRestart = false, fromUserGesture = false } = {}) => {
    const c = cam.current;
    clearTimeout(muteTimerRef.current);
    clearTimeout(stallTimerRef.current);
    if (!activeRef.current || previewRef.current || editorRef.current || document.hidden) return undefined;

    setMessage(null);
    setRecoverNeeded(null);
    try {
      const res = await cameraManager.acquire({
        owner: 'camera',
        videoEl: videoRef.current,
        facingMode: c.facing,
        width: 1920,
        height: 1080,
        forceRestart,
      });
      if (!res || res.aborted) return undefined;
      if (!activeRef.current || previewRef.current || editorRef.current || document.hidden) {
        cameraManager.release('camera');
        return undefined;
      }

      c.stream = res.stream;
      c.track = res.track;
      c.caps = res.caps || {};
      const actual = c.track?.getSettings?.().facingMode;
      setMirrored(actual ? actual !== 'environment' : c.facing !== 'environment');
      applyZoom(zoomRef.current);
      setSwitching(false);
      if (shouldShowIosCamTip()) setIosPermTip(true);

      if (res.autoplayBlocked) {
        setRecoverNeeded({
          title: 'Trình duyệt đang tạm dừng camera',
          body: 'iOS yêu cầu chạm nhẹ để tiếp tục phát khung ngắm trực tiếp.',
        });
        return undefined;
      }

      // Black-screen watchdog: try soft resume first; only hard-restart if track truly died
      stallTimerRef.current = setTimeout(async () => {
        if (!activeRef.current || previewRef.current || editorRef.current || document.hidden) return;
        const vid = videoRef.current;
        if (cameraManager.isHealthy('camera', vid)) return;
        const resumed = await cameraManager.ensurePlaying('camera', vid);
        if (resumed.ok && vid?.videoWidth) return;
        if (!fromUserGesture && !forceRestart) {
          start({ forceRestart: true, fromUserGesture: false });
        } else {
          setRecoverNeeded({
            title: 'Khung ngắm camera chưa lên hình',
            body: 'Phần cứng camera trên thiết bị vừa bận hoặc bị tạm dừng. Chạm bên dưới để bật lại ngay.',
          });
        }
      }, 3200);
    } catch (err) {
      c.stream = null;
      c.track = null;
      c.caps = {};
      setSwitching(false);
      if (err?.name === 'UnsupportedError') {
        setMessage({ title: 'Camera cần kết nối an toàn', body: 'Hãy mở trang qua https:// hoặc localhost. Bạn vẫn có thể chọn ảnh từ thư viện.' });
      } else if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
        setMessage({ title: 'Cho phép truy cập camera', body: 'Bật quyền camera cho trang này trong trình duyệt để chụp khoảnh khắc.', retry: true });
      } else if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') {
        setMessage({ title: 'Không tìm thấy camera', body: 'Bạn vẫn có thể chọn ảnh từ thư viện.' });
      } else {
        setRecoverNeeded({
          title: 'Camera đang bận hoặc bị gián đoạn',
          body: 'Không thể khởi động camera lúc này. Chạm nút bên dưới để bật lại khung ngắm.',
        });
      }
    }
    return undefined;
  }, [applyZoom]);

  const ensureCameraReady = useCallback(async ({ forceRestart = false } = {}) => {
    if (!activeRef.current || previewRef.current || editorRef.current || document.hidden) return;
    // Do not steal hardware while another modal (like QR Scanner) actively owns it
    const owner = cameraManager.getOwner();
    if (owner && owner !== 'camera') return;

    const vid = videoRef.current;
    if (!forceRestart && cameraManager.isHealthy('camera', vid)) {
      setRecoverNeeded(null);
      return;
    }

    // If our stream is still live (paused while viewing Preview/Feed/sheet), resume instantly WITHOUT calling getUserMedia()!
    if (!forceRestart && owner === 'camera' && cameraManager.getTrack('camera')?.readyState === 'live') {
      const resumed = await cameraManager.ensurePlaying('camera', vid);
      if (resumed.ok) {
        cam.current.stream = resumed.stream;
        cam.current.track = resumed.track;
        cam.current.caps = resumed.caps || cam.current.caps;
        setRecoverNeeded(null);
        return;
      }
      if (resumed.autoplayBlocked) {
        setRecoverNeeded({
          title: 'Trình duyệt đang tạm dừng camera',
          body: 'Chạm nút bên dưới để tiếp tục khung ngắm mà không cần xin quyền lại.',
        });
        return;
      }
    }
    await start({ forceRestart });
  }, [start]);

  // Soft-pause camera immediately when leaving (Preview/Feed/Photobooth) and keep stream alive for 45s
  // so returning to Camera NEVER re-calls getUserMedia() or re-prompts on iOS Safari!
  useEffect(() => {
    const c = cam.current;
    clearTimeout(c.stopTimer);
    if (active && !preview && !editor) {
      ensureCameraReady();
    } else {
      cameraManager.pause('camera');
      c.stopTimer = setTimeout(() => {
        if (!activeRef.current || previewRef.current || editorRef.current) stop();
      }, 45000);
    }
  }, [active, preview, editor, ensureCameraReady, stop]);

  // Auto-Recovery across iOS Safari visibilitychange (15s grace pause), lock/unlock (pageshow), focus, modal close, and track ended/muted
  useEffect(() => {
    let hiddenTimer = 0;
    const onVisibility = () => {
      clearTimeout(hiddenTimer);
      if (document.hidden) {
        cameraManager.pause('camera');
        hiddenTimer = setTimeout(() => {
          if (document.hidden) stop();
        }, 15000);
      } else {
        setTimeout(() => ensureCameraReady(), 120);
      }
    };
    const onPageHide = () => {
      clearTimeout(hiddenTimer);
      stop();
    };
    const onPageShow = () => {
      if (!document.hidden) setTimeout(() => ensureCameraReady(), 140);
    };
    const onFocus = () => {
      if (!document.hidden) setTimeout(() => ensureCameraReady(), 160);
    };
    const onOverlayClosed = () => {
      if (!document.hidden) setTimeout(() => ensureCameraReady(), 220);
    };

    const unsubCam = cameraManager.subscribe((evt) => {
      if (evt.type === 'released' && evt.prevOwner && evt.prevOwner !== 'camera') {
        // Another tool (e.g. QR Scanner) just released hardware -> recover main camera if visible
        setTimeout(() => ensureCameraReady(), 60);
      } else if (evt.type === 'track-ended' && evt.owner === 'camera') {
        cam.current.stream = null;
        cam.current.track = null;
        if (!document.hidden && activeRef.current && !previewRef.current && !editorRef.current) {
          setTimeout(() => ensureCameraReady({ forceRestart: true }), 220);
        }
      } else if (evt.type === 'track-muted' && evt.owner === 'camera') {
        clearTimeout(muteTimerRef.current);
        muteTimerRef.current = setTimeout(() => {
          if (!document.hidden && activeRef.current && !previewRef.current && !editorRef.current) {
            if (!cameraManager.isHealthy('camera', videoRef.current)) {
              ensureCameraReady({ forceRestart: true });
            }
          }
        }, 750);
      } else if (evt.type === 'track-unmuted' && evt.owner === 'camera') {
        clearTimeout(muteTimerRef.current);
        setRecoverNeeded(null);
      }
    });

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('focus', onFocus);
    window.addEventListener('locket:overlay-closed', onOverlayClosed);
    return () => {
      unsubCam();
      clearTimeout(hiddenTimer);
      clearTimeout(muteTimerRef.current);
      clearTimeout(stallTimerRef.current);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('locket:overlay-closed', onOverlayClosed);
      stop();
    };
  }, [ensureCameraReady, stop]);

  const flip = useCallback(async () => {
    setSpin((n) => n + 1);
    try {
      const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      if (cams.length < 2) { ui.warning('Thiết bị này chỉ có một camera'); return; }
    } catch { /* try anyway */ }
    const c = cam.current;
    c.facing = c.facing === 'user' ? 'environment' : 'user';
    localStorage.setItem('locket.facing', c.facing);
    setZoom(1);
    setExposure(0);
    exposureRef.current = 0;
    setFocusBox(null);
    setSwitching(true);
    await start({ forceRestart: true, fromUserGesture: true });
  }, [start]);

  const digitalZoom = () => (cam.current.caps.zoom ? 1 : zoomRef.current);
  const shouldMirror = () => mirrorRef.current && getSettings().mirrorFront;

  const stopPreviewMusic = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setPreviewMusicPlaying(false);
  }, []);

  const togglePreviewMusic = useCallback(() => {
    const url = preset?.previewProxy;
    if (!url) return;
    if (!previewAudioRef.current) {
      previewAudioRef.current = new Audio();
      previewAudioRef.current.addEventListener('ended', () => setPreviewMusicPlaying(false));
      previewAudioRef.current.addEventListener('error', () => {
        setPreviewMusicPlaying(false);
        ui.error('Không phát được đoạn nhạc này');
      });
    }
    const a = previewAudioRef.current;
    if (previewMusicPlaying && !a.paused) {
      a.pause();
      setPreviewMusicPlaying(false);
      return;
    }
    if (a.src !== new URL(url, window.location.origin).href) a.src = url;
    setPreviewMusicPlaying(true);
    a.play().catch(() => { setPreviewMusicPlaying(false); ui.error('Không phát được đoạn nhạc này'); });
  }, [preset, previewMusicPlaying]);

  const stopVoicePlayback = useCallback(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current.currentTime = 0;
    }
    setVoicePlaying(false);
  }, []);

  const stopVoiceHold = useCallback(() => {
    const vr = voiceRecRef.current;
    vr.active = false;
    clearInterval(vr.timer);
    vr.timer = 0;
    if (vr.recorder && vr.recorder.state !== 'inactive') {
      try { vr.recorder.stop(); } catch { /* ignore */ }
    }
    setVoiceRec(null);
  }, []);

  const startVoiceHold = useCallback(async (e) => {
    if (!previewRef.current || previewRef.current.video) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget?.setPointerCapture?.(e.pointerId);
    stopVoicePlayback();
    const vr = voiceRecRef.current;
    if (vr.active) return;
    vr.active = true;
    const mic = await cameraManager.acquireMicStream();
    if (!mic || !vr.active) {
      if (mic) cameraManager.releaseMicStream(mic);
      vr.active = false;
      if (!mic) ui.warning('Trình duyệt chưa cấp quyền micro để ghi âm');
      return;
    }
    const mime = pickAudioMime();
    const chunks = [];
    let recorder;
    try {
      recorder = new MediaRecorder(mic, mime ? { mimeType: mime, audioBitsPerSecond: AUDIO_BITRATE } : { audioBitsPerSecond: AUDIO_BITRATE });
    } catch {
      try {
        recorder = new MediaRecorder(mic);
      } catch {
        cameraManager.releaseMicStream(mic);
        vr.active = false;
        ui.error('Trình duyệt này không hỗ trợ ghi âm');
        return;
      }
    }
    vr.recorder = recorder;
    vr.mic = mic;
    const startedAt = performance.now();
    recorder.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
    recorder.onstop = () => {
      clearInterval(vr.timer);
      vr.timer = 0;
      vr.recorder = null;
      vr.active = false;
      cameraManager.releaseMicStream(mic);
      vr.mic = null;
      setVoiceRec(null);
      const ms = performance.now() - startedAt;
      const blob = new Blob(chunks, { type: (mime || recorder.mimeType || 'audio/webm').split(';')[0] });
      if (ms < 400 || !blob.size) {
        ui.info('Nhấn giữ lâu hơn để thu Voice Locket (tối đa 10s)', 1800);
        return;
      }
      const nextUrl = URL.createObjectURL(blob);
      const sec = Math.min(10, Math.round(ms / 100) / 10);
      setPreview((prev) => {
        if (!prev) { URL.revokeObjectURL(nextUrl); return prev; }
        if (prev.voiceUrl) URL.revokeObjectURL(prev.voiceUrl);
        return { ...prev, voiceBlob: blob, voiceUrl: nextUrl, voiceSec: sec };
      });
      vibrate([10, 24, 10]);
    };
    recorder.start(150);
    setVoiceRec({ sec: 0 });
    vibrate(12);
    vr.timer = setInterval(() => {
      const elapsed = performance.now() - startedAt;
      setVoiceRec({ sec: Math.min(10, Math.round(elapsed / 100) / 10) });
      if (elapsed >= 10_000) stopVoiceHold();
    }, 100);
  }, [stopVoiceHold, stopVoicePlayback]);

  const toggleVoicePlayback = useCallback(() => {
    const url = previewRef.current?.voiceUrl;
    if (!url) return;
    if (!voiceAudioRef.current) {
      voiceAudioRef.current = new Audio();
      voiceAudioRef.current.addEventListener('ended', () => setVoicePlaying(false));
      voiceAudioRef.current.addEventListener('error', () => setVoicePlaying(false));
    }
    const a = voiceAudioRef.current;
    if (voicePlaying && !a.paused) {
      a.pause();
      setVoicePlaying(false);
      return;
    }
    if (a.src !== url) a.src = url;
    setVoicePlaying(true);
    a.play().catch(() => { setVoicePlaying(false); ui.error('Không phát được đoạn ghi âm'); });
  }, [voicePlaying]);

  const clearVoiceNote = useCallback(() => {
    stopVoicePlayback();
    setPreview((prev) => {
      if (!prev) return prev;
      if (prev.voiceUrl) URL.revokeObjectURL(prev.voiceUrl);
      return { ...prev, voiceBlob: null, voiceUrl: null, voiceSec: 0 };
    });
  }, [stopVoicePlayback]);

  const requestAiCaptions = useCallback(async () => {
    const cur = previewRef.current;
    if (!cur || aiCapBusy) return;
    const blob = cur.image;
    if (!blob) { ui.warning('Chưa có ảnh để AI phân tích'); return; }
    setAiCapBusy(true);
    try {
      const res = await api.suggestCaption(blob);
      const list = Array.isArray(res?.suggestions) ? res.suggestions : [];
      if (!list.length) { ui.info('AI chưa tìm được gợi ý phù hợp cho ảnh này'); return; }
      setAiCaptions(list);
      vibrate(10);
    } catch (err) {
      ui.error(err.message || 'Không lấy được gợi ý caption từ AI');
    } finally {
      setAiCapBusy(false);
    }
  }, [aiCapBusy]);

  const pickAiCaption = useCallback((text) => {
    if (captionRef.current) captionRef.current.textContent = text;
    setAiCaptions([]);
    vibrate(8);
  }, []);

  useEffect(() => () => {
    stopPreviewMusic();
    stopVoicePlayback();
    stopVoiceHold();
  }, [stopPreviewMusic, stopVoicePlayback, stopVoiceHold]);

  /* ------------------------------------------------ preview */
  const enterPreview = useCallback((media) => {
    stopPreviewMusic();
    stopVoicePlayback();
    stopVoiceHold();
    const next = { ...media, imageUrl: media.image ? URL.createObjectURL(media.image) : null, videoUrl: media.video ? URL.createObjectURL(media.video) : null };
    setPreview(next);
    setTrimStart(0);
    setSoundOn(false);
    setPreset(null);
    setSelected(new Set());
    setSending('idle');
    setDoodleOpen(false);
    setPreviewStickers([]);
    setAiCaptions([]);
    setFocusBox(null);
    setThemeFrameOn(!!media.framed);
    cameraManager.pause('camera');
  }, [stopPreviewMusic, stopVoicePlayback, stopVoiceHold]);

  const exitPreview = useCallback(() => {
    stopPreviewMusic();
    stopVoicePlayback();
    stopVoiceHold();
    setDoodleOpen(false);
    setPreviewStickers([]);
    setAiCaptions([]);
    setPreview((p) => {
      if (p) {
        if (p.imageUrl) URL.revokeObjectURL(p.imageUrl);
        if (p.videoUrl) URL.revokeObjectURL(p.videoUrl);
        if (p.voiceUrl) URL.revokeObjectURL(p.voiceUrl);
      }
      return null;
    });
    if (clipRef.current) { URL.revokeObjectURL(clipRef.current.url); clipRef.current = null; }
  }, [stopPreviewMusic, stopVoicePlayback, stopVoiceHold]);

  useEffect(() => { onPreviewChange(!!preview); }, [preview, onPreviewChange]);
  const prevPreviewIdRef = useRef(null);
  useEffect(() => {
    const rawKey = preview ? (preview.rawCanvas || preview.videoUrl || preview.imageUrl) : null;
    if (rawKey && rawKey !== prevPreviewIdRef.current && captionRef.current) captionRef.current.textContent = '';
    prevPreviewIdRef.current = rawKey;
    if (preview?.videoUrl) shotVideoRef.current?.play().catch(() => {});
  }, [preview]);

  /* ------------------------------------------------ photobooth */
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const setBoothOpt = (patch) => setBooth((b) => {
    const next = { ...b, ...patch };
    try { localStorage.setItem(BOOTH_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  });
  const waitReady = async () => {
    for (let i = 0; i < 60; i++) {
      if (cam.current.stream && videoRef.current?.videoWidth) return true;
      await wait(100);
    }
    return false;
  };
  // a square, unfiltered frame (mirrored like saved selfies); the editor crops and filters it
  const boothFrame = () => {
    const v = videoRef.current;
    const cnv = filteredCanvas(v, { filter: 'none', width: BOOTH_SIZE, height: BOOTH_SIZE, crop: centerCrop(v.videoWidth, v.videoHeight, 1, digitalZoom()), mirror: shouldMirror() });
    if (activeLookRef.current) {
      drawLookOnSquareCanvas(cnv.getContext('2d'), BOOTH_SIZE, activeLookRef.current, faceBoxRef.current, lookManualRef.current);
    }
    return cnv;
  };
  const captureOneBoothShot = async () => {
    const c = cam.current;
    let undoFlash = () => {};
    try {
      if (flashOn) {
        if (c.caps.torch && c.track) {
          await c.track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {});
          undoFlash = () => c.track?.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
          await wait(240);
        } else {
          const glow = document.createElement('div');
          glow.className = 'screen-flash';
          document.getElementById('layers')?.appendChild(glow);
          flashRef.current?.classList.add('hold');
          undoFlash = () => { glow.remove(); flashRef.current?.classList.remove('hold'); };
          await wait(260);
        }
      }
      const fl = flashRef.current;
      fl?.classList.remove('blink');
      void fl?.offsetWidth;
      fl?.classList.add('blink');
      vibrate(14);
      if (booth.sound !== false) playShutter();
      const image = boothFrame();
      const mini = document.createElement('canvas');
      mini.width = mini.height = 96;
      mini.getContext('2d').drawImage(image, 0, 0, 96, 96);
      return { image, thumb: mini.toDataURL('image/jpeg', 0.7) };
    } finally {
      undoFlash();
    }
  };
  const runBooth = async (only = null) => {
    const b = boothRef.current;
    // Manual shot-by-shot mode (countdown === 0): each tap takes one shot
    if (booth.countdown === 0 && only == null) {
      if (b.running) return;
      b.running = true;
      try {
        if (!(await waitReady())) { ui.warning('Camera chưa sẵn sàng'); return; }
        if (!b.manual) {
          b.takenAt = Date.now();
          b.manual = { total: booth.shots, shots: Array(booth.shots).fill(null), nextIdx: 0 };
        }
        const m = b.manual;
        const shot = await captureOneBoothShot();
        m.shots[m.nextIdx] = shot;
        m.nextIdx += 1;
        if (m.nextIdx >= m.total) {
          const finalShots = m.shots.slice();
          b.manual = null;
          setRun(null);
          setBoothShots(finalShots);
          setEditor(true);
        } else {
          setRun({ index: m.nextIdx, total: m.total, count: 0, shots: m.shots.slice(), manual: true });
        }
      } finally {
        b.running = false;
      }
      return;
    }

    if (b.running) return;
    b.running = true;
    b.cancel = false;
    b.manual = null;
    const total = only == null ? booth.shots : (shotsRef.current?.length || booth.shots);
    const order = only == null ? [...Array(total).keys()] : [only];
    const shots = only == null ? Array(total).fill(null) : [...(shotsRef.current || Array(total).fill(null))];
    if (only == null) b.takenAt = Date.now();
    try {
      for (let k = 0; k < order.length; k++) {
        const idx = order[k];
        for (let n = Math.max(1, booth.countdown || 3); n > 0; n--) {
          setRun({ index: idx, total, count: n, shots: shots.slice() });
          vibrate(6);
          if (booth.sound !== false) playBeep(n === 1);
          await wait(1000);
          if (b.cancel) return;
        }
        if (!(await waitReady())) { ui.warning('Camera chưa sẵn sàng'); return; }
        const shot = await captureOneBoothShot();
        shots[idx] = { ...(shots[idx] || {}), ...shot };
        setRun({ index: idx, total, count: 0, shots: shots.slice() });
        await wait(k < order.length - 1 ? 850 : 420);
        if (b.cancel) return;
      }
      setBoothShots(shots);
      setEditor(true);
    } finally {
      b.running = false;
      setRun(null);
    }
  };
  const runBoothRef = useRef(runBooth);
  runBoothRef.current = runBooth;
  const cancelBooth = () => {
    boothRef.current.cancel = true;
    boothRef.current.manual = null;
    setRun(null);
  };
  const finishManualBooth = () => {
    const m = boothRef.current.manual;
    if (!m) return;
    const picked = m.shots.filter(Boolean);
    boothRef.current.manual = null;
    setRun(null);
    if (picked.length) {
      setBoothShots(picked);
      setEditor(true);
    }
  };
  const loadBoothFiles = async (fileList) => {
    const isImg = (f) => f && (f.type?.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(f.name || ''));
    const files = Array.from(fileList || []).filter(isImg).slice(0, 6);
    if (!files.length) return;
    try {
      const loaded = [];
      for (const file of files) {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        try {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = BOOTH_SIZE;
          drawSquare(canvas.getContext('2d'), bitmap, bitmap.width, bitmap.height, BOOTH_SIZE);
          const mini = document.createElement('canvas');
          mini.width = mini.height = 96;
          mini.getContext('2d').drawImage(canvas, 0, 0, 96, 96);
          loaded.push({ image: canvas, thumb: mini.toDataURL('image/jpeg', 0.7) });
        } finally {
          bitmap.close?.();
        }
      }
      if (loaded.length) {
        boothRef.current.takenAt = Date.now();
        setBoothShots(loaded);
        setEditor(true);
      }
    } catch {
      ui.warning('Không đọc được ảnh từ thư viện');
    }
  };
  const onBoothFiles = (e) => {
    // Snapshot live FileList into an array BEFORE clearing input.value (clearing empties live FileList in Chromium!)
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    loadBoothFiles(files);
  };
  const boothRatio = boothStyle.outputMode !== 'print' && isSquareNative(boothStyle.layout)
    ? 1
    : (ASPECTS.find((a) => a.id === boothStyle.aspect) || ASPECTS[0]).ratio;
  const onBoothRetake = (which) => {
    if (which === 'all') { setBoothShots(null); setTimeout(() => runBoothRef.current(), 450); } else setTimeout(() => runBoothRef.current(which), 450);
  };
  // Keep boothShots alive so user can click "Sửa khung" from Send Preview without losing their photos!
  const onBoothPost = (payload) => {
    const media = payload instanceof Blob ? { image: payload, fromBooth: true } : { ...payload, fromBooth: true };
    enterPreview(media);
  };
  const onEditBoothFromPreview = () => {
    if (!boothShots?.length) return;
    exitPreview();
    setEditor(true);
  };
  const onBoothLook = useCallback((look) => setBoothLook(look), []);

  /* ------------------------------------------------ photo & dual camera */
  const composeDualPip = (mainCanvas, pipCanvas) => {
    const out = document.createElement('canvas');
    out.width = out.height = PHOTO_SIZE;
    const ctx = out.getContext('2d');
    ctx.drawImage(mainCanvas, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
    const pw = Math.round(PHOTO_SIZE * 0.30);
    const ph = Math.round(PHOTO_SIZE * 0.37);
    const px = Math.round(PHOTO_SIZE * 0.045);
    const py = Math.round(PHOTO_SIZE * 0.045);
    const r = Math.round(PHOTO_SIZE * 0.036);
    const rr = (x, y, w, h, rad) => {
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    };
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#000';
    rr(px, py, pw, ph, r);
    ctx.fill();
    ctx.restore();

    ctx.save();
    rr(px, py, pw, ph, r);
    ctx.clip();
    const sw = pipCanvas.width || PHOTO_SIZE;
    const sh = pipCanvas.height || PHOTO_SIZE;
    const targetRatio = pw / ph;
    const srcRatio = sw / sh;
    let sx = 0; let sy = 0; let cw = sw; let ch = sh;
    if (srcRatio > targetRatio) { cw = sh * targetRatio; sx = (sw - cw) / 2; }
    else { ch = sw / targetRatio; sy = (sh - ch) / 2; }
    ctx.drawImage(pipCanvas, sx, sy, cw, ch, px, py, pw, ph);
    ctx.restore();

    ctx.save();
    rr(px, py, pw, ph, r);
    ctx.strokeStyle = 'rgba(255,255,255,0.94)';
    ctx.lineWidth = Math.round(PHOTO_SIZE * 0.0085);
    ctx.stroke();
    ctx.restore();
    return out;
  };

  const buildPhotoOutput = useCallback(async (cleanCanvas, withFrame) => {
    const useFrame = !!(withFrame && activeCamTheme?.frameStyle);
    const outCanvas = useFrame
      ? renderThemedPhotoCanvas(cleanCanvas, activeCamTheme, { watermark: getSettings().watermark !== false })
      : cleanCanvas;
    const blob = await toBlob(outCanvas);
    return { canvas: outCanvas, blob, framed: useFrame };
  }, [activeCamTheme]);

  const captureSingleFrame = useCallback(async () => {
    const c = cam.current;
    const video = videoRef.current;
    if (!c.stream || !video?.videoWidth) return null;
    let undoFlash = () => {};
    let frameCanvas;
    try {
      if (flashOn) {
        if (c.caps.torch && c.track) {
          await c.track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {});
          undoFlash = () => c.track?.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
          await wait(260);
        } else {
          const glow = document.createElement('div');
          glow.className = 'screen-flash';
          document.getElementById('layers')?.appendChild(glow);
          flashRef.current?.classList.add('hold');
          undoFlash = () => { glow.remove(); flashRef.current?.classList.remove('hold'); };
          await wait(280);
        }
      }
      const film = filmRef.current;
      if (film && film.filterId !== 'none') {
        frameCanvas = filteredCanvas(video, {
          filter: film.filterId,
          amount: 0.92,
          width: PHOTO_SIZE,
          height: PHOTO_SIZE,
          crop: centerCrop(video.videoWidth, video.videoHeight, 1, digitalZoom()),
          mirror: shouldMirror(),
        });
      } else {
        frameCanvas = document.createElement('canvas');
        frameCanvas.width = frameCanvas.height = PHOTO_SIZE;
        drawSquare(frameCanvas.getContext('2d'), video, video.videoWidth, video.videoHeight, PHOTO_SIZE, { mirror: shouldMirror(), zoomBy: digitalZoom() });
      }
      // Bake brightness fallback when hardware exposureCompensation isn't supported
      if (!c.caps.exposureCompensation && Math.abs(exposureRef.current) > 0.01) {
        const expCnv = document.createElement('canvas');
        expCnv.width = expCnv.height = PHOTO_SIZE;
        const ectx = expCnv.getContext('2d');
        ectx.filter = `brightness(${(1 + exposureRef.current * 0.38).toFixed(2)})`;
        ectx.drawImage(frameCanvas, 0, 0);
        frameCanvas = expCnv;
      }
      if (activeLookRef.current) {
        drawLookOnSquareCanvas(frameCanvas.getContext('2d'), PHOTO_SIZE, activeLookRef.current, faceBoxRef.current, lookManualRef.current);
      }
      if (getSettings().filmDateStamp) {
        drawRetroDateStamp(frameCanvas.getContext('2d'), PHOTO_SIZE);
      }
    } finally {
      undoFlash();
    }
    const fl = flashRef.current;
    fl?.classList.remove('blink');
    void fl?.offsetWidth;
    fl?.classList.add('blink');
    vibrate(12);
    return frameCanvas;
  }, [flashOn]);

  const takeDualPhoto = useCallback(async () => {
    if (dualBusy) return;
    if (!cam.current.stream || !videoRef.current?.videoWidth) { ui.warning('Camera chưa sẵn sàng'); return; }
    setDualBusy({ step: 1, count: 0, label: 'Đang chụp camera chính…' });
    try {
      const shotA = await captureSingleFrame();
      if (!shotA) return;
      let hasTwoCams = false;
      try {
        const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
        hasTwoCams = cams.length >= 2;
      } catch { hasTwoCams = false; }

      if (hasTwoCams) {
        const c = cam.current;
        c.facing = c.facing === 'user' ? 'environment' : 'user';
        localStorage.setItem('locket.facing', c.facing);
        setSwitching(true);
        await start({ forceRestart: true, fromUserGesture: true });
      }
      for (let n = 2; n > 0; n -= 1) {
        setDualBusy({ step: 2, count: n, label: hasTwoCams ? 'Đang chuyển camera phụ…' : 'Đổi góc cho ảnh phụ…' });
        await wait(700);
      }
      if (!(await waitReady())) { ui.warning('Camera phụ chưa sẵn sàng'); return; }
      const shotB = await captureSingleFrame();
      if (!shotB) return;
      const cleanCanvas = composeDualPip(shotA, shotB);
      const { canvas: outCanvas, blob, framed } = await buildPhotoOutput(cleanCanvas, !!activeCamTheme?.frameStyle);
      if (blob) {
        enterPreview({
          image: blob,
          rawCanvas: outCanvas,
          cleanCanvas,
          dualA: shotA,
          dualB: shotB,
          dualSwapped: false,
          framed,
        });
      }
    } finally {
      setDualBusy(null);
    }
  }, [activeCamTheme, buildPhotoOutput, captureSingleFrame, dualBusy, enterPreview, start]);

  const takePhoto = useCallback(async () => {
    if (dualCam) {
      await takeDualPhoto();
      return;
    }
    const cleanCanvas = await captureSingleFrame();
    if (!cleanCanvas) { ui.warning('Camera chưa sẵn sàng'); return; }
    const { canvas: outCanvas, blob, framed } = await buildPhotoOutput(cleanCanvas, !!activeCamTheme?.frameStyle);
    if (blob) enterPreview({ image: blob, rawCanvas: outCanvas, cleanCanvas, framed });
  }, [activeCamTheme, buildPhotoOutput, captureSingleFrame, dualCam, enterPreview, takeDualPhoto]);

  const toggleThemeFrame = useCallback(async () => {
    const p = previewRef.current;
    if (!p?.cleanCanvas || !activeCamTheme?.frameStyle) return;
    const nextOn = !themeFrameOn;
    setThemeFrameOn(nextOn);
    const { canvas: outCanvas, blob, framed } = await buildPhotoOutput(p.cleanCanvas, nextOn);
    if (!blob) return;
    const nextUrl = URL.createObjectURL(blob);
    setPreview((prev) => {
      if (!prev) return prev;
      if (prev.imageUrl) URL.revokeObjectURL(prev.imageUrl);
      return { ...prev, image: blob, imageUrl: nextUrl, rawCanvas: outCanvas, framed };
    });
  }, [activeCamTheme, buildPhotoOutput, themeFrameOn]);

  const swapDualPip = useCallback(async () => {
    const p = previewRef.current;
    if (!p?.dualA || !p?.dualB) return;
    const nextSwap = !p.dualSwapped;
    const cleanCanvas = nextSwap ? composeDualPip(p.dualB, p.dualA) : composeDualPip(p.dualA, p.dualB);
    const { canvas: outCanvas, blob, framed } = await buildPhotoOutput(cleanCanvas, themeFrameOn);
    if (!blob) return;
    const nextUrl = URL.createObjectURL(blob);
    setPreview((prev) => {
      if (!prev) return prev;
      if (prev.imageUrl) URL.revokeObjectURL(prev.imageUrl);
      return { ...prev, image: blob, imageUrl: nextUrl, rawCanvas: outCanvas, cleanCanvas, dualSwapped: nextSwap, framed };
    });
  }, [buildPhotoOutput, themeFrameOn]);

  const applyDoodleStrokes = useCallback(async (strokes) => {
    setDoodleOpen(false);
    const p = previewRef.current;
    if (!p || !strokes?.length) return;
    const base = p.rawCanvas || p.cleanCanvas;
    if (!base) return;
    const nextCanvas = document.createElement('canvas');
    nextCanvas.width = base.width || PHOTO_SIZE;
    nextCanvas.height = base.height || PHOTO_SIZE;
    const ctx = nextCanvas.getContext('2d');
    ctx.drawImage(base, 0, 0, nextCanvas.width, nextCanvas.height);
    drawStrokesOnCanvas(ctx, nextCanvas.width, strokes);
    const blob = await toBlob(nextCanvas);
    if (!blob) return;
    const nextUrl = URL.createObjectURL(blob);
    setPreview((prev) => {
      if (!prev) return prev;
      if (prev.imageUrl) URL.revokeObjectURL(prev.imageUrl);
      return { ...prev, image: blob, imageUrl: nextUrl, rawCanvas: nextCanvas, cleanCanvas: nextCanvas, framed: false };
    });
    setThemeFrameOn(false);
    vibrate(10);
  }, []);

  const cancelCaptureTimer = useCallback(() => {
    timerStateRef.current.cancel = true;
    timerStateRef.current.running = false;
    setTimerCount(0);
  }, []);

  const triggerPhoto = useCallback(async () => {
    if (captureTimer <= 0) {
      await takePhoto();
      return;
    }
    const ts = timerStateRef.current;
    if (ts.running) {
      cancelCaptureTimer();
      return;
    }
    ts.running = true;
    ts.cancel = false;
    try {
      for (let n = captureTimer; n > 0; n -= 1) {
        setTimerCount(n);
        vibrate(6);
        playBeep(n === 1);
        await wait(1000);
        if (ts.cancel || previewRef.current || !activeRef.current) return;
      }
      setTimerCount(0);
      await takePhoto();
    } finally {
      ts.running = false;
      setTimerCount(0);
    }
  }, [cancelCaptureTimer, captureTimer, takePhoto]);

  // Live Face Tracking loop (8 fps) — active only when a Look ("Diện mạo") is equipped
  useEffect(() => {
    if (!active || !!preview || editor || !activeLook) return undefined;
    if (!trackerRef.current) trackerRef.current = createLiveFaceTracker();
    const tracker = trackerRef.current;
    let cancelled = false;
    const id = setInterval(async () => {
      const v = videoRef.current;
      if (cancelled || !v || v.readyState < 2) return;
      const box = await tracker.detect(v, {
        mirror: cam.current.facing === 'user' && getSettings().mirrorFront,
        zoomBy: cam.current.caps.zoom ? 1 : zoomRef.current,
      });
      if (!cancelled && box) setFaceBox(box);
    }, 125);
    return () => { cancelled = true; clearInterval(id); };
  }, [active, preview, editor, activeLook]);

  const toggleMicSetting = async () => {
    const next = !settings.recordAudio;
    if (next) {
      const ok = await cameraManager.requestMicPermissionOnce();
      if (!ok) {
        ui.warning('Trình duyệt chưa cấp quyền micro');
        return;
      }
    }
    setSetting('recordAudio', next);
    ui.info(next ? 'Đã bật ghi âm khi giữ quay video' : 'Đã tắt micro khi quay video', 1300);
  };

  // Real Gemini ("Nano Banana") AI Locket Looks transformation on live frame or current preview photo
  const applyAiLook = useCallback(async ({ lookId = '', prompt = '', label = 'Diện mạo AI', fallbackLook = null } = {}) => {
    if (aiBusy) return;
    let sourceBlob = previewRef.current?.image || null;
    if (!sourceBlob) {
      const v = videoRef.current;
      if (cam.current.stream && v?.videoWidth) {
        const snap = document.createElement('canvas');
        snap.width = snap.height = PHOTO_SIZE;
        drawSquare(snap.getContext('2d'), v, v.videoWidth, v.videoHeight, PHOTO_SIZE, {
          mirror: shouldMirror(),
          zoomBy: digitalZoom(),
        });
        sourceBlob = await toBlob(snap, 0.92);
      }
    }
    if (!sourceBlob) {
      if (fallbackLook) {
        setActiveLook(fallbackLook);
        setLookManual({ dx: 0, dy: 0, scale: 1, rot: 0 });
        ui.info(`Đã gắn diện mạo "${fallbackLook.name}" (chọn ảnh hoặc bật camera để dùng AI)`, 2200);
      } else {
        ui.warning('Hãy bật camera hoặc chọn một tấm ảnh trước khi biến hóa bằng AI');
      }
      return;
    }

    setAiBusy({ label });
    try {
      const transformedBlob = await api.aiLook({ imageBlob: sourceBlob, image: sourceBlob, lookId, prompt });
      const bmp = await createImageBitmap(transformedBlob);
      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = rawCanvas.height = PHOTO_SIZE;
      drawSquare(rawCanvas.getContext('2d'), bmp, bmp.width, bmp.height, PHOTO_SIZE);
      bmp.close?.();
      vibrate([12, 30, 12]);
      enterPreview({ image: transformedBlob, rawCanvas, initialFilterId: 'none', initialFilterAmount: 1 });
      ui.success(`Đã biến hóa "${label}" bằng AI!`, 1800);
    } catch (err) {
      if (fallbackLook && !previewRef.current) {
        setActiveLook(fallbackLook);
        setLookManual({ dx: 0, dy: 0, scale: 1, rot: 0 });
        ui.warning(`${err.message || 'AI tạm bận'} — đã chuyển sang diện mạo trực tiếp`);
      } else {
        ui.error(err.message || 'Không biến hóa được diện mạo AI');
      }
    } finally {
      setAiBusy(null);
    }
  }, [aiBusy, enterPreview]);

  const openCameraLooks = useCallback(() => {
    openLooksSheet({
      activeLook,
      onSelect: (lk) => {
        setActiveLook(lk);
        setLookManual({ dx: 0, dy: 0, scale: 1, rot: 0 });
      },
      onApplyAiLook: aiLooksEnabled ? applyAiLook : null,
    });
  }, [activeLook, aiLooksEnabled, applyAiLook]);

  /* ------------------------------------------------ video */
  const rec = useRef({ recorder: null, done: null, pressing: false, preparing: false, holdTimer: 0, rafId: 0, maxTimer: 0 });

  const stopRecording = useCallback(async () => {
    const r = rec.current;
    if (!r.recorder || r.recorder.state === 'inactive') return;
    cancelAnimationFrame(r.rafId);
    r.rafId = 0;
    clearTimeout(r.maxTimer);
    r.maxTimer = 0;
    const pending = r.done;
    r.recorder.stop();
    r.recorder = null;
    setRecording(false);
    if (ringRef.current) ringRef.current.style.strokeDashoffset = RING;
    if (recBorderPathRef.current) recBorderPathRef.current.style.strokeDashoffset = '100';
    const result = await pending;
    if (result.ms < 700 || !result.video.size) { ui.warning('Giữ lâu hơn để quay video'); return; }
    enterPreview({ image: result.image, video: result.video, mirrorVideo: result.mirrorVideo, seconds: result.ms / 1000, audio: result.audio });
  }, [enterPreview]);

  const startRecording = useCallback(async () => {
    const c = cam.current;
    const video = videoRef.current;
    const mime = pickMime();
    if (!mime) { ui.warning('Trình duyệt này không hỗ trợ quay video'); return false; }
    if (!c.stream || !video?.videoWidth) { ui.warning('Camera chưa sẵn sàng'); return false; }
    const mirror = shouldMirror();
    const useCanvasRec = CANVAS_RECORDING || !!activeLookRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = VIDEO_SIZE;
    const ctx = canvas.getContext('2d');
    const paint = () => {
      drawSquare(ctx, video, video.videoWidth, video.videoHeight, VIDEO_SIZE, { mirror, zoomBy: digitalZoom() });
      if (activeLookRef.current) {
        drawLookOnSquareCanvas(ctx, VIDEO_SIZE, activeLookRef.current, faceBoxRef.current, lookManualRef.current);
      }
    };
    paint();
    const still = await toBlob(canvas, 0.9);            // first frame: the moment's still image
    const out = useCanvasRec ? canvas.captureStream(30) : new MediaStream(c.stream.getVideoTracks());
    let mic = null;
    if (getSettings().recordAudio) {
      mic = await cameraManager.acquireMicStream();
      mic?.getAudioTracks().forEach((t) => out.addTrack(t));
    }
    if (!c.stream || c.track?.readyState !== 'live') {
      cameraManager.releaseMicStream(mic);
      if (useCanvasRec) out.getTracks().forEach((t) => t.stop());
      return false;
    }
    const chunks = [];
    let recorder;
    try {
      recorder = new MediaRecorder(out, {
        mimeType: mime,
        videoBitsPerSecond: VIDEO_BITRATE,
        audioBitsPerSecond: AUDIO_BITRATE,
      });
    } catch {
      try {
        recorder = new MediaRecorder(out, { mimeType: mime, videoBitsPerSecond: VIDEO_BITRATE });
      } catch {
        cameraManager.releaseMicStream(mic);
        if (useCanvasRec) out.getTracks().forEach((t) => t.stop());
        ui.error('Không khởi động được trình quay video');
        return false;
      }
    }
    const r = rec.current;
    r.recorder = recorder;
    // flash on + a camera with a torch (rear camera on phones): keep the light on while recording
    const torch = flashOn && c.caps.torch && c.track;
    if (torch) c.track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {});
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const startedAt = performance.now();
    // Canvas frames stay on a 30fps interval so recording keeps steady fps if rAF is throttled
    const canvasTimer = useCanvasRec ? setInterval(paint, 1000 / 30) : 0;
    // Direct DOM 60fps progress animation (strokeDashoffset 100 -> 0) without React setState per frame
    if (recBorderPathRef.current) recBorderPathRef.current.style.strokeDashoffset = '100';
    const tickProgress = () => {
      if (r.recorder !== recorder || recorder.state === 'inactive') return;
      const elapsed = performance.now() - startedAt;
      const frac = Math.min(1, Math.max(0, elapsed / MAX_RECORD_MS));
      if (recBorderPathRef.current) {
        recBorderPathRef.current.style.strokeDashoffset = String(100 * (1 - frac));
      }
      if (ringRef.current) {
        ringRef.current.style.strokeDashoffset = String(RING * (1 - frac));
      }
      if (frac >= 1) {
        stopRecording();
        return;
      }
      r.rafId = requestAnimationFrame(tickProgress);
    };
    r.maxTimer = setTimeout(() => {
      if (r.recorder === recorder && recorder.state !== 'inactive') stopRecording();
    }, MAX_RECORD_MS + 40);
    r.done = new Promise((resolve) => {
      recorder.onstop = () => {
        if (canvasTimer) clearInterval(canvasTimer);
        cancelAnimationFrame(r.rafId);
        r.rafId = 0;
        clearTimeout(r.maxTimer);
        r.maxTimer = 0;
        if (recBorderPathRef.current) recBorderPathRef.current.style.strokeDashoffset = '100';
        if (torch) c.track?.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
        cameraManager.releaseMicStream(mic);
        if (useCanvasRec) out.getTracks().forEach((t) => t.stop());   // never stop the camera's own track
        resolve({
          video: new Blob(chunks, { type: mime.split(';')[0] }), image: still, ms: performance.now() - startedAt,
          mirrorVideo: !useCanvasRec && mirror,   // raw camera frames: server (and preview) flip them
          audio: !!mic,
        });
      };
    });
    recorder.start(250);
    setRecording(true);
    r.rafId = requestAnimationFrame(tickProgress);
    vibrate(18);
    return true;
  }, [stopRecording, flashOn]);

  // tap = photo, hold = record, release = stop and preview
  const onShutterDown = (e) => {
    if (e.button > 0 || preview) return;
    e.preventDefault();
    if (mode === 'booth') { if (!boothRef.current.running) runBooth(); return; }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = rec.current;
    r.pressing = true;
    r.holdTimer = setTimeout(async () => {
      r.holdTimer = 0;
      r.preparing = true;
      const started = await startRecording();
      r.preparing = false;
      if (started && !r.pressing) stopRecording();   // released while the recorder was starting
    }, HOLD_MS);
  };
  const release = (cancelled) => {
    if (mode === 'booth') return;
    const r = rec.current;
    if (!r.pressing) return;
    r.pressing = false;
    if (r.holdTimer) {
      clearTimeout(r.holdTimer);
      r.holdTimer = 0;
      if (!cancelled) triggerPhoto();
    } else if (!r.preparing) {
      stopRecording();
    }
  };

  // desktop: space bar takes the photo
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== ' ' || e.repeat || !activeRef.current || previewRef.current) return;
      if (e.target.closest?.('input, textarea, [contenteditable], button') || document.getElementById('layers').children.length) return;
      e.preventDefault();
      if (modeRef.current === 'booth') { if (!boothRef.current.running) runBoothRef.current(); } else triggerPhoto();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [triggerPhoto]);

  // Single tap on viewfinder: yellow focus reticle + vertical exposure slider; double tap flips camera
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const onViewfinderUp = (e) => {
    if (preview || e.target.closest('button, input, .vf-exp-wrap, .live-look-prop')) return;
    const now = performance.now();
    // Ignore pointer up right after a 2-finger pinch gesture
    if (pinchStateRef.current.active || now - pinchStateRef.current.endedAt < 280) return;
    const prev = lastTap.current;
    if (now - prev.t < 290 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 48) {
      lastTap.current = { t: 0, x: 0, y: 0 };
      clearTimeout(focusTimerRef.current);
      setFocusBox(null);
      flip();
      return;
    }
    lastTap.current = { t: now, x: e.clientX, y: e.clientY };
    const rect = vfRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const x = Math.max(12, Math.min(88, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(14, Math.min(86, ((e.clientY - rect.top) / rect.height) * 100));
    setFocusBox({ x, y, key: now });
    vibrate(6);
    scheduleFocusHide(3400);
    // Try hardware point-of-interest focus if the camera driver supports it
    const c = cam.current;
    if (c.track && c.track.readyState === 'live') {
      const adv = {};
      if (Array.isArray(c.caps.focusMode) && c.caps.focusMode.includes('single-shot')) adv.focusMode = 'single-shot';
      if (c.caps.pointsOfInterest) adv.pointsOfInterest = [{ x: x / 100, y: y / 100 }];
      if (Object.keys(adv).length) c.track.applyConstraints({ advanced: [adv] }).catch(() => {});
    }
  };

  /* ------------------------------------------------ gallery, crop, paste & drop */
  const onVideoFile = useCallback(async (file) => {
    if (file.size > MAX_FILE_BYTES) { ui.warning('Video quá lớn (tối đa 200 MB)'); return; }
    setLoadingFile(true);
    try {
      let clip = null;
      try { clip = await openClip(file); } catch { /* the server can still read it */ }
      const duration = clip && Number.isFinite(clip.duration) ? clip.duration : 0;
      if (clip && duration && duration < 0.5) { ui.warning('Video quá ngắn'); URL.revokeObjectURL(clip.url); return; }
      const still = clip ? await stillAt(clip.v, 0) : null;
      clipRef.current = clip;
      enterPreview({ image: still, video: file, library: true, duration, decodable: !!still, audio: true,
        seconds: duration ? Math.min(duration, CLIP_S) : CLIP_S });
    } finally {
      setLoadingFile(false);
    }
  }, [enterPreview]);

  const openPickedFile = useCallback(async (file) => {
    if (!file) return;
    if (file.type.startsWith('video/') || /\.(mov|mp4|m4v|webm|3gp)$/i.test(file.name)) { onVideoFile(file); return; }
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const ctl = ui.sheet(() => (
        <CropSheet
          bitmap={bitmap}
          onCancel={() => { bitmap.close?.(); ctl.close(); }}
          onConfirm={async (rawCanvas) => {
            bitmap.close?.();
            ctl.close();
            const { canvas: outCanvas, blob, framed } = await buildPhotoOutput(rawCanvas, !!activeCamTheme?.frameStyle);
            if (blob) enterPreview({ image: blob, rawCanvas: outCanvas, cleanCanvas: rawCanvas, framed });
          }}
        />
      ), { full: true, onClose: () => bitmap.close?.() });
    } catch {
      ui.warning(/hei[cf]/i.test(file.type + file.name) ? 'Trình duyệt này không đọc được ảnh HEIC. Hãy chọn ảnh JPEG/PNG hoặc mở trang bằng Safari.' : 'Không đọc được ảnh này');
    }
  }, [activeCamTheme, buildPhotoOutput, enterPreview, onVideoFile]);

  const onFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) openPickedFile(file);
  };

  // desktop: Ctrl+V paste an image from clipboard directly into the camera
  useEffect(() => {
    const onPaste = (e) => {
      if (!activeRef.current || previewRef.current || editorRef.current) return;
      if (e.target.closest?.('input, textarea, [contenteditable]')) return;
      const item = [...(e.clipboardData?.items || [])].find((it) => it.type.startsWith('image/'));
      const file = item?.getAsFile();
      if (file) { e.preventDefault(); openPickedFile(file); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [openPickedFile]);

  /* ------------------------------------------------ send */
  const toggleRecipient = (uid) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!uid) return new Set();
      if (uid === SELF) return prev.has(SELF) ? new Set() : new Set([SELF]);
      next.delete(SELF);
      if (next.has(uid)) next.delete(uid); else next.add(uid);
      return next;
    });
  };

  const bakeFinalPhoto = useCallback(async () => {
    if (!preview) return null;
    if (preview.video || !previewStickers.length) return preview.image;
    const base = preview.rawCanvas || preview.cleanCanvas;
    let out;
    if (base) {
      out = document.createElement('canvas');
      out.width = base.width || PHOTO_SIZE;
      out.height = base.height || PHOTO_SIZE;
      out.getContext('2d').drawImage(base, 0, 0, out.width, out.height);
    } else if (preview.image) {
      const bmp = await createImageBitmap(preview.image);
      try {
        out = document.createElement('canvas');
        out.width = bmp.width || PHOTO_SIZE;
        out.height = bmp.height || PHOTO_SIZE;
        out.getContext('2d').drawImage(bmp, 0, 0, out.width, out.height);
      } finally {
        bmp.close?.();
      }
    }
    if (!out) return preview.image;
    drawPreviewStickersOnCanvas(out.getContext('2d'), out.width, previewStickers);
    return (await toBlob(out)) || preview.image;
  }, [preview, previewStickers]);

  const saveToDevice = async () => {
    if (!preview) return;
    const blob = preview.video || (await bakeFinalPhoto());
    if (!blob) return;
    downloadBlob(blob, `locket-${Date.now()}.${preview.video ? (blob.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg'}`);
  };

  const send = async () => {
    if (!preview || sending !== 'idle') return;
    stopPreviewMusic();
    setSending('sending');
    const curPreview = preview;
    const curTrimStart = trimStart;
    const curPreset = preset;
    const curSelected = new Set(selected);
    let caption = (captionRef.current?.textContent || '').trim();
    if (!caption && curPreset?.type === 'time') caption = curPreset.text || clock(Date.now());
    else if (!caption && curPreset?.text && ['music', 'review', 'location', 'weather', 'streak', 'star_sign', 'locket_count', 'battery', 'distance', 'custom'].includes(curPreset.type)) caption = curPreset.text;

    try {
      let image = curPreview.video ? curPreview.image : (await bakeFinalPhoto());
      if (curPreview.library && curTrimStart > 0 && clipRef.current && curPreview.decodable) {
        const extracted = await stillAt(clipRef.current.v, curTrimStart);
        if (extracted) image = extracted;
      }
      if (getSettings().saveAfterSend) {
        const blobToSave = curPreview.video || image;
        if (blobToSave) {
          downloadBlob(blobToSave, `locket-${Date.now()}.${curPreview.video ? (blobToSave.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg'}`);
        }
      }
      if (curPreview.fromBooth) { setBoothShots(null); setBoothLook(null); }

      // Optimistic 0ms close: return straight to live viewfinder while upload runs in background & IndexedDB Outbox
      vibrate(12);
      setSending('idle');
      setProgress(null);
      exitPreview();
      enqueueOptimisticMoment({
        image,
        video: curPreview.video || null,
        audio: curPreview.voiceBlob || null,
        videoStart: curPreview.library ? curTrimStart : 0,
        videoLength: curPreview.library ? CLIP_S : 0,
        caption,
        preset: curPreset?.key || '',
        overlayMeta: curPreset?.overlayMeta || null,
        isPrivate: curSelected.has(SELF),
        recipients: [...curSelected].filter((uid) => uid !== SELF),
        fromBooth: !!curPreview.fromBooth,
        videoMirror: !!curPreview.mirrorVideo,
      }, user);
    } catch (err) {
      setSending('idle');
      setProgress(null);
      ui.error(err.message || 'Không chuẩn bị được khoảnh khắc để gửi');
    }
  };

  // library clip preview: play only the chosen window, on a loop
  const onShotTime = (e) => {
    if (!preview?.library) return;
    const v = e.currentTarget;
    if (v.currentTime < trimStart - 0.05 || v.currentTime >= trimStart + CLIP_S) { v.currentTime = trimStart; v.play().catch(() => {}); }
  };
  const onTrim = (value) => {
    setTrimStart(value);
    const v = shotVideoRef.current;
    if (v) { v.currentTime = value; v.play().catch(() => {}); }
  };
  const toggleSound = () => {
    const v = shotVideoRef.current;
    if (!v) return;
    v.muted = soundOn;
    if (!soundOn) v.play().catch(() => {});
    setSoundOn(!soundOn);
  };

  const openStyles = () => {
    stopPreviewMusic();
    const ctl = ui.sheet(() => (
      <StylePicker current={preset} onPick={(p) => {
        setPreset(p);
        if (captionRef.current) {
          if (p && ['music', 'review', 'location', 'weather', 'streak', 'star_sign', 'locket_count', 'battery', 'distance', 'custom', 'time'].includes(p.type)) {
            captionRef.current.textContent = p.text || '';
          } else if (!p) {
            // keep user-typed caption when simply resetting style
          }
        }
        ctl.close();
      }} />
    ), { full: true });
  };

  const onCaptionInput = (e) => {
    const el = e.currentTarget;
    if (el.textContent.length > 120) {
      el.textContent = el.textContent.slice(0, 120);
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
    if (!el.textContent.trim()) el.textContent = '';
  };

  const scheduleSend = () => {
    if (!preview || preview.video || sending !== 'idle') return;
    openSchedulePickerSheet(async (sendAt) => {
      let caption = (captionRef.current?.textContent || '').trim();
      if (!caption && preset?.type === 'time') caption = preset.text || clock(Date.now());
      else if (!caption && preset?.text && ['music', 'review', 'location', 'weather', 'streak', 'star_sign', 'locket_count', 'battery', 'distance', 'custom'].includes(preset.type)) caption = preset.text;
      const finalImg = (await bakeFinalPhoto()) || preview.image;
      await api.scheduleMoment({
        image: finalImg,
        sendAt,
        caption,
        preset: preset?.key || '',
        overlayMeta: preset?.overlayMeta || null,
        isPrivate: selected.has(SELF),
        recipients: [...selected].filter((uid) => uid !== SELF),
      });
      vibrate([10, 30, 10]);
      ui.success('Đã hẹn giờ gửi Locket! Quản lý trong Cài đặt → Locket hẹn giờ.', 2600);
      exitPreview();
    });
  };

  const openCreativeTools = () => {
    const v = videoRef.current;
    if (cam.current.stream && v?.videoWidth) {
      try {
        const snap = document.createElement('canvas');
        snap.width = snap.height = 160;
        drawSquare(snap.getContext('2d'), v, v.videoWidth, v.videoHeight, 160, {
          mirror: shouldMirror(),
          zoomBy: digitalZoom(),
        });
        setToolsThumb(snap.toDataURL('image/jpeg', 0.72));
      } catch {
        setToolsThumb('');
      }
    } else {
      setToolsThumb('');
    }
    setToolsOpen(true);
  };

  const hasCreativeActive = (mode === 'booth') || dualCam || !!activeLook || filmId !== 'none' || !!settings.filmDateStamp || captureTimer > 0;

  const placeholder = preset ? (preset.type === 'time' ? clock(Date.now()) : preset.text || 'Thêm một tin nhắn') : 'Thêm một tin nhắn';
  const zoomScale = cam.current.caps.zoom ? 1 : zoom;
  const expFilter = !cam.current.caps.exposureCompensation && Math.abs(exposure) > 0.01
    ? `brightness(${(1 + exposure * 0.38).toFixed(2)})`
    : '';
  const liveVideoFilter = [activeFilm.css, expFilter].filter(Boolean).join(' ');
  const zoomLabel = `${Number(zoom.toFixed(1))}×`;
  const recBorderD = buildClockwiseRoundedRectPath(vfGeom.w, vfGeom.h, vfGeom.r, 4);

  return (
    <section className="page page-camera">
      {!preview ? <ThemeSparkleField theme={activeCamTheme} /> : null}
      <div className="cam-title" data-when="preview">Gửi đến...
        <button type="button" className="icon-btn pressable" aria-label="Lưu vào máy" onClick={async () => { await saveToDevice(); ui.success('Đã lưu vào máy'); }}><Icon name="download" /></button>
      </div>
      <div ref={vfRef} className={`viewfinder camera-viewfinder ${mirrored ? 'mirror' : ''} ${switching ? 'switching' : ''} ${draggingFile ? 'dropping' : ''}`}
        style={{ '--zoom': zoomScale }} onPointerUp={onViewfinderUp}
        onDragOver={(e) => { if (!preview && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); setDraggingFile(true); } }}
        onDragLeave={() => setDraggingFile(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDraggingFile(false);
          if (preview) return;
          if (mode === 'booth') {
            loadBoothFiles(e.dataTransfer?.files);
            return;
          }
          const file = e.dataTransfer?.files?.[0];
          if (file) openPickedFile(file);
        }}>
        <video
          ref={videoRef}
          className="live"
          style={liveVideoFilter ? { filter: liveVideoFilter } : undefined}
          playsInline
          muted
          autoPlay
          onPlaying={() => setRecoverNeeded(null)}
        />
        {!preview ? <LiveThemeFrameOverlay theme={activeCamTheme} enabled={themeFrameOn} /> : null}
        {!preview && zoomToast ? (
          <div className="vf-zoom-hud" aria-live="polite">{zoomLabel}</div>
        ) : null}
        {!preview && focusBox ? (
          <div
            key={focusBox.key}
            className="vf-focus-anchor"
            style={{ left: `${focusBox.x}%`, top: `${focusBox.y}%` }}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
          >
            <span className="vf-focus-reticle" aria-hidden="true" />
            <div className={`vf-exp-wrap ${focusBox.x > 68 ? 'left' : 'right'}`}>
              <span className="vf-exp-sun" aria-hidden="true">☀</span>
              <input
                type="range"
                min="-1"
                max="1"
                step="0.05"
                value={exposure}
                aria-label="Chỉnh độ sáng"
                className="vf-exp-slider"
                onChange={(e) => {
                  applyExposure(Number(e.target.value));
                  scheduleFocusHide(3600);
                }}
              />
            </div>
          </div>
        ) : null}
        {!preview && settings.filmDateStamp ? (
          <span className="vf-date-stamp" aria-hidden="true">{formatQuartzDate()}</span>
        ) : null}
        {!preview && activeLook ? (
          <LiveLookOverlay
            look={activeLook}
            faceBox={faceBox}
            manual={lookManual}
            onChangeManual={setLookManual}
            onClear={() => setActiveLook(null)}
          />
        ) : null}
        <BoothOverlays mode={mode} preview={preview} run={run} timerCount={timerCount} booth={booth} boothRatio={boothRatio}
          onCancel={cancelBooth} onFinishEarly={finishManualBooth} onCancelTimer={cancelCaptureTimer}
          onToggleShots={() => {
            const seq = [2, 3, 4, 6];
            const idx = seq.indexOf(booth.shots);
            setBoothOpt({ shots: seq[(idx + 1) % seq.length] });
          }}
          onCycleCountdown={() => {
            const seq = [0, 2, 3, 5, 10];
            const idx = seq.indexOf(booth.countdown);
            setBoothOpt({ countdown: seq[(idx + 1) % seq.length] });
          }}
          onToggleSound={() => setBoothOpt({ sound: booth.sound === false })}
          onPickGallery={() => boothFileRef.current?.click()} />
        <PreviewLayers preview={preview} shotVideoRef={shotVideoRef} soundOn={soundOn} trimStart={trimStart}
          canEditBooth={!!(preview?.fromBooth && boothShots?.length)}
          onEditBooth={onEditBoothFromPreview}
          onShotTime={onShotTime} onToggleSound={toggleSound} onTrim={onTrim} />
        {preview && !preview.video && !doodleOpen ? (
          <PreviewStickersLayer
            items={previewStickers}
            onUpdate={(id, patch) => setPreviewStickers((list) => list.map((it) => (it.id === id ? { ...it, ...patch } : it)))}
            onDelete={(id) => setPreviewStickers((list) => list.filter((it) => it.id !== id))}
          />
        ) : null}
        {draggingFile ? <div className="vf-msg drop-hint"><b>Thả ảnh hoặc video vào đây</b><span>Hỗ trợ căn khung vuông 1:1</span></div> : null}
        {loadingFile ? <div className="vf-msg"><span className="spinner" /><span>Đang đọc video…</span></div> : null}
        {dualBusy ? (
          <div className="dual-cam-banner" role="status">
            {dualBusy.count > 0 ? <b>{dualBusy.count}</b> : <Spinner size="lg" />}
            <span>{dualBusy.label}</span>
          </div>
        ) : null}
        {aiBusy ? (
          <div className="vf-ai-shimmer" role="status">
            <span className="vf-ai-orb"><Icon name="sparkles" /></span>
            <b>Đang biến hóa "{aiBusy.label}"…</b>
            <small>Gemini Nano Banana đang tạo diện mạo cho bạn</small>
          </div>
        ) : null}
        <DoodleOverlay
          active={doodleOpen && !!preview && !preview.video}
          onCancel={() => setDoodleOpen(false)}
          onApply={applyDoodleStrokes}
        />
        {message && !preview && !aiBusy ? (
          <div className="vf-msg">
            <b>{message.title}</b><span>{message.body}</span>
            {message.retry ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center', marginTop: 4 }}>
                <button type="button" className="btn btn-gold btn-sm" onClick={() => start({ forceRestart: true, fromUserGesture: true })}>
                  Chạm để bật lại camera
                </button>
                <button type="button" className="link-btn" onClick={openIosCameraPermissionGuide}>
                  Cách nhớ quyền vĩnh viễn trên iPhone
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        {iosPermTip && !preview && !message && !recoverNeeded && !recording ? (
          <div
            className="ios-cam-tip"
            data-when="capture"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="ios-cam-tip-go"
              onClick={() => {
                dismissIosCamTip();
                setIosPermTip(false);
                openIosCameraPermissionGuide();
              }}
            >
              <Icon name="info" /> Tắt hỏi lại quyền Camera trên iPhone
            </button>
            <button
              type="button"
              className="ios-cam-tip-x"
              aria-label="Ẩn mẹo"
              onClick={() => { dismissIosCamTip(); setIosPermTip(false); }}
            >
              <Icon name="closeSm" />
            </button>
          </div>
        ) : null}
        {recoverNeeded && !message && !preview && !aiBusy ? (
          <div
            className="vf-recover-overlay"
            role="alert"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
          >
            <span className="vf-recover-ic"><Icon name="camera" /></span>
            <b>{recoverNeeded.title}</b>
            <p>{recoverNeeded.body}</p>
            <button
              type="button"
              className="btn btn-gold btn-sm vf-recover-btn pressable"
              onClick={() => start({ forceRestart: true, fromUserGesture: true })}
            >
              <Icon name="refresh" /> Chạm để bật lại camera
            </button>
          </div>
        ) : null}
        <div ref={flashRef} className="flash-overlay" />
        <svg
          className={`vf-rec-border ${recording ? 'active' : ''}`}
          viewBox={`0 0 ${vfGeom.w} ${vfGeom.h}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path className="vf-rec-track" d={recBorderD} />
          <path
            ref={recBorderPathRef}
            className="vf-rec-progress"
            d={recBorderD}
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset="100"
          />
        </svg>

        {/* 4 Clean Native Corner Buttons inside Viewfinder:
            Top-Left: Mic · Top-Right: Zoom 1x/2x · Bottom-Left: Flash · Bottom-Right: Creative Tools ✨ */}
        <button
          type="button"
          className={`vf-btn vf-tl mic ${settings.recordAudio ? 'on' : ''}`}
          data-when="capture"
          aria-label={settings.recordAudio ? 'Tắt micro' : 'Bật micro'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); toggleMicSetting(); }}
        >
          <Icon name={settings.recordAudio ? 'mic' : 'micOff'} />
        </button>

        <button
          type="button"
          className={`vf-btn vf-tr zoom ${zoom > 1 ? 'on' : ''}`}
          data-when="capture"
          aria-label="Thu phóng"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            const z = zoom < 1.9 ? 2 : zoom < 2.9 ? 3 : 1;
            zoomRef.current = z;
            setZoom(z);
            applyZoom(z);
            flashZoomHud();
          }}
        >
          {zoomLabel}
        </button>

        <button
          type="button"
          className={`vf-btn vf-bl flash ${flashOn ? 'on' : ''}`}
          data-when="capture"
          aria-label={flashOn ? 'Tắt đèn flash' : 'Bật đèn flash'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); setFlashOn((v) => !v); }}
        >
          <Icon name={flashOn ? 'bolt' : 'boltOff'} />
        </button>

        <button
          type="button"
          className={`vf-btn vf-br creative ${hasCreativeActive ? 'on' : ''}`}
          data-when="capture"
          aria-label="Hiệu ứng và Công cụ sáng tạo"
          disabled={!!run || !!dualBusy}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); openCreativeTools(); }}
        >
          <Icon name="sparkles" />
          {hasCreativeActive ? <i className="vf-active-dot" aria-hidden="true" /> : null}
        </button>

        {/* Compact top-center quick-dismiss pills for any active creative mode or Film/CCD filter */}
        {!preview && !recording && hasCreativeActive ? (
          <div
            className="vf-active-badges"
            data-when="capture"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
          >
            {mode === 'booth' ? (
              <button type="button" className="vf-badge-chip" onClick={() => setMode('photo')}>
                Photobooth <Icon name="closeSm" />
              </button>
            ) : null}
            {mode === 'photo' && dualCam ? (
              <button type="button" className="vf-badge-chip" onClick={() => setDualCam(false)}>
                2 Camera <Icon name="closeSm" />
              </button>
            ) : null}
            {captureTimer > 0 ? (
              <button type="button" className="vf-badge-chip" onClick={() => setCaptureTimer(0)}>
                <Icon name="timer" /> {captureTimer}s <Icon name="closeSm" />
              </button>
            ) : null}
            {activeLook ? (
              <button type="button" className="vf-badge-chip" onClick={() => setActiveLook(null)}>
                {activeLook.name} <Icon name="closeSm" />
              </button>
            ) : null}
            {filmId !== 'none' ? (
              <button type="button" className="vf-badge-chip" onClick={() => setFilmId('none')}>
                {activeFilm.name} <Icon name="closeSm" />
              </button>
            ) : null}
            {settings.filmDateStamp ? (
              <button type="button" className="vf-badge-chip date" onClick={() => setSetting('filmDateStamp', false)}>
                {formatQuartzDate()} <Icon name="closeSm" />
              </button>
            ) : null}
          </div>
        ) : null}

        {preview && !preview.video && !doodleOpen ? (
          <div className="vf-preview-tools" data-when="preview">
            <button
              type="button"
              className={`vf-tool-pill voice-hold pressable ${voiceRec ? 'recording' : preview.voiceUrl ? 'on' : ''}`}
              title="Nhấn giữ để thu âm tối đa 10 giây (Voice Locket)"
              onPointerDown={startVoiceHold}
              onPointerUp={stopVoiceHold}
              onPointerCancel={stopVoiceHold}
              onContextMenu={(e) => e.preventDefault()}
            >
              <Icon name="mic" /> {voiceRec ? `${voiceRec.sec.toFixed(1)}s / 10s` : preview.voiceUrl ? 'Thu lại' : 'Giữ ghi âm'}
            </button>
            <button
              type="button"
              className="vf-tool-pill pressable"
              onClick={() => openAddPreviewStickerSheet((item) => setPreviewStickers((list) => [...list, item]))}
            >
              <Icon name="text" /> Chữ / Nhãn
            </button>
            <button
              type="button"
              className="vf-tool-pill pressable"
              onClick={() => setDoodleOpen(true)}
            >
              <Icon name="brush" /> Vẽ tay
            </button>
            {activeCamTheme?.frameStyle && preview.cleanCanvas ? (
              <button
                type="button"
                className={`vf-tool-pill pressable ${themeFrameOn ? 'on' : ''}`}
                onClick={toggleThemeFrame}
              >
                <Icon name="sparkles" /> Khung {themeFrameOn ? 'Bật' : 'Tắt'}
              </button>
            ) : null}
            {preview.dualA && preview.dualB ? (
              <button
                type="button"
                className="vf-tool-pill pressable"
                onClick={swapDualPip}
              >
                <Icon name="dualCam" /> Đổi góc
              </button>
            ) : null}
            {looksEnabled && aiLooksEnabled ? (
              <button
                type="button"
                className="vf-tool-pill pressable"
                onClick={openCameraLooks}
              >
                <Icon name="sparkles" /> AI
              </button>
            ) : null}
            <button
              type="button"
              className="vf-tool-pill pressable"
              onClick={scheduleSend}
            >
              <Icon name="clockSchedule" /> Hẹn giờ
            </button>
          </div>
        ) : null}

        {preview && !preview.video && !doodleOpen && (voiceRec || preview.voiceUrl) ? (
          <div className={`vf-voice-pill ${voiceRec ? 'recording' : ''}`} data-when="preview" onClick={(e) => e.stopPropagation()}>
            {voiceRec ? (
              <>
                <span className="vp-dot" aria-hidden="true" />
                <span className="vp-bars anim" aria-hidden="true"><i /><i /><i /><i /><i /></span>
                <span className="vp-time">{voiceRec.sec.toFixed(1)}s / 10.0s</span>
              </>
            ) : (
              <>
                <button type="button" className="vp-play pressable" aria-label={voicePlaying ? 'Dừng nghe thử' : 'Nghe thử ghi âm'} onClick={toggleVoicePlayback}>
                  <Icon name={voicePlaying ? 'mute' : 'play'} />
                </button>
                <span className={`vp-bars ${voicePlaying ? 'anim' : ''}`} aria-hidden="true"><i /><i /><i /><i /><i /></span>
                <span className="vp-time">{(preview.voiceSec || 0).toFixed(1)}s · Voice</span>
                <button type="button" className="vp-del" aria-label="Xóa ghi âm" onClick={clearVoiceNote}>
                  <Icon name="closeSm" />
                </button>
              </>
            )}
          </div>
        ) : null}

        <CaptionEditor
          preview={preview}
          preset={preset}
          placeholder={placeholder}
          captionRef={captionRef}
          onCaptionInput={onCaptionInput}
          musicPlaying={previewMusicPlaying}
          onToggleMusic={togglePreviewMusic}
          aiSuggesting={aiCapBusy}
          aiSuggestions={aiCaptions}
          onRequestAiSuggest={requestAiCaptions}
          onPickAiSuggestion={pickAiCaption}
          onClearAiSuggestions={() => setAiCaptions([])}
        />
      </div>

      <CreativeToolsSheet
        open={toolsOpen && !preview}
        onClose={() => { setToolsOpen(false); setTimeout(() => ensureCameraReady(), 80); }}
        mode={mode}
        dualCam={dualCam}
        boothEnabled={boothEnabled}
        looksEnabled={looksEnabled}
        activeLook={activeLook}
        activeLookThumb={activeLook ? getLookThumbUrl(activeLook) : ''}
        filmId={filmId}
        filmDateStamp={!!settings.filmDateStamp}
        captureTimer={captureTimer}
        previewThumb={toolsThumb}
        onSelectStandard={() => { setMode('photo'); setDualCam(false); setActiveLook(null); }}
        onSelectDual={() => { setMode('photo'); setDualCam(true); }}
        onSelectBooth={() => { setDualCam(false); setMode('booth'); loadBoothEditor().catch(() => {}); }}
        onOpenLooks={openCameraLooks}
        onClearLook={() => setActiveLook(null)}
        onSelectFilm={(id) => setFilmId(id)}
        onToggleDateStamp={() => setSetting('filmDateStamp', !settings.filmDateStamp)}
        onSelectTimer={(sec) => setCaptureTimer(sec)}
        onResetAll={() => {
          setMode('photo');
          setDualCam(false);
          setActiveLook(null);
          setFilmId('none');
          setCaptureTimer(0);
          if (settings.filmDateStamp) setSetting('filmDateStamp', false);
        }}
      />

      <div className="cam-controls" data-when="capture">
        <button type="button" className="cam-side cam-card-picker pressable" aria-label={mode === 'booth' ? 'Chọn 2–6 ảnh ghép Photobooth' : 'Chọn ảnh hoặc video từ thư viện'}
          onClick={() => (mode === 'booth' ? boothFileRef.current?.click() : fileRef.current?.click())}>
          <span className="photo-stack-back" aria-hidden="true">
            {(secondLatest?.image || latest?.image) ? <img src={thumb(secondLatest?.image || latest?.image, 128)} alt="" /> : null}
          </span>
          <span className="photo-stack-front">
            {latest?.image ? <img src={thumb(latest.image, 128)} alt="" /> : <Icon name="gallery" />}
          </span>
        </button>
        <button ref={shutterRef} type="button" className={`shutter ${recording ? 'recording' : ''} ${mode === 'booth' ? 'booth' : ''} ${run && !run.manual ? 'running' : ''}`}
          aria-label={mode === 'booth' ? `Chụp photobooth ${booth.shots} ảnh` : 'Chạm để chụp, giữ để quay video'}
          onPointerDown={onShutterDown} onPointerUp={() => release(false)} onPointerCancel={() => release(true)}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (mode === 'booth') runBooth(); else triggerPhoto(); } }}>
          <svg className="ring" viewBox="0 0 88 88"><circle ref={ringRef} cx="44" cy="44" r="42" strokeDasharray={RING} strokeDashoffset={RING} /></svg>
        </button>
        <button type="button" key={spin} className={`cam-side flip ${spin ? 'spin' : ''}`} aria-label="Đổi camera" onClick={flip}><Icon name="flip" /></button>
      </div>
      <div className="cam-controls" data-when="preview">
        <button type="button" className="cam-side" aria-label="Chụp lại" onClick={exitPreview} disabled={sending !== 'idle'}><Icon name="close" /></button>
        <button type="button" className={`send-btn ${sending === 'done' ? 'done' : ''}`} aria-label="Gửi" onClick={send} disabled={sending !== 'idle'}>
          {sending === 'sending' ? <Spinner /> : <Icon name={sending === 'done' ? 'checkBig' : 'send'} />}
          {sending === 'sending' && typeof progress === 'number' ? (
            <svg className="send-ring" viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="42" strokeDasharray={RING} strokeDashoffset={RING * (1 - progress)} /></svg>
          ) : null}
        </button>
        {sending === 'sending' ? (
          <span className="send-status" role="status">
            {typeof progress === 'number' ? `Đang tải lên ${Math.round(progress * 100)}%` : progress === 'processing' ? (preview?.video ? 'Đang xử lý video…' : 'Đang đăng…') : 'Đang gửi…'}
          </span>
        ) : null}
        <button type="button" className="cam-side" aria-label="Kiểu chú thích" onClick={openStyles}><Icon name="textStyle" /></button>
      </div>

      <button type="button" className="history-btn" data-when="capture" onClick={onOpenHistory}>
        <span className="row">
          {latest?.image ? <img className="thumb" src={thumb(latest.image, 128)} alt="" /> : <span className="count">0</span>}
          Lịch sử
        </span>
        <Icon name="chevDown" />
      </button>
      <RecipientsBar user={user} friends={friends} selected={selected} onToggle={toggleRecipient} onApplyGroup={(uids) => setSelected(new Set(uids))} />
      <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={onFile} />
      <input ref={boothFileRef} type="file" accept="image/*" multiple hidden onChange={onBoothFiles} />
      {editor && boothShots ? (
        <ErrorBoundary inline title="Không mở được trình chỉnh sửa Photobooth" onClose={() => setEditor(false)}>
          <Suspense fallback={<div className="booth-editor force-dark in booth-loading-screen"><Spinner size="lg" /></div>}>
          <PhotoboothEditor shots={boothShots} takenAt={boothRef.current.takenAt}
            initialFilter={boothLook?.filter ?? 'none'} initialAmount={boothLook?.amount ?? 1}
            options={boothStyle} onOptions={setBoothStyle} onShots={setBoothShots} onLook={onBoothLook}
            onRetake={onBoothRetake} onDiscard={() => { setBoothShots(null); setBoothLook(null); }}
            onClose={() => setEditor(false)} onPost={onBoothPost} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </section>
  );
}
