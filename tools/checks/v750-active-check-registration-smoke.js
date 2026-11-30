const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..'), checksDir=path.join(root,'tools/checks');
const runner=fs.readFileSync(path.join(root,'tools/run_smoke_tests.js'),'utf8');
const current=fs.readdirSync(checksDir).filter(n=>/^v750-.*-smoke\.(?:js|mjs)$/u.test(n)||n==='release-verify-current-coverage-v750-smoke.js').sort();
for(const file of current) assert(runner.includes(file),`current v750 check not registered: ${file}`);
for(const required of ['v750-novelpia-saved-adult-page-smoke.js','v750-release-delta-baseline-smoke.js','v750-current-doc-consistency-smoke.js']) assert(current.includes(required),`missing ${required}`);
console.log(JSON.stringify({pass:'v750-active-check-registration-pass',registered:current.length,files:current}));
