#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const current = require('./current-rebuild-version');
const currentRegressions = [
  'release-verify-current-coverage-v697-smoke.js',
  'v697-active-check-registration-smoke.js',
  'v697-library-focused-folder-server-smoke.js',
  'v697-library-focused-folder-client-smoke.mjs',
  'v697-library-focused-folder-ui-smoke.mjs',
  'v697-library-focused-folder-cache-smoke.mjs',
  'v696-explorer-folder-scrollbar-theme-smoke.js',
  'v677-library-tree-folder-cursor-smoke.js',
  'v693-library-variant-view-contract-smoke.js',
  'v656-mobile-explorer-settings-smoke.mjs'
];
const runner = read('tools/run_smoke_tests.js');
const verifier = read('tools/release_verify.js');
for (const file of currentRegressions) {
  assert(fs.existsSync(path.join(root, 'tools/checks', file)), `missing ${file}`);
  assert(runner.includes(`tools/checks/${file}`), `runner missing ${file}`);
  assert(verifier.includes(`tools/checks/${file}`), `release verifier missing ${file}`);
}
assert(!runner.includes('tools/checks/v695-library-explorer-pager-inline-smoke.mjs'));
assert(!verifier.includes('tools/checks/v695-library-explorer-pager-inline-smoke.mjs'));
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER, 697);
assert.equal(current.CURRENT_REBUILD_VERSION, 'rebuild-v697');
assert.equal(current.CURRENT_REBUILD_PACKAGE, 'txt_reader_v697.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST, 'package-manifest-v697.json');
assert.equal(JSON.parse(read('package.json')).version, '6.97.0');
assert.equal(JSON.parse(read('public/version.json')).buildId, 'rebuild-v697');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version, '6.97.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v697';"));
assert(read('public/library.html').includes('rebuild-v697'));
console.log(JSON.stringify({ pass:'v697-release-verify-current-coverage-pass', currentRegressions:currentRegressions.length, build:'rebuild-v697' }));
