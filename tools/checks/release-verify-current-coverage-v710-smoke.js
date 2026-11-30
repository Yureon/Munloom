#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const current = require('./current-rebuild-version');
const currentRegressions = [
  'release-verify-current-coverage-v710-smoke.js',
  'v710-active-check-registration-smoke.js',
  'v710-trash-ux-usage-smoke.mjs',
  'v709-security-recovery-trash-smoke.mjs',
  'v710-current-doc-consistency-smoke.js',
  'v708-server-io-cache-optimization-smoke.js',
  'v707-server-background-io-optimization-smoke.js',
  'v706-layout-event-work-dedupe-smoke.mjs',
  'v705-runtime-work-pruning-smoke.mjs',
  'v704-balanced-library-optimization-smoke.js',
  'v703-conservative-runtime-optimization-smoke.js',
  'v702-library-request-ownership-smoke.mjs',
  'v702-library-explorer-dom-smoke.js',
  'v701-library-cache-cancellation-smoke.mjs',
  'v701-library-focused-compact-payload-smoke.js',
  'v701-library-css-split-smoke.js',
  'v701-release-docker-verifier-smoke.js',
  'v700-reader-settings-scroll-safe-area-smoke.js',
  'v699-library-filter-mobile-viewport-smoke.mjs',
  'v698-library-shared-focus-cache-smoke.mjs',
  'v697-library-focused-folder-server-smoke.js',
  'v697-library-focused-folder-client-smoke.mjs',
  'v697-library-focused-folder-ui-smoke.mjs',
  'v697-library-focused-folder-cache-smoke.mjs',
  'v673-library-shelf-hot-path-smoke.js',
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
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER, 710);
assert.equal(current.CURRENT_REBUILD_VERSION, 'rebuild-v710');
assert.equal(current.CURRENT_REBUILD_PACKAGE, 'txt_reader_v710.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST, 'package-manifest-v710.json');
assert.equal(JSON.parse(read('package.json')).version, '7.10.0');
assert.equal(JSON.parse(read('package-lock.json')).version, '7.10.0');
assert.equal(JSON.parse(read('package-lock.json')).packages[''].version, '7.10.0');
assert.equal(JSON.parse(read('public/version.json')).buildId, 'rebuild-v710');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version, '7.10.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v710';"));
assert(read('public/mobile.html').includes('rebuild-v710'));
assert(read('public/site.html').includes('rebuild-v710'));
assert(runner.includes("'release-current': Object.freeze(["));
assert(runner.includes("'critical-contract': Object.freeze(["));
assert(runner.includes("'historical-audit': Object.freeze(["));
assert.equal(JSON.parse(read('package.json')).scripts['verify:v710:targeted'], 'node tools/run_smoke_tests.js --release-current');
assert.equal(JSON.parse(read('package.json')).scripts['verify:v710:static'], 'node tools/run_smoke_tests.js --critical-contract');
console.log(JSON.stringify({pass:'v710-release-verify-current-coverage-pass', currentRegressions:currentRegressions.length, build:'rebuild-v710'}));
