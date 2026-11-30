#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const current = require('./current-rebuild-version');
const currentRegressions = [
  'release-verify-current-coverage-v693-smoke.js',
  'v693-active-check-registration-smoke.js',
  'v693-library-variant-view-contract-smoke.js',
  'v693-library-variant-ui-smoke.mjs',
  'library-variant-grouping-smoke.js',
  'library-variant-client-compat-smoke.mjs',
  'library-variant-preference-v642-smoke.js',
  'library-cleanup-similarity-ui-v642-smoke.js'
];
const runner = read('tools/run_smoke_tests.js');
const verifier = read('tools/release_verify.js');
for (const file of currentRegressions) {
  assert(fs.existsSync(path.join(root, 'tools/checks', file)), `missing ${file}`);
  assert(runner.includes(`tools/checks/${file}`), `runner missing ${file}`);
  assert(verifier.includes(`tools/checks/${file}`), `release verifier missing ${file}`);
}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER, 693);
assert.equal(current.CURRENT_REBUILD_VERSION, 'rebuild-v693');
assert.equal(current.CURRENT_REBUILD_PACKAGE, 'txt_reader_v693.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST, 'package-manifest-v693.json');
assert.equal(JSON.parse(read('package.json')).version, '6.93.0');
assert.equal(JSON.parse(read('public/version.json')).buildId, 'rebuild-v693');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version, '6.93.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v693';"));
assert(read('public/fragments/app-shell.html').includes('id="list-action-representative"'));
assert(read('server/routes/novels-routes.js').includes("router.post('/novels/:novelId/variant-representative'"));
console.log(JSON.stringify({ pass:'v693-release-verify-current-coverage-pass', currentRegressions:currentRegressions.length, build:'rebuild-v693' }));
