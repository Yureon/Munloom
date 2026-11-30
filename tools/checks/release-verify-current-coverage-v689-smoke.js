#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const current=require('./current-rebuild-version');
const currentRegressions=[
  'release-verify-current-coverage-v689-smoke.js','v689-active-check-registration-smoke.js','v689-metadata-rediscover-toggle-smoke.js',
  'v688-metadata-full-refresh-composition-smoke.js','v687-metadata-field-composition-smoke.js','v687-metadata-composition-saturation-smoke.js','v687-metadata-composition-ui-smoke.mjs',
  'v686-library-metadata-mobile-no-cover-smoke.mjs','v686-ssn-cover-hosts-smoke.js','v685-library-filter-mobile-smoke.mjs',
  'v684-metadata-detail-field-enrichment-smoke.js','v683-naver-series-author-smoke.js','v683-metadata-cross-provider-cover-smoke.js'
];
const runner=read('tools/run_smoke_tests.js');
const verifier=read('tools/release_verify.js');
for(const file of currentRegressions){assert(fs.existsSync(path.join(root,'tools/checks',file)),`missing ${file}`);assert(runner.includes(`tools/checks/${file}`),`runner missing ${file}`);assert(verifier.includes(`tools/checks/${file}`),`release verifier missing ${file}`);}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER,689);
assert.equal(current.CURRENT_REBUILD_VERSION,'rebuild-v689');
assert.equal(current.CURRENT_REBUILD_PACKAGE,'txt_reader_v689.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST,'package-manifest-v689.json');
assert.equal(JSON.parse(read('package.json')).version,'6.89.0');
assert.equal(JSON.parse(read('public/version.json')).buildId,'rebuild-v689');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version,'6.89.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v689';"));
assert(read('server/services/metadata-service.js').includes("v689-metadata-bulk-rediscover-all-pass"));
assert(read('public/metadata.html').includes('id="metadata-rediscover-all-toggle"'));
console.log(JSON.stringify({pass:'v689-release-verify-current-coverage-pass',currentRegressions:currentRegressions.length,build:'rebuild-v689'}));
