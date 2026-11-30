#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const current=require('./current-rebuild-version');
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md','docs/audit-resolution.md'];
for(const rel of docs){
  const text=fs.readFileSync(path.join(root,rel),'utf8');
  assert(/^# .*v733/m.test(text)||rel==='docs/audit-resolution.md',`${rel}: current heading must identify v733`);
  assert(text.includes('`v733` / `7.33.0` / `rebuild-v733`'),`${rel}: deployment tuple missing`);
  assert(text.includes('CURRENT_RELEASE_SUMMARY_START')&&text.includes('CURRENT_RELEASE_SUMMARY_END'),`${rel}: synchronized release summary missing`);
}
const source=fs.readFileSync(path.join(root,'txt_reader_v733_change_report.md'),'utf8');
assert(source.includes('v733 delta baseline 최적화'));
assert(source.includes('27개'));
assert(source.includes('353개'));
assert(source.includes('system-update-state.json'));
assert(source.includes('server-first activation') || source.includes('server-first'));
console.log(JSON.stringify({pass:'v733-current-doc-consistency-pass',docs:docs.length,source:'txt_reader_v733_change_report.md'}));
