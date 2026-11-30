const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..'); const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const current=require('./current-rebuild-version');
const runner=read('tools/run_smoke_tests.js');
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER,749); assert.equal(current.CURRENT_REBUILD_VERSION,'rebuild-v749'); assert.equal(current.CURRENT_REBUILD_PACKAGE,'txt_reader_v749.zip'); assert.equal(current.CURRENT_REBUILD_MANIFEST,'package-manifest-v749.json');
assert.equal(JSON.parse(read('package.json')).version,'7.49.0'); assert.equal(JSON.parse(read('package-lock.json')).version,'7.49.0'); assert.equal(JSON.parse(read('public/version.json')).buildId,'rebuild-v749'); assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version,'7.49.0');
for(const f of ['v749-ui-ux-followup-smoke.mjs','v749-novelpia-adult-cover-smoke.js','v749-library-action-submenu-smoke.mjs','v749-release-delta-baseline-smoke.js','v749-current-doc-consistency-smoke.js']) assert(runner.includes(f),`release-current missing ${f}`);
assert.equal(JSON.parse(read('package.json')).scripts['verify:v749:targeted'],'node tools/run_smoke_tests.js --release-current'); assert.equal(JSON.parse(read('package.json')).scripts['verify:v749:static'],'node tools/run_smoke_tests.js --critical-contract');
console.log(JSON.stringify({pass:'v749-release-verify-current-coverage-pass',build:'rebuild-v749'}));
