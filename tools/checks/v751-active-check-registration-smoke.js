const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..'), checksDir=path.join(root,'tools/checks');
const runner=fs.readFileSync(path.join(root,'tools/run_smoke_tests.js'),'utf8');
const current=fs.readdirSync(checksDir).filter(n=>/^v751-.*-smoke\.(?:js|mjs)$/u.test(n)||n==='release-verify-current-coverage-v751-smoke.js').sort();
for(const file of current) assert(runner.includes(file),`current v751 check not registered: ${file}`);
for(const required of ['v751-ux-followup-smoke.mjs','v751-bulk-durable-journal-smoke.js','v751-release-delta-baseline-smoke.js','v751-current-doc-consistency-smoke.js']) assert(current.includes(required),`missing ${required}`);
console.log(JSON.stringify({pass:'v751-active-check-registration-pass',registered:current.length,files:current}));
