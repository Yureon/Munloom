#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const tags=read('public/scripts/rebuild/features/library-user-tags.mjs');
for(const token of ['bulkMode','mixed','touched:new Map()','input.indeterminate','draft.touched.set','actionToast','previousDefinitions','previousAssignments','태그 실행 취소']) assert(tags.includes(token),`bulk tag contract missing ${token}`);
const ui=read('public/scripts/rebuild/features/ui.mjs');
for(const token of ['export function actionToast','toast-actionable','toast-action-btn','onAction']) assert(ui.includes(token),`action toast contract missing ${token}`);
const bulk=read('public/scripts/rebuild/features/library-bulk-selection.mjs');
assert(/일괄 즐겨찾기[\s\S]*label:'실행 취소'/u.test(bulk),'favorite undo action missing');
assert(/이동 완료[\s\S]*label:'실행 취소'/u.test(bulk),'move undo action missing');
assert(/휴지통으로 이동[\s\S]*label:'휴지통 열기'/u.test(bulk),'delete trash recovery action missing');
assert(bulk.includes("targets.every(target => canUseLibraryAction(app, target, 'move'))"),'bulk move permission gate missing');
assert(bulk.includes("targets.every(target => canUseLibraryAction(app, target, 'delete'))"),'bulk delete permission gate missing');
console.log(JSON.stringify({pass:'v722-library-bulk-tag-undo-pass',triState:true,undo:true,permissionGate:true}));
