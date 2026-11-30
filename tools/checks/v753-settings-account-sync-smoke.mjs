#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

class MemoryStorage {
  constructor(){ this.map = new Map(); }
  get length(){ return this.map.size; }
  key(i){ return Array.from(this.map.keys())[i] ?? null; }
  getItem(k){ return this.map.has(String(k)) ? this.map.get(String(k)) : null; }
  setItem(k,v){ this.map.set(String(k), String(v)); }
  removeItem(k){ this.map.delete(String(k)); }
  clear(){ this.map.clear(); }
}
globalThis.localStorage = new MemoryStorage();
if (!globalThis.navigator) Object.defineProperty(globalThis, 'navigator', { value:{ userAgent:'Node.js v753 smoke' }, configurable:true });

const storage = await import('../../public/scripts/rebuild/core/storage.mjs');
const pending = await import('../../public/scripts/rebuild/features/sync/preference-sync-pending.mjs');
const periodic = await import('../../public/scripts/rebuild/features/sync/periodic-state-push.mjs');
const preferenceChanges = await import('../../public/scripts/rebuild/features/sync/preference-change-sync.mjs');

// Local browser cache is user-scoped: one account cannot see another account's reader preferences.
storage.setStorageScope('Alice@example.com');
storage.saveLocal('prefs', { brightness:73, readerFontSize:21, lineHeight:2.3 });
assert.equal(storage.loadLocal('prefs', {}).brightness, 73);
storage.setStorageScope('Bob@example.com');
assert.equal(storage.loadLocal('prefs', {}).brightness, undefined, 'Bob must not inherit Alice local prefs');
storage.saveLocal('prefs', { brightness:112 });
storage.setStorageScope('Alice@example.com');
assert.equal(storage.loadLocal('prefs', {}).brightness, 73, 'Alice local prefs must remain isolated');

// Failed/unfinished shared writes survive reload within the same account and do not leak to another account.
pending.recordPendingViewerPrefs({ brightness:74, width:760 });
assert.deepEqual(pending.readPendingPreferenceSync().viewerPrefs, { brightness:74, width:760 });
storage.setStorageScope('Bob@example.com');
assert.deepEqual(pending.readPendingPreferenceSync().viewerPrefs, {});
storage.setStorageScope('Alice@example.com');
assert.equal(pending.overlayPendingViewerPrefs({ brightness:100, width:700 }).brightness, 74, 'pending local edit must beat stale server brightness');
pending.clearPendingViewerPrefsIfMatched({ brightness:74 });
assert.deepEqual(pending.readPendingPreferenceSync().viewerPrefs, { width:760 });

// Brightness is a shared (cross-device) preference, while explicitly device-only settings stay device scoped.
const split = periodic.splitPreferencesForSync({ brightness:73, readerFontSize:21, textSelectionMode:true, libraryVirtualRenderer:false, readerCache:false, settingsMainTab:'reader', fontFamilyDevice:'system-ui' });
assert.equal(split.sharedPrefs.brightness, 73);
assert.equal(split.sharedPrefs.readerFontSize, 21);
assert.equal(split.sharedPrefs.textSelectionMode, true);
assert.equal(split.sharedPrefs.libraryVirtualRenderer, false);
assert.equal(split.sharedPrefs.readerCache, false);
assert.equal(split.devicePrefs.settingsMainTab, 'reader');
assert.equal(split.devicePrefs.fontFamilyDevice, 'system-ui');

// Runtime change tracking sends only changed shared keys and leaves stale device snapshots out of periodic writes.
storage.setStorageScope('sync-user');
localStorage.removeItem(storage.getScopedStorageKey(pending.PREFERENCE_SYNC_PENDING_STORAGE_KEY));
const writes = [];
const syncApp = {
  state:{ prefs:{ brightness:100, themeMode:'light', readerFontSize:18, settingsMainTab:'general' }, deviceId:'device_sync_12345678', deviceName:'Device A', collapsedFolders:new Set(), shared:{ viewerPrefs:{} }, sharedConfirmed:{ viewerPrefs:{} }, sharedPendingPatches:[], sharedVersion:0 },
  api:{ async putShared(payload){ writes.push(payload); return { success:true, sharedVersion:(syncApp.state.sharedVersion||0)+1, shared:{ viewerPrefs:{ ...(syncApp.state.sharedConfirmed?.viewerPrefs || {}), ...(payload.viewerPrefs || {}) } } }; } }
};
assert.equal(preferenceChanges.observeSharedPreferenceChanges(syncApp).changed, false, 'first observation must establish a baseline without uploading a full snapshot');
syncApp.state.prefs.brightness = 76;
syncApp.state.prefs.themeMode = 'dark';
const changed = preferenceChanges.observeSharedPreferenceChanges(syncApp);
assert.deepEqual(changed.patch, { brightness:76, themeMode:'dark' });
assert.deepEqual(pending.readPendingPreferenceSync().viewerPrefs, { brightness:76, themeMode:'dark' });
const pendingEnvelope = periodic.buildPeriodicSyncEnvelope(syncApp);
assert.deepEqual(pendingEnvelope.shared?.viewerPrefs, { brightness:76, themeMode:'dark' }, 'periodic sync must retry only unsent deltas');
await preferenceChanges.flushSharedPreferenceChanges(syncApp);
assert.equal(writes.length, 1);
assert.deepEqual(writes[0].viewerPrefs, { brightness:76, themeMode:'dark' });
assert.deepEqual(pending.readPendingPreferenceSync().viewerPrefs, {});
assert.equal(periodic.buildPeriodicSyncEnvelope(syncApp).shared, null, 'periodic sync must not resend the full local shared preference snapshot');

// Server normalization must retain every shared preference that used to be silently dropped.
const { normalizeViewerPrefs } = require('../../server/services/state-normalizer-theme');
const normalized = normalizeViewerPrefs({ brightness:73, textSelectionMode:true, libraryVirtualRenderer:false, readerCache:false });
assert.deepEqual(normalized, { brightness:73, textSelectionMode:true, libraryVirtualRenderer:false, readerCache:false });

// The same user state is shared across devices, but remains namespaced away from other user IDs.
const { createUserStateServiceManager } = require('../../server/services/user-state-service');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'v753-user-state-'));
const manager = createUserStateServiceManager({ userDataDir:temp, logger:{ info(){}, warn(){}, error(){} } });
try {
  const aliceWriter = manager.getForUserId('Alice@example.com');
  const saved = aliceWriter.saveSharedState({ viewerPrefs:{ brightness:73, readerFontSize:21, textSelectionMode:true, libraryVirtualRenderer:false, readerCache:false }, updatedAt:Date.now(), syncVersion:0 });
  assert.equal(saved.shared.viewerPrefs.brightness, 73);
  const reqA = { get(name){ return String(name).toLowerCase() === 'x-device-id' ? 'device_A_12345678' : ''; } };
  const reqB = { get(name){ return String(name).toLowerCase() === 'x-device-id' ? 'device_B_12345678' : ''; } };
  assert.equal(aliceWriter.getUserStateResponse(reqA).shared.viewerPrefs.brightness, 73);
  assert.equal(manager.getForUserId('ALICE@example.com').getUserStateResponse(reqB).shared.viewerPrefs.brightness, 73, 'same normalized user ID must restore brightness on another device');
  const bob = manager.getForUserId('bob@example.com').getUserStateResponse(reqB);
  assert.notEqual(bob.shared.viewerPrefs.brightness, 73, 'different user ID must not inherit Alice brightness');
  await manager.closeAll();
} finally {
  fs.rmSync(temp, { recursive:true, force:true });
}

// Static guards: direct appearance controls save promptly and first-paint bootstrap restores brightness.
const appearance = fs.readFileSync(path.join(root, 'public/scripts/rebuild/features/settings/appearance.mjs'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'public/scripts/theme-boot.js'), 'utf8');
const hydration = fs.readFileSync(path.join(root, 'public/scripts/rebuild/features/sync/server-state-hydration.mjs'), 'utf8');
assert.match(appearance, /brightnessRange/, 'brightness control must remain wired to preferences');
assert.match(appearance, /observeSharedPreferenceChanges/, 'all applyPrefs changes must enter delta sync tracking');
assert.match(appearance, /flushSharedPreferenceChanges/, 'explicit change boundaries must flush pending preference deltas');
assert.match(boot, /--brightness/, 'first paint must restore brightness before full app boot');
assert.match(hydration, /overlayPendingViewerPrefs/, 'server hydration must preserve newer pending local preferences');
assert.match(hydration, /putSharedPatch/, 'pending preferences must replay to server after hydration');

console.log(JSON.stringify({ ok:true, pass:'v753-settings-account-cross-device-pass', localScope:true, crossDevice:true, brightness:true, pendingReplay:true }, null, 2));
