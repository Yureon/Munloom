#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md'];
for(const rel of docs){const text=fs.readFileSync(path.join(root,rel),'utf8');assert(/^# .*v739/m.test(text),`${rel}: v739 heading missing`);assert(text.includes('`v739` / `7.39.0` / `rebuild-v739`'),`${rel}: tuple missing`);assert(text.includes('CURRENT_RELEASE_SUMMARY_START')&&text.includes('v739 UX 마감·native dialog 직접 호출 제거'),`${rel}: v739 summary missing`)}
const report=fs.readFileSync(path.join(root,'txt_reader_v739_change_report.md'),'utf8'); for(const token of ['dirty','confirm','prompt','showCopyDialog','오프라인','글꼴','전처리']) assert(report.includes(token),`change report missing ${token}`);
console.log(JSON.stringify({pass:'v739-current-doc-consistency-pass',docs:docs.length}));
