// Formatting helpers shared by every screen.

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const isDesktop = () => window.matchMedia('(min-width: 769px)').matches;

const DIRECT_MEDIA_HOSTS = new Set([
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
  'cdn.locketcamera.com',
  'locket-img.appspot.com',
  'lh3.googleusercontent.com',
]);

function isDirectCdnUrl(raw) {
  if (!raw || typeof raw !== 'string' || !raw.startsWith('https://')) return false;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return DIRECT_MEDIA_HOSTS.has(host) || host.endsWith('.locketcamera.com') || host.endsWith('.locket.cam');
  } catch {
    return false;
  }
}

export function extractRawMediaUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('https://')) return url;
  if (url.startsWith('/api/media?') || url.startsWith('/api/thumb?')) {
    try {
      const u = new URL(url, window.location.origin).searchParams.get('u');
      return u || '';
    } catch {
      return '';
    }
  }
  return '';
}

// Resolve direct Locket / Firebase CDN URL for full-screen Feed photos (<200ms), bypassing Render proxy.
export function directImageUrl(momentOrUrl) {
  if (!momentOrUrl) return '';
  if (typeof momentOrUrl === 'object') {
    const raw = momentOrUrl.rawImage || extractRawMediaUrl(momentOrUrl.image);
    if (isDirectCdnUrl(raw)) return raw;
    return momentOrUrl.image || '';
  }
  const raw = extractRawMediaUrl(momentOrUrl);
  return isDirectCdnUrl(raw) ? raw : momentOrUrl;
}

export function directVideoUrl(momentOrUrl) {
  if (!momentOrUrl) return '';
  if (typeof momentOrUrl === 'object') {
    const raw = momentOrUrl.rawVideo || extractRawMediaUrl(momentOrUrl.video);
    if (isDirectCdnUrl(raw)) return raw;
    return momentOrUrl.video || '';
  }
  const raw = extractRawMediaUrl(momentOrUrl);
  return isDirectCdnUrl(raw) ? raw : momentOrUrl;
}

// Downscaled WebP thumbnail via dedicated /api/thumb (only 128 or 360 to hit disk cache 100%).
export const thumb = (url, w = 360) => {
  if (!url || typeof url !== 'string') return url;
  const width = w <= 192 ? 128 : 360;
  const raw = extractRawMediaUrl(url);
  if (raw && raw.startsWith('https://')) {
    return `/api/thumb?u=${encodeURIComponent(raw)}&w=${width}`;
  }
  if (url.startsWith('/api/media?')) return `${url}&w=${width}`;
  return url;
};

// Lightweight GPU-decoded image LRU cache so swiping to prefetched moments paints at 0ms fade delay.
const DECODED_MAX = 60;
const _decodedCache = new Map();
const _inflightDecode = new Map();

export const isImageDecoded = (url) => !!url && _decodedCache.has(url);

export function markImageDecoded(url, imgEl = null) {
  if (!url) return;
  if (_decodedCache.has(url)) _decodedCache.delete(url);
  _decodedCache.set(url, imgEl || true);
  if (_decodedCache.size > DECODED_MAX) {
    const oldest = _decodedCache.keys().next().value;
    if (oldest) _decodedCache.delete(oldest);
  }
}

export function prefetchAndDecodeImage(url) {
  if (!url || _decodedCache.has(url)) return Promise.resolve(true);
  if (_inflightDecode.has(url)) return _inflightDecode.get(url);

  const task = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    const done = (ok) => {
      _inflightDecode.delete(url);
      if (ok) markImageDecoded(url, img);
      resolve(ok);
    };
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => done(true)).catch(() => done(true));
      } else {
        done(true);
      }
    };
    img.onerror = () => done(false);
    img.src = url;
  });

  _inflightDecode.set(url, task);
  return task;
}

export function initials(user) {
  const a = (user?.firstName || user?.name || user?.username || '?').trim();
  const b = (user?.lastName || '').trim();
  return ((a[0] || '?') + (b[0] || '')).toUpperCase();
}

// Compact relative time, the way the Locket feed prints it.
export function ago(ms) {
  if (!ms) return '';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'vừa xong';
  if (s < 3600) return `${Math.floor(s / 60)}ph`;
  if (s < 86400) return `${Math.floor(s / 3600)}g`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}ng`;
  const d = new Date(ms);
  const year = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${d.getDate()} thg ${d.getMonth() + 1}${year}`;
}

export function clock(ms) {
  const d = new Date(ms);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function fullDate(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  return `${clock(ms)} · ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

export const fmtDuration = (sec) => {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const s = Math.max(1, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const HEX = /^#[0-9a-f]{3,8}$/i;
export const safeColor = (c, fallback = '') => (typeof c === 'string' && HEX.test(c) ? c : fallback);
const PROXIED = /^\/api\/media\?u=[A-Za-z0-9%._~-]+(&w=\d+)?$/;

// Inline style for a caption pill, built only from validated hex colours and proxied image URLs.
export function overlayStyle(overlay) {
  if (!overlay) return undefined;
  const colors = (overlay.colors || []).map((c) => safeColor(c)).filter(Boolean);
  const layers = [];
  if (overlay.bgImage && PROXIED.test(overlay.bgImage)) layers.push(`url(${overlay.bgImage}) center/cover`);
  if (colors.length === 1) layers.push(colors[0]);
  if (colors.length > 1) layers.push(`linear-gradient(180deg,${colors.join(',')})`);
  const style = {};
  if (layers.length) style.background = layers.join(',');
  const text = safeColor(overlay.textColor);
  if (text) style.color = text;
  const lines = Number(overlay.maxLines);
  if (lines >= 1 && lines <= 8) style['--lines'] = Math.floor(lines);
  return style;
}

export const isColored = (overlay) => !!overlay && ((overlay.colors || []).some((c) => safeColor(c)) || !!overlay.bgImage);

export const vibrate = (pattern) => {
  try { navigator.vibrate?.(pattern); } catch { /* not allowed before a user gesture */ }
};

export function downloadBlob(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
