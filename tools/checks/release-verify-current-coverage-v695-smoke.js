#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const current = require('./current-rebuild-version');
const currentRegressions = [
  'release-verify-current-coverage-v695-smoke.js',
  'v695-active-check-registration-smoke.js',
  'v695-remote-resume-dock-removal-smoke.js',
  'v695-library-explorer-pager-inline-smoke.mjs',
  'reader-coordinate-policy-v470-smoke.js',
  'v656-mobile-explorer-settings-smoke.mjs',
  'v677-library-tree-folder-cursor-smoke.js'
];
const runner = read('tools/run_smoke_tests.js');
const verifier = read('tools/release_verify.js');
for (const file of currentRegressions) {
  assert(fs.existsSync(path.join(root, 'tools/checks', file)), `missing ${file}`);
  assert(runner.includes(`tools/checks/${file}`), `runner missing ${file}`);
  assert(verifier.includes(`tools/checks/${file}`), `release verifier missing ${file}`);
}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER, 695);
assert.equal(current.CURRENT_REBUILD_VERSION, 'rebuild-v695');
assert.equal(current.CURRENT_REBUILD_PACKAGE, 'txt_reader_v695.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST, 'package-manifest-v695.json');
assert.equal(JSON.parse(read('package.json')).version, '6.95.0');
assert.equal(JSON.parse(read('public/version.json')).buildId, 'rebuild-v695');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version, '6.95.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v695';"));
assert(read('public/library.html').includes('rebuild-v695'));
console.log(JSON.stringify({ pass:'v695-release-verify-current-coverage-pass', currentRegressions:currentRegressions.length, build:'rebuild-v695' }));
