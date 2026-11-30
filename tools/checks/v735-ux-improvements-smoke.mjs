#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeLibraryShelfFilters } from '../../public/scripts/rebuild/state/app-state.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');

const dialogs=read('public/scripts/rebuild/features/ui/dialog-prompts.mjs');
const bulk=read('public/scripts/rebuild/features/library-bulk-selection.mjs');
const trash=read('public/scripts/rebuild/features/library-trash-runtime.mjs');
const move=read('public/scripts/rebuild/features/library-move-picker.mjs');
assert(dialogs.includes("UI_DIALOG_PROMPTS_PASS = 'v735-themed-confirm-prompt-pass'"));
for(const text of [bulk,trash]) assert(text.includes('showConfirmDialog'), 'themed confirm migration missing');
assert(move.includes('showPromptDialog'), 'themed prompt migration missing');

const sheet=read('public/scripts/rebuild/features/ui/mobile-sheet-state.mjs');
const modalFocus=read('public/scripts/rebuild/features/ui/modal-focus-manager.mjs');
const filters=read('public/scripts/rebuild/features/library-shelf-filters.mjs');
const delegation=read('public/scripts/rebuild/features/library-event-delegation.mjs');
assert(sheet.includes("MOBILE_SHEET_STATE_PASS = 'v735-mobile-sheet-backdrop-inert-pass'"));
for(const token of ['activateModalFocus','inert','mobile-sheet-backdrop']) assert(sheet.includes(token),`mobile sheet contract missing ${token}`);
for(const token of ['aria-modal',"event.key === 'Escape'"]) assert(modalFocus.includes(token),`shared modal focus contract missing ${token}`);
assert(filters.includes('activateMobileSheetState') && delegation.includes('activateMobileSheetState'),'mobile filter/explorer sheet integration missing');

const settings=read('public/scripts/rebuild/features/settings/tab-switching.mjs');
assert(settings.includes("SETTINGS_TAB_SCROLL_MEMORY_PASS = 'v735-settings-tab-scroll-memory-pass'"));
for(const token of ['txt-reader.settings.tab-scroll.v735','writeSettingsTabScroll','readSettingsTabScroll','requestAnimationFrame']) assert(settings.includes(token),`settings scroll memory missing ${token}`);

const shelf=read('public/scripts/rebuild/features/library-shelf-runtime.mjs');
const empty=read('public/scripts/rebuild/features/library-empty-renderer.mjs');
for(const token of ['검색 지우기','필터 초기화','전체 보기','empty-clear-filters','empty-show-all']) assert(shelf.includes(token),`shelf empty recovery missing ${token}`);
assert(empty.includes('검색 지우기') && empty.includes('전체 보기'),'tree/explorer empty recovery missing');

const updater=read('public/scripts/service-worker-register.js');
assert(updater.includes("UPDATE_SESSION_SNOOZE_PASS = 'v735-update-session-snooze-pass'"));
for(const token of ['sessionStorage.setItem','authorization.pendingBuild','isUpdateSnoozed(pendingBuild)','snoozeUpdate(TARGET_BUILD)']) assert(updater.includes(token),`update snooze missing ${token}`);

const jump=read('public/scripts/rebuild/features/reader/jump-panel.mjs');
assert(!jump.includes("source:'episode-select-change'"),'episode select still navigates immediately');
assert(jump.includes("on(episodeSelect, 'change', () =>") && jump.includes('await goEpisode(selectedEpisodeId'),'reader combined jump apply missing');

const quick=read('public/scripts/rebuild/features/library-quick-list.mjs');
assert(quick.includes("text:'최근에서 제거'"),'quick recent wording not clarified');
const css=read('public/styles/library-page.css');
assert(css.includes('.library-quick-action') && css.includes('min-height:44px'),'mobile quick/bulk 44px target contract missing');

const ui=read('public/scripts/rebuild/features/ui.mjs');
assert(ui.includes("TOAST_DEDUPE_LIMIT_PASS = 'v735-toast-dedupe-limit-pass'"));
assert(ui.includes('TOAST_STACK_LIMIT = 4') && ui.includes('TOAST_DEDUPE_WINDOW_MS = 1400'),'toast dedupe/limit contract missing');
const quickActions=read('public/scripts/rebuild/features/library-quick-actions.mjs');
const metadata=read('public/scripts/rebuild/features/library-metadata-runtime.mjs');
assert(!quickActions.includes('탐색기에서 위치를 열었습니다.') && !metadata.includes('웹 메타데이터 수집·후보 검토 화면을 열었습니다.'),'trivial open toast remains');

const state=read('public/scripts/rebuild/state/app-state.mjs');
const facets=read('public/scripts/rebuild/features/library-shelf-facets-runtime.mjs');
const api=read('public/scripts/rebuild/core/api.mjs');
const routes=read('server/routes/novels-routes.js');
const shell=read('public/fragments/library-shell.html');
for(const key of ['authors','categories','groupKinds','metadataStatuses','metadataProviderIds','folderPaths']) assert(state.includes(`${key}: normalizeList`),`advanced filter state missing ${key}`);
const longFolder = Array.from({length:30},(_,i)=>`folder-${i}`).join('/');
const normalizedAdvanced = normalizeLibraryShelfFilters({ authors:['작가'], categories:['판타지'], groupKinds:['series'], metadataStatuses:['applied'], metadataProviderIds:['naver-series'], folderPaths:[longFolder] });
assert.equal(normalizedAdvanced.folderPaths[0], longFolder, 'deep folder filter path must not be truncated to the generic 160-char facet limit');
for(const token of ["appendMany('author'","appendMany('category'","appendMany('group'","appendMany('metadataStatus'","appendMany('metadataProvider'","appendMany('folder'"]) assert(api.includes(token),`advanced filter API missing ${token}`);
for(const token of ['metadataStatuses','metadataProviderIds','metadataProviderIdFromApplied']) assert(routes.includes(token),`advanced filter server facet missing ${token}`);
assert(facets.includes('metadataStatuses') && facets.includes('metadataProviderIds') && facets.includes('folderPaths'),'advanced facet client mapping missing');
for(const id of ['library-sort-select','library-filter-author-options','library-filter-category-options','library-filter-group-options','library-filter-metadata-status-options','library-filter-provider-options','library-filter-folder-options']) assert(shell.includes(`id="${id}"`),`advanced filter UI missing ${id}`);

console.log(JSON.stringify({
  pass:'v735-ux-improvements-pass',
  themedDialogs:'staged', mobileSheets:true, settingsScrollMemory:true, emptyRecovery:true,
  updateSnooze:true, readerJumpCommit:true, quickWording:true, touchTargets:true,
  toastDedupe:true, advancedFilters:true
}));
