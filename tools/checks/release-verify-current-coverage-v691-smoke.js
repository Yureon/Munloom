#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const current=require('./current-rebuild-version');
const currentRegressions=[
  'release-verify-current-coverage-v691-smoke.js','v691-active-check-registration-smoke.js','v691-settings-wiring-resume-smoke.mjs',
  'v690-reader-safe-area-black-settings-smoke.js','library-reader-settings-v650-smoke.mjs','v659-settings-actual-bindings-runtime.mjs',
  'settings-reader-preset-buttons-smoke.js','v664-library-resume-explorer-quick-smoke.mjs','settings-nested-modal-stack-v577-smoke.js'
];
const runner=read('tools/run_smoke_tests.js');
const verifier=read('tools/release_verify.js');
for(const file of currentRegressions){assert(fs.existsSync(path.join(root,'tools/checks',file)),`missing ${file}`);assert(runner.includes(`tools/checks/${file}`),`runner missing ${file}`);assert(verifier.includes(`tools/checks/${file}`),`release verifier missing ${file}`);}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER,691);
assert.equal(current.CURRENT_REBUILD_VERSION,'rebuild-v691');
assert.equal(current.CURRENT_REBUILD_PACKAGE,'txt_reader_v691.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST,'package-manifest-v691.json');
assert.equal(JSON.parse(read('package.json')).version,'6.91.0');
assert.equal(JSON.parse(read('public/version.json')).buildId,'rebuild-v691');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version,'6.91.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v691';"));
assert(!read('public/fragments/app-shell.html').includes('id="continue-reading-bar"'));
assert(!fs.existsSync(path.join(root,'public/scripts/rebuild/features/reader/continue-reading-prompt.mjs')));
console.log(JSON.stringify({pass:'v691-release-verify-current-coverage-pass',currentRegressions:currentRegressions.length,build:'rebuild-v691'}));
