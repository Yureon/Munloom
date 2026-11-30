#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md'];
for(const rel of docs){const text=fs.readFileSync(path.join(root,rel),'utf8');assert(/^# .*v740/m.test(text),`${rel}: v740 heading missing`);assert(text.includes('`v740` / `7.40.0` / `rebuild-v740`'),`${rel}: tuple missing`);assert(text.includes('CURRENT_RELEASE_SUMMARY_START')&&text.includes('v740 Owner/Admin 트랜잭션 안전성·편집 dirty guard·dialog 일관성'),`${rel}: v740 summary missing`)}
const report=fs.readFileSync(path.join(root,'txt_reader_v740_change_report.md'),'utf8');
for(const token of ['Owner user edit transaction guard','Enabled PATCH','One-time credential','Account delete UX','Site language dirty guard','Preprocess editor dirty guard','Undo queue detail']) assert(report.includes(token),`change report missing ${token}`);
console.log(JSON.stringify({pass:'v740-current-doc-consistency-pass',docs:docs.length}));
