#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

class MemoryStorage {
  constructor(){ this.map = new Map(); }
  get length(){ return this.map.size; }
  key(index){ return Array.from(this.map.keys())[index] ?? null; }
  getItem(key){ return this.map.has(String(key)) ? this.map.get(String(key)) : null; }
  setItem(key,value){ this.map.set(String(key), String(value)); }
  removeItem(key){ this.map.delete(String(key)); }
  clear(){ this.map.clear(); }
}
globalThis.localStorage = new MemoryStorage();
if (!globalThis.navigator) Object.defineProperty(globalThis, 'navigator', { value:{ userAgent:'Node.js v767 smoke' }, configurable:true });

const storage = await import('../../public/scripts/rebuild/core/storage.mjs');
const pending = await import('../../public/scripts/rebuild/features/sync/preference-sync-pending.mjs');
const changes = await import('../../public/scripts/rebuild/features/sync/preference-change-sync.mjs');
storage.setStorageScope('v767-sync-user');

pending.recordPendingViewerPrefs({ brightness:77, width:780 });
assert.equal(pending.getPendingPreferenceSyncStatus().count, 2);
let calls = 0;
const app = {
  state:{ shared:{ viewerPrefs:{} }, sharedConfirmed:{ viewerPrefs:{} }, sharedPendingPatches:[], sharedVersion:0, prefs:{} },
  api:{ async putShared(){ calls += 1; throw new Error('offline'); } }
};
const failed = await changes.retryPendingPreferenceSync(app);
assert.equal(calls, 3, 'manual retry must use the existing bounded 3-attempt shared write');
assert.equal(failed.synced, false);
assert.equal(failed.pendingAfter, 2, 'failed retry must preserve local pending preferences');
assert.equal(pending.getPendingPreferenceSyncStatus().count, 2);

app.api.putShared = async payload => ({ success:true, skipped:false, sharedVersion:1, shared:{ viewerPrefs:{ ...(payload.viewerPrefs || {}) } } });
const recovered = await changes.retryPendingPreferenceSync(app);
assert.equal(recovered.synced, true);
assert.equal(recovered.pendingBefore, 2);
assert.equal(recovered.pendingAfter, 0);
assert.equal(pending.getPendingPreferenceSyncStatus().count, 0, 'successful retry must clear matched pending preferences');

const deferred = read('public/fragments/deferred-ui.html');
for (const id of ['settings-pending-sync-bar','settings-pending-sync-summary','settings-pending-sync-retry','sync-pending-overview-summary','sync-pending-preferences-summary','sync-pending-retry']) {
  assert(deferred.includes(`id="${id}"`), `missing pending-sync UI: ${id}`);
}
const dataTools = read('public/scripts/rebuild/features/settings/data-tools.mjs');
assert(dataTools.includes("SETTINGS_PENDING_SYNC_UX_PASS = 'v767-settings-pending-sync-ux-pass'"));
assert(dataTools.includes('retryPendingPreferenceSync(app)'));
assert(dataTools.includes('PREFERENCE_SYNC_PENDING_EVENT'));
const device = read('public/scripts/rebuild/features/sync/device-management.mjs');
assert(device.includes("DEVICE_PENDING_SYNC_UX_PASS = 'v767-device-pending-sync-ux-pass'"));
assert(device.includes("requireSuccessfulSync(await putSharedPatch(app, { syncPolicy:nextPolicy }), '동기화 정책 저장')"), 'device sync-policy writes must not report resolved false-success as success');
const css = read('public/styles/deferred-ui.css');
assert(css.includes('.settings-pending-sync-bar[data-state="pending"]'));
assert(/@media \(max-width:700px\),\(pointer:coarse\)[\s\S]*?\.settings-pending-sync-retry,[\s\S]*?\.settings-sync-pending-retry\{[\s\S]*?min-height:44px/.test(css));

console.log(JSON.stringify({ pass:'v767-settings-sync-retry-ux-pass', failedRetryPreserved:2, recovered:true, facets:6 }));
