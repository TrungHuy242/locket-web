import { reportNetwork } from './lib/pwa.js';

// All network access goes through the same-origin backend. The browser never sees
// Locket/Firebase credentials: auth is an HttpOnly session cookie set by the server.

export class ApiError extends Error {
  constructor(message, status, body) {
    super(message);
    this.status = status;
    this.body = body || {};
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

async function request(method, path, body, { quiet401 = false } = {}) {
  const init = { method, credentials: 'same-origin', headers: { 'X-Locket-Client': 'web' } };
  if (body instanceof FormData) {
    init.body = body;
  } else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const maxAttempts = method === 'GET' ? 3 : 1;
  let res;
  let data = null;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      res = await fetch(path, init);
    } catch {
      if (attempt < maxAttempts - 1 && navigator.onLine) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        continue;
      }
      reportNetwork(false);
      throw new ApiError(navigator.onLine ? 'Mất kết nối tới máy chủ.' : 'Không có kết nối mạng.', 0);
    }
    data = null;
    try { data = await res.json(); } catch { /* empty or HTML gateway body */ }
    // Render/Cloudflare edge returns non-JSON 502/503/504 during container swaps: retry quietly
    const gatewayError = (res.status === 502 || res.status === 503 || res.status === 504) && !data;
    if (gatewayError) {
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }
      reportNetwork(false);
      throw new ApiError('Máy chủ đang khởi động lại. Đang thử kết nối lại…', 0);
    }
    break;
  }
  reportNetwork(true);
  if (!res.ok) {
    if (res.status === 401 && !quiet401) onUnauthorized();
    throw new ApiError(data?.error || `Lỗi ${res.status}`, res.status, data);
  }
  return data;
}

// Multipart upload with progress (fetch cannot report upload progress). Same errors as request().
function upload(path, form, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', path);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Locket-Client', 'web');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
    xhr.upload.onload = () => onProgress?.(1);
    xhr.onerror = () => {
      reportNetwork(false);
      reject(new ApiError(navigator.onLine ? 'Mất kết nối tới máy chủ.' : 'Không có kết nối mạng.', 0));
    };
    xhr.onload = () => {
      reportNetwork(true);
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch { /* empty body */ }
      if (xhr.status >= 200 && xhr.status < 300) { resolve(data); return; }
      if (xhr.status === 401) onUnauthorized();
      reject(new ApiError(data?.error || `Lỗi ${xhr.status}`, xhr.status, data));
    };
    xhr.send(form);
  });
}

const enc = encodeURIComponent;

export const api = {
  siteConfig: () => request('GET', '/api/site-config'),
  session: () => request('GET', '/api/session'),
  login: (email, password, inviteCode = '', { keepSession = false } = {}) => request(
    'POST',
    '/api/auth/login',
    {
      email,
      password,
      ...(inviteCode ? { inviteCode } : {}),
      ...(keepSession ? { keepSession: true } : {}),
    },
    { quiet401: true },
  ),
  logout: () => request('POST', '/api/auth/logout'),
  savedAccounts: () => request('GET', '/api/auth/accounts'),
  switchAccount: (uid) => request('POST', '/api/auth/switch', { uid }),
  removeSavedAccount: (uid) => request('DELETE', `/api/auth/accounts/${enc(uid)}`),

  me: (refresh = true) => request('GET', refresh ? '/api/me?refresh=true' : '/api/me'),
  restoreGoldPurchase: () => request('POST', '/api/me/gold/restore'),
  getPrefs: () => request('GET', '/api/me/prefs'),
  savePrefs: (patch) => request('PUT', '/api/me/prefs', patch),
  hideMoment: (momentId) => request('POST', '/api/me/hidden-moments', { momentId }),
  unhideMoment: (momentId) => request('DELETE', `/api/me/hidden-moments/${enc(momentId)}`),
  restoreStreak: (date = null) => request('POST', '/api/me/streak-restore', {
    ...(date ? { date } : {}),
    tz: -new Date().getTimezoneOffset(),
  }),
  updateName: (firstName, lastName) => request('PATCH', '/api/me', { firstName, lastName }),
  updateBirthdate: (birthdate) => request('PATCH', '/api/me/birthdate', { birthdate }),
  updateEmail: (email) => request('PATCH', '/api/me/email', { email }),
  syncGoldBadge: (enabled) => request('POST', '/api/me/badge', { enabled }),
  changePassword: (newPassword) => request('POST', '/api/me/password', { newPassword }),
  sendPasswordReset: () => request('POST', '/api/me/password-reset'),
  rollcall: (force = false) => request('GET', `/api/rollcall${force ? '?refresh=true' : ''}`),
  postRollcall: ({ image = null, momentId = '', caption = '' }) => {
    const form = new FormData();
    if (image) form.append('image', image, 'rollcall.jpg');
    if (momentId) form.append('momentId', momentId);
    if (caption) form.append('caption', caption);
    return request('POST', '/api/rollcall', form);
  },
  friendDistances: ({ lat, lon, share = true, city = '' }) => {
    const params = new URLSearchParams({ lat: String(lat), lon: String(lon), share: share ? 'true' : 'false' });
    if (city) params.set('city', city);
    return request('GET', `/api/friends/distances?${params}`);
  },
  serverFilters: () => request('GET', '/api/filters'),
  aiLook: async ({ imageBlob, image, prompt = '', lookId = '' }) => {
    const blob = imageBlob || image;
    if (!blob) throw new ApiError('Chưa có ảnh để biến hóa AI.', 422);
    const form = new FormData();
    form.append('image', blob, 'selfie.jpg');
    if (prompt) form.append('prompt', prompt);
    if (lookId) form.append('lookId', lookId);
    let res;
    try {
      res = await fetch('/api/tools/ai-look', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-Locket-Client': 'web' },
        body: form,
      });
    } catch {
      reportNetwork(false);
      throw new ApiError(navigator.onLine ? 'Mất kết nối tới máy chủ.' : 'Không có kết nối mạng.', 0);
    }
    reportNetwork(true);
    if (!res.ok) {
      let data = null;
      try { data = await res.json(); } catch { /* ignore */ }
      if (res.status === 401) onUnauthorized();
      throw new ApiError(data?.error || `Lỗi ${res.status}`, res.status, data);
    }
    return res.blob();
  },
  updateAvatar: (blob) => {
    const form = new FormData();
    form.append('image', blob, 'avatar.jpg');
    return request('POST', '/api/me/avatar', form);
  },
  setAppIcon: (iconId, pngBlob = null) => {
    const form = new FormData();
    form.append('icon_id', iconId || 'classic');
    if (pngBlob && iconId && iconId !== 'classic') {
      form.append('image', pngBlob, `${iconId}.png`);
    }
    return request('POST', '/api/me/app-icon', form);
  },
  setNotifications: (enabled) => request('POST', '/api/me/notifications', { enabled }),
  submitFeedback: ({ category = 'suggestion', title = '', message = '', meta = null }) => request(
    'POST',
    '/api/feedback',
    { category, title, message, meta },
  ),

  captions: () => request('GET', '/api/captions'),
  feed: ({ before, limit = 30, refresh = false } = {}) => request('GET',
    `/api/feed?limit=${limit}${before ? `&before=${enc(before)}` : ''}${refresh ? '&refresh=true' : ''}`),
  memories: ({ before, limit = 60, kind = 'all', author, q, year, month } = {}) => {
    const params = new URLSearchParams({ limit: String(limit), kind, tz: String(-new Date().getTimezoneOffset()) });
    if (before) params.set('before', before);
    if (author) params.set('author', author);
    if (q) params.set('q', q);
    if (year) params.set('year', String(year));
    if (year && month) params.set('month', String(month));
    return request('GET', `/api/memories?${params}`);
  },
  memoriesStats: () => request('GET', `/api/memories/stats?tz=${enc(-new Date().getTimezoneOffset())}`),
  exportMemories: async (ids) => {
    let res;
    try {
      res = await fetch('/api/memories/export', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Locket-Client': 'web' },
        body: JSON.stringify({ ids }),
      });
    } catch {
      reportNetwork(false);
      throw new ApiError(navigator.onLine ? 'Mất kết nối tới máy chủ.' : 'Không có kết nối mạng.', 0);
    }
    reportNetwork(true);
    if (!res.ok) {
      let data = null;
      try { data = await res.json(); } catch { /* ignore */ }
      if (res.status === 401) onUnauthorized();
      throw new ApiError(data?.error || `Lỗi ${res.status}`, res.status, data);
    }
    return res.blob();
  },
  exportFriendMemories: async (authorUid) => {
    let res;
    try {
      res = await fetch('/api/memories/export', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Locket-Client': 'web' },
        body: JSON.stringify({ author: authorUid }),
      });
    } catch {
      reportNetwork(false);
      throw new ApiError(navigator.onLine ? 'Mất kết nối tới máy chủ.' : 'Không có kết nối mạng.', 0);
    }
    reportNetwork(true);
    if (!res.ok) {
      let data = null;
      try { data = await res.json(); } catch { /* ignore */ }
      if (res.status === 401) onUnauthorized();
      throw new ApiError(data?.error || `Lỗi ${res.status}`, res.status, data);
    }
    return res.blob();
  },
  searchMusic: (q) => request('GET', `/api/tools/music?q=${enc(q)}`),
  trendingMusic: () => request('GET', '/api/tools/music/trending'),
  weather: ({ q, lat, lon } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (typeof lat === 'number' && typeof lon === 'number') {
      params.set('lat', String(lat));
      params.set('lon', String(lon));
    }
    return request('GET', `/api/tools/weather?${params}`);
  },
  places: ({ q, lat, lon } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (typeof lat === 'number' && typeof lon === 'number') {
      params.set('lat', String(lat));
      params.set('lon', String(lon));
    }
    return request('GET', `/api/tools/places?${params}`);
  },
  syncStatus: () => request('GET', '/api/sync/status'),
  syncNow: () => request('POST', '/api/sync/now'),
  getWallpaperToken: () => request('GET', '/api/me/wallpaper-token'),
  rotateWallpaperToken: () => request('POST', '/api/me/wallpaper-token'),
  listScheduled: () => request('GET', '/api/scheduled'),
  scheduleMoment: ({ image, sendAt, caption = '', preset = '', overlayMeta = null, recipients = [], isPrivate = false }) => {
    const form = new FormData();
    form.append('image', image, 'scheduled.jpg');
    form.append('sendAt', String(Math.round(sendAt)));
    form.append('caption', caption || '');
    form.append('preset', preset || '');
    if (overlayMeta) form.append('overlay_meta', JSON.stringify(overlayMeta));
    form.append('recipients', JSON.stringify(recipients || []));
    form.append('private', isPrivate ? 'true' : 'false');
    return upload('/api/scheduled', form);
  },
  cancelScheduled: (id) => request('DELETE', `/api/scheduled/${enc(id)}`),
  pushVapidKey: () => request('GET', '/api/push/vapid-key'),
  pushSubscribe: (subscription) => request('POST', '/api/push/subscribe', subscription),
  pushUnsubscribe: (endpoint = '') => request('POST', '/api/push/unsubscribe', { endpoint }),
  pushTest: () => request('POST', '/api/push/test'),
  postMoment: ({ image, video, caption, preset, overlayMeta, recipients, isPrivate = false, fromBooth = false, videoMirror = false, videoStart = 0, videoLength = 0, onProgress }) => {
    const form = new FormData();
    if (image) form.append('image', image, 'moment.jpg');
    if (video) {
      const ext = video.type.includes('mp4') ? 'mp4' : video.type.includes('quicktime') ? 'mov' : 'webm';
      form.append('video', video, `moment.${ext}`);
      form.append('video_mirror', videoMirror ? 'true' : 'false');
      form.append('video_start', String(Math.max(0, videoStart || 0)));
      form.append('video_length', String(Math.max(0, videoLength || 0)));
    }
    form.append('caption', caption || '');
    form.append('preset', preset || '');
    if (overlayMeta) form.append('overlay_meta', JSON.stringify(overlayMeta));
    form.append('recipients', JSON.stringify(recipients || []));
    form.append('private', isPrivate ? 'true' : 'false');
    if (fromBooth) form.append('from_booth', 'true');
    return upload('/api/moments', form, onProgress);
  },
  suggestCaption: (imageBlob) => {
    const form = new FormData();
    form.append('image', imageBlob, 'frame.jpg');
    return request('POST', '/api/tools/suggest-caption', form);
  },
  deleteMoment: (id) => request('DELETE', `/api/moments/${enc(id)}`),
  react: (id, emoji) => request('POST', `/api/moments/${enc(id)}/react`, { emoji }),
  markViewed: (id) => request('POST', `/api/moments/${enc(id)}/view`),
  activity: (id) => request('GET', `/api/moments/${enc(id)}/activity`),
  moment: (id) => request('GET', `/api/moments/${enc(id)}`),
  notifications: (refresh = false) => request('GET', `/api/notifications${refresh ? '?refresh=true' : ''}`),
  markNotifications: (ids, all = false) => request('POST', '/api/notifications/read', { ids: ids || [], all }),
  comments: (id) => request('GET', `/api/moments/${enc(id)}/comments`),
  addComment: (id, text, to) => request('POST', `/api/moments/${enc(id)}/comments`, { text, to: to || null }),

  friends: () => request('GET', '/api/friends'),
  lookup: (username) => request('GET', `/api/friends/lookup?username=${enc(username)}`),
  sendRequest: (uid) => request('POST', '/api/friends/requests', { uid }),
  acceptRequest: (uid) => request('POST', `/api/friends/${enc(uid)}/accept`),
  removeFriend: (uid) => request('DELETE', `/api/friends/${enc(uid)}`),
  block: (uid) => request('POST', `/api/friends/${enc(uid)}/block`),
  unblock: (uid) => request('POST', `/api/friends/${enc(uid)}/unblock`),
  declineRequest: (uid) => request('POST', `/api/friends/${enc(uid)}/decline`),
  cancelRequest: (uid) => request('POST', `/api/friends/${enc(uid)}/cancel`),
  friendProfile: (uid) => request('GET', `/api/friends/${enc(uid)}/profile`),

  conversations: () => request('GET', '/api/conversations'),
  messages: (peerUid, limit = 50, before) => request('GET', `/api/chats/${enc(peerUid)}?limit=${limit}${before ? `&before=${before}` : ''}`),
  sendMessage: (peerUid, text, momentId) => request('POST', `/api/chats/${enc(peerUid)}`, { text, momentId: momentId || null }),
  markRead: (peerUid, conversationId, receipt) => request('POST', `/api/chats/${enc(peerUid)}/read`, { conversationId, receipt }),
  reactMessage: (cid, mid, emoji) => request('PUT', `/api/conversations/${enc(cid)}/messages/${enc(mid)}/reaction`, { emoji }),
  deleteMessage: (cid, mid) => request('DELETE', `/api/conversations/${enc(cid)}/messages/${enc(mid)}`),

  admin: {
    authStatus: () => request('GET', '/api/admin/auth/status'),
    login: (password) => request('POST', '/api/admin/auth/login', { password }, { quiet401: true }),
    logout: () => request('POST', '/api/admin/auth/logout'),
    overview: () => request('GET', '/api/admin/overview'),
    users: ({ q = '', filter = 'all', sort = 'recent' } = {}) => {
      const params = new URLSearchParams({ filter, sort });
      if (q) params.set('q', q);
      return request('GET', `/api/admin/users?${params}`);
    },
    userDetail: (uid) => request('GET', `/api/admin/users/${enc(uid)}`),
    saveUserNote: (uid, note) => request('PUT', `/api/admin/users/${enc(uid)}/note`, { note }),
    toggleUserWhitelist: (uid, enabled) => request('POST', `/api/admin/users/${enc(uid)}/whitelist`, { enabled }),
    toggleUserGold: (uid, enabled, note = '') => request('POST', `/api/admin/users/${enc(uid)}/gold`, { enabled, note }),
    banUser: (uid, reason = '') => request('POST', `/api/admin/users/${enc(uid)}/ban`, { reason }),
    unbanUser: (uid) => request('POST', `/api/admin/users/${enc(uid)}/unban`),
    kickUser: (uid) => request('POST', `/api/admin/users/${enc(uid)}/kick`),
    kickAll: () => request('POST', '/api/admin/sessions/kick-all'),
    feedback: ({ status = 'all', category = 'all', q = '' } = {}) => {
      const params = new URLSearchParams({ status, category });
      if (q) params.set('q', q);
      return request('GET', `/api/admin/feedback?${params}`);
    },
    updateFeedback: (fid, patch) => request('PATCH', `/api/admin/feedback/${enc(fid)}`, patch),
    deleteFeedback: (fid) => request('DELETE', `/api/admin/feedback/${enc(fid)}`),
    getConfig: () => request('GET', '/api/admin/config'),
    saveConfig: (patch) => request('PUT', '/api/admin/config', patch),
    getAiConfig: () => request('GET', '/api/admin/ai-config'),
    saveAiConfig: (patch) => request('PUT', '/api/admin/ai-config', patch),
    getAccess: () => request('GET', '/api/admin/access'),
    saveAccess: (patch) => request('PUT', '/api/admin/access', patch),
    createInvite: ({ label = '', maxUses = 5, expiresDays = 0 }) => request('POST', '/api/admin/invites', { label, maxUses, expiresDays }),
    revokeInvite: (code) => request('DELETE', `/api/admin/invites/${enc(code)}`),
    clearCache: (target = 'all') => request('POST', '/api/admin/ops/clear-cache', { target }),
    pruneSessions: () => request('POST', '/api/admin/ops/prune-sessions'),
    syncNow: () => request('POST', '/api/admin/ops/sync-now'),
    diagnostics: () => request('POST', '/api/admin/ops/diagnostics'),
    logs: () => request('GET', '/api/admin/logs'),
  },
};
