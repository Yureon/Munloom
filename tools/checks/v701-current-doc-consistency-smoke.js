#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '../..');
const required = [
  'focused-folder cache',
  'AbortController',
  'library-page.css',
  'critical-contract',
  'IndexedDB/page spill'
];
const docs = ['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md','docs/audit-resolution.md'];
for (const rel of docs) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8');
  assert(/^# .*v701/m.test(text), `${rel}: first/current heading must identify v701`);
  assert(text.includes('`v701` / `7.1.0` / `rebuild-v701`'), `${rel}: deployment tuple missing`);
  for (const token of required) assert(text.includes(token), `${rel}: synchronized summary missing ${token}`);
}
const check = spawnSync(process.execPath, ['tools/sync_current_release_docs.js','--check'], {cwd:root,encoding:'utf8'});
assert.equal(check.status, 0, check.stderr || check.stdout);
console.log(JSON.stringify({pass:'v701-current-doc-consistency-smoke-pass', docs:docs.length, source:'txt_reader_v701_change_report.md'}));
