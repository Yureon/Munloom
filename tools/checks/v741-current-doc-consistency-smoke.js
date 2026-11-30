#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md'];
for(const rel of docs){const text=fs.readFileSync(path.join(root,rel),'utf8');assert(/^# .*v741/m.test(text),`${rel}: v741 heading missing`);assert(text.includes('`v741` / `7.41.0` / `rebuild-v741`'),`${rel}: tuple missing`);assert(text.includes('CURRENT_RELEASE_SUMMARY_START')&&text.includes('v741 Owner 생성 초안 보호·credential 공통화·Undo queue 상세화'),`${rel}: v741 summary missing`)}
const report=fs.readFileSync(path.join(root,'txt_reader_v741_change_report.md'),'utf8');
for(const token of ['Create-user draft guard','Secret-free session draft','Reusable one-time credential','Admin status role split','Undo queue detail sheet']) assert(report.includes(token),`change report missing ${token}`);
console.log(JSON.stringify({pass:'v741-current-doc-consistency-pass',docs:docs.length}));
