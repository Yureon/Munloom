const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..'); const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const current=require('./current-rebuild-version');
const runner=read('tools/run_smoke_tests.js');
assert.equal(current.CURRENT_REBUILD_VERSION_NUMBER,747); assert.equal(current.CURRENT_REBUILD_VERSION,'rebuild-v747'); assert.equal(current.CURRENT_REBUILD_PACKAGE,'txt_reader_v747.zip'); assert.equal(current.CURRENT_REBUILD_MANIFEST,'package-manifest-v747.json');
assert.equal(JSON.parse(read('package.json')).version,'7.47.0'); assert.equal(JSON.parse(read('package-lock.json')).version,'7.47.0'); assert.equal(JSON.parse(read('public/version.json')).buildId,'rebuild-v747'); assert.equal(JSON.parse(read('extensions/metadata-login-helper/manifest.json')).version,'7.47.0');
for(const f of ['v747-ui-ux-contract-smoke.mjs','v747-release-delta-baseline-smoke.js','v747-current-doc-consistency-smoke.js']) assert(runner.includes(f),`release-current missing ${f}`);
assert.equal(JSON.parse(read('package.json')).scripts['verify:v747:targeted'],'node tools/run_smoke_tests.js --release-current'); assert.equal(JSON.parse(read('package.json')).scripts['verify:v747:static'],'node tools/run_smoke_tests.js --critical-contract');
console.log(JSON.stringify({pass:'v747-release-verify-current-coverage-pass',build:'rebuild-v747'}));
