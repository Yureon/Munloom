#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const checksDir = path.join(root, 'tools/checks');
const current = fs.readdirSync(checksDir)
  .filter(name => /^v697-.*-smoke\.(?:js|mjs)$/u.test(name) || name === 'release-verify-current-coverage-v697-smoke.js')
  .sort();
const runner = fs.readFileSync(path.join(root, 'tools/run_smoke_tests.js'), 'utf8');
const verifier = fs.readFileSync(path.join(root, 'tools/release_verify.js'), 'utf8');
for (const name of current) {
  assert(runner.includes(`tools/checks/${name}`), `unregistered in runner: ${name}`);
  assert(verifier.includes(`tools/checks/${name}`), `unregistered in release verifier: ${name}`);
}
for (const required of [
  'v697-library-focused-folder-server-smoke.js',
  'v697-library-focused-folder-client-smoke.mjs',
  'v697-library-focused-folder-ui-smoke.mjs'
]) assert(current.includes(required), `missing current regression: ${required}`);
assert(!runner.includes('tools/checks/v695-library-explorer-pager-inline-smoke.mjs'), 'manual explorer pager must be retired from active runner');
assert(!verifier.includes('tools/checks/v695-library-explorer-pager-inline-smoke.mjs'), 'manual explorer pager must be retired from release verifier');
console.log(JSON.stringify({ pass:'v697-active-check-registration-pass', registered:current.length, files:current }));
