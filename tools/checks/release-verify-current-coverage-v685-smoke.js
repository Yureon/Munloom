#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const current=require('./current-rebuild-version');
const currentRegressions=[
  'release-verify-current-coverage-v685-smoke.js',
  'v685-active-check-registration-smoke.js',
  'v685-library-filter-mobile-smoke.mjs',
  'v684-metadata-detail-field-enrichment-smoke.js',
  'v683-library-shelf-optimization-smoke.js',
  'v683-naver-series-author-smoke.js',
  'v683-metadata-cross-provider-cover-smoke.js',
  'v682-library-organization-powershell51-compat-smoke.js',
  'v681-metadata-manual-provider-filter-smoke.js',
  'v680-login-owner-palette-smoke.js'
];
const runner=read('tools/run_smoke_tests.js');
const verifier=read('tools/release_verify.js');
for(const file of currentRegressions){
  assert(fs.existsSync(path.join(root,'tools/checks',file)),`missing ${file}`);
  assert(runner.includes(`tools/checks/${file}`),`runner missing ${file}`);
  assert(verifier.includes(`tools/checks/${file}`),`release verifier missing ${file}`);
}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER,685);
assert.equal(current.CURRENT_REBUILD_VERSION,'rebuild-v685');
assert.equal(current.CURRENT_REBUILD_PACKAGE,'txt_reader_v685.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST,'package-manifest-v685.json');
assert.equal(current.CURRENT_REBUILD_RELEASE_NOTES,'txt_reader_v685_change_report.md');
assert.equal(current.CURRENT_REBUILD_MANIFEST_DIFF,'package-manifest-diff-v685.md');
assert.equal(JSON.parse(read('package.json')).version,'6.85.0');
assert.equal(JSON.parse(read('public/version.json')).buildId,'rebuild-v685');
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version,'6.85.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v685';"));
assert(read('public/scripts/rebuild/features/library-shelf-filters.mjs').includes("v685-library-shelf-filter-ui-pass"));
console.log(JSON.stringify({pass:'v685-release-verify-current-coverage-pass',currentRegressions:currentRegressions.length,build:'rebuild-v685'}));
