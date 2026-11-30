#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const actions=read('public/scripts/rebuild/features/library-list-actions.mjs');
const events=read('public/scripts/rebuild/features/library-event-delegation.mjs');
const bridge=read('public/scripts/rebuild/features/library-action-orchestrator-bridge.mjs');
const dialog=read('public/scripts/rebuild/features/library-variant-group-dialog.mjs');
const api=read('public/scripts/rebuild/core/api.mjs');
const shell=read('public/fragments/library-shell.html');
const appShell=read('public/fragments/app-shell.html');
const css=read('public/styles/library-page.css');
const routes=read('server/routes/novels-routes.js');
for(const id of ['list-action-variant-merge','list-action-variant-candidates','list-action-variant-separate']){
  assert(shell.includes(`id="${id}"`));assert(appShell.includes(`id="${id}"`));
}
assert(actions.includes("['variant-merge','variant-candidates','variant-separate']"));
assert(actions.includes("snapshot.libraryAccess?.mode === 'all'"),'global grouping preference changes must require full library access');
assert(events.includes("!interactive.classList?.contains?.('library-shelf-open-btn')"),'card body button must not suppress long press');
assert(events.includes("ev.key === 'ContextMenu' || (ev.shiftKey && ev.key === 'F10')"),'keyboard context action must be supported');
assert(events.includes("on(box, 'contextmenu'"),'right click must open the common action sheet');
assert(bridge.includes("import('./library-variant-group-dialog.mjs')"));
assert(dialog.includes('다른 작품과 묶기'));
assert(dialog.includes('서로 다른 작품으로 저장하는 중'));
assert(dialog.includes('자동 판정 근거'));
assert(api.includes('mergeNovelVariant(novelId, otherNovelId'));
assert(api.includes('separateNovelVariant(novelId, memberId'));
assert(api.includes('excludeNovelVariant(novelId, otherNovelId'));
assert(routes.includes("router.post('/novels/:novelId/variant-merge'"));
assert(routes.includes("router.post('/novels/:novelId/variant-separate'"));
assert(routes.includes("router.post('/novels/:novelId/variant-exclude'"));
assert(routes.includes("router.get('/novels/:novelId/variant-candidates'"));
assert(css.includes('.library-variant-group-overlay'));
assert(css.includes('overflow-x:hidden'));
console.log(JSON.stringify({pass:'v721-library-card-action-ux-pass',longPress:true,rightClick:true,manualGroup:true,candidateReasons:true,negativePreference:true}));
