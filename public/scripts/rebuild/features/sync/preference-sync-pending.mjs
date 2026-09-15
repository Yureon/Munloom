import { loadLocal, removeLocal, saveLocal } from '../../core/storage.mjs';

export const PREFERENCE_SYNC_PENDING_PASS = 'v753-preference-sync-pending-pass';
export const PREFERENCE_SYNC_PENDING_STATUS_PASS = 'v767-preference-sync-pending-status-pass';
export const PREFERENCE_SYNC_PENDING_EVENT = 'txt-reader:preference-sync-pending';
export const PREFERENCE_SYNC_PENDING_STORAGE_KEY = 'preferenceSyncPending.v753';

function plainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function cleanViewerPrefs(value = {}) {
  if (!plainObject(value)) return {};
  const out = {};
  let count = 0;
  for (const [key, item] of Object.entries(value)) {
    if (!key || key === '__proto__' || key === 'prototype' || key === 'constructor') continue;
    out[key] = item;
    count += 1;
    if (count >= 128) break;
  }
  return out;
}


function pendingState(viewerPrefs = {}, updatedAt = 0) {
  const clean = cleanViewerPrefs(viewerPrefs);
  return {
    viewerPrefs:clean,
    count:Object.keys(clean).length,
    updatedAt:Math.max(0, Number(updatedAt) || 0),
    pass:PREFERENCE_SYNC_PENDING_STATUS_PASS
  };
}

function emitPendingPreferenceSync(state) {
  const detail = pendingState(state?.viewerPrefs, state?.updatedAt);
  try {
    if (typeof globalThis?.dispatchEvent === 'function' && typeof globalThis?.CustomEvent === 'function') {
      globalThis.dispatchEvent(new globalThis.CustomEvent(PREFERENCE_SYNC_PENDING_EVENT, { detail }));
    }
  } catch {}
  return detail;
}

export function getPendingPreferenceSyncStatus() {
  const current = readPendingPreferenceSync();
  return pendingState(current.viewerPrefs, current.updatedAt);
}

export function readPendingPreferenceSync() {
  const raw = loadLocal(PREFERENCE_SYNC_PENDING_STORAGE_KEY, {});
  const viewerPrefs = cleanViewerPrefs(raw?.viewerPrefs);
  return {
    viewerPrefs,
    updatedAt:Math.max(0, Number(raw?.updatedAt) || 0),
    pass:PREFERENCE_SYNC_PENDING_PASS
  };
}

export function recordPendingViewerPrefs(patch = {}) {
  const delta = cleanViewerPrefs(patch);
  if (!Object.keys(delta).length) return readPendingPreferenceSync();
  const current = readPendingPreferenceSync();
  const next = {
    viewerPrefs:{ ...current.viewerPrefs, ...delta },
    updatedAt:Date.now(),
    pass:PREFERENCE_SYNC_PENDING_PASS
  };
  saveLocal(PREFERENCE_SYNC_PENDING_STORAGE_KEY, next);
  emitPendingPreferenceSync(next);
  return next;
}

export function clearPendingViewerPrefsIfMatched(sentPatch = {}) {
  const sent = cleanViewerPrefs(sentPatch);
  const current = readPendingPreferenceSync();
  if (!Object.keys(sent).length || !Object.keys(current.viewerPrefs).length) return current;
  const nextPrefs = { ...current.viewerPrefs };
  for (const [key, value] of Object.entries(sent)) {
    if (!Object.prototype.hasOwnProperty.call(nextPrefs, key)) continue;
    try {
      if (JSON.stringify(nextPrefs[key]) === JSON.stringify(value)) delete nextPrefs[key];
    } catch {
      if (Object.is(nextPrefs[key], value)) delete nextPrefs[key];
    }
  }
  if (!Object.keys(nextPrefs).length) {
    removeLocal(PREFERENCE_SYNC_PENDING_STORAGE_KEY);
    const empty = { viewerPrefs:{}, updatedAt:0, pass:PREFERENCE_SYNC_PENDING_PASS };
    emitPendingPreferenceSync(empty);
    return empty;
  }
  const next = { viewerPrefs:nextPrefs, updatedAt:current.updatedAt || Date.now(), pass:PREFERENCE_SYNC_PENDING_PASS };
  saveLocal(PREFERENCE_SYNC_PENDING_STORAGE_KEY, next);
  emitPendingPreferenceSync(next);
  return next;
}

export function overlayPendingViewerPrefs(prefs = {}, pending = readPendingPreferenceSync()) {
  const base = plainObject(prefs) ? prefs : {};
  const viewerPrefs = cleanViewerPrefs(pending?.viewerPrefs);
  return Object.keys(viewerPrefs).length ? { ...base, ...viewerPrefs } : base;
}
