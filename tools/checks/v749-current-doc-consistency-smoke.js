#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
for(const rel of ['README.md','docs/handoff.md','docs/project-status-roadmap.md','txt_reader_v749_change_report.md']) {
 const s=fs.readFileSync(path.join(root,rel),'utf8');
 assert(s.includes('`v749` / `7.49.0` / `rebuild-v749`'),`${rel} current version`);
 assert(s.includes('v749 북마크·검색·언어 편집 UX 및 NovelPia 성인 표지/중복 관리 수정'),`${rel} summary`);
}
const check=spawnSync(process.execPath,['tools/sync_current_release_docs.js','--check'],{cwd:root,encoding:'utf8'}); assert.equal(check.status,0,check.stderr||check.stdout);
console.log(JSON.stringify({pass:'v749-current-doc-consistency-pass'}));
