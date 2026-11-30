const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..'); const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const current=require('./current-rebuild-version');
const runner=read('tools/run_smoke_tests.js');
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER,751); assert.equal(current.CURRENT_REBUILD_VERSION,'rebuild-v751'); assert.equal(current.CURRENT_REBUILD_PACKAGE,'txt_reader_v751.zip'); assert.equal(current.CURRENT_REBUILD_MANIFEST,'package-manifest-v751.json');
assert.equal(JSON.parse(read('package.json')).version,'7.51.0'); assert.equal(JSON.parse(read('package-lock.json')).version,'7.51.0'); assert.equal(JSON.parse(read('public/version.json')).buildId,'rebuild-v751'); assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version,'7.51.0');
for(const f of ['v751-ux-followup-smoke.mjs','v751-bulk-durable-journal-smoke.js','v751-release-delta-baseline-smoke.js','v751-current-doc-consistency-smoke.js']) assert(runner.includes(f),`release-current missing ${f}`);
assert.equal(JSON.parse(read('package.json')).scripts['verify:v751:targeted'],'node tools/run_smoke_tests.js --release-current'); assert.equal(JSON.parse(read('package.json')).scripts['verify:v751:static'],'node tools/run_smoke_tests.js --critical-contract');
console.log(JSON.stringify({pass:'v751-release-verify-current-coverage-pass',build:'rebuild-v751'}));
