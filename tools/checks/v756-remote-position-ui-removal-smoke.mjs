import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(root, rel));
const assert = (condition, message) => { if (!condition) throw new Error(message); };

const deviceManagement = read('public/scripts/rebuild/features/sync/device-management.mjs');
const devtools = read('public/scripts/rebuild/features/sync-devtools.mjs');
const periodic = read('public/scripts/rebuild/features/sync/periodic-device-sync.mjs');
const hydration = read('public/scripts/rebuild/features/sync/server-state-hydration.mjs');
const libraryNavigation = read('public/scripts/rebuild/features/library-navigation-actions.mjs');
const fragment = read('public/fragments/deferred-ui.html');
const elements = read('public/scripts/rebuild/features/ui/elements.mjs');
const appState = read('public/scripts/rebuild/state/app-state.mjs');
const serverPolicy = read('server/services/sync-policy-service.js');

assert(!exists('public/scripts/rebuild/features/sync/remote-resume.mjs'), 'retired remote-resume module must be absent');
assert(deviceManagement.includes('v756-remote-position-ui-removed-pass'), 'device management must expose v756 removal marker');
for (const token of ['resumeRemotePosition', 'renderRemoteResumeCard', 'savePreferredDevice', 'syncOtherDeviceAlertToggle']) {
  assert(!deviceManagement.includes(token), `device management retains retired remote-position token: ${token}`);
}
for (const token of ['remote-resume.mjs', 'handleRemoteResumeOffer', 'savePreferredDevice', 'syncOtherDeviceAlertToggle']) {
  assert(!devtools.includes(token), `sync devtools retains retired remote-position token: ${token}`);
}
assert(!periodic.includes('remote-resume.mjs'), 'periodic sync must not lazy-load retired remote-resume module');
assert(!periodic.includes('shouldOfferRemoteResume'), 'periodic sync must not offer remote-position popup');
for (const token of ['sync-remote-resume', 'sync-preferred-', 'sync-other-device-alert-toggle', '그 위치로 이동', '다른 기기에서 저장된 위치']) {
  assert(!fragment.includes(token), `deferred UI retains retired remote-position UI: ${token}`);
}
for (const token of ['sync-remote-resume', 'sync-preferred-', 'sync-other-device-alert-toggle']) {
  assert(!elements.includes(token), `element collector retains retired remote-position ID: ${token}`);
}
for (const token of ['remoteResumeNotifiedKey', 'remoteResumeRefactorPass']) {
  assert(!appState.includes(token), `app state retains retired remote-position state: ${token}`);
}

// Cross-device reading progress itself remains active: only the redundant prompt/manual-move UI is retired.
assert(hydration.includes('mergeProgress'), 'server-state hydration must continue to merge reading progress');
assert(hydration.includes('remote.byNovel'), 'server-state hydration must continue to consume remote per-novel progress');
assert(libraryNavigation.includes('progress?.byNovel'), 'library navigation must continue to resume from merged account progress');

// Keep wire-policy fields server-side for rollback/downgrade compatibility; current UI no longer exposes them.
assert(serverPolicy.includes('progressAuthority'), 'server sync policy compatibility field progressAuthority must remain');
assert(serverPolicy.includes('preferredDeviceId'), 'server sync policy compatibility field preferredDeviceId must remain');

console.log(JSON.stringify({ pass: 'v756-remote-position-ui-removal-pass', automaticProgressMerge: true, rollbackPolicyCompatibility: true }));
