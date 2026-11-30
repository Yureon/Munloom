#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const checksDir = path.join(root, 'tools/checks');
const current = fs.readdirSync(checksDir)
  .filter(name => /^v695-.*-smoke\.(?:js|mjs)$/u.test(name) || name === 'release-verify-current-coverage-v695-smoke.js')
  .sort();
const runner = fs.readFileSync(path.join(root, 'tools/run_smoke_tests.js'), 'utf8');
const verifier = fs.readFileSync(path.join(root, 'tools/release_verify.js'), 'utf8');
for (const name of current) {
  assert(runner.includes(`tools/checks/${name}`), `unregistered in runner: ${name}`);
  assert(verifier.includes(`tools/checks/${name}`), `unregistered in release verifier: ${name}`);
}
assert(current.includes('v695-remote-resume-dock-removal-smoke.js'));
assert(current.includes('v695-library-explorer-pager-inline-smoke.mjs'));
assert(current.length >= 4, `unexpected current smoke count ${current.length}`);
console.log(JSON.stringify({ pass:'v695-active-check-registration-pass', registered:current.length, files:current }));
