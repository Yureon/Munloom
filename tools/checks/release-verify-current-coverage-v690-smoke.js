#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const current=require('./current-rebuild-version');
const currentRegressions=[
  'release-verify-current-coverage-v690-smoke.js','v690-active-check-registration-smoke.js','v690-reader-safe-area-black-settings-smoke.js',
  'release-verify-current-coverage-v689-smoke.js','v689-metadata-rediscover-toggle-smoke.js',
  'v688-metadata-full-refresh-composition-smoke.js','v687-metadata-field-composition-smoke.js','v686-library-metadata-mobile-no-cover-smoke.mjs',
  'theme-shortcut-safe-area-polish-smoke.js','settings-nested-modal-stack-v577-smoke.js'
];
const runner=read('tools/run_smoke_tests.js');
const verifier=read('tools/release_verify.js');
for(const file of currentRegressions){assert(fs.existsSync(path.join(root,'tools/checks',file)),`missing ${file}`);assert(runner.includes(`tools/checks/${file}`),`runner missing ${file}`);assert(verifier.includes(`tools/checks/${file}`),`release verifier missing ${file}`);}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER,690);
assert.equal(current.CURRENT_REBUILD_VERSION,'rebuild-v690');
assert.equal(current.CURRENT_REBUILD_PACKAGE,'txt_reader_v690.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST,'package-manifest-v690.json');
assert.equal(JSON.parse(read('package.json')).version,'6.90.0');
assert.equal(JSON.parse(read('public/version.json')).buildId,'rebuild-v690');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version,'6.90.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v690';"));
assert(read('public/styles/app.css').includes('v690: immutable black Reader safe-area'));
assert(read('public/styles/deferred-ui.css').includes('v690: Reader settings modal is bounded by the visible safe-area contract on mobile'));
console.log(JSON.stringify({pass:'v690-release-verify-current-coverage-pass',currentRegressions:currentRegressions.length,build:'rebuild-v690'}));
