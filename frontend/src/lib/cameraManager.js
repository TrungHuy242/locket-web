// Singleton Camera Hardware Manager tailored for iOS Safari / PWA WebKit:
// - Guarantees at most ONE active video MediaStream across the entire app (Camera, Photobooth, Dual Cam, QR Scanner).
// - Always stops old tracks, clears old videoEl.srcObject, and waits a safe 180ms hardware release gap before calling getUserMedia().
// - Uses a monotonic requestId abort token to cancel overlapping/stale getUserMedia() calls on rapid navigation.
// - ALWAYS requests video-only (audio: false) for viewfinder previews so iOS never re-prompts for microphone permission.
// - Monitors track 'ended' / 'mute' / 'unmute' events and notifies subscribers for instant black-screen Auto-Recovery.

const HARDWARE_RELEASE_MS = 180;
const DEV_KEY_PREFIX = 'locket.camDev.';
const GRANTS_KEY = 'locket.camColdGrants';
const HIDE_IOS_TIP_KEY = 'locket.hideIosCamTip';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const _isIOS = typeof navigator !== 'undefined'
  && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

function readSavedDeviceId(facing) {
  try { return localStorage.getItem(`${DEV_KEY_PREFIX}${facing}`) || ''; } catch { return ''; }
}
function saveDeviceId(facing, id) {
  if (!id || !facing) return;
  try { localStorage.setItem(`${DEV_KEY_PREFIX}${facing}`, id); } catch { /* ignore */ }
}
function recordColdGrant() {
  try {
    const n = Number(localStorage.getItem(GRANTS_KEY) || 0) + 1;
    localStorage.setItem(GRANTS_KEY, String(n));
    return n;
  } catch { return 1; }
}

export function shouldShowIosCamTip() {
  if (!_isIOS) return false;
  try {
    if (localStorage.getItem(HIDE_IOS_TIP_KEY) === '1') return false;
    return Number(localStorage.getItem(GRANTS_KEY) || 0) >= 2;
  } catch {
    return false;
  }
}

export function dismissIosCamTip() {
  try { localStorage.setItem(HIDE_IOS_TIP_KEY, '1'); } catch { /* ignore */ }
}

class CameraManager {
  constructor() {
    this._stream = null;
    this._owner = null;
    this._videoEl = null;
    this._videoTrack = null;
    this._facing = null;
    this._reqId = 0;
    this._lastReleasedAt = 0;
    this._listeners = new Set();
    this._trackCleanup = null;
    this._queue = Promise.resolve();
  }

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit(evt) {
    for (const fn of this._listeners) {
      try { fn(evt); } catch { /* ignore subscriber error */ }
    }
  }

  getOwner() {
    return this._owner;
  }

  getStream(owner = null) {
    if (owner && this._owner !== owner) return null;
    return this._stream;
  }

  getTrack(owner = null) {
    if (owner && this._owner !== owner) return null;
    return this._videoTrack;
  }

  isHealthy(owner, videoEl = null) {
    if (owner && this._owner !== owner) return false;
    if (!this._stream || !this._videoTrack) return false;
    if (this._videoTrack.readyState !== 'live') return false;
    if (!this._videoTrack.enabled || this._videoTrack.muted) return false;
    const el = videoEl || this._videoEl;
    if (el) {
      if (el.srcObject !== this._stream) return false;
      if (el.paused || el.ended) return false;
      if (el.readyState < 2 || !el.videoWidth) return false;
    }
    return true;
  }

  /**
   * Soft-pause the camera without calling track.stop() — keeps the browser permission session alive
   * while viewing Preview / Feed / brief background switches so returning NEVER triggers getUserMedia() again.
   */
  pause(owner = null) {
    if (owner && this._owner !== owner) return false;
    if (!this._stream || !this._videoTrack || this._videoTrack.readyState !== 'live') return false;
    try { this._videoTrack.enabled = false; } catch { /* ignore */ }
    if (this._videoEl) {
      try { this._videoEl.pause(); } catch { /* ignore */ }
    }
    return true;
  }

  _waitForFrames(videoEl, timeoutMs = 600) {
    if (!videoEl) return Promise.resolve(false);
    if (!videoEl.paused && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        videoEl.removeEventListener('playing', check);
        videoEl.removeEventListener('loadeddata', check);
        videoEl.removeEventListener('canplay', check);
        resolve(ok);
      };
      const check = () => {
        if (!videoEl.paused && videoEl.readyState >= 2 && videoEl.videoWidth > 0) done(true);
      };
      videoEl.addEventListener('playing', check);
      videoEl.addEventListener('loadeddata', check);
      videoEl.addEventListener('canplay', check);
      if (typeof videoEl.requestVideoFrameCallback === 'function') {
        try {
          videoEl.requestVideoFrameCallback(() => done(videoEl.videoWidth > 0 && !videoEl.paused));
        } catch { /* ignore */ }
      }
      const timer = setTimeout(() => {
        done(!videoEl.paused && videoEl.readyState >= 2 && videoEl.videoWidth > 0);
      }, timeoutMs);
    });
  }

  async ensurePlaying(owner, videoEl) {
    if (
      !videoEl
      || this._owner !== owner
      || !this._stream
      || !this._videoTrack
      || this._videoTrack.readyState !== 'live'
      || this._videoTrack.muted
    ) {
      return { ok: false, reason: 'no-live-stream' };
    }
    this._videoEl = videoEl;
    try { this._videoTrack.enabled = true; } catch { /* ignore */ }
    videoEl.muted = true;
    videoEl.defaultMuted = true;
    videoEl.playsInline = true;
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('webkit-playsinline', 'true');
    // Re-bind srcObject when missing or stuck with 0 frames (WebKit compositor wake-up)
    if (videoEl.srcObject !== this._stream || videoEl.readyState < 2 || !videoEl.videoWidth) {
      try { videoEl.srcObject = null; } catch { /* ignore */ }
      videoEl.srcObject = this._stream;
    }
    try {
      await videoEl.play();
    } catch (err) {
      return { ok: false, autoplayBlocked: err?.name === 'NotAllowedError', error: err };
    }
    const hasFrames = await this._waitForFrames(videoEl, 600);
    if (!hasFrames || !this._videoTrack || this._videoTrack.readyState !== 'live' || this._videoTrack.muted) {
      return { ok: false, reason: 'stalled' };
    }
    return { ok: true, stream: this._stream, track: this._videoTrack, caps: this._videoTrack.getCapabilities?.() || {} };
  }

  _detachTrackListeners() {
    if (this._trackCleanup) {
      try { this._trackCleanup(); } catch { /* ignore */ }
      this._trackCleanup = null;
    }
  }

  _attachTrackListeners(track, owner) {
    this._detachTrackListeners();
    if (!track) return;
    const onEnded = () => {
      if (this._videoTrack !== track) return;
      this._emit({ type: 'track-ended', owner });
    };
    const onMute = () => {
      if (this._videoTrack !== track) return;
      this._emit({ type: 'track-muted', owner });
    };
    const onUnmute = () => {
      if (this._videoTrack !== track) return;
      this._emit({ type: 'track-unmuted', owner });
    };
    track.addEventListener('ended', onEnded);
    track.addEventListener('mute', onMute);
    track.addEventListener('unmute', onUnmute);
    this._trackCleanup = () => {
      track.removeEventListener('ended', onEnded);
      track.removeEventListener('mute', onMute);
      track.removeEventListener('unmute', onUnmute);
    };
  }

  _stopCurrentImmediate(silent = false) {
    const prevOwner = this._owner;
    const hadStream = !!this._stream;
    this._detachTrackListeners();

    if (this._videoEl) {
      try {
        this._videoEl.pause();
        this._videoEl.srcObject = null;
      } catch { /* ignore */ }
    }
    if (this._stream) {
      try {
        this._stream.getTracks().forEach((t) => {
          try { t.stop(); } catch { /* ignore */ }
        });
      } catch { /* ignore */ }
    }

    this._stream = null;
    this._owner = null;
    this._videoEl = null;
    this._videoTrack = null;
    this._facing = null;

    if (hadStream) {
      this._lastReleasedAt = performance.now();
      if (!silent) {
        this._emit({ type: 'released', prevOwner });
      }
    }
  }

  /**
   * Release camera hardware safely.
   * When `owner` is specified, only releases if that owner currently holds the camera
   * (prevents a delayed stopTimer from Camera.jsx killing QrScannerSheet's stream!).
   */
  release(owner = null) {
    if (owner && this._owner && this._owner !== owner) {
      return false;
    }
    if (!owner || this._owner === owner || !this._owner) {
      this._reqId += 1; // abort any in-flight getUserMedia()
    }
    this._stopCurrentImmediate(false);
    return true;
  }

  /**
   * Acquire the single shared video stream (ALWAYS audio: false for previews).
   * Reuses an already-live matching stream to avoid iOS Safari permission re-prompts & flicker.
   */
  acquire({
    owner,
    videoEl,
    facingMode = 'user',
    width = 1920,
    height = 1080,
    forceRestart = false,
  }) {
    // Fast path: reuse existing live stream for the same owner & facingMode without calling getUserMedia() again!
    if (
      !forceRestart
      && this._owner === owner
      && this._stream
      && this._videoTrack?.readyState === 'live'
      && !this._videoTrack.muted
      && this._facing === facingMode
    ) {
      return this.ensurePlaying(owner, videoEl).then((res) => {
        if (res.ok) {
          return {
            aborted: false,
            reused: true,
            stream: this._stream,
            track: this._videoTrack,
            caps: this._videoTrack.getCapabilities?.() || {},
            autoplayBlocked: false,
          };
        }
        if (res.autoplayBlocked) {
          return {
            aborted: false,
            reused: true,
            stream: this._stream,
            track: this._videoTrack,
            caps: this._videoTrack.getCapabilities?.() || {},
            autoplayBlocked: true,
          };
        }
        return this.acquire({ owner, videoEl, facingMode, width, height, forceRestart: true });
      });
    }

    // Cancel any earlier pending acquire immediately
    const myReqId = ++this._reqId;

    const run = async () => {
      if (myReqId !== this._reqId) return { aborted: true };

      if (!navigator.mediaDevices?.getUserMedia) {
        const err = new Error('Camera cần kết nối HTTPS');
        err.name = 'UnsupportedError';
        throw err;
      }

      // 1. Stop previous stream & detach old <video>.srcObject first
      if (this._stream || this._videoEl) {
        this._stopCurrentImmediate(true);
      }

      // 2. Enforce safe 180ms hardware cooldown for iOS WebKit
      const elapsed = performance.now() - this._lastReleasedAt;
      const waitMs = Math.max(0, HARDWARE_RELEASE_MS - elapsed);
      if (waitMs > 0) {
        await sleep(waitMs);
      }
      if (myReqId !== this._reqId) return { aborted: true };

      // 3. Call getUserMedia strictly with audio: false (reuse saved deviceId hint when available)
      const savedDev = readSavedDeviceId(facingMode);
      const attempts = [];
      if (savedDev) {
        attempts.push({
          audio: false,
          video: { deviceId: { ideal: savedDev }, facingMode: { ideal: facingMode }, width: { ideal: width }, height: { ideal: height } },
        });
      }
      attempts.push(
        { audio: false, video: { facingMode: { ideal: facingMode }, width: { ideal: width }, height: { ideal: height } } },
        { audio: false, video: { facingMode: { ideal: facingMode } } },
        { audio: false, video: true },
      );

      let stream = null;
      let lastErr = null;
      for (const constraints of attempts) {
        if (myReqId !== this._reqId) return { aborted: true };
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastErr = err;
          if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError' || err?.name === 'NotFoundError') {
            break;
          }
        }
      }

      if (!stream) {
        throw lastErr || new Error('Không mở được camera');
      }

      // 4. If superseded while awaiting iOS permission/hardware open, stop immediately and bail
      if (myReqId !== this._reqId) {
        stream.getTracks().forEach((t) => {
          try { t.stop(); } catch { /* ignore */ }
        });
        this._lastReleasedAt = performance.now();
        return { aborted: true };
      }

      const track = stream.getVideoTracks()[0] || null;
      if (!track || track.readyState !== 'live') {
        stream.getTracks().forEach((t) => {
          try { t.stop(); } catch { /* ignore */ }
        });
        this._lastReleasedAt = performance.now();
        const err = new Error('Luồng camera không phản hồi');
        err.name = 'NotReadableError';
        throw err;
      }

      this._stream = stream;
      this._owner = owner;
      this._videoEl = videoEl || null;
      this._videoTrack = track;
      this._facing = facingMode;
      this._attachTrackListeners(track, owner);

      // Persist granted deviceId & track cold-start grant count for iOS permanent-permission tip
      const settings = track.getSettings?.() || {};
      if (settings.deviceId) saveDeviceId(facingMode, settings.deviceId);
      if (owner === 'camera' && !this._sessionGranted) {
        this._sessionGranted = true;
        recordColdGrant();
      }

      let autoplayBlocked = false;
      if (videoEl) {
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.setAttribute('playsinline', '');
        videoEl.setAttribute('webkit-playsinline', 'true');
        videoEl.srcObject = stream;
        try {
          await videoEl.play();
        } catch (err) {
          if (err?.name === 'NotAllowedError') {
            autoplayBlocked = true;
          }
        }
      }

      if (myReqId !== this._reqId) {
        this._stopCurrentImmediate(true);
        return { aborted: true };
      }

      const caps = track.getCapabilities?.() || {};
      this._emit({ type: 'acquired', owner, facingMode });
      return { aborted: false, reused: false, stream, track, caps, autoplayBlocked };
    };

    // Serialize acquire operations on the hardware queue so iOS WebKit never sees overlapping opens
    const task = this._queue.then(run, run);
    this._queue = task.then(() => {}, () => {});
    return task;
  }

  /**
   * Non-invasive microphone permission helper used when toggling the Mic switch.
   * Avoids opening/stopping a throwaway audio stream if permission is already 'granted'.
   */
  async requestMicPermissionOnce() {
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      if (navigator.permissions?.query) {
        const perm = await navigator.permissions.query({ name: 'microphone' });
        if (perm.state === 'granted') return true;
        if (perm.state === 'denied') return false;
      }
    } catch {
      // Safari does not support permissions.query('microphone'); fall through to one-shot prompt
    }
    let mic = null;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      return true;
    } catch {
      return false;
    } finally {
      this.releaseMicStream(mic);
    }
  }

  /**
   * Acquire an audio-only MediaStream strictly when recording video (hold-to-record).
   */
  async acquireMicStream() {
    if (!navigator.mediaDevices?.getUserMedia) return null;
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch {
      return null;
    }
  }

  releaseMicStream(micStream) {
    if (!micStream) return;
    try {
      micStream.getTracks().forEach((t) => {
        try { t.stop(); } catch { /* ignore */ }
      });
    } catch { /* ignore */ }
  }
}

export const cameraManager = new CameraManager();
