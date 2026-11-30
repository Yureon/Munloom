#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const current = require('./current-rebuild-version');
const currentRegressions = [
  'release-verify-current-coverage-v694-smoke.js',
  'v694-active-check-registration-smoke.js',
  'v694-owner-metadata-provider-header-layout-smoke.js',
  'owner-library-permission-ui-v643-smoke.js',
  'owner-metadata-settings-v586-smoke.js'
];
const runner = read('tools/run_smoke_tests.js');
const verifier = read('tools/release_verify.js');
for (const file of currentRegressions) {
  assert(fs.existsSync(path.join(root, 'tools/checks', file)), `missing ${file}`);
  assert(runner.includes(`tools/checks/${file}`), `runner missing ${file}`);
  assert(verifier.includes(`tools/checks/${file}`), `release verifier missing ${file}`);
}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER, 694);
assert.equal(current.CURRENT_REBUILD_VERSION, 'rebuild-v694');
assert.equal(current.CURRENT_REBUILD_PACKAGE, 'txt_reader_v694.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST, 'package-manifest-v694.json');
assert.equal(JSON.parse(read('package.json')).version, '6.94.0');
assert.equal(JSON.parse(read('public/version.json')).buildId, 'rebuild-v694');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version, '6.94.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v694';"));
assert(read('public/admin/users.html').includes('/styles/admin-users-v643.css?v=rebuild-v694'));
console.log(JSON.stringify({ pass:'v694-release-verify-current-coverage-pass', currentRegressions:currentRegressions.length, build:'rebuild-v694' }));
