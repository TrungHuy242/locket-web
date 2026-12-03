// IndexedDB-backed Optimistic Upload Outbox + Instant Boot Account Snapshots.
// Keeps unsent moments (image/video/voice Blobs) across reloads or offline drops, auto-flushes
// when the browser regains connectivity, and stores per-account Feed/Friends/Chats snapshots
// so cold-starting while Render wakes up renders cached content in < 150ms.
import { api } from '../api.js';
import { createStore } from './createStore.js';

const DB_NAME = 'locket-web-v2';
const DB_VERSION = 1;
const STORE_OUTBOX = 'outbox';
const STORE_SNAPSHOTS = 'snapshots';
const LAST_BOOT_KEY = 'locket.lastBootUser.v1';

let dbPromise = null;

function openDB() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'uid' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet(storeName, key) {
  const db = await openDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAll(storeName) {
  const db = await openDB();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbPut(storeName, value) {
  const db = await openDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDelete(storeName, key) {
  const db = await openDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/* ============================================================================
   INSTANT CACHED BOOT SNAPSHOTS (PER ACCOUNT UID)
   ============================================================================ */

export function readBootUser() {
  try {
    const raw = JSON.parse(localStorage.getItem(LAST_BOOT_KEY) || 'null');
    if (raw && raw.user?.uid) return raw;
  } catch { /* ignore */ }
  return null;
}

export function writeBootUser(session) {
  if (!session?.user?.uid) return;
  try {
    localStorage.setItem(LAST_BOOT_KEY, JSON.stringify({
      uid: session.user.uid,
      user: session.user,
      isAdmin: !!session.isAdmin,
      savedAt: Date.now(),
    }));
  } catch { /* ignore */ }
}

export function clearBootUser() {
  try { localStorage.removeItem(LAST_BOOT_KEY); } catch { /* ignore */ }
}

export async function readAccountSnapshot(uid) {
  if (!uid) return null;
  return idbGet(STORE_SNAPSHOTS, uid);
}

export async function saveAccountSnapshot(uid, patch) {
  if (!uid || !patch) return;
  const prev = (await idbGet(STORE_SNAPSHOTS, uid)) || { uid };
  const next = { ...prev, ...patch, uid, savedAt: Date.now() };
  if (Array.isArray(next.moments)) next.moments = next.moments.filter((m) => m && !m.optimistic).slice(0, 40);
  if (Array.isArray(next.conversations)) next.conversations = next.conversations.slice(0, 40);
  await idbPut(STORE_SNAPSHOTS, next);
}

export async function clearAccountSnapshot(uid) {
  if (!uid) return;
  await idbDelete(STORE_SNAPSHOTS, uid);
}

/* ============================================================================
   OPTIMISTIC UI & OFFLINE OUTBOX
   ============================================================================ */

export const outboxStore = createStore({
  items: [], // [{ id, uid, status, progress, error, createdAt, previewUrl, tempMoment, payload }]
});

const inflightIds = new Set();
let postedHandler = () => {};
let errorHandler = () => {};

export function registerOutboxPostedHandler(fn) {
  postedHandler = typeof fn === 'function' ? fn : () => {};
}

export function registerOutboxErrorHandler(fn) {
  errorHandler = typeof fn === 'function' ? fn : () => {};
}

function makeTempMoment(id, user, previewUrl, payload, status, createdAt) {
  const safeUser = user || { uid: payload.uid || 'me', name: 'Bạn', firstName: 'Bạn', avatar: null };
  return {
    id,
    optimistic: true,
    outboxStatus: status,
    mine: true,
    user: safeUser,
    image: previewUrl || '',
    video: null,
    caption: payload.caption || '',
    overlay: payload.caption ? { type: payload.preset || 'standard', text: payload.caption } : null,
    createdAt,
    commentCount: 0,
  };
}

function isNetworkOrWakeError(err) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const st = err?.status;
  return st === 0 || st === 502 || st === 503 || st === 504;
}

function updateItem(id, patch) {
  outboxStore.set((s) => ({
    items: s.items.map((it) => {
      if (it.id !== id) return it;
      const next = { ...it, ...patch };
      if (patch.status && next.tempMoment) {
        next.tempMoment = { ...next.tempMoment, outboxStatus: patch.status };
      }
      return next;
    }),
  }));
}

function removeItem(id) {
  outboxStore.set((s) => {
    const target = s.items.find((it) => it.id === id);
    if (target?.previewUrl) {
      try { URL.revokeObjectURL(target.previewUrl); } catch { /* ignore */ }
    }
    return { items: s.items.filter((it) => it.id !== id) };
  });
}

export async function sendOutboxItem(id) {
  if (inflightIds.has(id)) return false;
  const item = outboxStore.get().items.find((it) => it.id === id);
  if (!item) return false;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    updateItem(id, { status: 'queued', progress: 0, error: 'Ngoại tuyến · Tự gửi khi có mạng' });
    return false;
  }

  inflightIds.add(id);
  updateItem(id, { status: 'uploading', progress: 0.04, error: '' });

  try {
    const p = item.payload;
    const moment = await api.postMoment({
      image: p.image,
      video: p.video,
      videoStart: p.videoStart || 0,
      videoLength: p.videoLength || 0,
      caption: p.caption || '',
      preset: p.preset || '',
      overlayMeta: p.overlayMeta || null,
      isPrivate: !!p.isPrivate,
      recipients: p.recipients || [],
      fromBooth: !!p.fromBooth,
      videoMirror: !!p.videoMirror,
      onProgress: (frac) => {
        if (frac >= 1) updateItem(id, { status: 'processing', progress: 1 });
        else updateItem(id, { status: 'uploading', progress: Math.max(0.05, frac) });
      },
    });
    await idbDelete(STORE_OUTBOX, id);
    removeItem(id);
    postedHandler(moment, id);
    return true;
  } catch (err) {
    if (isNetworkOrWakeError(err)) {
      updateItem(id, {
        status: 'queued',
        progress: 0,
        error: 'Mất kết nối · Đã lưu, sẽ tự gửi khi có mạng',
      });
    } else {
      const msg = err?.message || 'Không gửi được khoảnh khắc';
      await idbDelete(STORE_OUTBOX, id);
      removeItem(id);
      errorHandler(msg, id);
    }
    return false;
  } finally {
    inflightIds.delete(id);
  }
}

/**
 * Persist a new moment payload to IndexedDB Outbox, immediately insert its optimistic
 * preview into `outboxStore` (0ms UI feedback), and upload it in the background.
 */
export async function enqueueOptimisticMoment(payload, user) {
  const uid = user?.uid || payload.uid || 'me';
  const id = `out-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = Date.now();
  const previewBlob = payload.image || null;
  const previewUrl = previewBlob ? URL.createObjectURL(previewBlob) : '';
  const initialStatus = (typeof navigator !== 'undefined' && !navigator.onLine) ? 'queued' : 'uploading';

  const record = {
    id,
    uid,
    createdAt,
    payload: {
      image: payload.image || null,
      video: payload.video || null,
      videoStart: payload.videoStart || 0,
      videoLength: payload.videoLength || 0,
      videoMirror: !!payload.videoMirror,
      caption: payload.caption || '',
      preset: payload.preset || '',
      overlayMeta: payload.overlayMeta || null,
      isPrivate: !!payload.isPrivate,
      recipients: Array.isArray(payload.recipients) ? payload.recipients : [],
      fromBooth: !!payload.fromBooth,
    },
  };

  // Persist to IndexedDB asynchronously (don't block the 0ms preview close!)
  idbPut(STORE_OUTBOX, record).catch(() => {});

  const item = {
    id,
    uid,
    createdAt,
    status: initialStatus,
    progress: initialStatus === 'uploading' ? 0.04 : 0,
    error: initialStatus === 'queued' ? 'Ngoại tuyến · Tự gửi khi có mạng' : '',
    previewUrl,
    tempMoment: makeTempMoment(id, user, previewUrl, record.payload, initialStatus, createdAt),
    payload: record.payload,
  };

  outboxStore.set((s) => ({ items: [item, ...s.items] }));

  if (initialStatus === 'uploading') {
    setTimeout(() => { sendOutboxItem(id); }, 0);
  }
  return id;
}

export async function hydrateOutboxForUser(uid, user) {
  if (!uid) return;
  const rows = await idbGetAll(STORE_OUTBOX);
  const mine = rows
    .filter((r) => r && r.uid === uid && r.id && r.payload)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  if (!mine.length) return;

  const existing = new Set(outboxStore.get().items.map((it) => it.id));
  const added = [];
  for (const r of mine) {
    if (existing.has(r.id)) continue;
    const previewUrl = r.payload.image ? URL.createObjectURL(r.payload.image) : '';
    added.push({
      id: r.id,
      uid: r.uid,
      createdAt: r.createdAt || Date.now(),
      status: 'queued',
      progress: 0,
      error: 'Đang chờ gửi bù…',
      previewUrl,
      tempMoment: makeTempMoment(r.id, user, previewUrl, r.payload, 'queued', r.createdAt || Date.now()),
      payload: r.payload,
    });
  }
  if (added.length) {
    outboxStore.set((s) => ({ items: [...added, ...s.items] }));
  }
  if (typeof navigator === 'undefined' || navigator.onLine) {
    flushPendingOutbox(uid);
  }
}

export async function flushPendingOutbox(uid) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const targets = outboxStore.get().items.filter(
    (it) => (!uid || it.uid === uid) && it.status === 'queued' && !inflightIds.has(it.id),
  );
  for (const item of targets) {
    await sendOutboxItem(item.id);
  }
}

export async function discardOutboxItem(id) {
  await idbDelete(STORE_OUTBOX, id);
  removeItem(id);
}
