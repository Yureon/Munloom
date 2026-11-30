'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

const remotePath = path.join(root, 'public/scripts/rebuild/features/sync/remote-resume.mjs');
const remote = fs.existsSync(remotePath) ? fs.readFileSync(remotePath, 'utf8') : '';
const devtools = read('public/scripts/rebuild/features/sync-devtools.mjs');
const state = read('public/scripts/rebuild/state/app-state.mjs');
const css = read('public/styles/deferred-ui.css');
const devices = read('public/scripts/rebuild/features/sync/device-management.mjs');

if (remote) {
  assert(remote.includes("REMOTE_RESUME_DOCK_REMOVED_PASS = 'v695-remote-resume-dock-removed-pass'"));
  assert(!remote.includes("id:'remote-resume-dock'"), 'floating remote resume dock DOM must be removed');
  assert(!remote.includes('ensureRemoteResumeDock'), 'dock creation helper must be removed');
  assert(!remote.includes('showRemoteResumeDock'), 'dock show helper must be removed');
  assert(!remote.includes('hideRemoteResumeDock'), 'dock hide helper must be removed');
  assert(remote.includes('handleRemoteResumeOffer'), 'legacy v695 remote position notification must remain before retirement');
  assert(remote.includes('resumeRemotePosition'), 'legacy v695 manual remote position navigation must remain before retirement');
} else {
  assert(devices.includes('v756-remote-position-ui-removed-pass'), 'v756 full remote-position retirement marker missing');
  assert(!devtools.includes('handleRemoteResumeOffer'), 'retired remote position notification wiring must stay removed');
  assert(!devices.includes('renderRemoteResumeCard'), 'retired remote position card must stay removed');
}
assert(!css.includes('.remote-resume-dock'), 'floating dock CSS must be removed');
assert(!devtools.includes('remoteResumeDockCleanup'), 'devtools must not keep dock cleanup lifecycle');
assert(!state.includes('remoteResumeOfferKey'), 'dock-only offer state must be removed');
assert(!state.includes('remoteResumeAcceptedKey'), 'dock-only accepted state must be removed');
assert(!state.includes('remoteResumeDismissedKey'), 'dock-only dismissed state must be removed');
assert(!devices.includes('dock 제안을 숨깁니다.'), 'settings copy must not reference the removed dock');

console.log(JSON.stringify({ pass:'v695-remote-resume-dock-removal-pass' }));
