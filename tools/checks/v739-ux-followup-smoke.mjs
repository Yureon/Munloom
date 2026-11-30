import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const files=[
  'public/scripts/rebuild/features/library-metadata-runtime.mjs',
  'public/scripts/rebuild/features/library-variant-group-dialog.mjs',
  'public/scripts/rebuild/features/reader/dom-actions.mjs',
  'public/scripts/rebuild/features/settings/data-tools.mjs',
  'public/scripts/rebuild/features/settings/fonts.mjs',
  'public/scripts/rebuild/features/settings/preprocess.mjs',
  'public/scripts/rebuild/features/settings/library-virtual-status.mjs',
  'public/scripts/rebuild/features/settings/safe-area-debug.mjs'
];
const native=/\b(?:window\.)?(?:confirm|prompt|alert)\s*\(/u;
for(const rel of files){ const source=read(rel); assert(!native.test(source),`${rel}: direct native dialog remains`); }
const prompts=read('public/scripts/rebuild/features/ui/dialog-prompts.mjs');
for(const token of ['showConfirmDialog','showPromptDialog','showCopyDialog','ui-dialog-copy']) assert(prompts.includes(token),`dialog prompt layer missing ${token}`);
const metadata=read(files[0]);
for(const token of ['discardConfirmPending','변경 버리고 닫기','controller.close({ force:true })']) assert(metadata.includes(token),`metadata dirty themed guard missing ${token}`);
assert(read(files[1]).includes("showConfirmDialog({ title:'다른 작품으로 지정'"),'variant exclusion confirm not themed');
assert(read(files[2]).includes("showConfirmDialog({ title:'대량 오프라인 저장'"),'offline bulk confirm not themed');
assert(read(files[3]).includes("showConfirmDialog({ title:'로컬 설정 초기화'"),'settings reset confirm not themed');
assert(read(files[4]).includes('showPromptDialog')&&read(files[4]).includes('showConfirmDialog'),'font dialogs not themed');
assert(read(files[5]).includes('showPromptDialog')&&read(files[5]).includes('showConfirmDialog'),'preprocess dialogs not themed');
assert(read(files[6]).includes('showCopyDialog')&&read(files[7]).includes('showCopyDialog'),'copy fallback dialogs not themed');
console.log(JSON.stringify({pass:'v739-themed-dialog-closure-pass',files:files.length,directNativeDialogs:0,copyFallback:true}));
