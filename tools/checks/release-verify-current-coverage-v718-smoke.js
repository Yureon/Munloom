#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const current = require('./current-rebuild-version');
const currentRegressions = [
  'release-verify-current-coverage-v718-smoke.js',
  'v718-active-check-registration-smoke.js',
  'v718-metadata-novelpia-auto-search-smoke.js',
  'v718-current-doc-consistency-smoke.js',
  'v717-naver-series-author-scope-smoke.js',
  'v717-font-modal-scroll-ui-smoke.js',
  'v716-library-item-mutation-permission-smoke.mjs',
  'v715-novelpia-auth-state-smoke.js',
  'v714-metadata-url-helper-smoke.js',
  'v714-novelpia-authenticated-direct-smoke.js',
  'v714-metadata-ssn-body-cover-smoke.js',
  'v712-library-action-trash-ui-smoke.mjs',
  'v711-library-trash-admin-permission-ui-smoke.mjs',
  'v710-trash-ux-usage-smoke.mjs',
  'v709-security-recovery-trash-smoke.mjs',
  'folder-mutation-permission-smoke.js',
  'owner-library-permission-ui-v643-smoke.js',
  'source-size-budget-v641-smoke.js',
  'reader-file-char-viewport-progress-smoke.js',
  'reader-full-file-char-progress-smoke.js'
];
const runner = read('tools/run_smoke_tests.js');
const verifier = read('tools/release_verify.js');
for (const file of currentRegressions) {
  assert(fs.existsSync(path.join(root, 'tools/checks', file)), `missing ${file}`);
  assert(runner.includes(`tools/checks/${file}`), `runner missing ${file}`);
  assert(verifier.includes(`tools/checks/${file}`), `release verifier missing ${file}`);
}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER, 718);
assert.equal(current.CURRENT_REBUILD_VERSION, 'rebuild-v718');
assert.equal(current.CURRENT_REBUILD_PACKAGE, 'txt_reader_v718.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST, 'package-manifest-v718.json');
assert.equal(JSON.parse(read('package.json')).version, '7.18.0');
assert.equal(JSON.parse(read('package-lock.json')).version, '7.18.0');
assert.equal(JSON.parse(read('package-lock.json')).packages[''].version, '7.18.0');
assert.equal(JSON.parse(read('public/version.json')).buildId, 'rebuild-v718');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version, '7.18.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v718';"));
assert.equal(JSON.parse(read('package.json')).scripts['verify:v718:targeted'], 'node tools/run_smoke_tests.js --release-current');
assert.equal(JSON.parse(read('package.json')).scripts['verify:v718:static'], 'node tools/run_smoke_tests.js --critical-contract');
console.log(JSON.stringify({pass:'v718-release-verify-current-coverage-pass', currentRegressions:currentRegressions.length, build:'rebuild-v718'}));
