const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..'), checksDir=path.join(root,'tools/checks');
const runner=fs.readFileSync(path.join(root,'tools/run_smoke_tests.js'),'utf8');
const current=fs.readdirSync(checksDir).filter(n=>/^v749-.*-smoke\.(?:js|mjs)$/u.test(n)||n==='release-verify-current-coverage-v749-smoke.js').sort();
for(const file of current) assert(runner.includes(file),`current v749 check not registered: ${file}`);
for(const required of ['v749-ui-ux-followup-smoke.mjs','v749-novelpia-adult-cover-smoke.js','v749-library-action-submenu-smoke.mjs','v749-release-delta-baseline-smoke.js','v749-current-doc-consistency-smoke.js']) assert(current.includes(required),`missing ${required}`);
console.log(JSON.stringify({pass:'v749-active-check-registration-pass',registered:current.length,files:current}));
