#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const root=path.resolve(__dirname,'../..'); const checksDir=path.join(root,'tools/checks');
const current=fs.readdirSync(checksDir).filter(n=>/^v733-.*-smoke\.(?:js|mjs)$/u.test(n)||n==='release-verify-current-coverage-v733-smoke.js').sort();
const runner=fs.readFileSync(path.join(root,'tools/run_smoke_tests.js'),'utf8'); const verifier=fs.readFileSync(path.join(root,'tools/release_verify.js'),'utf8');
for(const n of current){assert(runner.includes(`tools/checks/${n}`),`unregistered in runner: ${n}`);assert(verifier.includes(`tools/checks/${n}`),`unregistered in release verifier: ${n}`)}
for(const required of ['v733-release-delta-baseline-smoke.js','v733-current-doc-consistency-smoke.js']) assert(current.includes(required),`missing current regression: ${required}`);
console.log(JSON.stringify({pass:'v733-active-check-registration-pass',registered:current.length,files:current}));
