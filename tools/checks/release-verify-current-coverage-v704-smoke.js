#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const current = require('./current-rebuild-version');
const currentRegressions = [
  'release-verify-current-coverage-v704-smoke.js',
  'v704-active-check-registration-smoke.js',
  'v704-balanced-library-optimization-smoke.js',
  'v704-current-doc-consistency-smoke.js',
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
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER, 704);
assert.equal(current.CURRENT_REBUILD_VERSION, 'rebuild-v704');
assert.equal(current.CURRENT_REBUILD_PACKAGE, 'txt_reader_v704.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST, 'package-manifest-v704.json');
assert.equal(JSON.parse(read('package.json')).version, '7.4.0');
assert.equal(JSON.parse(read('package-lock.json')).version, '7.4.0');
assert.equal(JSON.parse(read('package-lock.json')).packages[''].version, '7.4.0');
assert.equal(JSON.parse(read('public/version.json')).buildId, 'rebuild-v704');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version, '7.4.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v704';"));
assert(read('public/mobile.html').includes('rebuild-v704'));
assert(read('public/site.html').includes('rebuild-v704'));
assert(runner.includes("'release-current': Object.freeze(["));
assert(runner.includes("'critical-contract': Object.freeze(["));
assert(runner.includes("'historical-audit': Object.freeze(["));
console.log(JSON.stringify({pass:'v704-release-verify-current-coverage-pass', currentRegressions:currentRegressions.length, build:'rebuild-v704'}));
