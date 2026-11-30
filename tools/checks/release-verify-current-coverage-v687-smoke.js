#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const current=require('./current-rebuild-version');
const currentRegressions=[
  'release-verify-current-coverage-v687-smoke.js',
  'v687-active-check-registration-smoke.js',
  'v687-metadata-field-composition-smoke.js',
  'v687-metadata-composition-saturation-smoke.js',
  'v687-metadata-composition-ui-smoke.mjs',
  'v686-library-metadata-mobile-no-cover-smoke.mjs',
  'v686-ssn-cover-hosts-smoke.js',
  'v685-library-filter-mobile-smoke.mjs',
  'v684-metadata-detail-field-enrichment-smoke.js',
  'v683-naver-series-author-smoke.js',
  'v683-metadata-cross-provider-cover-smoke.js'
];
const runner=read('tools/run_smoke_tests.js');
const verifier=read('tools/release_verify.js');
for(const file of currentRegressions){
  assert(fs.existsSync(path.join(root,'tools/checks',file)),`missing ${file}`);
  assert(runner.includes(`tools/checks/${file}`),`runner missing ${file}`);
  assert(verifier.includes(`tools/checks/${file}`),`release verifier missing ${file}`);
}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER,687);
assert.equal(current.CURRENT_REBUILD_VERSION,'rebuild-v687');
assert.equal(current.CURRENT_REBUILD_PACKAGE,'txt_reader_v687.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST,'package-manifest-v687.json');
assert.equal(JSON.parse(read('package.json')).version,'6.87.0');
assert.equal(JSON.parse(read('public/version.json')).buildId,'rebuild-v687');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version,'6.87.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v687';"));
assert(read('server/services/metadata-service.js').includes("v687-metadata-cross-provider-field-composition-pass"));
assert(read('server/services/metadata-store-service.js').includes("v687-metadata-field-composition-store-pass"));
console.log(JSON.stringify({pass:'v687-release-verify-current-coverage-pass',currentRegressions:currentRegressions.length,build:'rebuild-v687'}));
