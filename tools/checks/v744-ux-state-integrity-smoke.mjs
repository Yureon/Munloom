import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runBatchNovelMutation, bulkRecoveryRows, LIBRARY_BULK_BATCH_MUTATION_PASS } from '../../public/scripts/rebuild/features/library-bulk-selection.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const modal = read('public/scripts/rebuild/features/library-metadata-runtime.mjs');
const page = read('public/scripts/rebuild/metadata-page.mjs');
const jump = read('public/scripts/rebuild/features/reader/jump-panel.mjs');
const ui = read('public/scripts/rebuild/features/ui.mjs');

assert(modal.includes("v744-library-metadata-draft-guard-pass"));
assert(modal.includes('captureManualDraft(body, controller.manualDraftFile)'));
assert(modal.includes('restoreManualDraft(body, previousDraft, previousBaseline, controller)'));
assert(modal.includes("window.addEventListener('beforeunload', onBeforeUnload)"));
assert(modal.includes('activeCollectionJobId'));
assert(modal.includes("collectionLocked ? '수집 중…'"));
assert(modal.includes("if (!quiet) controller.setStatus('메타데이터를 불러왔습니다.');"));
assert((modal.match(/controller\.setStatus\(jobMessage/g) || []).length >= 2, 'terminal job status must be restored after reload');

assert(page.includes("showChoiceDialog"));
assert(page.includes("v744-metadata-page-draft-guard-pass"));
assert(page.includes("label:'저장 후 이동'"));
assert(page.includes("label:'변경 버리고 이동'"));
assert(page.includes("cancelLabel:'계속 편집'"));
assert(page.includes("window.addEventListener('beforeunload'"));
assert(page.includes('captureCandidateUiState'));
assert(page.includes('restoreCandidateUiState'));
assert(page.includes('사라지거나 내용이 바뀌어 해당 선택·비교 펼침 상태를 초기화했습니다.'));
assert(page.includes('activeDetailJobId'));
assert(page.includes("collectionLocked ? '수집 중…'"));
assert((page.match(/setDetailStatus\(jobMessage/g) || []).length >= 2, 'detail terminal status must survive reload');

assert(jump.includes('blockBaselineValue'));
assert(jump.includes('reader-jump-mode-hint'));
assert(jump.includes("setMoveMode(blockDirty ? 'block' : 'percent')"));
assert(!jump.includes("on(blockInput, 'focus', () => { blockDirty = true; })"));

assert(ui.includes("pause('action')"));
assert(ui.includes("el.addEventListener('pointerenter', () => pause('pointer'))"));
assert(ui.includes("el.addEventListener('focusin', () => pause('focus'))"));
assert(ui.includes("resume('action')"));

const app = { state:{ novelById:new Map(), libraryShelfItems:[] }, els:{}, api:{} };
let calls = 0;
app.api.batchMoveNovels = async items => {
  calls += 1;
  if (calls === 2) throw Object.assign(new Error('connection lost'), { code:'ECONNRESET' });
  return { results:items.map(item => ({ ...item, ok:true })) };
};
const batch = await runBatchNovelMutation(app, 'move', Array.from({length:45}, (_,i) => ({ novelId:String(i + 1) })));
assert.equal(LIBRARY_BULK_BATCH_MUTATION_PASS, 'v744-library-bulk-outcome-accounting-pass');
assert.equal(calls, 2);
assert.equal(batch.completed, 20, 'only server-confirmed outcomes count as completed');
assert.equal(batch.failed, 0, 'transport-unknown outcomes must not be called failures');
assert.equal(batch.unknown, 20, 'submitted chunk is result-unknown');
assert.equal(batch.unprocessed, 5, 'future chunk is unprocessed');
assert.equal(batch.attempted, 40);
assert.equal(batch.results.filter(item => item.outcomeUnknown).length, 20);
assert.equal(batch.results.filter(item => item.notAttempted).length, 5);
const recovery = bulkRecoveryRows(batch.results);
assert.equal(recovery.filter(item => item.recoveryLabel === '결과 확인 필요').length, 20);
assert.equal(recovery.filter(item => item.recoveryLabel === '미처리').length, 5);

console.log(JSON.stringify({ pass:'v744-ux-state-integrity-pass', completed:batch.completed, unknown:batch.unknown, unprocessed:batch.unprocessed }));
