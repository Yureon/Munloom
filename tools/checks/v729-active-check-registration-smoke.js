#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const checksDir=path.join(root,'tools/checks');
const current=fs.readdirSync(checksDir).filter(name=>/^v729-.*-smoke\.(?:js|mjs)$/u.test(name)||name==='release-verify-current-coverage-v729-smoke.js').sort();
const runner=fs.readFileSync(path.join(root,'tools/run_smoke_tests.js'),'utf8');
const verifier=fs.readFileSync(path.join(root,'tools/release_verify.js'),'utf8');
for(const name of current){
 assert(runner.includes(`tools/checks/${name}`),`unregistered in runner: ${name}`);
 assert(verifier.includes(`tools/checks/${name}`),`unregistered in release verifier: ${name}`);
}
for(const required of ['v729-library-card-density-height-smoke.js','v729-library-shelf-bidirectional-window-smoke.mjs','v729-current-doc-consistency-smoke.js']) assert(current.includes(required),`missing current regression: ${required}`);
console.log(JSON.stringify({pass:'v729-active-check-registration-pass',registered:current.length,files:current}));
