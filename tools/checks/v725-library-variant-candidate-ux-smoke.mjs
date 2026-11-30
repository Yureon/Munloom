#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=file=>fs.readFileSync(file,'utf8');
const dialog=read('public/scripts/rebuild/features/library-variant-group-dialog.mjs');
const css=read('public/styles/library-page.css');
const api=read('public/scripts/rebuild/core/api.mjs');
const route=read('server/routes/novels-routes.js');
const bridge=read('public/scripts/rebuild/features/library-action-orchestrator-bridge.mjs');

for(const token of [
  'v725-library-variant-dialog-state-pass',
  'v725-library-variant-compare-ui-pass',
  'v725-library-variant-undo-ui-pass',
  'libraryVariantDialogState',
  'scrollTop',
  "normalizedMode === 'candidates'",
  '다른 작품으로 지정',
  '앞으로 자동 중복 판정에서도 서로 묶이지 않습니다.',
  '대표 선정 기준',
  '유사도 상세',
  '파일',
  '수정',
  '회차'
]) assert(dialog.includes(token),`dialog missing ${token}`);
assert.match(dialog,/DIALOG_STATE_LIMIT\s*=\s*24/,'dialog state cache must remain bounded');
assert.match(dialog,/actionToast/,'variant mutations must expose actionable undo toast');
assert.match(bridge,/\{ returnFocus, toast, actionToast \}/,'action toast dependency must be passed lazily to the variant dialog');
assert.match(api,/undoNovelVariant\(/,'API client must expose variant undo');
for(const token of ['variant-undo','variantUndoTokens','VARIANT_UNDO_TTL_MS','VARIANT_UNDO_MAX','serializeVariantCandidateNovel','variantComparePass']) assert(route.includes(token),`route missing ${token}`);
for(const token of ['library-variant-exclusion-note','library-variant-compare-facts','library-variant-quality-reasons','library-variant-breakdown-track','library-variant-breakdown-fill','library-variant-group-row-action.caution']) assert(css.includes(token),`CSS missing ${token}`);
assert.match(css,/background:var\(--accent\)/,'similarity bars must use theme accent');
console.log(JSON.stringify({pass:'v725-library-variant-candidate-ux-pass',undo:true,excludeGuard:true,comparison:true,stateRestore:true,boundedState:true}));
