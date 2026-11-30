#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const current=require('./current-rebuild-version');
const currentRegressions=[
 'release-verify-current-coverage-v733-smoke.js',
 'v733-active-check-registration-smoke.js',
 'v733-release-delta-baseline-smoke.js',
 'v732-active-pending-release-state-smoke.js',
 'v732-update-atomic-transition-smoke.js',
 'v733-current-doc-consistency-smoke.js',
 'update-apply-auto-transition-v731-smoke.js',
 'v730-library-card-content-budget-smoke.js',
 'v729-library-card-density-height-smoke.js',
 'v729-library-shelf-bidirectional-window-smoke.mjs',
 'v728-library-cross-view-state-smoke.mjs',
 'v727-library-metadata-continuity-smoke.js',
 'v727-library-mutation-scroll-continuity-smoke.mjs',
 'v726-theme-contract-smoke.js',
 'v725-library-variant-undo-smoke.js',
 'v725-library-variant-candidate-ux-smoke.mjs',
 'v724-library-manual-group-stability-smoke.js',
 'v724-library-variant-local-merge-smoke.mjs',
 'v724-library-action-submenu-smoke.mjs',
 'v723-library-bulk-range-batch-smoke.mjs',
 'v723-fileops-batch-mutation-smoke.mjs',
 'v723-action-scrollbar-theme-smoke.js',
 'v722-library-bulk-selection-smoke.mjs',
 'v722-library-bulk-tag-undo-smoke.js',
 'v721-library-manual-variant-group-smoke.js',
 'v721-library-card-action-ux-smoke.mjs',
 'v720-metadata-composition-safety-smoke.js',
 'v719-metadata-external-provider-audit-smoke.js',
 'v718-metadata-novelpia-auto-search-smoke.js',
 'v717-naver-series-author-scope-smoke.js',
 'v717-font-modal-scroll-ui-smoke.js',
 'v716-library-item-mutation-permission-smoke.mjs',
 'v715-novelpia-auth-state-smoke.js',
 'v714-metadata-url-helper-smoke.js',
 'v714-novelpia-authenticated-direct-smoke.js',
 'v714-metadata-ssn-body-cover-smoke.js',
 'v712-library-action-trash-ui-smoke.mjs',
 'v711-library-trash-admin-permission-ui-smoke.mjs',
 'v710-trash-ux-usage-smoke.mjs',
 'v709-security-recovery-trash-smoke.mjs',
 'folder-mutation-permission-smoke.js',
 'owner-library-permission-ui-v643-smoke.js',
 'source-size-budget-v641-smoke.js',
 'reader-file-char-viewport-progress-smoke.js',
 'reader-full-file-char-progress-smoke.js'
];
const runner=read('tools/run_smoke_tests.js');
const verifier=read('tools/release_verify.js');
for(const file of currentRegressions){
  assert(fs.existsSync(path.join(root,'tools/checks',file)),`missing ${file}`);
  assert(runner.includes(`tools/checks/${file}`),`runner missing ${file}`);
  assert(verifier.includes(`tools/checks/${file}`),`release verifier missing ${file}`);
}
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER,733);
assert.equal(current.CURRENT_REBUILD_VERSION,'rebuild-v733');
assert.equal(current.CURRENT_REBUILD_PACKAGE,'txt_reader_v733.zip');
assert.equal(current.CURRENT_REBUILD_MANIFEST,'package-manifest-v733.json');
assert.equal(JSON.parse(read('package.json')).version,'7.33.0');
assert.equal(JSON.parse(read('package-lock.json')).version,'7.33.0');
assert.equal(JSON.parse(read('package-lock.json')).packages[''].version,'7.33.0');
assert.equal(JSON.parse(read('public/version.json')).buildId,'rebuild-v733');
assert.equal(JSON.parse(read('public/version.json')).releaseNumber,733);
assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version,'7.33.0');
assert(read('public/sw.js').includes("const BUILD = 'rebuild-v733';"));
assert(read('public/scripts/service-worker-register.js').includes("var PACKAGE_BUILD = 'rebuild-v733';"));
assert(fs.existsSync(path.join(root,'release-baselines/rebuild-v731/baseline.json')),'v731 delta migration baseline manifest missing');
assert(!fs.existsSync(path.join(root,'release-baselines/rebuild-v731/public')),'full v731 public baseline must not be bundled');
assert.equal(JSON.parse(read('package.json')).scripts['verify:v733:targeted'],'node tools/run_smoke_tests.js --release-current');
assert.equal(JSON.parse(read('package.json')).scripts['verify:v733:static'],'node tools/run_smoke_tests.js --critical-contract');
console.log(JSON.stringify({pass:'v733-release-verify-current-coverage-pass',currentRegressions:currentRegressions.length,build:'rebuild-v733'}));
