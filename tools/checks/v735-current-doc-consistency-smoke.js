#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md'];
for(const rel of docs){const text=fs.readFileSync(path.join(root,rel),'utf8');assert(/^# .*v735/m.test(text),`${rel}: v735 heading missing`);assert(text.includes('`v735` / `7.35.0` / `rebuild-v735`'),`${rel}: tuple missing`);assert(text.includes('CURRENT_RELEASE_SUMMARY_START')&&text.includes('v735 조작 일관성·대형 서재 탐색 UX 강화'),`${rel}: v735 summary missing`)}
const report=fs.readFileSync(path.join(root,'txt_reader_v735_change_report.md'),'utf8');
for(const token of ['Confirm/Prompt','bottom-sheet','scrollTop','필터 초기화','session snooze','Reader jump','최근에서 제거','44px','toast','Provider']) assert(report.includes(token),`change report missing ${token}`);
console.log(JSON.stringify({pass:'v735-current-doc-consistency-pass',docs:docs.length}));
