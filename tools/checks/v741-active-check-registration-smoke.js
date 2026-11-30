#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const root=path.resolve(__dirname,'../..'); const checksDir=path.join(root,'tools/checks');
const current=fs.readdirSync(checksDir).filter(n=>/^v741-.*-smoke\.(?:js|mjs)$/u.test(n)||n==='release-verify-current-coverage-v741-smoke.js').sort();
const runner=fs.readFileSync(path.join(root,'tools/run_smoke_tests.js'),'utf8'); const verifier=fs.readFileSync(path.join(root,'tools/release_verify.js'),'utf8');
for(const n of current){assert(runner.includes(`tools/checks/${n}`),`runner missing ${n}`);assert(verifier.includes(`tools/checks/${n}`),`verifier missing ${n}`)}
for(const required of ['v741-owner-draft-credential-smoke.mjs','v741-release-delta-baseline-smoke.js','v741-current-doc-consistency-smoke.js']) assert(current.includes(required),`missing ${required}`);
console.log(JSON.stringify({pass:'v741-active-check-registration-pass',registered:current.length,files:current}));
