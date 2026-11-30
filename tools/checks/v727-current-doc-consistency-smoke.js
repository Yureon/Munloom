#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md','docs/audit-resolution.md'];
for(const rel of docs){
 const text=fs.readFileSync(path.join(root,rel),'utf8');
 assert(/^# .*v727/m.test(text)||rel==='docs/audit-resolution.md',`${rel}: current heading must identify v727`);
 assert(text.includes('`v727` / `7.27.0` / `rebuild-v727`'),`${rel}: deployment tuple missing`);
 assert(text.includes('CURRENT_RELEASE_SUMMARY_START')&&text.includes('CURRENT_RELEASE_SUMMARY_END'),`${rel}: synchronized release summary missing`);
}
const source=fs.readFileSync(path.join(root,'txt_reader_v727_change_report.md'),'utf8');
assert(source.includes('v727 서재 작업 문맥 보존 및 메타데이터 제자리 갱신'));
console.log(JSON.stringify({pass:'v727-current-doc-consistency-pass',docs:docs.length,source:'txt_reader_v727_change_report.md'}));
