#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md'];
for(const rel of docs){const text=fs.readFileSync(path.join(root,rel),'utf8');assert(/^# .*v737/m.test(text),`${rel}: v737 heading missing`);assert(text.includes('`v737` / `7.37.0` / `rebuild-v737`'),`${rel}: tuple missing`);assert(text.includes('CURRENT_RELEASE_SUMMARY_START')&&text.includes('v737 UX 안정화·검색/편집 손실 방지·키보드 접근성'),`${rel}: v737 summary missing`)}
const report=fs.readFileSync(path.join(root,'txt_reader_v737_change_report.md'),'utf8'); for(const token of ['facet','AbortController','dirty','키보드','자동 이동','오프라인','aria-live','자동 로드']) assert(report.includes(token),`change report missing ${token}`);
console.log(JSON.stringify({pass:'v737-current-doc-consistency-pass',docs:docs.length}));
