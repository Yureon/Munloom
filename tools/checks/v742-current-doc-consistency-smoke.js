#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md'];
for(const rel of docs){const text=fs.readFileSync(path.join(root,rel),'utf8');assert(/^# .*v742/m.test(text),`${rel}: v742 heading missing`);assert(text.includes('`v742` / `7.42.0` / `rebuild-v742`'),`${rel}: tuple missing`);assert(text.includes('CURRENT_RELEASE_SUMMARY_START')&&text.includes('v742 NovelPia 성인인증 오탐 격리·fallback 복구'),`${rel}: v742 summary missing`)}
const report=fs.readFileSync(path.join(root,'txt_reader_v742_change_report.md'),'utf8');
for(const token of ['NovelPia request/profile state 분리','Dormant `/search` age copy 무시','Optional age fallback 지속','URL 직접수집 보호','명시적 프로필 검증 유지']) assert(report.includes(token),`change report missing ${token}`);
console.log(JSON.stringify({pass:'v742-current-doc-consistency-pass',docs:docs.length}));
