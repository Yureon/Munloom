#!/usr/bin/env node
'use strict';
const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '../..');
const checks = [
  'tools/checks/v759-release-baseline-lazy-smoke.js',
  'tools/checks/v759-user-state-mutation-journal-smoke.js'
];
const results = [];
for (const script of checks) {
  const run = spawnSync(process.execPath, [script], { cwd:root, encoding:'utf8', timeout:60000 });
  assert.equal(run.status, 0, `${script} failed:\n${run.stderr || run.stdout}`);
  results.push({ script, output:String(run.stdout || '').trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || '' });
}
console.log(JSON.stringify({ pass:'v759-p1-storage-consolidation-pass', checks:results.length, results }));
