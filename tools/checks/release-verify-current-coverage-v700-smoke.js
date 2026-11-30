#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const current = require('./current-rebuild-version');
const currentRegressions = [
  'release-verify-current-coverage-v700-smoke.js',
  'v700-active-check-registration-smoke.js',
  'v700-reader-settings-scroll-safe-area-smoke.js',
  'v699-library-filter-mobile-viewport-smoke.mjs',
  'v698-library-shared-focus-cache-smoke.mjs',
  'v697-library-focused-folder-server-smoke.js',
  'v697-library-focused-folder-client-smoke.mjs',
  'v697-library-focused-folder-ui-smoke.mjs',
  'v697-library-focused-folder-cache-smoke.mjs',
  'v696-explorer-folder-scrollbar-theme-smoke.js',
  'v693-library-variant-view-contract-smoke.js',
  'v691-settings-wiring-resume-smoke.mjs',
  'v690-reader-safe-area-black-settings-smoke.js'
];
const runner = read('tools/run_smoke_tests.js');
const verifier = read('tools/release_verify.js');
for (const file of currentRegressions) {
  assert(fs.existsSync(path.join(root, 'tools/checks', file)), `missing ${file}`);
  assert(runner.includes(`tools/checks/${file}`), `runner missing ${file}`);
  assert(verifier.includes(`tools/checks/${file}`), `release verifier missing ${file}`);
}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER, 700);
assert.equal(current.CURRENT_REBUILD_VERSION, 'rebuild-v700');
assert.equal(current.CURRENT_REBUILD_PACKAGE, 'txt_reader_v700.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST, 'package-manifest-v700.json');
assert.equal(JSON.parse(read('package.json')).version, '7.0.0');
assert.equal(JSON.parse(read('public/version.json')).buildId, 'rebuild-v700');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version, '7.0.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v700';"));
assert(read('public/mobile.html').includes('rebuild-v700'));
assert(read('public/site.html').includes('rebuild-v700'));
console.log(JSON.stringify({ pass:'v700-release-verify-current-coverage-pass', currentRegressions:currentRegressions.length, build:'rebuild-v700' }));
