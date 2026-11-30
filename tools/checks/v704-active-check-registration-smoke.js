#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const checksDir = path.join(root, 'tools/checks');
const current = fs.readdirSync(checksDir)
  .filter(name => /^v704-.*-smoke\.(?:js|mjs)$/u.test(name) || name === 'release-verify-current-coverage-v704-smoke.js')
  .sort();
const runner = fs.readFileSync(path.join(root, 'tools/run_smoke_tests.js'), 'utf8');
const verifier = fs.readFileSync(path.join(root, 'tools/release_verify.js'), 'utf8');
for (const name of current) {
  assert(runner.includes(`tools/checks/${name}`), `unregistered in runner: ${name}`);
  assert(verifier.includes(`tools/checks/${name}`), `unregistered in release verifier: ${name}`);
}
for (const required of [
  'v704-balanced-library-optimization-smoke.js',
  'v704-current-doc-consistency-smoke.js'
]) assert(current.includes(required), `missing current regression: ${required}`);
assert(!runner.match(/audit: Object\.freeze\([\s\S]*?v703-active-check-registration-smoke\.js/), 'current audit must not execute superseded v703 active registration');
console.log(JSON.stringify({pass:'v704-active-check-registration-pass', registered:current.length, files:current}));
